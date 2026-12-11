import { addDays, weekdayOf } from "./time";

export const REVENUE_PERIODS = ["day", "week", "month", "year"] as const;
export type RevenuePeriod = (typeof REVENUE_PERIODS)[number];

export const firstOfMonth = (date: string, monthShift = 0) => {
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
