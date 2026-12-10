import { panelBookingSchema } from "#shared/schemas/booking";

export default defineEventHandler(async (event) => {
  await updatePanelBooking(
    readIdParam(event),
    await readValidatedBody(event, panelBookingSchema.parse),
  );
  return { ok: true };
});
