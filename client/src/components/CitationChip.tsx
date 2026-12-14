import { useState } from "react";
import { CitationItem } from "@homevault/shared";
import { BookOpen, ExternalLink, X } from "lucide-react";

interface CitationChipProps {
  citation: CitationItem;
}

export function CitationChip({ citation }: CitationChipProps) {
  const [isOpen, setIsOpen] = useState(false);

  const hasOpenableDocument = Boolean(citation.documentId && citation.documentId !== "doc");
  const manualHref = hasOpenableDocument
    ? `/api/documents/${citation.documentId}/file${citation.page ? `#page=${citation.page}` : ""}`
    : null;

  return (
    <span className="relative inline-block mx-0.5 align-baseline">
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-control text-xs font-semibold text-primary bg-surface-sunken hover:bg-border border border-border-strong transition-colors duration-150 tabular-nums"
        title={`View source [${citation.index}]: Page ${citation.page}`}
        aria-expanded={isOpen}
      >
        <span>[{citation.index}]</span>
      </button>

      {isOpen && (
        <>
          <div
            className="fixed inset-0 z-40"
            onClick={() => setIsOpen(false)}
            aria-hidden="true"
          />

          <div
            role="dialog"
            aria-label={`Source ${citation.index}`}
            className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 w-72 sm:w-80 p-4 bg-surface border border-border shadow-overlay rounded-card z-50 text-left text-xs text-text"
          >
            <div className="flex items-center justify-between gap-2 pb-2 mb-2 border-b border-border">
              <div className="flex items-center gap-2 min-w-0">
                <BookOpen className="w-5 h-5 text-primary shrink-0" strokeWidth={1.75} aria-hidden="true" />
                <span className="font-semibold text-primary truncate">
                  {citation.section || "Manual"}
                </span>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <span className="px-2 py-0.5 rounded-pill bg-surface-sunken text-xs font-semibold border border-border text-muted tabular-nums">
                  Page {citation.page}
                </span>
                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  aria-label="Close source preview"
                  className="min-h-[44px] min-w-[44px] -my-2 -mr-2 inline-flex items-center justify-center rounded-control text-muted hover:text-text hover:bg-surface-sunken transition-colors duration-150"
                >
                  <X className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />
                </button>
              </div>
            </div>

            <p className="text-muted text-xs leading-relaxed max-h-36 overflow-y-auto whitespace-pre-line">
              &quot;{citation.text}&quot;
            </p>

            {manualHref && (
              <div className="mt-3 pt-2 border-t border-border">
                <a
                  href={manualHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[44px] inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline"
                >
                  <span>Open manual (page {citation.page})</span>
                  <ExternalLink className="w-5 h-5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                </a>
              </div>
            )}
          </div>
        </>
      )}
    </span>
  );
}
