import { describe, it, expect } from "vitest";
import { calculateWarrantyStatus } from "./warranty.helper.js";

describe("Warranty Status Helper (calculateWarrantyStatus)", () => {
  const mockNow = new Date("2026-11-24T10:00:00.000Z"); // 24 Nov 2026
  const tz = "Asia/Kolkata";

  it("returns 'unknown' when endDate is missing or null", () => {
    const res = calculateWarrantyStatus({ endDate: null }, { now: mockNow, timeZone: tz });
    expect(res.status).toBe("unknown");
    expect(res.daysRemaining).toBeNull();
    expect(res.percentElapsed).toBeNull();
  });

  it("returns 'active' when endDate is more than 30 days in the future", () => {
    // 60 days ahead
    const endDate = "2027-01-23";
    const res = calculateWarrantyStatus(
      {
        endDate,
        startDate: "2026-01-01",
      },
      { now: mockNow, timeZone: tz }
    );
    expect(res.status).toBe("active");
    expect(res.daysRemaining).toBe(60);
    expect(res.percentElapsed).toBeGreaterThan(0);
    expect(res.percentElapsed).toBeLessThan(100);
  });

  it("returns 'expiring_soon' when endDate is exactly 30 days away", () => {
    const endDate = "2026-12-24";
    const res = calculateWarrantyStatus({ endDate }, { now: mockNow, timeZone: tz });
    expect(res.status).toBe("expiring_soon");
    expect(res.daysRemaining).toBe(30);
  });

  it("returns 'expiring_soon' when endDate is 7 days away", () => {
    const endDate = "2026-12-01";
    const res = calculateWarrantyStatus({ endDate }, { now: mockNow, timeZone: tz });
    expect(res.status).toBe("expiring_soon");
    expect(res.daysRemaining).toBe(7);
  });

  it("returns 'expiring_soon' with 0 days remaining when endDate is today", () => {
    const endDate = "2026-11-24";
    const res = calculateWarrantyStatus({ endDate }, { now: mockNow, timeZone: tz });
    expect(res.status).toBe("expiring_soon");
    expect(res.daysRemaining).toBe(0);
  });

  it("returns 'expired' when endDate was yesterday", () => {
    const endDate = "2026-11-23";
    const res = calculateWarrantyStatus({ endDate }, { now: mockNow, timeZone: tz });
    expect(res.status).toBe("expired");
    expect(res.daysRemaining).toBe(0);
  });

  it("handles timezone edges around midnight correctly", () => {
    // 23:30 UTC is next day 05:00 in IST (Asia/Kolkata)
    const lateUtc = new Date("2026-11-24T23:30:00.000Z"); // Nov 25 in IST!
    const endDate = "2026-11-25";
    const res = calculateWarrantyStatus({ endDate }, { now: lateUtc, timeZone: "Asia/Kolkata" });
    expect(res.status).toBe("expiring_soon");
    expect(res.daysRemaining).toBe(0); // Today in IST is Nov 25
  });

  it("computes elapsed percentage correctly (clamps to 0-100)", () => {
    // start 2026-01-01, end 2026-12-31, now Nov 24 (~90%)
    const res = calculateWarrantyStatus(
      {
        startDate: "2026-01-01",
        endDate: "2026-12-31",
      },
      { now: mockNow, timeZone: tz }
    );
    expect(res.percentElapsed).toBeGreaterThan(80);
    expect(res.percentElapsed).toBeLessThan(95);

    // If already expired, percentElapsed is 100
    const expiredRes = calculateWarrantyStatus(
      {
        startDate: "2025-01-01",
        endDate: "2025-12-31",
      },
      { now: mockNow, timeZone: tz }
    );
    expect(expiredRes.percentElapsed).toBe(100);
  });
});
