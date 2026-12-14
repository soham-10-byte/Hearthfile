import { ShieldAlert } from "lucide-react";

export function AiDisclaimer() {
  return (
    <div className="flex items-center justify-center gap-2 py-2 px-3 text-xs text-muted text-center border-t border-border bg-surface-sunken">
      <ShieldAlert className="w-5 h-5 text-muted shrink-0" strokeWidth={1.75} aria-hidden="true" />
      <span>
        Answers come from your uploaded manuals. Follow manufacturer safety warnings.
      </span>
    </div>
  );
}
