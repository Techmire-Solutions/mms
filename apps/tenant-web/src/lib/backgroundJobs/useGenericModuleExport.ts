import { useCallback, useState } from "react";
import {
  buildTenantExportFilename,
  type BackgroundJobRecord,
  type ExportColumn,
} from "@mms/contracts";
import { useOptionalTenant } from "@mms/fe-core/tenant";
import { startServerModuleCsvExport } from "@mms/fe-core/lib/startServerModuleCsvExport";
import { downloadBackgroundJobArtifact } from "@mms/fe-core/backgroundJobs/api";
import { BackgroundJobCancelledError } from "@mms/fe-core/backgroundJobs";
import { notify } from "@mms/fe-core/notify";
import { useTranslation } from "@mms/fe-core/i18n";
import { apiJson } from "@mms/fe-core/api/client";
import { safeAudit } from "@mms/fe-core/lib/safeAudit";

export interface UseGenericModuleExportOptions {
  path: string;
  filename: string;
  label?: string;
  auditPath?: string;
  columns?: ExportColumn[];
  query?: Record<string, unknown>;
  canExport?: boolean;
}

export function useGenericModuleExport({
  path,
  filename,
  label,
  auditPath,
  columns,
  query,
  canExport = true,
}: UseGenericModuleExportOptions) {
  const { t } = useTranslation();
  const [isExporting, setIsExporting] = useState(false);
  const optionalTenant = useOptionalTenant();

  const effectiveTenantName =
    optionalTenant?.workspace?.madrasaName ??
    optionalTenant?.publicBranding?.madrasaName ??
    optionalTenant?.subdomain ??
    null;

  const resolvedFilename = buildTenantExportFilename(effectiveTenantName, filename);

  const handleExport = useCallback(async (): Promise<void> => {
    if (!canExport || isExporting) return;
    setIsExporting(true);
    try {
      const job: BackgroundJobRecord = await startServerModuleCsvExport({
        path,
        body: {
          filename: resolvedFilename,
          label: label ?? t("common.export"),
          columns: columns ? columns.map((c) => ({ id: c.id, label: c.label })) : undefined,
          query,
        },
      });

      if (job.status !== "completed" || !job.hasDownload) {
        throw new Error("Export file not found or expired");
      }
      await downloadBackgroundJobArtifact(job.id, resolvedFilename);

      if (auditPath) {
        safeAudit(
          apiJson(auditPath, {
            method: "POST",
            body: JSON.stringify({
              count: job.progress?.total ?? job.progress?.current ?? 0,
              scope: "all",
            }),
          }),
          "module.export_audit",
        );
      }

      notify.success(t("common.export"));
    } catch (err) {
      if (err instanceof BackgroundJobCancelledError) {
        notify.info(t("backgroundJobs.cancelled"));
        return;
      }
      notify.error(t("common.export"), {
        description: err instanceof Error ? err.message : String(err),
      });
    } finally {
      setIsExporting(false);
    }
  }, [canExport, isExporting, path, resolvedFilename, label, t, columns, query, auditPath]);

  return {
    handleExport,
    isExporting,
  };
}
