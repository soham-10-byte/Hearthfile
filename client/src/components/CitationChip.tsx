import { useState } from "react";
import { CitationItem } from "@homevault/shared";
import { BookOpen, X } from "lucide-react";

interface CitationChipProps {
  citation: CitationItem;
}

export function CitationChip({ citation }: CitationChipProps) {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <span className="relative inline-block mx-0.5 align-baseline">
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[11px] font-mono font-bold text-primary bg-primary/10 hover:bg-primary/20 border border-primary/30 transition-colors focus:outline-none focus:ring-1 focus:ring-primary"
        title={`View citation [${citation.index}]: Page ${citation.page}`}
      >
        <span>[{citation.index}]</span>
      </button>

      {isOpen && (
        <>
          {/* Backdrop */}
          <div
            className="fixed inset-0 z-40"
            onClick={() => setIsOpen(false)}
          />

          {/* Popover */}
          <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 w-72 sm:w-80 p-3 bg-surface border border-border shadow-xl rounded-xl z-50 text-left text-xs text-text animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between gap-2 pb-2 mb-2 border-b border-border">
              <div className="flex items-center gap-1.5 min-w-0">
                <BookOpen className="w-3.5 h-3.5 text-primary shrink-0" />
                <span className="font-semibold text-primary truncate max-w-[150px]">
                  {citation.section || "Manual"}
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className="px-1.5 py-0.5 rounded bg-bg text-[10px] font-mono border border-border text-muted">
                  Page {citation.page}
                </span>
                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  className="text-muted hover:text-text p-0.5"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <p className="text-muted text-[11px] leading-relaxed max-h-36 overflow-y-auto whitespace-pre-line font-sans">
              &quot;{citation.text}&quot;
            </p>
          </div>
        </>
      )}
    </span>
  );
}
