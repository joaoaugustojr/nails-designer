import { afterEach, describe, expect, it, vi } from "vitest";

import { type Notification, notify } from "./notifications";

const runtimeConfig = {
  whatsapp: { accessToken: "token", phoneNumberId: "123" },
};
const settings = { isWhatsappEnabled: true };
vi.stubGlobal("useRuntimeConfig", () => runtimeConfig);
vi.stubGlobal("readSettings", async () => settings);
vi.spyOn(console, "info").mockImplementation(() => {});
vi.spyOn(console, "error").mockImplementation(() => {});

const message: Notification = {
  to: "11912345678",
  template: "booking_reminder",
  variables: { client_first_name: "Ana", when: "Quarta · 09:00" },
};

afterEach(() => {
  vi.unstubAllGlobals();
  vi.stubGlobal("useRuntimeConfig", () => runtimeConfig);
  vi.stubGlobal("readSettings", async () => settings);
  settings.isWhatsappEnabled = true;
});

describe("notify", () => {
  it("sends the template with named parameters to the number with country code", async () => {
    const fetch = vi.fn(async () => new Response("{}"));
    vi.stubGlobal("fetch", fetch);
    await notify(message);
    expect(fetch).toHaveBeenCalledWith(
      "https://graph.facebook.com/v26.0/123/messages",
      expect.objectContaining({
        headers: expect.objectContaining({ Authorization: "Bearer token" }),
      }),
    );
    const [, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(JSON.parse(init.body as string)).toEqual({
      messaging_product: "whatsapp",
      to: "5511912345678",
      type: "template",
      template: {
        name: "booking_reminder",
        language: { code: "pt_BR" },
        components: [
          {
            type: "body",
            parameters: [
              { type: "text", parameter_name: "client_first_name", text: "Ana" },
              { type: "text", parameter_name: "when", text: "Quarta · 09:00" },
            ],
          },
        ],
      },
    });
  });

  it("never throws when Meta refuses or the network fails", async () => {
    vi.stubGlobal("fetch", async () => new Response("bad", { status: 500 }));
    await expect(notify(message)).resolves.toBeUndefined();
    vi.stubGlobal("fetch", async () => {
      throw new Error("offline");
    });
    await expect(notify(message)).resolves.toBeUndefined();
  });

  it("only logs while the owner has WhatsApp off", async () => {
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    settings.isWhatsappEnabled = false;
    await notify(message);
    expect(fetch).not.toHaveBeenCalled();
  });
});
