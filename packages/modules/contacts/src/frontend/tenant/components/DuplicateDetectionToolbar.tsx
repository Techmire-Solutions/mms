import React from "react";
import { GitMerge, Search } from "lucide-react";
import { Button } from "@mms/ui";
import { Badge } from "@mms/ui";
import { LeadingIconInput } from "@mms/ui";
import { useTranslation } from "@mms/fe-core/i18n";
import type { DuplicateTierFilter } from "../hooks/useDuplicateDetectionState";

export interface DuplicateDetectionToolbarProps {
  searchQuery: string;
  onSearchChange: (query: string) => void;
  tierFilter: DuplicateTierFilter;
  onTierFilterChange: (tier: DuplicateTierFilter) => void;
  filterTabs: Array<{ id: DuplicateTierFilter; label: string; count: number }>;
  searchPlaceholder: string;
  canWrite?: boolean;
  highConfidenceCount?: number;
  batchMerging?: boolean;
  onBatchMergeClick?: () => void;
  activePairsCount?: number;
  isPartialLoad?: boolean;
  mergeAllMerging?: boolean;
  onMergeAllClick?: () => void;
}

export function DuplicateDetectionToolbar({
  searchQuery,
  onSearchChange,
  tierFilter,
  onTierFilterChange,
  filterTabs,
  searchPlaceholder,
  canWrite = false,
  highConfidenceCount = 0,
  batchMerging = false,
  onBatchMergeClick,
  activePairsCount = 0,
  isPartialLoad = false,
  mergeAllMerging = false,
  onMergeAllClick,
}: DuplicateDetectionToolbarProps): React.JSX.Element {
  const { t } = useTranslation();

  return (
    <div className="space-y-2.5 pb-1">
      <LeadingIconInput
        icon={Search}
        type="search"
        value={searchQuery}
        onChange={(e) => onSearchChange(e.target.value)}
        placeholder={searchPlaceholder}
        aria-label={searchPlaceholder}
      />

      <div className="flex flex-wrap items-center gap-2 border-b border-border/60 pb-2.5">
        {filterTabs.map((tab) => {
          const active = tierFilter === tab.id;
          return (
            <Button
              key={tab.id}
              type="button"
              variant={active ? "default" : "secondary"}
              aria-pressed={active}
              onClick={() => onTierFilterChange(tab.id)}
              className={`min-h-11 rounded-xl px-3.5 py-2 text-xs font-semibold gap-1.5 shadow-none ${
                active
                  ? "bg-primary text-primary-foreground shadow-xs"
                  : "bg-muted/50 text-muted-foreground hover:bg-muted hover:text-foreground"
              }`}
            >
              <span>{tab.label}</span>
              <Badge
                pill
                variant="outline"
                className={`px-1.5 py-0 text-xs font-bold ${
                  active
                    ? "bg-primary-foreground/20 text-primary-foreground border-transparent"
                    : "border-border/60"
                }`}
              >
                {tab.count}
              </Badge>
            </Button>
          );
        })}

        {canWrite && (highConfidenceCount > 0 || activePairsCount > 0) && (
          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto sm:ms-auto">
            {highConfidenceCount > 0 && onBatchMergeClick && (
              <Button
                type="button"
                variant="secondary"
                disabled={batchMerging || mergeAllMerging}
                onClick={onBatchMergeClick}
                className="min-h-11 w-full sm:w-auto rounded-xl px-3.5 py-2 text-xs font-semibold gap-1.5 shadow-none"
              >
                <GitMerge className="w-3.5 h-3.5" aria-hidden="true" />
                <span>
                  {batchMerging
                    ? t("contacts.duplicates.batchMerging", { count: highConfidenceCount })
                    : t("contacts.duplicates.batchMergeHigh", { count: highConfidenceCount })}
                </span>
              </Button>
            )}
            {activePairsCount > 0 && onMergeAllClick && (
              <Button
                type="button"
                variant="default"
                disabled={mergeAllMerging || batchMerging}
                onClick={onMergeAllClick}
                className="min-h-11 w-full sm:w-auto rounded-xl px-3.5 py-2 text-xs font-semibold gap-1.5 bg-primary text-primary-foreground shadow-xs hover:bg-primary/90"
              >
                <GitMerge className="w-3.5 h-3.5" aria-hidden="true" />
                <span>
                  {mergeAllMerging
                    ? t("contacts.duplicates.mergingAll", { count: activePairsCount })
                    : t(
                        isPartialLoad
                          ? "contacts.duplicates.mergeLoaded"
                          : "contacts.duplicates.mergeAll",
                        { count: activePairsCount },
                      )}
                </span>
              </Button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
