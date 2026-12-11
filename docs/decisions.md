# Product and architecture decisions

Running record of decisions that are not derivable from the code. Newest entry wins when two disagree. Add a dated section for every new decision; never rewrite history, supersede it.

## 2026-11-16 — Initial decisions

### Product

- **What it is:** online booking for a nail designer. First customer: Aline Prata (Nails Designer). Clients book from their phone; the owner manages everything in a password-protected panel.
- **White label.** The business model is selling hosting + maintenance, not the code. Nothing brand-specific is hardcoded: name, logo, cover photo, accent color, address, WhatsApp, Instagram and texts are all set in the panel. One deployment per customer.
- **Client flow:** catalog → service details ("Saiba mais" modal: photo gallery, details, "what's included") → day and time → name + phone (required) + email (optional) + reminders opt-in → thank-you page → "my booking" page reached from the link in the confirmation message.
- **Bookings are auto-confirmed.** No owner approval step.
- **Available slots** = working hours of that weekday, minus time off, minus existing bookings (plus the configured gap between appointments), keeping only start times where the whole service duration fits. Re-checked inside a transaction on save, so two clients can never take the same slot.
- **Scheduling rules are settings:** gap between appointments, minimum notice, how many days ahead the agenda is open.
- **Cancellation is a setting:** "client may cancel through the link" on/off plus a deadline (hours before). Default **off**: only the owner cancels, from the agenda.
- **Panel users:** more than one user may log in, with two roles: **owner** (exactly one, the store's owner, created at boot) and **admin** (created by the owner). **No invitations:** the owner registers a user with name, email and password, and that user can log in right away.
- **Owner only:** create and remove panel users; edit store and brand (name, logo, cover, accent color, contacts, texts). **Owner and admin:** services, hours, rules, time off and the agenda. Admins see the Loja tab read-only. Enforced on the server, mirrored in the UI.
- **Retention:** the thank-you page carries a personal message from the owner, add-to-calendar (.ics), directions and Instagram.

### Notifications

- **WhatsApp Cloud API (official, Meta)** for confirmation and reminders (day of, 1 h before, 30 min before). Built **last**. Unofficial libraries (Baileys, Evolution) rejected: they risk banning the owner's work number.
- Email is optional and secondary. No SMS.
- Until WhatsApp lands, a `log` channel records messages instead of sending them.

### Stack

- **Nuxt 4 full stack** (pages + Nitro server routes) in one app, one container. Next.js rejected: the team already knows Nuxt.
- **UI:** shadcn-nuxt + Tailwind 4. **Validation:** zod, shared by client and server.
- **Database: SQLite** with Drizzle ORM. Postgres rejected as unnecessary for one business.
- **Auth:** nuxt-auth-utils (sealed cookie session, built-in password hashing).
- **Reminders:** Nitro scheduled tasks inside the app process. No Redis, no queue.
- **Uploads** (logo, cover, service photos): stored on the app volume next to the database.
- **Tests:** Vitest. The availability algorithm and booking rules must have tests.

### Infrastructure

- **An existing ARM64 server** that already runs Docker Compose and Caddy. One compose project (`nails`) with a single `web` service and one volume (SQLite + uploads). Caddy (its own project) joins the `nails` network.
- **Domain:** a temporary subdomain of a domain we already own, until the customer has her own. Cloudflare proxied; it must be a first-level subdomain so the universal certificate covers it. The actual hostname lives in the server config, not in this repo. _Superseded on 2026-11-17: see "Own domain" below._
- **No staging.** Personal use; production only.
- **Auto-deploy on push to `main`:** GitHub Actions → tests → arm64 image built on `ubuntu-24.04-arm` → GHCR → SSH deploy.
- **Public GitHub repository.** Consequences: no secret ever committed (`.env` lives only on the server, CI secrets in GitHub Secrets); deploy runs only on push to `main`; the deploy SSH key is dedicated to this project and restricted in `authorized_keys` to the deploy script.
- **Backups:** nightly copy of the SQLite file (`sqlite3 .backup`) and uploads to a private Cloudflare R2 bucket under `nails/`, with a healthchecks.io ping so a missed night raises an alert.

### Tooling

- **Lint and format:** ESLint (`@nuxt/eslint`, stylistic off, `simple-import-sort`, `eslint-config-prettier`), Prettier (double quotes, semicolons, trailing commas, width 100), Husky + lint-staged on pre-commit, commitlint with Conventional Commits on commit-msg, shared VS Code settings.
- `prettier-plugin-tailwindcss` is added together with Tailwind (it needs the stylesheet path).
- **lint-staged pinned to 15:** v16+ needs git ≥ 2.32 and the dev machine runs git 2.25. Unpin after upgrading git.
- **TypeScript pinned to 5.9:** TS 7 is not supported yet by vue-tsc and typescript-eslint.
- **pnpm pinned** through `packageManager` in package.json (corepack); Node 24 LTS locally, in CI and in the image.
- **CI checks** on every push to `main` and every pull request: typecheck, lint, format check, tests.

### UI setup

- **Tailwind 4** through `@tailwindcss/vite`; **shadcn-vue** through `shadcn-nuxt`, style `reka-nova`, icons `lucide`, components in `app/components/ui`.
- **`app/assets/css/main.css` belongs to the shadcn-vue CLI** (it rewrites fonts and tokens on `init`/`add`); never edit it by hand. **Brand overrides live in `app/assets/css/brand.css`**, loaded after it: Manrope (UI) and Parisienne (logo), default rosé primary `#a8325a`, radius 0.75rem. A store's accent color will override `--primary` at runtime (white label).
- **The approved mockups are the source of truth for the UI; screens must match them.** shadcn-vue stays (behavior and accessibility of Dialog, Select, Switch…), but its components are our source code and are edited to the mockup: palette tokens in `brand.css` (background `#fbf8f7`, ink `#221b1e`, border `#eadfe2`, input `#dccdd2`, muted text `#6b5f64`, blush `#f6e7ec`); Button sizes `default` 52px / 14px radius / 16px bold, `md` 40px pill, `sm` 36px pill; Input 48px / 12px radius / white; labels 14px semibold. Never re-add an edited component with `--overwrite`.
- Each screen is checked against its mockup at 390×844 with a headless browser before it is called done.
- `cn()` comes from the `cn` package (by shadcn, replaces clsx + tailwind-merge), as generated by the CLI.

### Data and auth (phase 1)

- **Driver: `@libsql/client` + Drizzle 0.45 (stable).** `better-sqlite3` was dropped: its prebuilt binary needs glibc ≥ 2.33 and the dev machine (Ubuntu 20.04) has 2.31. Stable Drizzle has no `node:sqlite` driver; the 1.0 beta was not adopted. libsql enables `foreign_keys` on every connection; we set `journal_mode = WAL` at boot and a 5 s busy timeout.
- **Time convention:** instants (bookings, time off, audit columns) are stored as UTC epoch milliseconds; working hours are a weekday (0 = Sunday) plus minutes from midnight in `settings.timezone` (default `America/Sao_Paulo`). The server runs in UTC, so conversions always go through the store's timezone.
- **Money:** integer cents. **Bookings snapshot** the service name, duration and price, and keep one nullable sent-at column per reminder (day of, 1 h, 30 min).
- **Settings** is a single-row table (`CHECK id = 1`), created at boot.
- **Constraints live in the database:** foreign keys (photos cascade with their service; bookings keep their snapshot when a service is deleted), unique lowercase user email, ranges and status checks.
- **Migrations** are generated with `pnpm db:generate` into `server/db/migrations` and **applied at server boot**, before any request (every DB access awaits the same setup promise). The image must ship that folder at the same path relative to the working directory.
- **First panel user = the owner**, created at boot from `NUXT_ADMIN_NAME/EMAIL/PASSWORD`, only while the users table is empty. Further users are admins, created by the owner in the panel (phase 2).
- **Roles** live in `users.role` (`owner` | `admin`, default `admin`); a partial unique index allows at most one owner. The role travels in the session and in the guard's user. Migration `0001_user_roles` promotes the oldest existing user to owner.
- **Review every generated migration.** drizzle-kit rebuilds SQLite tables to add constraints and, for `0001`, copied a column the old table did not have; that file is hand-edited.
- **Sessions:** nuxt-auth-utils sealed cookies (7 days), sealed with `NUXT_APP_SECRET`. Because they are stateless, the API guard re-checks that the user still exists, so removing a panel user cuts access immediately.
- **The security boundary is the server guard on `/api/admin/**`;** the page middleware only redirects. Login gives the same answer for an unknown email and a wrong password.
- **Note:** the `nuxt` / `nitro` skills describe Nuxt 5; server code here uses the Nuxt 4 auto-imported h3 helpers, as documented in nuxt-auth-utils' own README.

### Services and uploads (phase 2)

- **Uploads** (service photos now; logo and cover next) are stored in `NUXT_UPLOADS_DIR` (default `.data/uploads`, the app volume in production) under random UUID names, and served by `/uploads/<name>` with a one-year immutable cache. Only names matching the UUID pattern are served, so the route cannot reach any other file.
- **An image is accepted by its bytes, not by its name or Content-Type:** JPEG, PNG and WebP signatures only (no SVG, which can carry scripts), up to 8 MB, at most 10 photos per service. All images of a request are validated before any is written. Deleting a photo or a service deletes its files. Images are stored as uploaded (no resizing yet).
- **Pending decision — image processing:** phone photos carry EXIF metadata, including the GPS position where they were taken, and uploads keep it today. Proposal: re-encode every upload with `sharp` (strips all metadata, resizes to ≤ 1600 px, converts to WebP, ~200–300 KB instead of 4–8 MB). Postponed by the owner on 2026-11-16; check sharp's native binary on the dev machine (glibc 2.31) and on the ARM image before adopting it. Must be decided before real customer photos go live.
- **The first photo is the cover.** Reordering photos is not built yet.
- **Prices** are typed the Brazilian way ("45", "45,50", "1.234,56") and stored in cents; durations go in 15-minute steps up to 8 h. The service form schema (`shared/schemas/service.ts`) is shared by the form and the API.
- New photos are uploaded when the form is saved; removing an existing photo is immediate (after a confirm). Deleting a service keeps its bookings, thanks to the snapshot columns.
- Confirmations use the app's async dialog (see Conventions); the browser's `confirm()` is no longer used.

### Hours, rules and time off (phase 2)

- **Working hours:** up to 4 ranges per weekday, edited per day and saved as a whole (the day's ranges are replaced in one transaction). Ranges are sorted and must not overlap — checked by the shared schema on both sides. Turning a day on starts it at 09:00–18:00; turning it off deletes its ranges.
- **Rules save on change** (no Save button): gap between appointments (0–30 min), minimum notice (none to 1 day), agenda open for 7–90 days, client cancellation on/off and its deadline (1 h to 1 day). The slot step stays at 30 min and is not exposed yet.
- **Time off** is entered as dates (whole days) or a date range with times, in the store's timezone, and stored as UTC instants; whole days run until midnight after the last day. Only upcoming entries are listed. The same table will hold the "block a time" from the agenda.
- **Timezone conversion** (`shared/utils/time.ts`) uses `Intl` only, no library, and is tested across a UTC day boundary and daylight-saving changes; the booking engine (phase 3) will use it.
- Admins and the owner can both edit hours, rules and time off.
- **Selects use the shadcn Select (Reka UI), not the native `<select>`**: the native dropdown cannot be styled and looked out of place. `OptionSelect` wraps it for numeric options (rules, cancel deadline, service duration); sizes `default` (48px, forms) and `sm` (34px, settings rows). The `native-select` component was removed.
- New shadcn components are registered only when the dev server starts: restart `pnpm dev` after `shadcn-vue add`.

### Store and brand (phase 2)

- **Switches follow the store's accent too** (the mockup's green was dropped); the thumb uses the primary foreground when on, so it stays visible in both themes.
- **Panel buttons follow the store's accent** (primary variant), by the owner's choice: the dark `ink` buttons of the mockup were removed, so a store's brand color shows across the panel too.
- **Owner-only on the server** (`requireOwner`, 403 for admins); admins see the Loja tab read-only (disabled fieldset, no upload or save). The theme is a personal, per-device preference (stored in the browser), so it sits at the top of the Loja tab, outside the owner-only form, with a note that it does not change the clients' site — each client picks their own theme there.
- **Accent color: 5 curated options** (Rosé, Vinho, Nude, Lavanda, Grafite), each with a light value (stored, white text passes contrast) and a dark-theme counterpart. A free color picker was not offered: arbitrary colors break contrast.
- **The accent applies everywhere at runtime** (`app/plugins/brand.ts` injects `--primary`/`--ring`; `html:root` outranks `brand.css`). The blush tints derive from it with `color-mix` (12% of the accent on white matches the mockup's `#f6e7ec`), so every accent gets matching tones without a rebuild.
- **Logo and cover** upload immediately (same image validation as service photos); replacing one deletes the previous file. The logo replaces the initials in `StoreMark`.
- **Feedback:** saving shows only in the button ("Salvando…" with a spinner, disabled to prevent double submits), via `SubmitButton`; there are no "saved" messages — only errors are shown.
- WhatsApp is stored as digits and shown as `(11) 91234-5678`; Instagram is stored without `@`. Empty optional fields are stored as NULL.
- The store's public identity (`/api/store`) is fetched once per page load and shared (`useStoreInfo`), refreshed after saving.

### Agenda (phase 2)

- **One day at a time**, in the store's timezone, navigated with previous/next (`/admin?date=YYYY-MM-DD`; no date = today in the store's timezone, not the server's).
- **The timeline is computed** (`buildDayTimeline`, pure and tested): confirmed bookings and time-off blocks as they are, free time left inside working hours ("Livre até…"), and breaks between working ranges ("Intervalo"). Bookings outside working hours still show. Cancelled bookings are hidden.
- **Cancel** marks the booking `cancelled` (with `cancelled_at`) instead of deleting it, after a confirm; the slot becomes free again. Notifying the client comes with phase 5.
- **"Bloquear horário"** reuses the time-off form, opened on the day being viewed and in time-range mode; blocks are listed and removed in Horários.
- **WhatsApp** opens `wa.me` with Brazil's code added to local numbers.

### Clients (phase 2)

- **A client is identified by her phone** (required on every booking, digits only, Brazilian local format). A new phone creates a client; a known phone reuses her. **Her name is the one given in her latest booking**; each booking keeps the name used that day.
- **Own table (`clients`)** instead of deriving clients from bookings, because notes and ratings will attach to the client. Every booking links to a client (`client_id`, `ON DELETE RESTRICT`: a client with history cannot be deleted).
- **Metrics per client:** visits (confirmed bookings already ended), total spent (their snapshot prices), last visit, next confirmed booking, cancellations. Computed in SQL on read, nothing stored.
- **List order (owner's choice): clients with an upcoming booking first, soonest first; then everyone else by most recent activity** (latest booking made, or when the client was created). Search by name or phone on the server; **20 per page with a "Mostrar mais" button** (offset pagination — fine at this scale; infinite scroll was not chosen).
- **"Clientes" is a fifth tab** in the panel's bottom navigation, after Agenda. WhatsApp is a text link, as in the agenda.
- **Later:** owner's notes, ratings (owner → client, client → service), client detail page.

### Panel users (phase 2)

- Listed at the end of the Loja tab ("Quem acessa o painel"), owner first with a "Dona" badge. Every panel user sees the list; **only the owner registers and removes** (403 otherwise).
- **Register = name, email (stored lowercase, unique: 409 when taken) and a password of at least 8 characters**, which the owner passes on; the new user is an `admin` and logs in right away. There is no invitation flow and, for now, no password change or reset.
- **The owner cannot be removed** (400). Removing an admin ends her access at her next request, because the API guard re-checks the user in the database.

### My account (phase 2)

- Every panel user edits **her own name** and **changes her own password** in "Minha conta" (Loja tab): current password required (400 when wrong), new one with at least 8 characters, typed twice.
- **Changing the password signs out every other device:** `users.session_version` is stored in the sealed session (server-only part) and checked by the API guard; a password change bumps it and gives the current device a fresh session. The session cookie carries only id, name, email and role — never the password hash.
- **No "forgot my password" flow (owner's decision):** an admin who forgets asks the owner, who sets a new one with **"Redefinir senha"** next to the admin in "Quem acessa o painel"; the admin's open sessions end. The owner's own password is only changed in "Minha conta".

### Codebase untangling (2026-11-17)

A whole-project pass for duplication, hidden coupling and code outside the conventions, with no behaviour change apart from where the timezone travels (checked with an API status matrix and screenshots of every screen before and after):

- **The store's timezone is public store info** (`/api/store`, `useStoreTimezone()`); the clients and schedule responses no longer carry it, and the fallback lives once in `DEFAULT_TIMEZONE`.
- **One module owns the settings row** (`readSettings` / `writeSettings`); `/api/store` lists its public fields one by one so new columns can't leak.
- **Server utils reach the database through `useDb()`**; tests point it at a temporary database.
- **The panel user has one type** (`User` from `#auth-utils`) and one accessor (`currentPanelUser`); the client asks `usePanelUser().isOwner`.
- **Shared rules:** image types and size limit (`shared/utils/images.ts`), user fields (`nameField`, `emailField`, `loginSchema`), text helpers (`initials`, `plural`), zod → field messages (`fieldMessages`).
- **The time-off form saves itself** (used by Horários and the agenda's "Bloquear horário").
- **API-shaped props are typed from Nitro's generated routes** (`ApiGet`), replacing hand-copied types.
- **UI pieces:** `PanelCard`, `PanelHeader` with a bottom slot, Button `size="inline"` / `variant="quiet"` for text actions — which are now 44px tall (were 36px), per the touch-target rule.
- Removed: the unused `card` component, `GET /api/admin/me` (no caller), unneeded exports, and comments that only restated the code. Deleting an upload now ignores only "file already gone" and logs anything else, without failing a change already saved.

### Availability rules (2026-11-17)

`availableStartMinutes` in `server/utils/availability.ts`, a pure function with tests:

- Start times step by `slot_step_minutes` (30) from the start of each working range; the whole service must end by the range's end, so it never crosses a break.
- The gap between appointments is kept free on **both sides of a booking**; time off needs no gap.
- Minimum notice counts from now, so it can push the first slot into the next day.
- The agenda is open from today through today + `max_days_ahead` (inclusive), "today" in the store's timezone.
- Every comparison is in UTC instants, so bookings crossing midnight and daylight-saving changes are handled.

### No double booking (2026-11-17)

- **Atomic:** the booking is saved in a write transaction (`BEGIN IMMEDIATE`): SQLite takes the write lock before reading, so the slot check and the insert run alone; a second client asking for the same time waits, re-checks, and gets "horário indisponível".
- **Last guard in the database:** a trigger aborts any insert (or un-cancel) of a confirmed booking that overlaps another confirmed one, whatever code path tries it.
- **Idempotent:** the form sends an idempotency key generated when it opens (`bookings.idempotency_key`, unique). A double tap or a retry after a lost response returns the booking already made instead of creating a second one or reporting the slot as taken.

### Client catalog (2026-11-17)

- **`GET /api/catalog`** (public) returns the store profile (name, logo, cover, about, address, WhatsApp, Instagram — listed field by field) and the active services in panel order, with all photos and "what's included" split into lines.
- **Header:** cover, logo, name, and the "Sobre" text as the subtitle (the panel describes it as "the short text at the top of the site"). Address, Instagram and WhatsApp chips appear only when filled; the address opens Google Maps.
- **The client's theme:** a `ThemeSwitch` on the cover, as decided for the Loja tab ("each client picks their own theme").
- **"Saiba mais" is a bottom `Sheet`** sized to its content, up to 90% of the screen. Photos swipe (CSS scroll snap) with dots and thumbnails; a service without photos shows no gallery.
- **"Agendar" goes to `/book/<serviceId>`**, the day and time picker (next step).
- Chips (32px) and the card's "Agendar" (36px) keep the mockup size; an invisible extension makes their touch area 44px.
- `PanelCard` became `SurfaceCard`, since the site uses the same card surface. Lucide no longer ships brand icons, so the Instagram icon is a small local SVG. The check marks use a `--success` colour token (light and dark).

### Theme switch without animation (2026-11-17)

- Switching the theme is instant: `colorMode.disableTransition` turns every CSS transition off for the frame of the switch, so colours no longer fade (buttons use `transition-all`). Applies to both theme controls, in the panel and on the site.
- Buttons no longer shift 1px down when pressed (shadcn's `active:translate-y-px`, removed from the base button): with `transition-all` it read as a sliding animation on the theme switch. (2026-11-17)
- Panel "Sair" is a header action (`size="md"`, primary pill), like "+ Novo". The client cancellation deadline goes up to 7 days (2 to 7 days added). (2026-11-17)

### Typography (2026-11-17)

- Nunito for all text (rounded, friendly; fits the beauty trade), replacing Manrope. A Fraunces + Figtree pairing was tried and rejected. Parisienne was loaded but unused and is gone.
- Small selects (`size="sm"`, 34px) keep their look but get an invisible extension to a 44px touch area, like the chips.

### Day and time picker (2026-11-17)

- **`GET /api/services/:id/availability?from=&days=`** (public; 404 for an inactive or unknown service) returns the service summary, the open agenda (`firstDate` = today, `lastDate` = today + `max_days_ahead`) and, for each day, its free start minutes. One request per page of days: changing day does not hit the server.
- **Six days per page**, as in the mockup, with arrows that stop at today and at the last open day. A day with no free time is dashed and disabled. On load (and on each new page) the first day with free time is selected; changing day clears the chosen time.
- **The choice travels in the URL** (`/book/<id>?date=…&start=…` and step 2 at `/book/<id>/details?date=…&start=…`), so going back keeps it. The slot is checked again on save.
- `todayIn` and `weekdayOf` moved to `shared/utils/time.ts`; the agenda and availability share them.
- **Error page in Portuguese** (`app/error.vue`): a stale link shows "Página não encontrada" and a button back to the services, instead of Nuxt's English default.

### Booking form and no double booking, as built (2026-11-17)

Supersedes the "Atomic" point of "No double booking" above: `BEGIN IMMEDIATE` does not work here. SQLite runs inside the Node process and blocks the thread while it waits for a lock, so a second open transaction froze the first one until both failed with "database is locked" after 5 s (a test with two simultaneous bookings caught it).

- **One booking at a time:** `createBooking` runs in an in-process queue: check the idempotency key, re-check the slot with the same rule as the picker, then write client + booking in one `db.batch`, which begins and commits in a single call without yielding to other requests. A second client asking for the same time waits in the queue, sees the slot taken and gets 409 ("Esse horário acabou de ser reservado"). This holds for one app process, which is how the app is deployed.
- **Database guards stay:** the overlap trigger (hand-written SQL appended to the end of `0000_init`; regenerating `0000_init` must keep it) and the unique idempotency key.
- **Idempotent:** the form creates its key on the first submit and reuses it on retries; a repeated submit returns the same booking.
- **No open transactions anywhere:** saving a day's working hours now uses one `db.batch` too, for the same reason.
- **Abuse:** `POST /api/bookings` allows 10 requests per IP per 10 minutes and `/api/auth/login` 10 per 15 minutes (in memory, per process; the IP comes from `X-Forwarded-For`, set by the proxy). A hidden "website" field must stay empty.
- **Form:** name, mobile (Brazilian, 11 digits with the 9; formatted on leaving the field), optional email, reminders opt-in (on by default, as in the mockup). If the time was taken meanwhile, the page says so and links back to the picker on the same day. Success replaces the page with `/bookings/<token>/confirmed` (the thank-you page, next step), so going back does not show the form again.

### Thank-you page (2026-11-17)

- **`/bookings/<token>/confirmed`**, reached after booking. `GET /api/bookings/:token` (public: the 32-character random token is the secret) returns the client's first name, service, date and times in the store's timezone, and the public store profile (now also the thank-you message and timezone). Unknown or malformed tokens get 404.
- **What it shows:** "Obrigada, <first name>!", the owner's thank-you message signed with the logo and store name (hidden when empty), service / when / where, "Salvar na agenda", "Como chegar" (Google Maps directions; hidden without an address) and "Seguir no Instagram" (hidden without a handle).
- **"Salvar na agenda"** downloads `GET /api/bookings/:token/calendar` (`agendamento.ics`, RFC 5545: UTC times, escaped text, folded lines). Its description carries the "my booking" link.
- **"Ver meu agendamento"** links to `/bookings/<token>` (the page sent in the WhatsApp confirmation), so the client can keep it before notifications exist. Not in the mockup; asked for by the owner.
- **No "the confirmation was sent to your WhatsApp" line yet:** nothing is sent until phase 5, so the page only says the time is reserved. Add the line back with the notifications.

### "My booking" page (2026-11-17)

- **`/bookings/<token>`** is the link the client keeps (the WhatsApp confirmation will carry it; the thank-you page and the calendar event already do). It shows the service, the full date ("Quarta, 18 de novembro · 09:00 às 10:00") and the address.
- **Cancellation follows the Horários rule, decided on the server:** `GET /api/bookings/:token` says whether the store offers it and whether this booking can still be cancelled (confirmed, and now ≤ start − deadline); `POST /api/bookings/:token/cancel` applies the same check (403 otherwise; cancelling twice is fine) and marks the booking `cancelled`, freeing the slot. Rate limited like booking.
- **Four states:** can cancel (note "até 2h antes", WhatsApp and "Cancelar agendamento" with a confirm); owner only (setting off: "Precisa remarcar ou desmarcar? Entre em contato pelo WhatsApp, que resolvemos para você."); the can-cancel note ends "Depois disso, entre em contato pelo WhatsApp."; deadline passed (setting on: "O prazo para cancelar por aqui já passou. Para remarcar ou desmarcar, entre em contato pelo WhatsApp."); cancelled ("Agendamento cancelado" and "Agendar outro horário"). A booking that already started greets with "Esperamos que tenha gostado" and offers a new booking.
- **White label:** the WhatsApp button reads "Falar comigo no WhatsApp" (the owner speaking, as in the thank-you message; asked for by the owner instead of "Falar com <store name>"), and the header shows the store name only. The WhatsApp button opens a message with the service, day and time, and is hidden when the store has no WhatsApp.
- `ConfirmDialog` takes an optional `dismissLabel`: here it is "Manter", so the client never sees "Cancelar" next to "Cancelar agendamento".
- Warning colours (`--warning`, `--warning-foreground`, light and dark) for the cancellation note.

### Brand on every page (2026-11-17)

- **Tab title:** a title template adds the store name to every page ("Escolha o horário · Aline Prata", "Agenda · Aline Prata"); the catalog shows the name alone. The login tab reads "Painel · <name>".
- **Tab icon:** the store's logo, falling back to `/favicon.ico`.
- **Link preview** (WhatsApp, Instagram, etc.): every page answers with `og:title` / `og:site_name` = store name, `og:description` = "Sobre", `og:image` = the cover (or the logo) as an absolute URL built from the proxy's forwarded host and protocol. Link previews can only be checked for real after deploy. `/api/store` now also returns the cover and "Sobre" (both already public in the catalog).
- **Mobile browser bar colour** (`theme-color`) follows the page background of the theme in use, read from the CSS after each switch.

### Client site on wider screens (2026-11-17)

The mockups are portrait phones; the site must also work sideways, on tablets and desktops:

- **Full-bleed bars, centred content:** the cover, the step header and the step footer span the whole width; their content sits in a centred column (catalog up to `max-w-5xl`, booking steps and booking pages up to `max-w-2xl`). No dark bands on the sides.
- **More per row when there is room:** services in 1 / 2 / 3 columns (phone / ≥640px / ≥1024px), free times in 4 / 6 columns, cover 140px tall on phones and 200px from 640px.
- **Short screens** (height ≤ 500px, a phone held sideways; `[@media(max-height:500px)]:`, since brand.css is not processed by Tailwind): the step footer stops being sticky, and the "Saiba mais" sheet scrolls photos and text together, so the button and the text stay reachable.
- Portrait at 390×844 is unchanged.

### Migrations before launch

- **Until the first production deploy there is a single migration, `0000_init`, regenerated from the schema** (delete `server/db/migrations` and run `pnpm exec drizzle-kit generate --name init`). There is no real data to migrate, so correction migrations are noise. This supersedes the earlier `0001_user_roles`, `0002_clients` and `0003_session_version`; the notes above about hand-edited migrations describe that history.
- Local databases are realigned instead of recreated: compare their structure with a fresh database built from `0000_init`, then record that migration as applied.
- **From the first deploy on, every schema change is a new migration** (generated, reviewed, never rewritten).

### Conventions (architecture skill)

- **Confirmations use one async dialog** (`useConfirmDialog` + `ConfirmDialog`, mounted once in `app.vue`, built on the shadcn AlertDialog). The caller passes title, description, labels ("Remover" / "Removendo…") and the action; the action runs from the dialog, the confirm button shows the pending label with a spinner, the dialog cannot be dismissed while it runs, closes only on success and shows the error otherwise. It resolves to true when the action ran. The alert-dialog was added declining the CLI's offer to overwrite our edited Button.

- Project conventions live in the project skill `.claude/skills/architecture/SKILL.md`, loaded before any code change.
- **English everywhere except user-facing text** (pt-BR). This includes routes: panel pages are `/admin/services`, `/admin/hours`, `/admin/store`.
- **No comments in `.vue` files**; `.ts` comments only for the why.
- Clean code rules (naming, small units, early returns, no magic values, no dead or speculative code).
- **Theme defaults to the device setting (`system`)**, falling back to light when the browser does not tell; a choice made with either control is remembered in the browser (`color-mode` in localStorage).
- **Native controls follow the theme** through `color-scheme` (light/dark) in `brand.css`; without it, date/time picker icons stayed dark in dark mode. The page declares `<html lang="pt-BR">`. Native time inputs show 12h or 24h according to the device's language, not the page's.
- **Theme: light, dark and system** with `@nuxtjs/color-mode` (`.dark` class); dark tokens in `brand.css`; two controls: `ThemeToggle` (Claro / Escuro / Sistema) in the panel's Loja tab, and `ThemeSwitch` (a single 44px icon button, light ↔ dark) fixed at the top-right corner of the login page. Both render client-only, because the server cannot know the stored preference.

### Agent skills

- Installed **per project** in `.claude/skills/` (copied, versioned in the repo, pinned by commit in `skills-lock.json`): `nuxt` and `nitro` (onmax/nuxt-skills), `shadcn-vue` (official, unovue/shadcn-vue), `vitest` (antfu/skills). Reviewed before use: documentation only, no scripts.
- Not installed: Tailwind (generic or low-reputation options; shadcn-vue covers usage), Drizzle (the popular ones follow other projects' Postgres conventions), nuxt-auth-utils (none exists). WhatsApp: search again in phase 5.
- **The `nuxt` and `nitro` skills target Nuxt 5 / Nitro v3; this project runs Nuxt 4 (latest stable, 4.6).** Nuxt-5-only advice does not apply until we upgrade: importing server utils from `nuxt/server`, h3 v2 / Web `Request`-`Response` handlers, Vite 8, typed `$fetch` from generated routes. Directory layout, aliases, auto-imports and data fetching are the same.
- Update with `npx skills update -p`; restore with `npx skills install`. Vendored files are excluded from Prettier.

### Brand (first customer)

- **Logo: option C, script "Aline Prata" + "NAILS DESIGNER"** in tracked caps. Pink variants exist because the accent color is configurable.
- Mockups of every screen and the logo: https://claude.ai/artifact/88FBqL1KLNjo9ijxbYFggv

### Store covers (2026-11-17)

- The store has up to 4 cover photos (`settings.cover_paths`, a JSON list; `STORE_MAX_COVERS`). With more than one, the site hero cross-fades between them every 4 s (1 s fade; an instant swap under reduced motion); with one there is no animation. The hero is taller (220px on phones, 320px from `sm`), image centred. The first cover is the link preview image.
- Endpoints: `POST /api/admin/store/logo` (replace), `POST /api/admin/store/covers` (add), `DELETE /api/admin/store/covers/:index` (asks first in the panel).
- Shipped as migration `0002_store_covers` (copies the old single cover into the list) instead of regenerating `0000_init`, because local databases apply it at boot without realignment. Fold it into `0000_init` before the first deploy.
- Service photos on the site catalog card are square (96px).

### Cancel from the client card (2026-11-17)

- A client card with an upcoming booking has "Cancelar" next to "Próximo", which cancels that next booking with the same confirmation as the agenda (`useCancelBooking`). The clients list returns `nextBookingId` for it.

### No client email (2026-11-17)

- The booking form asks only for name and mobile (WhatsApp); the optional email field and `bookings.client_email` are gone (migration `0003_drop_client_email`). Nothing used it, every message goes to WhatsApp, and collecting unused personal data is a risk with no benefit (LGPD data minimisation). This supersedes the email mentions in "Client flow", "Email is optional and secondary" and the booking form notes above, and drops the email notification channel from the plan.

### Reminder one day before (2026-11-17)

- Reminders are 1 day before, day of, 1 h before and 30 min before, all under the single "Quero receber lembretes" opt-in (the client does not pick each one). This extends the list in "WhatsApp Cloud API" above; the sent-at column for the new reminder is added with the reminder task (phase 4 since 2026-11-17).

### Notifications before deploy (2026-11-17)

- Phase order swapped by the owner: notifications (now phase 4) ship before deploy (now phase 5), so the site never goes live promising reminders and WhatsApp confirmations it does not send.

### Image processing on upload (2026-11-17)

- Settles the pending decision in "Services and uploads": every upload (service photos, logo, covers) is re-encoded with `sharp` before it is written (`prepareImage` in `server/utils/uploads.ts`, `encodeWebp` in `server/utils/image-encode.ts`). Re-encoding drops all metadata, including the phone's GPS position; the EXIF orientation is applied first so photos stay upright. Images are fitted within 1600 × 1600 px (never enlarged) and stored as WebP at quality 80, so a 4–8 MB phone photo becomes a few hundred KB. Transparency in PNG logos is kept.
- The accepted inputs are unchanged (JPEG, PNG, WebP by signature, up to 8 MB). A file with a valid signature that sharp cannot decode is rejected with 415. A request's images are all re-encoded before any is written.
- Files uploaded before this change keep their original format and are still served; there were no real customer photos yet.
- `sharp` 0.35 runs on the dev machine (glibc 2.31); its linux-arm64 binary is checked with the Dockerfile.

### Notification module (2026-11-17)

- Every client message goes through `notify()` in `server/utils/notifications.ts`. A message is shaped like a WhatsApp template message: recipient phone, template name and named variables. The text itself lives in the approved Meta template, not in the app.
- For now the only channel is `log` (prints the message to the server log). Picking a channel and handling send errors come with the WhatsApp channel; callers already call `notify()` without awaiting it, so a failed message never undoes or delays a booking.
- The booking confirmation (`booking_confirmation`) is sent for every new booking, whatever the reminders opt-in, and not again when the same form is resubmitted. Variables: client first name, store name, service, when ("Quarta, 18 de novembro · 09:00 às 10:00") and the "my booking" link.
- Links in messages use `NUXT_SITE_URL` (default `http://localhost:3000`): reminders are sent by a scheduled task with no request to read the host from.

### Owner cancellation message (2026-11-17)

- When the owner cancels a booking (agenda or clients list), the confirm dialog has an "Avisar a cliente no WhatsApp" switch, on by default. If on, the client gets the `booking_cancelled` message (same variables as the confirmation; the link opens the "my booking" page, which shows the cancellation and offers a new booking). If off, nothing is sent. This settles "Notifying the client comes with phase 5" in the agenda notes.
- `useConfirmDialog` takes an optional `toggle` (`label`, `isOn`) and passes its state to the action.
- A client who cancels by herself gets no message: she did it.

### Reminder task (2026-11-17)

- The Nitro scheduled task `reminders:send` runs every minute (`sendDueReminders` in `server/utils/reminders.ts`), so a reminder goes out at most 1 minute late (5 minutes was too coarse for the owner; the query is cheap). Only confirmed bookings with the reminders opt-in get them.
- When each is due: **1 day before** = 24 h before the start; **day of** = 08:00 store time on the booking day; **1 h** and **30 min** before the start. A reminder due after the start is never sent (a 07:00 booking has no "day of").
- **No bursts:** if several reminders are due at once (for example, the app was down), only the latest goes out and the earlier ones are marked sent with it. **A reminder already due when the booking was made is skipped**: the confirmation covers it (booked at 09:00 for 14:00 the same day → only 1 h and 30 min).
- The sent-at column is written before the message goes out: if the process dies in between, a reminder is lost rather than sent twice.
- **One WhatsApp template for all four** (`booking_reminder`, same variables as the confirmation, the date and time spelled out), so Meta approves one template instead of four.
- New column `reminder_day_before_sent_at` (migration `0004_reminder_day_before`).

### Deploy before WhatsApp (2026-11-17)

- Reverses "Notifications before deploy": the owner launches first and sets up Meta (business portfolio, number, template approval) calmly afterwards, since it takes days. Phase 5 is deploy, phase 6 is WhatsApp.
- The reason for the earlier order still holds, so until WhatsApp is on the booking form must not promise messages: the reminders opt-in and the WhatsApp line are hidden (planned in phase 5). The log channel keeps running in production meanwhile.
- The switch is `NUXT_PUBLIC_IS_WHATSAPP_ENABLED` (runtime config, off by default), not a code change: being white label, another store may never set up WhatsApp. While off, the booking form hides the reminders opt-in and "A confirmação e os lembretes chegam no seu WhatsApp.", the footer reads "Imprevisto? Depois de confirmar, você vê como desmarcar." (the thank-you page links to "my booking"), the owner's cancel dialog has no "Avisar a cliente" switch, and the server saves `reminders_opt_in` as false whatever the request says, so turning WhatsApp on never sends reminders nobody was promised. Bookings made while off get no reminders.

### Migrations folded for the first deploy (2026-11-17)

- `0001_booking_overlap_guard` to `0004_reminder_day_before` are folded into a regenerated `0000_init`; the overlap triggers are appended by hand at its end. Local databases were realigned, not recreated: their structure (columns, foreign keys, indexes, triggers, CHECK constraints) matches a fresh database built from `0000_init` except for column order, so `__drizzle_migrations` now holds only the new `0000_init` row.
- This is the last regeneration: from the first deploy on, every schema change is a new migration.

### Docker image (2026-11-17)

- Two stages on `node:24-slim` (Debian, glibc: the prebuilt `sharp` and libsql binaries need it, so no Alpine). The build stage runs `pnpm fetch` on the lockfile alone, so dependencies are a cached layer, then installs offline and runs `nuxt build`. The final image carries only `.output` (Nitro traces the server's own `node_modules` into it) and `server/db/migrations`, about 270 MB, and runs as the `node` user.
- Native packages are traced for the platform that builds, so the production image is built natively on GitHub's arm64 runner, never cross-built from x86.
- **libsql's native package is copied by hand** into `.output/server/node_modules/@libsql/`: libsql loads it with ``require(`@libsql/${target}`)``, which Nitro's trace cannot follow. On x86 the trace happened to include it; the first arm64 deploy crashed with `Cannot find module '@libsql/linux-arm64-gnu'`. The copy takes whichever `@libsql/linux-*` pnpm installed for the build platform. Checked by booting the CI arm64 image with the package added, under emulation (a full emulated arm64 build is not possible: esbuild crashes under QEMU).
- `/data` is the volume: `NUXT_DB_URL=file:/data/nails.db` and `NUXT_UPLOADS_DIR=/data/uploads` are set in the image. The rest (`NUXT_APP_SECRET`, `NUXT_SITE_URL`, store name, first admin) comes from the server's `.env`.
- Checked locally (x86): boot runs the migrations and creates the first admin, pages and API answer, a logo upload is re-encoded to WebP by `sharp`, and the reminder task is scheduled in the build. The session cookie is `Secure` in production, so logging in over plain HTTP (e.g. `localhost` against the image) does not keep the session; behind Cloudflare it is HTTPS.

### Compose and deploy script (2026-11-17)

- `deploy/compose.yaml` and `deploy/server-deploy.sh` are copied by hand to `/srv/nails` on the server, next to `.env` (they change rarely; the image changes on every push).
- **Versions are commits.** CI tags each image with the full commit SHA. `server-deploy.sh <sha>` pulls `ghcr.io/joaoaugustojr/nails-designer:<sha>`, tags it `nails:current` (the compose file runs that tag, with `pull_policy: never`, so `docker compose logs/ps/restart` work without arguments) and runs `docker compose up -d --wait`. It appends the time and SHA to `deploys.log`; **rollback** is the same call with an older SHA from that log.
- The deploy key's forced command in `authorized_keys` runs only this script, which accepts nothing but a 40-character hex SHA (sent by CI as the SSH command).
- **Healthcheck** (`node -e fetch(…/api/store)`; the image has no curl): `--wait` returns only when the new container is healthy, so a version that fails to boot (a bad migration, a missing env var) turns the deploy red in GitHub. While the single container is replaced, Caddy holds requests for up to 10 s (`lb_try_duration`) instead of answering 502.
- No published port: the `nails` network is named, and Caddy joins it and proxies to `nails-web:3000` (a network alias, so it never clashes with other projects' `web` services).
- Logs are capped at 3 × 10 MB. Images of this repository older than 7 days are pruned after each deploy (matched by the `org.opencontainers.image.source` label set in the Dockerfile, so other projects' images on the server are never touched).

### Own domain (2026-11-17)

- The site lives at **alinepratanails.site**, the store's own domain, instead of a temporary subdomain (owner's change of mind). The domain is added to Cloudflare as its own zone (free plan, nameservers changed at the registrar), both records proxied: `alinepratanails.site` points to the server and `www` redirects to it. The universal certificate covers both.
- `NUXT_SITE_URL=https://alinepratanails.site` on the server.

### CI build and deploy (2026-11-17)

- `.github/workflows/pipeline.yml`: pull requests run the checks only. A push to `main` runs the checks, then **build** on `ubuntu-24.04-arm` (`docker build` + `docker push` of `ghcr.io/joaoaugustojr/nails-designer:<sha>`, logged in with the workflow's `GITHUB_TOKEN`, `packages: write` on that job only), then **deploy** (`ssh deploy@$DEPLOY_HOST <sha>`, which the forced command turns into `server-deploy.sh <sha>`).
- Plain `docker build`, no buildx layer cache: GitHub runners are free for a public repository and a full build takes a few minutes.
- Pushes to `main` queue instead of cancelling, so deploys never overlap.
- Repository secrets: `DEPLOY_SSH_KEY` (private half of the dedicated key), `DEPLOY_HOST` (server IP) and `DEPLOY_KNOWN_HOSTS` (the server's host keys, so the runner refuses an impostor instead of trusting on first use).
- The GHCR package must be **public** (the repository is public; the server pulls without logging in).

### Exact map location (2026-11-17)

- Searching Google Maps for the address text can land on the wrong place (the same street exists in other cities; new addresses are not always known). Loja has an optional **"Localização no mapa"** field: the owner pastes the coordinates Google Maps shows when she long-presses the studio (`-18.147734, -47.912953`). They are stored as `settings.map_location` (`"lat,lng"`, no spaces; migration `0001_store_map_location`, the first after launch).
- When set, the address chip on the site and "Como chegar" on the thank-you page open that exact point (`mapUrl` / `directionsUrl` in `shared/utils/maps.ts`); otherwise they search the address text as before. The address text is still what clients read; the coordinates never appear on the page.

### DNS only, no Cloudflare proxy (2026-11-17)

- Measured from Brazil: the app answers in ~10 ms inside the server, ~0.21 s per request going straight to the server (stable; it is the Brazil–Germany round trip), but 0.3–2.8 s through Cloudflare's free proxy, with jumps of ~1 s and ~3 s that match lost packets on new connections between Cloudflare and the server. The other site on the same server shows the same pattern.
- So both `alinepratanails.site` records are **DNS only** (grey cloud). Caddy serves its own Let's Encrypt certificate and renews it; the rate limit still sees the client's IP (Caddy only trusts `CF-Connecting-IP` from Cloudflare's ranges). Lost: Cloudflare's edge cache (assets are `immutable`, so only a first visit pays) and its DDoS shield; the server IP was already public through another DNS-only host.
- **HTTP/3 is off in Caddy** (`protocols h1 h2`, in the Caddyfile kept with the server's other projects): Caddy advertised `h3` while only TCP 443 is published, so browsers going direct failed with `ERR_QUIC_PROTOCOL_ERROR`. Proxied hosts are unaffected (Cloudflare talks HTTP/3 to browsers).

### JPEG link-preview image (2026-11-17)

- WhatsApp showed the link preview without a picture: `og:image` pointed at the WebP cover, and link-preview crawlers skip WebP. `og:image` now points at `/preview/<upload name>.jpg`, which converts that upload to a JPEG of at most 1200 px with `sharp` on each request (crawlers ask rarely; `immutable` cache, since upload names are never reused). The upload name is checked with the same pattern as `/uploads`, so the route cannot read any other file.

### Faster uploads, upload indicator, 10 covers (2026-11-17)

- **Photos are shrunk in the browser before upload** (`shrinkImage` in `app/utils/upload.ts`): fitted within 1600 px (the server's own limit) and sent as JPEG at 0.85, or PNG for PNGs so a logo keeps its transparency. A 4–8 MB phone photo goes up as a few hundred KB, which matters with the server in Germany. Files already within 1600 px and under 1 MB go as they are; on any failure the original goes. The server still validates and re-encodes everything (metadata stripping does not rely on the browser).
- **Logo and cover uploads show progress:** a spinner over the logo or on the "Adicionar capa" tile with "Enviando…" (`role="status"`), and both pickers are disabled until the upload ends. Service photos already showed "Salvando…" on the save button.
- **Up to 10 cover photos** instead of 4 (owner's request; `STORE_MAX_COVERS`).

### Thank-you message without a signature (2026-11-17)

- The owner's message on the thank-you page stands alone: the small logo and the store name under it were removed at the owner's request.

### Agenda day picker (2026-11-17)

- Tapping the day title in the Agenda opens a calendar (shadcn-vue `Calendar` in a `Popover`, pt-BR, 40px day cells) and picking a day goes straight to it; the arrows stay.
- Only days clients can book are offered: weekdays with no working hours and days after the last bookable date (`today + maxDaysAhead`) are disabled, and "Próximo dia" stops at that last date. Past days stay selectable to look at history. `GET /api/admin/agenda` now also returns `lastOpenDate` and `openWeekdays`.
- Adding `calendar` brought `popover`, `native-select` (used by the calendar's month/year layouts) and the `@internationalized/date` dependency.

### Calendar and directions on "my booking" (2026-11-17)

- "Salvar na agenda" and "Como chegar" also appear on `/bookings/<token>` under the booking card, while the booking has not started (hidden once cancelled or under way). Both pages use the same `SiteBookingLinks` component.
- A full-width **"Copiar link do agendamento"** button under them copies the absolute `/bookings/<token>` link (VueUse `useClipboard`, with the legacy fallback), and reads "Link copiado" for 2 s. Until WhatsApp sends the link, this is how a client keeps it.

### Calendar on the client's day picker (2026-11-18)

- The booking day strip gets a calendar button next to the arrows, using the same `Calendar` as the agenda. Picking a day moves the strip to start on that day and selects it; the arrows keep working as before.
- `GET /api/services/:id/availability` computes free slots for the whole bookable range and returns `openDates` (days with at least one free slot for that service). The calendar disables every other day — closed, past, time off or fully booked — not just closed weekdays.

### "Saiba mais" in the booking flow (2026-11-18)

- Both booking steps show the chosen service with `SiteChosenService` (step 2 swaps the duration/price line for the day, time and price). It has a "Saiba mais" link that opens the same `SiteServiceDetails` sheet as the home page, without the "Agendar este serviço" button, since the client is already booking it.
- The same link (`SiteServiceDetailsLink`) appears on the thank-you and "my booking" pages; `GET /api/bookings/:token` now returns `serviceId`. The link hides when the service was deleted or deactivated (it is no longer in the catalog).

### Bookings show the price they were made at (2026-11-18)

- A booking keeps the service name, duration and price it was made with (`serviceName`, `serviceDurationMinutes`, `servicePriceCents`); later changes to the service never alter it.
- The "Saiba mais" sheet on the thank-you and "my booking" pages shows those booked values; only the description, photos and "O que inclui" come from the current service.
- The admin agenda shows the booked price next to the service name; the client's total spent already sums the booked prices.

### Owner books for a client (2026-11-18)

- "+ Agendar" on the agenda opens `/admin/bookings/new` (starts on the agenda's day). The owner picks a client (typing the name suggests saved clients; choosing one fills the phone) or types a new one, the service, any day and time, and the price (starts at the service price, editable for discounts). Reminders are off unless she turns them on.
- **Any day and time:** closed days, outside working hours, over her own time off, without minimum notice or the open-agenda limit.
- **Another booking always blocks:** `POST /api/admin/bookings` refuses an overlap with 409 and the conflicting booking (client, time); the page says to cancel it first to fit someone in. The overlap trigger stays as it is for every path.
- The client gets the same confirmation as a site booking. The site path and the panel path share `saveBooking` (snapshot, client upsert, notification).
- The agenda's calendar also enables days that have bookings (`bookedDates`), so bookings on closed days or past the open agenda stay reachable; "Bloquear horário" became "Bloquear" so both header buttons fit at 390px.

### Waitlist (2026-11-18)

- **Client side:** under the free times, "Nenhum horário bom? Deixe seu WhatsApp e te chamamos quando abrir uma vaga" opens a sheet: up to 5 days on the calendar (open weekdays within the open agenda; full days are allowed, that is the point), periods Manhã / Tarde / Noite (at least one), an optional note, name and WhatsApp. A line under the button says the data is used only to call about the slot (LGPD: purpose stated where the data is given). `POST /api/waitlist`: 5 requests per IP per 10 minutes, same honeypot as booking.
- **No automatic match:** the owner calls the client herself; the copy says "te chamamos", not "te avisamos".
- **Owner:** a `waitlist_request` WhatsApp notification to the store's number on each request, and a "Lista de espera" section at the top of Clientes (hidden while searching) with WhatsApp (prefilled message), Agendar and Resolvido.
- **Agendar** opens the panel booking form filled from the request (client, service, first asked day). The form's URL is built and read only by `app/utils/new-booking.ts`; its `from` is the back link. Resolvido deletes the request after a confirm.
- **A request ends by itself** once every asked day has passed or once the same phone has a confirmed booking for that service made after the request, whoever booked it (the owner from the list, or the client on the site). Both are cleaned when the list is read, so booking code knows nothing about the waitlist. Personal data is kept only while useful (LGPD). Service name is a snapshot, like bookings.
- **Days a client may ask for:** open weekdays within the open agenda, checked on both sides with the same helpers (`bookableRange`, `isOpenWeekday`).
- **On/off:** `settings.isWaitlistEnabled` (on by default), a rule in Horários > Regras that saves on change; the site reads it from `/api/store`. Off hides the link and the server refuses new requests (403).
- Calendar day cells are `type="button"`: inside a form, a plain `<button>` submitted it on every tap.

### Drag-and-drop ordering (2026-11-18)

- **Library:** `vue-draggable-plus` (SortableJS). shadcn-vue has no sortable component; SortableJS handles touch on phones. Shared options in `app/utils/sortable.ts`.
- **Services list:** dragged by a grip handle on each card (the card itself holds a link and a switch); the new order saves on drop (`PUT /api/admin/services/order`).
- **Cover photos and service photos:** the whole tile drags after a long press on touch (`delay` with `delayOnTouchOnly`), so a swipe over the grid still scrolls the page. Covers save on drop (`PUT /api/admin/store/covers` with the full list, refused if it is not the same set). Service photos save with the form's Salvar: new uploads return their ids and the full order goes to `PUT /api/admin/services/:id/photos/order`, so a new photo can become the cover before saving.
- No keyboard reordering for now (SortableJS has none).

### "Salvar na agenda" by device (2026-11-18)

- A downloaded `.ics` did not reach the calendar on phones: iOS saved it to Files, and Android has no default app for it. The button still points to `GET /api/bookings/:token/calendar`, which now decides by user agent: iPhone, iPad and Mac get the `.ics` inline (iOS shows its native "Add to Calendar"); everything else is redirected to a prefilled Google Calendar link. It opens in a new tab so the thank-you page stays.

### Removing a client (2026-11-18)

- **The owner removes a client from her card in Clientes** ("Remover", after a confirm; owner-only on the server, hidden for admins). This supersedes "a client with history cannot be deleted" from phase 2.
- **Anonymize, not delete history:** the client row is deleted (her name and phone are gone, LGPD) and her bookings stay with `client_id` null (`ON DELETE SET NULL`), name "Cliente removida" and an empty phone, so the agenda and the store's totals still add up. The agenda hides WhatsApp for those bookings.
- **Refused while she has an upcoming confirmed booking** (409; the button is hidden then): cancel it first.
- **She can book again:** her phone is free, so a new booking creates a new client with no past history.
- **Migration note:** drizzle-kit rebuilds `bookings` to change the foreign key (SQLite cannot alter one) and drops its overlap triggers with the old table; `0003_client_removal` recreates them by hand. Any later rebuild of `bookings` must do the same.

### Panel tabs wait for their data (2026-11-18)

- Switching tabs showed each page before its data arrived (switches off, empty lists), then filled it in; a reload did not, because the server renders with the data. The panel composables (`useAgenda`, `useClients`, `useWaitlist`, `useSchedule`, `useStoreSettings`, `usePanelUsers`) now start their fetches, call every other composable, and `await` the fetches last; pages `await` them. New data-loading composables follow the same shape.

### Nightly backup (2026-11-18)

- **`deploy/backup.sh`, run by the server's cron**, needs only Docker and curl on the host. The database snapshot is taken in the running app container with Node's built-in `node:sqlite` (`VACUUM INTO`, consistent while the app writes; the image has no `sqlite3` binary), which replaces the planned `sqlite3 .backup`. A throwaway `rclone/rclone` container mounts the data volume read-only and uploads.
- **Layout in the R2 bucket:** `nails/db/nails-YYYY-MM-DD.db`, one per day, old ones deleted by an R2 lifecycle rule on `nails/db/` (30 days); `nails/uploads/` gets `rclone copy`, which never deletes, so a photo removed by mistake can still be restored.
- **Settings in `/srv/nails/backup.env`** (template: `deploy/backup.env.example`), apart from the app's `.env` so the app never holds the R2 keys. The R2 token is limited to the bucket.
- **healthchecks.io** gets `/start` and then the script's exit code, so a failed or missed night sends an email.

### Site icon from the logo (2026-11-18)

- WhatsApp showed the Nuxt logo next to the link: it skips a WebP icon and falls back to `/favicon.ico`, which was still the framework's default file. That file is gone; **`/favicon.ico` is now a route that serves the store's logo as a 180 px square PNG** (404 without a logo, never a framework default). This supersedes "Tab icon: the store's logo, falling back to `/favicon.ico`".
- Pages link it as `icon` and `apple-touch-icon` with `?v=<logo file name>`, so a new logo is a new URL and no browser keeps the old one.

### DNS only, launch settings (2026-11-18)

- **alinepratanails.site is DNS only** (grey cloud), which supersedes "both records proxied" in "Own domain": through the Cloudflare proxy, requests to the server lost packets and took 0.3–2.8 s; direct they take about 0.2 s. `www` is a CNAME to the apex, Caddy redirects it to `https://alinepratanails.site` and issues the HTTPS certificates itself (the Cloudflare universal certificate is not in the path).
- **The `.env` on the server keeps no admin password:** `NUXT_ADMIN_PASSWORD` only seeds the first user and was removed after the first login; the password lives hashed in the database.

### Panel installable as an app (2026-11-18)

- **The panel can be installed on the phone's home screen** ("Adicionar à tela inicial" / "Instalar app") and opens on the agenda in its own window, without the browser bar. `/manifest.webmanifest` is built from the store settings (name, logo; white label), with `start_url: /admin`, `scope: /` and `display: standalone`.
- **Linked from `/admin/**` pages only:** the owner installs the panel; the client site stays a plain site, with no install prompt for clients.
- **Icons are the logo:** `/icon/192.png` and `/icon/512.png` (the sizes Android asks for) and `/favicon.ico` (180 px, also `apple-touch-icon`) come from one helper, `sendStoreIcon`; the home-screen name on iOS is the store name (`apple-mobile-web-app-title`).
- No service worker: installing no longer needs one, and the panel is useless offline anyway.

### Panel notifications on the phone (2026-11-18)

- **Web Push to the installed panel**, free and independent of Meta, so it ships before WhatsApp. Each panel user turns it on per device in Loja → Minha conta ("Notificações neste celular"); every enabled device gets every notification. Both phones in use are Android; on iPhone it would need iOS 16.4+ and the app installed on the home screen.
- **What is sent:** a booking made by a client (not the panel's own), a cancellation by the client, a new waitlist request, and **"Cliente chega em 30 minutos"** for every confirmed booking, panel ones included, whatever the client's reminders opt-in. Tapping opens the agenda (the waitlist one opens Clientes).
- The 30-minute reminder runs in the existing minute task (`reminders:send`), marked in `bookings.owner_reminder_sent_at` before sending (a crash loses one instead of sending it twice), and is skipped for bookings made less than 30 minutes ahead.
- `push_subscriptions` (endpoint unique, cascades with its user). A subscription the push service reports gone (404/410) is deleted. Sending never blocks or fails the booking (callers do not await it).
- **Keys:** `NUXT_PUBLIC_VAPID_PUBLIC_KEY` and `NUXT_VAPID_PRIVATE_KEY` (`pnpm exec web-push generate-vapid-keys`); the VAPID subject is `NUXT_SITE_URL`, which must be https. Without the keys the switch is hidden and nothing is sent (white label: another store may skip it).
- `web-push` pinned to 3.6.7: 4.0.0 was 12 days old, ESM-only, and has no matching types yet.

### WhatsApp Cloud API channel (2026-11-19)

- **`notify` sends through the WhatsApp Cloud API** (Graph API `v26.0`, `POST /<phone number id>/messages`) only when `NUXT_PUBLIC_IS_WHATSAPP_ENABLED` is on **and** `NUXT_WHATSAPP_ACCESS_TOKEN` and `NUXT_WHATSAPP_PHONE_NUMBER_ID` are set; otherwise it only logs, as before. Credentials alone never start sending: the flag is what makes the site promise messages.
- **It never throws:** a refused message (non-2xx) or a network error is logged and lost. No retries, queue or delivery webhooks for now.
- **Templates use named parameters** (Meta allows lowercase and underscores only), so the variables in `bookingMessage` are the template's parameter names. Language `pt_BR`, category Utility. Numbers get the `55` country code through `internationalPhone` (shared with `whatsappUrl`).
- **No WhatsApp to the owner for waitlist requests:** with coexistence the store's number is the sender, so it cannot message itself, and the panel push already covers new requests. `waitlistMessage` and the `waitlist_request` template are gone.
- **Template texts to create in WhatsApp Manager** (Utility, Portuguese (BR), "Name" variable type):

  `booking_confirmation`

  ```
  Olá, {{client_first_name}}! Seu horário na {{store_name}} está confirmado.

  Serviço: {{service_name}}
  Quando: {{when}}

  Para ver ou cancelar seu agendamento: {{link}}

  Este número só envia avisos automáticos.
  ```

  `booking_cancelled`

  ```
  Olá, {{client_first_name}}. Seu horário na {{store_name}} foi cancelado.

  Serviço: {{service_name}}
  Quando: {{when}}

  Para agendar um novo horário: {{link}}

  Este número só envia avisos automáticos.
  ```

  `booking_reminder`

  ```
  Olá, {{client_first_name}}! Lembrete do seu horário na {{store_name}}.

  Serviço: {{service_name}}
  Quando: {{when}}

  Detalhes do agendamento: {{link}}

  Este número só envia avisos automáticos.
  ```

  Meta refuses a body that starts or ends with a variable, hence the closing line. Sample values: `Ana`, `Aline Prata Nails`, `Esmaltação em gel`, `Quarta, 18 de novembro · 09:00 às 10:00`, `https://alinepratanails.site/bookings/exemplo`.

### WhatsApp on/off by the owner (2026-11-19)

- **The owner turns WhatsApp messages on or off in Loja → Mensagens** ("Enviar mensagens no WhatsApp", `settings.is_whatsapp_enabled`, off by default; saves on change, owner-only on the server, `PUT /api/admin/store/whatsapp`). The switch appears only once `NUXT_WHATSAPP_ACCESS_TOKEN` and `NUXT_WHATSAPP_PHONE_NUMBER_ID` are on the server (white label: another store may have no WhatsApp).
- **`NUXT_PUBLIC_IS_WHATSAPP_ENABLED` is gone.** This supersedes "the flag is what makes the site promise messages" above: messages go out, and the site promises them (reminders opt-in, confirmation line, "Avisar a cliente"), only while the switch is on **and** the credentials are set. One server helper, `isWhatsappActive(settings)`, decides it; the site and panel read it as `isWhatsappActive` from `/api/store` (`useWhatsappActive()`).
- Turn it on only after the templates are approved, or the first messages are refused (and lost).

### WhatsApp number: a new one, only for automatic messages (2026-11-19)

- **Coexistence is out:** Meta lets only Solution Partners and Tech Providers onboard a WhatsApp Business app number to the Cloud API with coexistence; a store's own app cannot. A partner costs a monthly fee, and becoming a Tech Provider (business verification, app review, Embedded Signup) is too much for one store.
- **Unofficial WhatsApp Web robots are out** (Evolution API, Baileys, Z-API, or our own): against WhatsApp's terms, and a ban would take the number the owner serves clients with.
- **Moving the owner's number to the API is out:** it would leave the WhatsApp Business app, and she serves clients there.
- **Chosen: a new number (a cheap prepaid SIM, needed once for verification) on the Cloud API, only for automatic messages**, under the store's name; the owner keeps her number in the app. This supersedes "the owner's WhatsApp Business number through coexistence, or a new one" in the plan, and the template closing line now says the number only sends automatic messages.
- **A client who replies is sent to the owner:** a webhook answers any incoming message (free text is allowed within 24 h of the client's message) with a short note and a link to the store's WhatsApp (`settings.whatsapp`). Not built yet.
- Not doing it now: the Meta portfolio and app exist; the number, templates and webhook wait.

### Composables grouped by domain (2026-11-26)

- `app/composables/` has one folder per domain (`bookings/`, `clients/`, `store/`, `users/`, `waitlist/`); cross-cutting composables (`useConfirmDialog`, `usePushNotifications`) stay at the root.
- Nuxt auto-imports only the top level by default, so `nuxt.config.ts` sets `imports: { dirs: ["composables/**"] }`. Callers keep using them without imports.

### Editing a booking in the panel (2026-12-10)

- **"Editar" on each agenda booking** opens `/admin/bookings/[id]`: the new-booking form (`PanelBookingForm`), filled from `GET /api/admin/bookings/[id]` and saved with `PUT`. Covers a wrong service picked by the client or the owner, a new time, price or client.
- Same rules as a panel booking: any day and time, only another confirmed booking conflicts (the booking's own old slot does not). Changing the service resets the price to the service's; the saved price stays until then.
- A new time clears the reminders already sent, so the client is reminded of the new time. **The client gets no message about the change**: there is no approved WhatsApp template for it; the owner tells her on WhatsApp. Add a `booking_changed` template if it is needed.

### No limit on cover photos (2026-12-10)

- **The owner adds as many cover photos as she wants** (owner's request); `STORE_MAX_COVERS` is gone, supersedes "up to 10 cover photos".
- So the site does not download every cover up front, the hero sets `src` only on the previous, current and next cover; the others load as the cross-fade reaches them.

### Revenue page (2026-12-11)

- **"Faturamento" tab, owner only** (`/admin/revenue`, `GET /api/admin/revenue`, `requireOwner`): admins do not see the store's revenue.
- **Revenue = the saved price of confirmed bookings.** The owner records what the client actually paid by editing the booking's price ("Editar"), and a client who did not come is cancelled, so she adds nothing. No separate "paid" field.
- **Earned** counts bookings that have already started; **expected** counts those still ahead in the period. The total is compared with the whole previous period.
- **Periods: day, week (Monday to Sunday), month, year**, with previous/next arrows instead of a free date range. The chart shows days (week, month) or months (year); none for a single day.
- **The chart is plain HTML bars**, not a chart library: one bar chart does not justify a dependency.

### Revenue page: date picker and navigation (2026-12-11)

- **The picker matches the period** (`PanelPeriodPicker`): a day on the day calendar (`PanelDayPicker`), a whole week on a range calendar starting on Monday (shadcn `range-calendar`), a month on a 12-month grid, a year on a grid of 12 years. `PanelDayPicker` takes an optional `maxDate` and `isDateDisabled`; the agenda passes its last open day and its closed days.
- **Period math lives in `shared/utils/revenue.ts`** (`revenueRange`), used by the page and the server. The arrows step from the period in the URL, not from the last response, so quick clicks or a period switch while loading no longer land on the wrong dates.
