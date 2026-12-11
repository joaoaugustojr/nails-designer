import { z } from "zod";

const querySchema = z.object({
  period: z.enum(REVENUE_PERIODS).default("month"),
  date: z.iso.date().optional(),
});

export default defineEventHandler(async (event) => {
  requireOwner(event);
  const { period, date } = await getValidatedQuery(event, querySchema.parse);
  return getRevenue(period, date);
});
