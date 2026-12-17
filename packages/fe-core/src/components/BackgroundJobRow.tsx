import React from "react";
import { Download, Loader2, CheckCircle2, AlertCircle, X, Ban, Square } from "lucide-react";
import { Button } from "@mms/ui";
import { type AppTranslationKey, type BackgroundJobRecord, formatDateTime } from "@mms/contracts";
import { useTranslation } from "../i18n/index.js";

type ModuleLabelKey =
  | "backgroundJobs.module.contacts"
  | "backgroundJobs.module.students"
  | "backgroundJobs.module.accounting"
  | "backgroundJobs.module.obligations";

function moduleLabel(moduleId: string, t: (key: AppTranslationKey) => string): string {
  const keyMap: Record<string, ModuleLabelKey> = {
    contacts: "backgroundJobs.module.contacts",
    students: "backgroundJobs.module.students",
    accounting: "backgroundJobs.module.accounting",
    obligations: "backgroundJobs.module.obligations",
  };
  const key = keyMap[moduleId];
  return key ? t(key) : moduleId;
}

export interface BackgroundJobRowProps {
  job: BackgroundJobRecord;
  downloadingId: string | null;
  cancelingId: string | null;
  onDismiss?: (id: string) => void;
  onCancel?: (jobId: string) => Promise<void> | void;
  onDownload?: (jobId: string) => Promise<void>;
  handleCancel: (jobId: string) => Promise<void>;
  handleDownload: (jobId: string) => Promise<void>;
}

/** One job entry in the Downloads & jobs panel. */
export function BackgroundJobRow({
  job,
  downloadingId,
  cancelingId,
  onDismiss,
  onCancel,
  onDownload,
  handleCancel,
  handleDownload,
}: BackgroundJobRowProps): React.JSX.Element {
  const { t } = useTranslation();
  const pct =
    job.progress && job.progress.total > 0
      ? Math.round((job.progress.current / job.progress.total) * 100)
      : null;
  const processedCount = job.progress && job.progress.total === 0 ? job.progress.current : null;
  return (
    <li className="flex items-start justify-between gap-3 rounded-xl border border-border px-3 py-2.5 text-sm">
      <div className="flex items-start gap-2 min-w-0">
        {job.status === "running" || job.status === "pending" ? (
          <Loader2
            className="w-4 h-4 shrink-0 animate-spin motion-reduce:animate-none mt-0.5 text-info"
            aria-hidden="true"
          />
        ) : job.status === "failed" ? (
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-destructive" aria-hidden="true" />
        ) : job.status === "cancelled" ? (
          <Ban className="w-4 h-4 shrink-0 mt-0.5 text-muted-foreground" aria-hidden="true" />
        ) : (
          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-primary" aria-hidden="true" />
        )}
        <div className="min-w-0">
          <p className="font-medium truncate">{job.label}</p>
          <p className="text-xs text-muted-foreground mt-0.5">
            {moduleLabel(job.moduleId, t)}
            {" · "}
            {formatDateTime(job.createdAt)}
            {pct != null ? ` · ${pct}%` : ""}
            {processedCount != null && processedCount > 0
              ? ` · ${t("backgroundJobs.rowsProcessed", { count: processedCount })}`
              : ""}
            {job.cancelRequestedAt && (job.status === "running" || job.status === "pending")
              ? ` · ${t("backgroundJobs.cancelling")}`
              : ""}
            {job.status === "cancelled" ? ` · ${t("backgroundJobs.cancelled")}` : ""}
          </p>
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-1">
        {(job.status === "pending" || job.status === "running") &&
          onCancel &&
          !job.cancelRequestedAt && (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => void handleCancel(job.id)}
              disabled={cancelingId === job.id}
              className="shadow-none cursor-pointer disabled:cursor-not-allowed min-h-11 min-w-11"
              aria-label={t("backgroundJobs.cancel")}
            >
              {cancelingId === job.id ? (
                <Loader2
                  className="w-3.5 h-3.5 animate-spin motion-reduce:animate-none"
                  aria-hidden="true"
                />
              ) : (
                <Square className="w-3.5 h-3.5" aria-hidden="true" />
              )}
            </Button>
          )}
        {job.status === "completed" && job.hasDownload && onDownload && (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={() => void handleDownload(job.id)}
            disabled={downloadingId === job.id}
            className="text-primary shadow-none cursor-pointer disabled:cursor-not-allowed min-h-11 min-w-11"
            aria-label={t("backgroundJobs.download")}
          >
            {downloadingId === job.id ? (
              <Loader2
                className="w-3.5 h-3.5 animate-spin motion-reduce:animate-none"
                aria-hidden="true"
              />
            ) : (
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
            )}
          </Button>
        )}
        {job.status !== "running" && job.status !== "pending" && onDismiss && (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={() => onDismiss(job.id)}
            className="shadow-none cursor-pointer min-h-11 min-w-11"
            aria-label={t("backgroundJobs.dismiss")}
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </Button>
        )}
      </div>
    </li>
  );
}
