import { differenceInCalendarDays, startOfDay } from "date-fns";
import { toZonedTime } from "date-fns-tz";
import type { WarrantyStatus } from "@homevault/shared";

export interface WarrantyCalculationResult {
  status: WarrantyStatus;
  daysRemaining: number | null;
  percentElapsed: number | null;
}

export interface WarrantyInput {
  endDate?: Date | string | null;
  startDate?: Date | string | null;
  purchaseDate?: Date | string | null;
}

/**
 * Computes warranty status at read time per Rule D2 and ARCHITECTURE.md.
 * Status rules:
 * - 'unknown': no endDate defined.
 * - 'expired': endDate has already passed relative to current calendar date.
 * - 'expiring_soon': endDate is today or within the next 30 calendar days.
 * - 'active': endDate is strictly more than 30 calendar days in the future.
 */
export function calculateWarrantyStatus(
  input: WarrantyInput,
  options: {
    now?: Date;
    timeZone?: string;
  } = {}
): WarrantyCalculationResult {
  const { endDate, startDate, purchaseDate } = input;
  const timeZone = options.timeZone || "Asia/Kolkata";
  const now = options.now || new Date();

  if (!endDate) {
    return {
      status: "unknown",
      daysRemaining: null,
      percentElapsed: null,
    };
  }

  const endUtc = typeof endDate === "string" ? new Date(endDate) : endDate;
  if (isNaN(endUtc.getTime())) {
    return {
      status: "unknown",
      daysRemaining: null,
      percentElapsed: null,
    };
  }

  // Convert dates to user timezone to ensure day boundaries respect local midnight
  const zonedNow = toZonedTime(now, timeZone);
  const zonedEnd = toZonedTime(endUtc, timeZone);

  const todayStart = startOfDay(zonedNow);
  const endDay = startOfDay(zonedEnd);

  const diffDays = differenceInCalendarDays(endDay, todayStart);

  let status: WarrantyStatus;
  let daysRemaining: number;

  if (diffDays < 0) {
    status = "expired";
    daysRemaining = 0;
  } else if (diffDays <= 30) {
    status = "expiring_soon";
    daysRemaining = diffDays;
  } else {
    status = "active";
    daysRemaining = diffDays;
  }

  // Calculate elapsed percentage
  let percentElapsed: number | null = null;
  const effectiveStart = startDate || purchaseDate;
  if (effectiveStart) {
    const startUtc = typeof effectiveStart === "string" ? new Date(effectiveStart) : effectiveStart;
    if (!isNaN(startUtc.getTime())) {
      const zonedStart = toZonedTime(startUtc, timeZone);
      const totalDuration = endDay.getTime() - zonedStart.getTime();
      const elapsed = todayStart.getTime() - zonedStart.getTime();

      if (totalDuration > 0) {
        const pct = Math.round((elapsed / totalDuration) * 100);
        percentElapsed = Math.max(0, Math.min(100, pct));
      }
    }
  }

  return {
    status,
    daysRemaining,
    percentElapsed,
  };
}
