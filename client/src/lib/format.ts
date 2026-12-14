const YMD_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

/**
 * Formats an ISO timestamp or YYYY-MM-DD date string as "14 Dec 2026".
 * Parses YYYY-MM-DD strings in UTC without local timezone off-by-one shifts.
 */
export function formatHearthDate(isoOrYmd?: string | Date | null): string {
  if (!isoOrYmd) return "";

  let date: Date;

  if (isoOrYmd instanceof Date) {
    if (Number.isNaN(isoOrYmd.getTime())) return "";
    date = isoOrYmd;
  } else {
    const trimmed = isoOrYmd.trim();
    if (!trimmed) return "";

    const ymdMatch = YMD_PATTERN.exec(trimmed);
    if (ymdMatch) {
      const year = Number(ymdMatch[1]);
      const month = Number(ymdMatch[2]);
      const day = Number(ymdMatch[3]);
      date = new Date(Date.UTC(year, month - 1, day));
      return new Intl.DateTimeFormat("en-GB", {
        day: "numeric",
        month: "short",
        year: "numeric",
        timeZone: "UTC",
      }).format(date);
    }

    date = new Date(trimmed);
    if (Number.isNaN(date.getTime())) return "";
  }

  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(date);
}

/**
 * Formats currency using the user's locale and the record's currency code.
 */
export function formatCurrency(amount?: number | null, currency?: string | null): string {
  if (amount === null || amount === undefined || Number.isNaN(amount)) {
    return "";
  }

  const resolvedCurrency = (currency || "INR").trim().toUpperCase() || "INR";

  try {
    return new Intl.NumberFormat(undefined, {
      style: "currency",
      currency: resolvedCurrency,
      maximumFractionDigits: 0,
    }).format(amount);
  } catch {
    return `${resolvedCurrency} ${Math.round(amount).toLocaleString()}`;
  }
}
