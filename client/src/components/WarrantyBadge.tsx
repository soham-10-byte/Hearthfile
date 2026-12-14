import { CheckCircle2, Clock, AlertTriangle, HelpCircle } from "lucide-react";
import { WarrantyStatus } from "@homevault/shared";
import { cn } from "../lib/utils";

interface WarrantyBadgeProps {
  status: WarrantyStatus;
  daysRemaining?: number | null;
  className?: string;
}

export function WarrantyBadge({ status, daysRemaining, className }: WarrantyBadgeProps) {
  switch (status) {
    case "active":
      return (
        <span
          className={cn(
            "inline-flex items-center gap-1.5 px-2.5 py-1 rounded-pill text-xs font-semibold bg-covered-bg text-covered tabular-nums",
            className
          )}
        >
          <CheckCircle2 className="w-5 h-5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
          <span>
            {daysRemaining !== null && daysRemaining !== undefined
              ? `Covered · ${daysRemaining}d left`
              : "Covered"}
          </span>
        </span>
      );

    case "expiring_soon": {
      const expiringLabel =
        daysRemaining === 0
          ? "Ends today"
          : daysRemaining === 1
            ? "Ends in 1 day"
            : daysRemaining !== null && daysRemaining !== undefined
              ? `Ends in ${daysRemaining} days`
              : "Expiring soon";
      return (
        <span
          className={cn(
            "inline-flex items-center gap-1.5 px-2.5 py-1 rounded-pill text-xs font-semibold bg-expiring-bg text-expiring tabular-nums",
            className
          )}
        >
          <Clock className="w-5 h-5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
          <span>{expiringLabel}</span>
        </span>
      );
    }

    case "expired":
      return (
        <span
          className={cn(
            "inline-flex items-center gap-1.5 px-2.5 py-1 rounded-pill text-xs font-semibold bg-expired-bg text-expired",
            className
          )}
        >
          <AlertTriangle className="w-5 h-5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
          <span>Expired</span>
        </span>
      );

    case "unknown":
    default:
      return (
        <span
          className={cn(
            "inline-flex items-center gap-1.5 px-2.5 py-1 rounded-pill text-xs font-semibold bg-surface-sunken text-muted border border-border",
            className
          )}
        >
          <HelpCircle className="w-5 h-5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
          <span>Unknown</span>
        </span>
      );
  }
}
