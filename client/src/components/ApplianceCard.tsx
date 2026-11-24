import { Link } from "react-router-dom";
import {
  Tv,
  Flame,
  Wind,
  Laptop,
  Smartphone,
  Droplet,
  Coffee,
  Sparkles,
  HelpCircle,
  Calendar,
  ChevronRight,
} from "lucide-react";
import { ApplianceDTO, ApplianceCategory } from "@homevault/shared";
import { WarrantyBadge } from "./WarrantyBadge";

interface ApplianceCardProps {
  appliance: ApplianceDTO;
}

export function getCategoryIcon(category?: ApplianceCategory | null) {
  switch (category) {
    case "washing_machine":
      return <Sparkles className="w-5 h-5 text-teal-600" />;
    case "ac":
      return <Wind className="w-5 h-5 text-sky-600" />;
    case "refrigerator":
      return <Droplet className="w-5 h-5 text-blue-600" />;
    case "tv":
      return <Tv className="w-5 h-5 text-indigo-600" />;
    case "geyser":
      return <Flame className="w-5 h-5 text-orange-600" />;
    case "laptop":
      return <Laptop className="w-5 h-5 text-purple-600" />;
    case "phone":
      return <Smartphone className="w-5 h-5 text-pink-600" />;
    case "mixer_grinder":
    case "microwave":
      return <Coffee className="w-5 h-5 text-amber-600" />;
    default:
      return <HelpCircle className="w-5 h-5 text-slate-500" />;
  }
}

export function ApplianceCard({ appliance }: ApplianceCardProps) {
  const percentElapsed = appliance.percentElapsed ?? 0;

  return (
    <Link
      to={`/appliances/${appliance.id}`}
      className="group block bg-surface rounded-xl border border-border p-5 hover:border-primary/50 hover:shadow-md transition-all duration-150 relative"
    >
      <div className="flex items-start justify-between gap-3 mb-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-lg bg-bg flex items-center justify-center shrink-0 border border-border/80">
            {getCategoryIcon(appliance.category)}
          </div>
          <div className="min-w-0">
            <h3 className="font-semibold text-text text-base truncate group-hover:text-primary transition-colors">
              {appliance.name}
            </h3>
            {(appliance.brand || appliance.model) && (
              <p className="text-xs text-muted truncate">
                {[appliance.brand, appliance.model].filter(Boolean).join(" · ")}
              </p>
            )}
          </div>
        </div>

        <div className="shrink-0">
          <WarrantyBadge
            status={appliance.warrantyStatus}
            daysRemaining={appliance.daysRemaining}
          />
        </div>
      </div>

      {/* Warranty Progress bar if dates exist */}
      {appliance.warranty.endDate && (
        <div className="my-3">
          <div className="h-1.5 w-full bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-300 ${
                appliance.warrantyStatus === "expired"
                  ? "bg-rose-500"
                  : appliance.warrantyStatus === "expiring_soon"
                  ? "bg-amber-500"
                  : "bg-emerald-500"
              }`}
              style={{ width: `${percentElapsed}%` }}
            />
          </div>
        </div>
      )}

      {/* Card footer details */}
      <div className="flex items-center justify-between pt-2 border-t border-border/60 text-xs text-muted">
        <div className="flex items-center gap-1.5">
          <Calendar className="w-3.5 h-3.5 text-muted/80" />
          <span>
            {appliance.purchase.date ? `Purchased ${appliance.purchase.date}` : "No purchase date"}
          </span>
        </div>

        <div className="flex items-center gap-1 text-primary group-hover:translate-x-0.5 transition-transform font-medium">
          <span>Details</span>
          <ChevronRight className="w-3.5 h-3.5" />
        </div>
      </div>
    </Link>
  );
}
