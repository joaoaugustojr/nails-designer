import { and, eq, gte, lt } from "drizzle-orm";

import { addDays, todayIn, utcToZoned, weekdayOf, zonedToUtc } from "../../shared/utils/time";
import { bookings } from "../db/schema";
import { readSettings } from "./settings";

export const REVENUE_PERIODS = ["day", "week", "month", "year"] as const;
export type RevenuePeriod = (typeof REVENUE_PERIODS)[number];

const TOP_SERVICES = 5;

const firstOfMonth = (date: string, monthShift = 0) => {
  const [year, month] = date.split("-").map(Number) as [number, number];
  return new Date(Date.UTC(year, month - 1 + monthShift, 1)).toISOString().slice(0, 10);
};

function periodStart(period: RevenuePeriod, date: string) {
  if (period === "day") return date;
  if (period === "week") return addDays(date, -((weekdayOf(date) + 6) % 7));
  if (period === "month") return firstOfMonth(date);
  return `${date.slice(0, 4)}-01-01`;
}

function shiftPeriod(period: RevenuePeriod, start: string, steps: number) {
  if (period === "day") return addDays(start, steps);
  if (period === "week") return addDays(start, steps * 7);
  return firstOfMonth(start, period === "month" ? steps : steps * 12);
}

// Weeks start on Monday; `end` is the first day after the period.
export function revenueRange(period: RevenuePeriod, date: string) {
  const start = periodStart(period, date);
  return {
    start,
    end: shiftPeriod(period, start, 1),
    previousStart: shiftPeriod(period, start, -1),
  };
}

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
