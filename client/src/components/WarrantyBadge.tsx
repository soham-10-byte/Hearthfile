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
            "inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-400 dark:border-emerald-800",
            className
          )}
        >
          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
          <span>
            Active {daysRemaining !== null && daysRemaining !== undefined ? `· ${daysRemaining}d left` : ""}
          </span>
        </span>
      );

    case "expiring_soon":
      return (
        <span
          className={cn(
            "inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-50 text-amber-800 border border-amber-200 dark:bg-amber-950/40 dark:text-amber-400 dark:border-amber-800",
            className
          )}
        >
          <Clock className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 animate-pulse" />
          <span>
            Expiring {daysRemaining !== null && daysRemaining !== undefined ? `· ${daysRemaining} days` : "soon"}
          </span>
        </span>
      );

    case "expired":
      return (
        <span
          className={cn(
            "inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-rose-50 text-rose-800 border border-rose-200 dark:bg-rose-950/40 dark:text-rose-400 dark:border-rose-800",
            className
          )}
        >
          <AlertTriangle className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400" />
          <span>Expired</span>
        </span>
      );

    case "unknown":
    default:
      return (
        <span
          className={cn(
            "inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-slate-100 text-slate-700 border border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700",
            className
          )}
        >
          <HelpCircle className="w-3.5 h-3.5 text-slate-500" />
          <span>Unknown</span>
        </span>
      );
  }
}
