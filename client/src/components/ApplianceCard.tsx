import { Link } from "react-router-dom";
import {
  Tv,
  Flame,
  Wind,
  Laptop,
  Smartphone,
  Droplet,
  Coffee,
  Waves,
  HelpCircle,
  Calendar,
  ChevronRight,
} from "lucide-react";
import { ApplianceDTO, ApplianceCategory } from "@homevault/shared";
import { WarrantyBadge } from "./WarrantyBadge";
import { CoverageLine } from "./CoverageLine";
import { formatHearthDate } from "../lib/format";

interface ApplianceCardProps {
  appliance: ApplianceDTO;
}

export function getCategoryIcon(category?: ApplianceCategory | null) {
  switch (category) {
    case "washing_machine":
      return <Waves className="w-5 h-5 text-primary" strokeWidth={1.75} aria-hidden="true" />;
    case "ac":
      return <Wind className="w-5 h-5 text-primary" strokeWidth={1.75} aria-hidden="true" />;
    case "refrigerator":
    case "water_purifier":
      return <Droplet className="w-5 h-5 text-primary" strokeWidth={1.75} aria-hidden="true" />;
    case "tv":
      return <Tv className="w-5 h-5 text-primary" strokeWidth={1.75} aria-hidden="true" />;
    case "geyser":
    case "chimney":
      return <Flame className="w-5 h-5 text-primary" strokeWidth={1.75} aria-hidden="true" />;
    case "laptop":
      return <Laptop className="w-5 h-5 text-primary" strokeWidth={1.75} aria-hidden="true" />;
    case "phone":
      return <Smartphone className="w-5 h-5 text-primary" strokeWidth={1.75} aria-hidden="true" />;
    case "mixer_grinder":
    case "microwave":
      return <Coffee className="w-5 h-5 text-primary" strokeWidth={1.75} aria-hidden="true" />;
    default:
      return <HelpCircle className="w-5 h-5 text-muted" strokeWidth={1.75} aria-hidden="true" />;
  }
}

export function ApplianceCard({ appliance }: ApplianceCardProps) {
  const purchaseDateLabel = formatHearthDate(appliance.purchase.date);

  return (
    <Link
      to={`/appliances/${appliance.id}`}
      className="group block bg-surface rounded-card border border-border p-4 sm:p-6 hover:border-border-strong transition-colors duration-150"
    >
      <div className="flex items-start justify-between gap-3 mb-4">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-11 h-11 rounded-control bg-surface-sunken border border-border flex items-center justify-center shrink-0">
            {getCategoryIcon(appliance.category)}
          </div>
          <div className="min-w-0">
            <h3 className="font-bold text-text text-lg leading-snug truncate group-hover:text-primary transition-colors duration-150">
              {appliance.name}
            </h3>
            {(appliance.brand || appliance.model) && (
              <p className="text-sm text-muted truncate mt-0.5">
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

      {/* Coverage line (preserving timeline & missing-date prompt) */}
      <div className="my-4">
        <CoverageLine
          status={appliance.warrantyStatus}
          daysRemaining={appliance.daysRemaining}
          percentElapsed={appliance.percentElapsed}
          endDate={appliance.warranty.endDate}
          startDate={appliance.warranty.startDate || appliance.purchase.date}
        />
      </div>

      {/* Card footer details */}
      <div className="flex items-center justify-between gap-2 pt-3 border-t border-border text-sm text-muted">
        <div className="flex items-center gap-1.5 min-w-0">
          <Calendar className="w-5 h-5 text-muted shrink-0" strokeWidth={1.75} aria-hidden="true" />
          <span className="truncate tabular-nums">
            {purchaseDateLabel ? `Purchased ${purchaseDateLabel}` : "No purchase date"}
          </span>
        </div>

        <div className="flex items-center gap-1 text-primary font-semibold shrink-0">
          <span>Open</span>
          <ChevronRight
            className="w-5 h-5 group-hover:translate-x-0.5 transition-transform duration-150"
            strokeWidth={1.75}
            aria-hidden="true"
          />
        </div>
      </div>
    </Link>
  );
}
