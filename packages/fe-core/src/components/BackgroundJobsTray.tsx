import React, { useState } from "react";
import { Download, RefreshCw } from "lucide-react";
import { useTranslation } from "../i18n/index.js";
import { notify } from "../notify.js";
import { FormModal } from "./FormModal.js";
import { Badge } from "@mms/ui";
import { Button } from "@mms/ui";
import { cn } from "@mms/ui";
import type { BackgroundJobRecord } from "@mms/contracts";
import { BackgroundJobRow } from "./BackgroundJobRow.js";
import { summarizeBackgroundJobs } from "./backgroundJobsTraySummary.js";

export interface BackgroundJobsTrayProps {
  className?: string;
  jobs?: BackgroundJobRecord[];
  /**
   * Hide the trigger while there are no jobs. Off by default so the tenant header
   * button stays put after "Clear finished jobs".
   */
  hideWhenEmpty?: boolean;
  onDismiss?: (id: string) => void;
  onCancel?: (jobId: string) => Promise<void> | void;
  onClearFinished?: () => void;
  onRefresh?: () => void;
  onDownload?: (jobId: string) => Promise<void>;
}

const EMPTY_JOBS: BackgroundJobRecord[] = [];

/** Global download / background job centre (globle1 §8). */
export function BackgroundJobsTray({
  className,
  jobs = EMPTY_JOBS,
  hideWhenEmpty = false,
  onDismiss,
  onCancel,
  onClearFinished,
  onRefresh,
  onDownload,
}: BackgroundJobsTrayProps): React.JSX.Element | null {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [cancelingId, setCancelingId] = useState<string | null>(null);

  if (hideWhenEmpty && jobs.length === 0) return null;

  const summary = summarizeBackgroundJobs(jobs);
  const summaryParts = [
    summary.downloads > 0
      ? t("backgroundJobs.summaryDownloads", { count: summary.downloads })
      : null,
    summary.active > 0 ? t("backgroundJobs.summaryActive", { count: summary.active }) : null,
    summary.failed > 0 ? t("backgroundJobs.summaryFailed", { count: summary.failed }) : null,
  ].filter((part): part is string => part !== null);
  const summaryText = summaryParts.join(" · ");
  const triggerLabel = summaryText
    ? `${t("backgroundJobs.trayLabel")}: ${summaryText}`
    : t("backgroundJobs.trayLabel");

  const handleDownload = async (jobId: string) => {
    if (!onDownload) return;
    setDownloadingId(jobId);
    try {
      await onDownload(jobId);
    } catch (err) {
      notify.error(t("backgroundJobs.download"), {
        description: err instanceof Error ? err.message : String(err),
      });
      // The download route clears hasDownload when the artifact is gone; refresh so the
      // stale download affordance disappears.
      onRefresh?.();
    } finally {
      setDownloadingId(null);
    }
  };

  const handleCancel = async (jobId: string) => {
    if (!onCancel) return;
    setCancelingId(jobId);
    try {
      await onCancel(jobId);
    } catch (err) {
      notify.error(t("backgroundJobs.cancel"), {
        description: err instanceof Error ? err.message : String(err),
      });
    } finally {
      setCancelingId(null);
    }
  };

  return (
    <>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        aria-label={triggerLabel}
        title={triggerLabel}
        onClick={() => setOpen(true)}
        className={cn("relative min-h-11 min-w-11 h-11 w-11 rounded-lg cursor-pointer", className)}
      >
        <Download className="h-5 w-5 text-muted-foreground" aria-hidden="true" />
        {summary.badgeCount > 0 && (
          <Badge
            variant={summary.badgeTone}
            data-testid="background-jobs-badge"
            aria-hidden="true"
            size="sm"
            className="absolute -top-2 -end-2.5 h-4 min-w-4 justify-center rounded-full px-1 text-3xs leading-none tabular-nums shadow-none ring-2 ring-card"
          >
            {summary.badgeCount > 99 ? "99+" : summary.badgeCount}
          </Badge>
        )}
      </Button>

      {open && (
        <FormModal
          open={open}
          onClose={() => setOpen(false)}
          title={t("backgroundJobs.panelTitle")}
          size="sm"
          footer={
            <div className="flex w-full justify-end">
              <Button
                type="button"
                variant="outline"
                onClick={() => setOpen(false)}
                className="w-full sm:w-auto min-h-11 cursor-pointer"
              >
                {t("common.close")}
              </Button>
            </div>
          }
        >
          <div className="space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0 flex-1 space-y-1">
                <p className="text-sm text-muted-foreground">{t("backgroundJobs.panelDesc")}</p>
                {summaryText && (
                  <p className="text-sm font-medium" data-testid="background-jobs-summary">
                    {summaryText}
                  </p>
                )}
              </div>
              {onRefresh && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={onRefresh}
                  className="min-h-11 shrink-0 inline-flex items-center gap-1 rounded-lg px-2 py-2 text-xs font-medium shadow-none cursor-pointer"
                >
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  {t("backgroundJobs.refresh")}
                </Button>
              )}
            </div>
            {jobs.length === 0 && (
              <p className="rounded-xl border border-dashed border-border px-3 py-6 text-center text-sm text-muted-foreground">
                {t("backgroundJobs.empty")}
              </p>
            )}
            <ul className="space-y-2 max-h-80 overflow-y-auto">
              {jobs.map((job) => (
                <BackgroundJobRow
                  key={job.id}
                  job={job}
                  downloadingId={downloadingId}
                  cancelingId={cancelingId}
                  onDismiss={onDismiss}
                  onCancel={onCancel}
                  onDownload={onDownload}
                  handleCancel={handleCancel}
                  handleDownload={handleDownload}
                />
              ))}
            </ul>
            {jobs.some(
              (j) => j.status === "completed" || j.status === "failed" || j.status === "cancelled",
            ) &&
              onClearFinished && (
                <Button
                  type="button"
                  variant="link"
                  onClick={onClearFinished}
                  className="min-h-11 px-2 text-xs text-muted-foreground cursor-pointer"
                >
                  {t("backgroundJobs.clearFinished")}
                </Button>
              )}
          </div>
        </FormModal>
      )}
    </>
  );
}
