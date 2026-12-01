import React, { useState, useEffect } from "react";
import { CloudOff, Loader2, RefreshCw, X } from "lucide-react";
import {
  clearFailedSyncs,
  getFailedSyncs,
  getSyncStatus,
  retryFailedSyncs,
  type FailedSyncEntry,
  type SyncStatus,
} from "@/lib/db";
import { Badge, Button, Popover, PopoverContent, PopoverTrigger } from "@mms/ui";
import { useTranslation } from "@mms/fe-core/i18n";

function formatSyncTarget(url: string): string {
  return url.replace(/^\/api\/db\/objects\//, "").replace(/^\/api\//, "");
}

/**
 * Displays a compact indicator of the current background server sync status.
 * Hidden when idle. Shows a spinner when syncing and an interactive error badge
 * with a popover showing failed items plus Retry / Clear actions on error.
 */
export function SyncStatusBadge(): React.JSX.Element | null {
  const { t } = useTranslation();
  const [status, setStatus] = useState<SyncStatus>(getSyncStatus);
  const [failedSyncs, setFailedSyncs] = useState<FailedSyncEntry[]>(getFailedSyncs);
  const [open, setOpen] = useState(false);
  const [retrying, setRetrying] = useState(false);

  useEffect(() => {
    const handler = (e: Event) => {
      const detail = (e as CustomEvent<SyncStatus>).detail;
      setStatus(detail);
      setFailedSyncs(getFailedSyncs());
      if (detail === "idle") setOpen(false);
    };
    window.addEventListener("sync-status-change", handler);
    return () => window.removeEventListener("sync-status-change", handler);
  }, []);

  if (status === "idle") return null;

  if (status === "syncing" && !retrying) {
    return (
      <Badge
        pill
        tone="muted"
        aria-label={t("sync.status.syncingAria")}
        className="min-h-11 min-w-11 gap-1.5 px-2.5 font-medium"
      >
        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
        <span className="hidden sm:inline">{t("sync.status.syncing")}</span>
      </Badge>
    );
  }

  const handleRetry = async () => {
    setRetrying(true);
    try {
      await retryFailedSyncs();
    } finally {
      setRetrying(false);
      setFailedSyncs(getFailedSyncs());
    }
  };

  const handleClear = () => {
    clearFailedSyncs();
    setOpen(false);
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          role="alert"
          aria-label={t("sync.status.errorAria")}
          className="inline-flex min-h-11 min-w-11 cursor-pointer items-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <Badge pill tone="destructive" className="min-h-11 min-w-11 gap-1.5 px-2.5">
            <CloudOff className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">{t("sync.status.error")}</span>
          </Badge>
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 space-y-3 p-4">
        <div className="space-y-1">
          <p className="text-sm font-semibold text-destructive">{t("sync.status.error")}</p>
          <p className="text-xs text-muted-foreground">{t("sync.status.errorTooltip")}</p>
        </div>
        {failedSyncs.length > 0 && (
          <div className="space-y-1.5">
            <p className="text-xs font-medium text-foreground">{t("sync.status.failedItems")}</p>
            <ul className="max-h-36 space-y-1 overflow-y-auto text-xs">
              {failedSyncs.map((item) => (
                <li
                  key={`${item.method}:${item.url}`}
                  className="flex items-center justify-between gap-2 rounded-md border border-border/60 bg-muted/40 px-2.5 py-1.5"
                >
                  <span className="truncate font-mono text-3xs text-foreground">
                    {formatSyncTarget(item.url)}
                  </span>
                  {item.status !== undefined && (
                    <span className="shrink-0 font-mono text-3xs text-destructive">
                      {item.status}
                    </span>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}
        <div className="flex items-center justify-end gap-2 pt-1">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleClear}
            disabled={retrying}
            className="min-h-9 gap-1.5"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
            {t("sync.status.clear")}
          </Button>
          <Button
            type="button"
            variant="default"
            size="sm"
            onClick={() => void handleRetry()}
            disabled={retrying}
            className="min-h-9 gap-1.5"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${retrying ? "animate-spin" : ""}`}
              aria-hidden="true"
            />
            {t("sync.status.retry")}
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}

export default SyncStatusBadge;
