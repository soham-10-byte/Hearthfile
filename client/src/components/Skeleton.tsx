export function ApplianceCardSkeleton() {
  return (
    <div
      aria-hidden="true"
      className="bg-surface rounded-card border border-border p-4 sm:p-6 animate-pulse space-y-4"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <div className="w-11 h-11 rounded-control bg-surface-sunken shrink-0" />
          <div className="space-y-2 flex-1">
            <div className="h-4 w-3/4 rounded-control bg-surface-sunken" />
            <div className="h-3.5 w-1/2 rounded-control bg-surface-sunken" />
          </div>
        </div>
        <div className="h-6 w-24 rounded-pill bg-surface-sunken shrink-0" />
      </div>

      <div className="space-y-2">
        <div className="h-3.5 w-1/3 rounded-control bg-surface-sunken" />
        <div className="h-2 w-full rounded-pill bg-surface-sunken" />
      </div>

      <div className="pt-3 border-t border-border flex items-center justify-between">
        <div className="h-3.5 w-1/3 rounded-control bg-surface-sunken" />
        <div className="h-3.5 w-12 rounded-control bg-surface-sunken" />
      </div>
    </div>
  );
}

export function DetailSkeleton() {
  return (
    <div aria-hidden="true" className="max-w-page mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6 animate-pulse">
      <div className="h-5 w-36 rounded-control bg-surface-sunken" />

      <div className="bg-surface border border-border rounded-card p-4 sm:p-6 space-y-4">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-control bg-surface-sunken shrink-0" />
            <div className="space-y-2">
              <div className="h-7 w-56 rounded-control bg-surface-sunken" />
              <div className="h-4 w-40 rounded-control bg-surface-sunken" />
            </div>
          </div>
          <div className="h-7 w-28 rounded-pill bg-surface-sunken" />
        </div>

        <div className="h-2 w-full rounded-pill bg-surface-sunken" />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-surface border border-border rounded-card p-4 sm:p-6 space-y-3">
          <div className="h-5 w-32 rounded-control bg-surface-sunken" />
          <div className="h-4 w-full rounded-control bg-surface-sunken" />
          <div className="h-4 w-5/6 rounded-control bg-surface-sunken" />
          <div className="h-4 w-2/3 rounded-control bg-surface-sunken" />
        </div>
        <div className="bg-surface border border-border rounded-card p-4 sm:p-6 space-y-3">
          <div className="h-5 w-36 rounded-control bg-surface-sunken" />
          <div className="h-4 w-full rounded-control bg-surface-sunken" />
          <div className="h-4 w-4/5 rounded-control bg-surface-sunken" />
          <div className="h-4 w-1/2 rounded-control bg-surface-sunken" />
        </div>
      </div>
    </div>
  );
}

export function ListRowSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div aria-hidden="true" className="space-y-3 animate-pulse">
      {Array.from({ length: rows }).map((_, index) => (
        <div
          key={index}
          className="bg-surface border border-border rounded-card p-4 sm:p-6 flex items-center justify-between gap-4"
        >
          <div className="space-y-2 flex-1 min-w-0">
            <div className="h-4 w-2/5 rounded-control bg-surface-sunken" />
            <div className="h-3.5 w-3/4 rounded-control bg-surface-sunken" />
          </div>
          <div className="h-7 w-20 rounded-pill bg-surface-sunken shrink-0" />
        </div>
      ))}
    </div>
  );
}

export function TableSkeleton({ rows = 5, columns = 4 }: { rows?: number; columns?: number }) {
  return (
    <div aria-hidden="true" className="bg-surface border border-border rounded-card overflow-hidden animate-pulse">
      <div className="px-4 py-3 border-b border-border bg-surface-sunken flex gap-4">
        {Array.from({ length: columns }).map((_, idx) => (
          <div key={idx} className="h-4 flex-1 rounded-control bg-border" />
        ))}
      </div>
      <div className="divide-y divide-border">
        {Array.from({ length: rows }).map((_, rowIdx) => (
          <div key={rowIdx} className="px-4 py-4 flex gap-4">
            {Array.from({ length: columns }).map((_, colIdx) => (
              <div key={colIdx} className="h-4 flex-1 rounded-control bg-surface-sunken" />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
