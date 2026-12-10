import { z } from "zod";

const bodySchema = z.object({ paths: z.array(z.string()) });

export default defineEventHandler(async (event) => {
  requireOwner(event);
  const { paths } = await readValidatedBody(event, bodySchema.parse);
  await reorderStoreCovers(paths);
  return { ok: true };
});
