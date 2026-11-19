import { formatBookingTime } from "../../shared/utils/dates";
import { internationalPhone } from "../../shared/utils/phone";
import { firstName } from "../../shared/utils/text";
import { utcToZoned } from "../../shared/utils/time";

const GRAPH_API_URL = "https://graph.facebook.com/v26.0";
const TEMPLATE_LANGUAGE = "pt_BR";

// Shaped like a WhatsApp template message: the text lives in the approved template,
// the app only fills its variables. Variable names are the template's named parameters,
// which Meta allows only in lowercase and underscores.
export type Notification = {
  to: string;
  template: "booking_confirmation" | "booking_cancelled" | "booking_reminder";
  variables: Record<string, string>;
};

type BookingDetails = {
  clientName: string;
  clientPhone: string;
  serviceName: string;
  startsAt: Date;
  endsAt: Date;
  token: string;
};

// Every template carries the "my booking" link: after a cancellation that page offers a new booking.
export function bookingMessage(
  template: Notification["template"],
  booking: BookingDetails,
  store: { storeName: string; timezone: string },
): Notification {
  const start = utcToZoned(booking.startsAt.getTime(), store.timezone);
  const end = utcToZoned(booking.endsAt.getTime(), store.timezone);
  return {
    to: booking.clientPhone,
    template,
    variables: {
      client_first_name: firstName(booking.clientName),
      store_name: store.storeName,
      service_name: booking.serviceName,
      when: formatBookingTime(start.date, start.minutes, end.minutes),
      link: `${useRuntimeConfig().siteUrl}/bookings/${booking.token}`,
    },
  };
}

export function isWhatsappConfigured() {
  const { whatsapp } = useRuntimeConfig();
  return Boolean(whatsapp.accessToken && whatsapp.phoneNumberId);
}

// The owner's switch counts only once the Meta credentials are on the server.
export function isWhatsappActive(settings: { isWhatsappEnabled: boolean }) {
  return settings.isWhatsappEnabled && isWhatsappConfigured();
}

// Every message goes through here. Callers do not await it, and it never throws: a failed
// message must never undo or delay the booking that triggered it.
// ponytail: a failed message is logged and lost; add retries or delivery webhooks if that bites.
export async function notify(notification: Notification) {
  try {
    if (!isWhatsappActive(await readSettings())) {
      console.info(
        `Notification ${notification.template} to ${notification.to}`,
        notification.variables,
      );
      return;
    }
    const { whatsapp } = useRuntimeConfig();
    const response = await fetch(`${GRAPH_API_URL}/${whatsapp.phoneNumberId}/messages`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${whatsapp.accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(whatsappTemplateBody(notification)),
    });
    if (!response.ok) throw new Error(`${response.status} ${await response.text()}`);
  } catch (error) {
    console.error(`WhatsApp ${notification.template} to ${notification.to} failed`, error);
  }
}

function whatsappTemplateBody({ to, template, variables }: Notification) {
  return {
    messaging_product: "whatsapp",
    to: internationalPhone(to),
    type: "template",
    template: {
      name: template,
      language: { code: TEMPLATE_LANGUAGE },
      components: [
        {
          type: "body",
          parameters: Object.entries(variables).map(([name, text]) => ({
            type: "text",
            parameter_name: name,
            text,
          })),
        },
      ],
    },
  };
}
