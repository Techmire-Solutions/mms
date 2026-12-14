import React from "react";
import { Award, Printer, RefreshCw } from "lucide-react";
import {
  formatDate,
  todayISO,
  type AppTranslationKey,
  type CompletionShortfall,
  type Session,
  type SessionCompletionRow,
} from "@mms/contracts";
import {
  DataTable,
  DataTableRowActions,
  type DataTableColumn,
} from "@mms/fe-core/components/data-table";
import { Button } from "@mms/ui";
import { ErrorState } from "@mms/fe-core/components/ErrorState";
import { StatusBadge, type StatusBadgeConfigItem } from "@mms/fe-core/components/StatusBadge";
import { SEMANTIC_BADGE } from "@mms/fe-core/ui/semanticTone";
import { printHtmlDocument } from "../../host/printHtmlDocument";
import { useBrandPalette } from "../../host/BrandingPaletteContext.js";
import { useTranslation } from "@mms/fe-core/i18n";
import { useAcademicTerms } from "../../host/useAcademicTerms";
import { Badge } from "@mms/ui";
import {
  useSessionCompletion,
  useSessionCompletionActions,
} from "../../hooks/useSessionCompletion";
import { completionCertificateHtml } from "../../host/completionCertificateHtml";

type CompletionTableRow = SessionCompletionRow & { id: string };

const SHORTFALL_LABEL: Record<CompletionShortfall, AppTranslationKey> = {
  attendance_below: "sessions.completion.shortfall.attendanceBelow",
  attendance_unknown: "sessions.completion.shortfall.attendanceUnknown",
  exam_not_passed: "sessions.completion.shortfall.examNotPassed",
  exam_missing: "sessions.completion.shortfall.examMissing",
};

/** Session detail → Completion: who met the course criteria, and their certificates. */
export function SessionCompletionTab({
  session,
  canWrite,
  onEdit,
}: {
  session: Session;
  canWrite: boolean;
  onEdit?: () => void;
}): React.JSX.Element {
  const { t } = useTranslation();
  const terms = useAcademicTerms();
  const classTerm = terms.class?.singular || t("sessions.classes.fallbackName");
  const { primary } = useBrandPalette();
  const query = useSessionCompletion(String(session.id));
  const actions = useSessionCompletionActions(String(session.id));
  const rows: CompletionTableRow[] = (query.data ?? []).map((row: any) => ({
    ...row,
    id: row.enrollmentId,
  }));
  const hasCriteria = Boolean(session.minAttendancePct || session.requiresExamPass);
  // Only stored completions may be certified; the table also shows read-time standing.
  const storedCompleted = rows.filter((row: any) => row.status === "completed" && row.completedAt);
  const pendingCertificates = storedCompleted.filter((row: any) => !row.certificateIssuedAt);

  const statusConfig: Record<string, StatusBadgeConfigItem> = {
    completed: { label: t("sessions.completion.status.completed"), cls: SEMANTIC_BADGE.success },
    not_completed: {
      label: t("sessions.completion.status.notCompleted"),
      cls: SEMANTIC_BADGE.warning,
    },
  };
  const badge = (row: SessionCompletionRow) => (
    <StatusBadge status={row.status} config={statusConfig} size="sm" />
  );
  const print = (targets: SessionCompletionRow[]) => {
    const period = `${formatDate(session.startDate)} – ${formatDate(session.endDate)}`;
    const html = targets
      .map((row: any) =>
        completionCertificateHtml({
          heading: t("sessions.completion.certificate.heading"),
          statement: t("sessions.completion.certificate.statement"),
          recipientName: row.studentName,
          courseName: session.name,
          period,
          issuedLabel: t("sessions.completion.certificate.issuedOn"),
          issuedOn: row.certificateIssuedAt?.slice(0, 10) || todayISO(),
          accent: primary,
        }),
      )
      .join("");
    printHtmlDocument(t("sessions.completion.certificate.heading"), html);
  };
  const issueAndPrint = async (targets: SessionCompletionRow[]) => {
    const pending = targets
      .filter((row: any) => !row.certificateIssuedAt)
      .map((row: any) => row.enrollmentId);
    if (pending.length > 0) {
      const issued = await actions.issueCertificates(pending);
      // The action already toasted the failure; never print a certificate that was not issued.
      if (issued.length === 0) return;
    }
    print(targets);
  };

  const columns: DataTableColumn<CompletionTableRow>[] = [
    {
      id: "student",
      kind: "person",
      label: t("sessions.completion.student"),
      fixed: true,
      render: (row: any) => <span className="font-medium">{row.studentName}</span>,
    },
    {
      id: "class",
      label: classTerm,
      width: 140,
      render: (row: any) => row.className,
    },
    {
      id: "attendance",
      label: t("sessions.completion.attendance"),
      width: 120,
      render: (row: any) => (row.attendancePct === null ? "—" : `${row.attendancePct}%`),
    },
    {
      id: "exam",
      label: t("sessions.completion.exam"),
      width: 120,
      render: (row: any) =>
        row.examsPassed === null
          ? "—"
          : row.examsPassed
            ? t("sessions.completion.examPassed")
            : t("sessions.completion.examNotPassed"),
    },
    { id: "status", label: t("common.status"), width: 140, render: badge },
    {
      id: "shortfalls",
      label: t("sessions.completion.shortfalls"),
      width: 220,
      render: (row: any) =>
        row.shortfalls.length > 0 ? (
          <span className="flex flex-wrap gap-1">
            {row.shortfalls.map((code: any) => (
              <Badge key={code} as="span" tone="warning" size="sm">
                {t(SHORTFALL_LABEL[code as keyof typeof SHORTFALL_LABEL])}
              </Badge>
            ))}
          </span>
        ) : (
          "—"
        ),
    },
    {
      id: "certificate",
      label: t("sessions.completion.certificateColumn"),
      width: 140,
      render: (row: any) => (row.certificateIssuedAt ? formatDate(row.certificateIssuedAt) : "—"),
    },
  ];

  if (query.isError)
    return (
      <ErrorState
        title={t("sessions.completion.loadFailed")}
        onRetry={() => void query.refetch()}
      />
    );

  return (
    <div className="space-y-3">
      {hasCriteria ? (
        <div className="space-y-1">
          <p className="text-pretty text-sm text-muted-foreground">
            {t("sessions.completion.criteriaSummary", {
              attendance: session.minAttendancePct ? `${session.minAttendancePct}%` : "—",
              exam: session.requiresExamPass ? t("common.yes") : t("common.no"),
            })}
          </p>
          {storedCompleted.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              {t("sessions.completion.evaluateFirst")}
            </p>
          ) : null}
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-warning/40 bg-warning/10 px-3 py-2">
          <p className="text-pretty text-sm text-muted-foreground">
            {t("sessions.completion.noCriteria")}
          </p>
          {canWrite && onEdit ? (
            <Button type="button" size="sm" variant="outline" className="min-h-11" onClick={onEdit}>
              {t("common.edit")}
            </Button>
          ) : null}
        </div>
      )}
      {canWrite ? (
        <div className="flex flex-wrap items-center justify-end gap-2">
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="min-h-11 gap-1.5"
            disabled={actions.isPending || !hasCriteria}
            onClick={() => void actions.evaluate()}
          >
            <RefreshCw className="size-4" aria-hidden />
            {t("sessions.completion.evaluate")}
          </Button>
          <Button
            type="button"
            size="sm"
            className="min-h-11 gap-1.5"
            disabled={actions.isPending || pendingCertificates.length === 0}
            onClick={() => void issueAndPrint(storedCompleted)}
          >
            <Award className="size-4" aria-hidden />
            {t("sessions.completion.issueAll", { count: pendingCertificates.length })}
          </Button>
        </div>
      ) : null}

      <DataTable
        tableId="sessions.detail.completion"
        label={t("sessions.completion.tableLabel")}
        data={rows}
        columns={columns}
        isLoading={query.isLoading}
        // Seven columns never fit the drawer; cards are the right default, table stays available.
        defaultViewMode="cards"
        card={{ title: (row: any) => row.studentName, badge }}
        renderRowActions={(row: any) =>
          row.status === "completed" &&
          (row.certificateIssuedAt || (canWrite && hasCriteria && Boolean(row.completedAt))) ? (
            <DataTableRowActions
              triggerLabel={t("common.actionsFor", { name: row.studentName })}
              actions={[
                {
                  id: "print",
                  label: `${t("sessions.completion.printCertificate")} ${row.studentName}`,
                  icon: Printer,
                  onClick: () =>
                    void (canWrite && hasCriteria && row.completedAt
                      ? issueAndPrint([row])
                      : print([row])),
                  disabled: actions.isPending,
                },
              ]}
            />
          ) : null
        }
      />
    </div>
  );
}
