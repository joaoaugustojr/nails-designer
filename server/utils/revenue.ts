import { and, eq, gte, lt } from "drizzle-orm";

import { firstOfMonth, type RevenuePeriod, revenueRange } from "../../shared/utils/revenue";
import { addDays, todayIn, utcToZoned, zonedToUtc } from "../../shared/utils/time";
import { bookings } from "../db/schema";
import { readSettings } from "./settings";

const TOP_SERVICES = 5;

function bucketKeys(period: RevenuePeriod, start: string, end: string) {
  if (period === "day") return [];
  const keys: string[] = [];
  const step =
    period === "year" ? (key: string) => firstOfMonth(key, 1) : (key: string) => addDays(key, 1);
  for (let key = start; key < end; key = step(key))
    keys.push(period === "year" ? key.slice(0, 7) : key);
  return keys;
}

type RevenueBooking = { date: string; startsAt: number; priceCents: number; serviceName: string };

export function summarizeRevenue(
  period: RevenuePeriod,
  date: string,
  periodBookings: RevenueBooking[],
  now: number,
) {
  const range = revenueRange(period, date);
  const current = periodBookings.filter((booking) => booking.date >= range.start);
  const sum = (list: RevenueBooking[]) =>
    list.reduce((total, { priceCents }) => total + priceCents, 0);

  const buckets = new Map(bucketKeys(period, range.start, range.end).map((key) => [key, 0]));
  const services = new Map<string, { name: string; cents: number; count: number }>();
  for (const booking of current) {
    const key = period === "year" ? booking.date.slice(0, 7) : booking.date;
    if (buckets.has(key)) buckets.set(key, buckets.get(key)! + booking.priceCents);
    const service = services.get(booking.serviceName) ?? {
      name: booking.serviceName,
      cents: 0,
      count: 0,
    };
    service.cents += booking.priceCents;
    service.count += 1;
    services.set(booking.serviceName, service);
  }

  return {
    period,
    ...range,
    earnedCents: sum(current.filter((booking) => booking.startsAt <= now)),
    expectedCents: sum(current.filter((booking) => booking.startsAt > now)),
    bookingCount: current.length,
    previousCents: sum(periodBookings.filter((booking) => booking.date < range.start)),
    buckets: [...buckets].map(([key, cents]) => ({ key, cents })),
    services: [...services.values()].sort((a, b) => b.cents - a.cents).slice(0, TOP_SERVICES),
  };
}

// The booking's saved price is what the client paid: the owner edits it when it differs.
export async function getRevenue(period: RevenuePeriod, requestedDate: string | undefined) {
  const { timezone } = await readSettings();
  const date = requestedDate ?? todayIn(timezone);
  const { previousStart, end } = revenueRange(period, date);
  const db = await useDb();
  const rows = await db.query.bookings.findMany({
    columns: { startsAt: true, servicePriceCents: true, serviceName: true },
    where: and(
      eq(bookings.status, "confirmed"),
      gte(bookings.startsAt, new Date(zonedToUtc(previousStart, 0, timezone))),
      lt(bookings.startsAt, new Date(zonedToUtc(end, 0, timezone))),
    ),
  });
  const periodBookings = rows.map(({ startsAt, servicePriceCents, serviceName }) => ({
    date: utcToZoned(startsAt.getTime(), timezone).date,
    startsAt: startsAt.getTime(),
    priceCents: servicePriceCents,
    serviceName,
  }));
  return {
    today: todayIn(timezone),
    ...summarizeRevenue(period, date, periodBookings, Date.now()),
  };
}
