import React from "react";
import { AlertCircle, CheckCircle2 } from "lucide-react";

interface ConfidenceFieldProps {
  label: string;
  confidence?: number;
  isDerived?: boolean;
  derivedHint?: string;
  error?: string;
  children: React.ReactNode;
}

export function ConfidenceField({
  label,
  confidence,
  isDerived,
  derivedHint,
  error,
  children,
}: ConfidenceFieldProps) {
  const isLowConfidence = confidence !== undefined && confidence < 0.75;

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-xs">
        <label className="font-semibold text-text flex items-center gap-1.5">
          <span>{label}</span>
          {isDerived && (
            <span className="text-[10px] text-teal-700 bg-teal-50 dark:bg-teal-950/40 px-1.5 py-0.5 rounded font-medium">
              Calculated
            </span>
          )}
        </label>

        {isLowConfidence ? (
          <span className="flex items-center gap-1 text-[11px] font-medium text-amber-600 dark:text-amber-400">
            <AlertCircle className="w-3.5 h-3.5" />
            <span>Check this ({Math.round(confidence! * 100)}%)</span>
          </span>
        ) : confidence !== undefined ? (
          <span className="flex items-center gap-1 text-[10px] text-muted">
            <CheckCircle2 className="w-3 h-3 text-emerald-600" />
            <span>Confident</span>
          </span>
        ) : null}
      </div>

      <div className={isLowConfidence ? "ring-1 ring-amber-400 rounded-lg" : ""}>
        {children}
      </div>

      {derivedHint && (
        <p className="text-[11px] text-muted italic">{derivedHint}</p>
      )}

      {error && <p className="text-xs text-rose-600 font-medium">{error}</p>}
    </div>
  );
}
