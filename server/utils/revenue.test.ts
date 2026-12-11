import { describe, expect, it } from "vitest";

import { revenueRange, summarizeRevenue } from "./revenue";

const NOW = Date.parse("2026-12-11T12:00:00-03:00");
const booking = (date: string, priceCents: number, serviceName = "Gel") => ({
  date,
  startsAt: Date.parse(`${date}T10:00:00-03:00`),
  priceCents,
  serviceName,
});

describe("revenueRange", () => {
  it("starts weeks on Monday and crosses months and years", () => {
    expect(revenueRange("week", "2026-12-13")).toEqual({
      start: "2026-12-07",
      end: "2026-12-14",
      previousStart: "2026-11-30",
    });
    expect(revenueRange("month", "2026-12-11")).toEqual({
      start: "2026-12-01",
      end: "2027-01-01",
      previousStart: "2026-11-01",
    });
    expect(revenueRange("year", "2026-03-01")).toEqual({
      start: "2026-01-01",
      end: "2027-01-01",
      previousStart: "2025-01-01",
    });
    expect(revenueRange("day", "2026-12-01").previousStart).toBe("2026-11-30");
  });
});

describe("summarizeRevenue", () => {
  it("splits earned from expected and compares with the previous period", () => {
    const summary = summarizeRevenue(
      "week",
      "2026-12-11",
      [
        booking("2026-12-01", 3000),
        booking("2026-12-08", 5000),
        booking("2026-12-08", 4000, "Pé"),
        booking("2026-12-12", 6000),
      ],
      NOW,
    );
    expect(summary.earnedCents).toBe(9000);
    expect(summary.expectedCents).toBe(6000);
    expect(summary.bookingCount).toBe(3);
    expect(summary.previousCents).toBe(3000);
    expect(summary.buckets).toHaveLength(7);
    expect(summary.buckets[1]).toEqual({ key: "2026-12-08", cents: 9000 });
    expect(summary.services).toEqual([
      { name: "Gel", cents: 11000, count: 2 },
      { name: "Pé", cents: 4000, count: 1 },
    ]);
  });

  it("groups a year by month", () => {
    const summary = summarizeRevenue("year", "2026-12-11", [booking("2026-02-10", 1000)], NOW);
    expect(summary.buckets).toHaveLength(12);
    expect(summary.buckets[1]).toEqual({ key: "2026-02", cents: 1000 });
  });
});
