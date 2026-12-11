import { describe, expect, it } from "vitest";

import { revenueRange } from "./revenue";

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
