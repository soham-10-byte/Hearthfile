import { Loader2, CheckCircle2, Clock } from "lucide-react";

interface ProcessingStatusProps {
  status: string;
}

export function ProcessingStatus({ status }: ProcessingStatusProps) {
  const stages = [
    { key: "queued", label: "Queued" },
    { key: "processing", label: "Reading and extracting" },
    { key: "needs_review", label: "Ready for review" },
  ];

  const getStageIndex = (s: string) => {
    if (s === "queued") return 0;
    if (s === "processing") return 1;
    if (s === "needs_review" || s === "confirmed") return 2;
    return 0;
  };

  const currentIndex = getStageIndex(status);

  return (
    <div className="bg-surface rounded-card border border-border p-4 sm:p-6 text-center max-w-md mx-auto">
      <div className="w-12 h-12 rounded-pill bg-surface-sunken text-primary flex items-center justify-center mx-auto mb-4">
        <Loader2 className="w-5 h-5 animate-spin" strokeWidth={1.75} aria-hidden="true" />
      </div>

      <h3 className="text-lg font-bold text-text mb-1">Reading your document</h3>
      <p className="text-sm text-muted mb-6">
        Pulling out purchase and warranty details. This usually takes 5 to 10 seconds.
      </p>

      {/* Stepper */}
      <div className="flex items-start justify-between gap-2 text-xs">
        {stages.map((stage, idx) => {
          const isDone = idx < currentIndex;
          const isCurrent = idx === currentIndex;

          return (
            <div key={stage.key} className="flex flex-col items-center flex-1">
              <div
                className={`w-8 h-8 rounded-pill flex items-center justify-center text-xs font-semibold mb-1.5 transition-colors duration-150 tabular-nums ${
                  isDone
                    ? "bg-covered text-on-primary"
                    : isCurrent
                      ? "bg-primary text-on-primary"
                      : "bg-surface-sunken text-muted border border-border"
                }`}
              >
                {isDone ? (
                  <CheckCircle2 className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />
                ) : isCurrent ? (
                  <Clock className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />
                ) : (
                  idx + 1
                )}
              </div>
              <span
                className={`text-xs font-semibold text-center ${
                  isCurrent ? "text-primary" : "text-muted"
                }`}
              >
                {stage.label}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
