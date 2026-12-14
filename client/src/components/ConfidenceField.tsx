import React, { useId } from "react";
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
  const baseId = useId();
  const inputId = `${baseId}-input`;
  const errorId = `${baseId}-error`;
  const isLowConfidence = confidence !== undefined && confidence < 0.75;

  const resolvedId = React.isValidElement<Record<string, unknown>>(children)
    ? ((children.props.id as string | undefined) ?? inputId)
    : inputId;

  const enhancedChildren = React.isValidElement<Record<string, unknown>>(children)
    ? React.cloneElement(children, {
        id: resolvedId,
        "aria-describedby": error
          ? errorId
          : (children.props["aria-describedby"] as string | undefined),
      })
    : children;

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2 text-sm">
        <label htmlFor={resolvedId} className="font-semibold text-text flex items-center gap-2">
          <span>{label}</span>
          {isDerived && (
            <span className="text-xs text-primary bg-surface-sunken border border-border px-2 py-0.5 rounded-pill font-semibold">
              Calculated
            </span>
          )}
        </label>

        {isLowConfidence ? (
          <span className="flex items-center gap-1.5 text-xs font-semibold text-expiring bg-expiring-bg px-2 py-0.5 rounded-pill tabular-nums">
            <AlertCircle className="w-5 h-5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
            <span>Check this ({Math.round(confidence! * 100)}%)</span>
          </span>
        ) : confidence !== undefined ? (
          <span className="flex items-center gap-1.5 text-xs font-semibold text-covered">
            <CheckCircle2 className="w-5 h-5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
            <span>Confident</span>
          </span>
        ) : null}
      </div>

      <div className={isLowConfidence ? "rounded-control border border-expiring p-0.5" : ""}>
        {enhancedChildren}
      </div>

      {derivedHint && <p className="text-xs text-muted">{derivedHint}</p>}

      {error && (
        <p id={errorId} className="flex items-center gap-1.5 text-xs text-expired font-semibold">
          <AlertCircle className="w-5 h-5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
          <span>{error}</span>
        </p>
      )}
    </div>
  );
}
