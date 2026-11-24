import { Loader2, CheckCircle2, Clock } from "lucide-react";

interface ProcessingStatusProps {
  status: string;
}

export function ProcessingStatus({ status }: ProcessingStatusProps) {
  const stages = [
    { key: "queued", label: "Queued" },
    { key: "processing", label: "Reading & Extracting" },
    { key: "needs_review", label: "Ready for Review" },
  ];

  const getStageIndex = (s: string) => {
    if (s === "queued") return 0;
    if (s === "processing") return 1;
    if (s === "needs_review" || s === "confirmed") return 2;
    return 0;
  };

  const currentIndex = getStageIndex(status);

  return (
    <div className="bg-surface rounded-xl border border-border p-6 text-center max-w-md mx-auto shadow-sm">
      <div className="w-12 h-12 rounded-full bg-primary/10 text-primary flex items-center justify-center mx-auto mb-4 animate-spin">
        <Loader2 className="w-6 h-6" />
      </div>

      <h3 className="text-base font-bold text-text mb-1">Analyzing your document</h3>
      <p className="text-xs text-muted mb-6">
        AI is extracting purchase and warranty details. This typically takes 5–10 seconds.
      </p>

      {/* Stepper */}
      <div className="flex items-center justify-between text-xs">
        {stages.map((stage, idx) => {
          const isDone = idx < currentIndex;
          const isCurrent = idx === currentIndex;

          return (
            <div key={stage.key} className="flex flex-col items-center flex-1">
              <div
                className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-semibold mb-1 transition-colors ${
                  isDone
                    ? "bg-emerald-600 text-white"
                    : isCurrent
                    ? "bg-primary text-white ring-4 ring-primary/20"
                    : "bg-slate-100 text-slate-400 dark:bg-slate-800"
                }`}
              >
                {isDone ? <CheckCircle2 className="w-4 h-4" /> : isCurrent ? <Clock className="w-4 h-4 animate-spin" /> : idx + 1}
              </div>
              <span
                className={`text-[11px] font-medium text-center ${
                  isCurrent ? "text-primary font-bold" : "text-muted"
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
