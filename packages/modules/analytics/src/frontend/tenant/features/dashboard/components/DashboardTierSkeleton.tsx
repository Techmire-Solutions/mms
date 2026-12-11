import React from "react";

/**
 * Placeholder for the deferred analytics widget tier.
 *
 * The tier mounts right after first paint; while it does, its slot must already
 * have the height the real panel row will take. A bare `minHeight: 280` box did
 * not: the desktop panel row is ~633 px, so the page below jumped when the tier
 * mounted — measured as CLS 0.157 of the 0.165 desktop total
 * (`perf/BASELINE.md`, round 31). This skeleton mirrors the row's structure
 * (header, tab strip, two card rows) and reserves that height, so the swap does
 * not move anything. Mobile keeps the previous 280 px reservation.
 */
export function DashboardTierSkeleton(): React.JSX.Element {
  return (
    <div
      aria-hidden="true"
      data-testid="dashboard-tier-skeleton"
      className="min-h-[280px] space-y-4 lg:min-h-[600px]"
    >
      <div className="flex items-center justify-between gap-3">
        <div className="h-5 w-40 rounded bg-muted/60" />
        <div className="flex gap-2">
          <div className="h-7 w-24 rounded-md bg-muted/40" />
          <div className="h-7 w-20 rounded-md bg-muted/40" />
        </div>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        {[0, 1, 2, 3].map((index) => (
          <div key={index} className="rounded-xl border border-border/60 bg-card p-4">
            <div className="h-4 w-32 rounded bg-muted/60" />
            <div className="mt-3 h-8 w-24 rounded bg-muted/40" />
            <div className="mt-3 h-3 w-full rounded bg-muted/30" />
            <div className="mt-2 h-3 w-2/3 rounded bg-muted/30" />
          </div>
        ))}
      </div>
    </div>
  );
}

export default DashboardTierSkeleton;
