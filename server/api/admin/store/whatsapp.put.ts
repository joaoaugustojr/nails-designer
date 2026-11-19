import { z } from "zod";

const whatsappSchema = z.object({ isEnabled: z.boolean() });

export default defineEventHandler(async (event) => {
  requireOwner(event);
  const { isEnabled } = await readValidatedBody(event, whatsappSchema.parse);
  await writeSettings({ isWhatsappEnabled: isEnabled });
  return { ok: true };
});
