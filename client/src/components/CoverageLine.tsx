import { WarrantyStatus } from "@homevault/shared";
import { formatHearthDate } from "../lib/format";
import { cn } from "../lib/utils";

interface CoverageLineProps {
  status: WarrantyStatus;
  daysRemaining?: number | null;
  percentElapsed?: number | null;
  endDate?: string | null;
  startDate?: string | null;
  onAddWarrantyDate?: () => void;
  className?: string;
}

function getCoverageLabel(
  status: WarrantyStatus,
  daysRemaining?: number | null,
  endDate?: string | null
): string {
  const formattedEnd = formatHearthDate(endDate);

  if (status === "unknown" || !endDate) {
    return "Add warranty date";
  }

  if (status === "expired") {
    return formattedEnd ? `Ended ${formattedEnd}` : "Warranty ended";
  }

  if (status === "expiring_soon") {
    if (daysRemaining !== null && daysRemaining !== undefined) {
      const safeDays = Math.max(0, daysRemaining);
      if (safeDays === 0) return "Ends today";
      if (safeDays === 1) return "Ends in 1 day";
      return `Ends in ${safeDays} days`;
    }
    return formattedEnd ? `Ends ${formattedEnd}` : "Ends soon";
  }

  // active (> 30 days left)
  return formattedEnd ? `Covered until ${formattedEnd}` : "Covered";
}

export function CoverageLine({
  status,
  daysRemaining,
  percentElapsed,
  endDate,
  startDate,
  onAddWarrantyDate,
  className,
}: CoverageLineProps) {
  const effectiveStatus: WarrantyStatus = !endDate ? "unknown" : status;
  const label = getCoverageLabel(effectiveStatus, daysRemaining, endDate);
  const formattedStart = formatHearthDate(startDate);
  const formattedEnd = formatHearthDate(endDate);

  const hasExactPercent =
    percentElapsed !== null && percentElapsed !== undefined && !Number.isNaN(percentElapsed);
  const clampedPercent = hasExactPercent ? Math.max(0, Math.min(100, percentElapsed!)) : null;

  if (effectiveStatus === "unknown") {
    return (
      <div className={cn("space-y-1.5", className)}>
        <div className="flex items-center justify-between gap-2 text-xs text-muted">
          {onAddWarrantyDate ? (
            <button
              type="button"
              onClick={onAddWarrantyDate}
              className="min-h-[44px] inline-flex items-center text-xs font-semibold text-muted hover:text-text underline underline-offset-2 text-left"
            >
              {label}
            </button>
          ) : (
            <span className="font-semibold text-muted">{label}</span>
          )}
        </div>
        <div
          aria-hidden="true"
          className="h-2 w-full rounded-pill border border-dashed border-border-strong bg-transparent"
        />
      </div>
    );
  }

  const textColorClass =
    effectiveStatus === "expired"
      ? "text-expired"
      : effectiveStatus === "expiring_soon"
        ? "text-expiring"
        : "text-covered";

  const trackBgClass =
    effectiveStatus === "expired"
      ? "bg-expired-bg"
      : effectiveStatus === "expiring_soon"
        ? "bg-expiring-bg"
        : "bg-covered-bg";

  const fillBgClass =
    effectiveStatus === "expired"
      ? "bg-expired"
      : effectiveStatus === "expiring_soon"
        ? "bg-expiring"
        : "bg-covered";

  const fillWidth =
    effectiveStatus === "expired"
      ? 100
      : clampedPercent !== null
        ? clampedPercent
        : null;

  return (
    <div className={cn("space-y-1.5", className)}>
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className={cn("font-semibold tabular-nums", textColorClass)}>{label}</span>
        {clampedPercent !== null && effectiveStatus !== "expired" && (
          <span className="text-xs text-muted tabular-nums">
            {Math.round(clampedPercent)}% elapsed
          </span>
        )}
      </div>

      {fillWidth !== null ? (
        <div
          role="progressbar"
          aria-label={label}
          aria-valuenow={Math.round(fillWidth)}
          aria-valuemin={0}
          aria-valuemax={100}
          className={cn("h-2 w-full rounded-pill overflow-hidden", trackBgClass)}
        >
          <div
            className={cn("h-full rounded-pill transition-all duration-150", fillBgClass)}
            style={{ width: `${fillWidth}%` }}
          />
        </div>
      ) : (
        /* endDate exists without purchase/start date: full-width status-tinted track with end marker */
        <div
          aria-label={label}
          className={cn(
            "relative h-2 w-full rounded-pill overflow-hidden flex items-center justify-end",
            trackBgClass
          )}
        >
          <span className={cn("h-full w-2.5 rounded-pill", fillBgClass)} />
        </div>
      )}

      {(formattedStart || formattedEnd) && (
        <div className="flex items-center justify-between gap-2 text-xs text-muted tabular-nums">
          <span>{formattedStart || ""}</span>
          <span>{formattedEnd || ""}</span>
        </div>
      )}
    </div>
  );
}
