import React, { useState } from "react";
import { Star } from "lucide-react";
import { EmptyState } from "@mms/ui";
import { ReportDataGridContainer } from "./ReportDataGridContainer";
import { TableCellLink } from "@mms/ui";
import { ModuleTableHeaderCell } from "@mms/fe-core/components/ModuleTableHeaderCell";
import { Table, TableBody, TableCell, TableHeader, TableRow } from "@mms/ui";
import { WORK_SURFACE_INNER } from "@mms/ui";
import { Badge } from "@mms/ui";
import { StatGrid, StatRow } from "@mms/ui/app/StatGrid";
import { useTranslation } from "@mms/fe-core/i18n";
import type { HasanatReportItem } from "./hasanatReportTypes";
import type { ExportColumn } from "@mms/fe-core/components/ExportToolbar";

interface HasanatDistributionTableProps {
  distribution: HasanatReportItem[];
  selectedFaculty: string | null;
  onToggleFacultyFilter: (faculty: string) => void;
}

export const HasanatDistributionTable = function HasanatDistributionTable({
  distribution,
  selectedFaculty,
  onToggleFacultyFilter,
}: HasanatDistributionTableProps): React.JSX.Element {
  const { t } = useTranslation();
  const headers = (() => [
    { key: "student", label: t("hasanat.report.colStudent"), variant: "text" as const },
    { key: "class", label: t("hasanat.report.colClass"), variant: "text" as const },
    { key: "faculty", label: t("hasanat.report.colFaculty"), variant: "text" as const },
    { key: "distributed", label: t("hasanat.report.colDistributed"), variant: "number" as const },
    { key: "redeemed", label: t("hasanat.report.colRedeemed"), variant: "number" as const },
    { key: "balance", label: t("hasanat.report.colBalance"), variant: "badge" as const },
  ])();

  const exportColumns = (() => [
    { key: "student", header: t("hasanat.report.colStudent") },
    { key: "class", header: t("hasanat.report.colClass") },
    { key: "faculty", header: t("hasanat.report.colFaculty") },
    { key: "distributed", header: t("hasanat.report.colDistributed") },
    { key: "redeemed", header: t("hasanat.report.colRedeemed") },
    { key: "balance", header: t("hasanat.report.colBalance") },
  ])() as ExportColumn[];

  const exportRows = (() =>
    distribution.map((item: any) => ({
      student: item.studentName,
      class: item.class,
      faculty: item.faculty,
      distributed: item.distributed,
      redeemed: item.redeemed,
      balance: item.balance,
    })))();

  const [page, setPage] = useState(1);
  const pageSize = 15;
  const pagedDistribution = (() => distribution.slice((page - 1) * pageSize, page * pageSize))();

  if (distribution.length === 0) {
    return <EmptyState icon={Star} title={t("hasanat.report.noData")} compact />;
  }

  return (
    <ReportDataGridContainer
      title={t("hasanat.report.distributionTitle")}
      columns={exportColumns}
      rows={exportRows}
      moduleId="hasanat"
      page={page}
      total={distribution.length}
      limit={pageSize}
      onPageChange={setPage}
      paginationVariant="range"
      i18nNamespace="hasanat"
    >
      <div className="space-y-3 p-3 md:hidden">
        {pagedDistribution.map((hasanatRow: any) => (
          <article
            key={hasanatRow.studentName}
            className={`${WORK_SURFACE_INNER} space-y-3 p-3 ${selectedFaculty === hasanatRow.faculty ? "ring-1 ring-primary/20" : ""}`}
          >
            <div className="flex min-w-0 items-start justify-between gap-3">
              <div className="flex min-w-0 items-center gap-2">
                <h4
                  className="truncate text-sm font-semibold text-foreground"
                  title={hasanatRow.studentName}
                >
                  {hasanatRow.studentName}
                </h4>
                {hasanatRow.tierName ? (
                  <Badge pill tone="muted" className="shrink-0 text-4xs">
                    {hasanatRow.tierName}
                  </Badge>
                ) : null}
              </div>
              <Badge pill tone={hasanatRow.balance > 0 ? "warning" : "muted"} className="shrink-0">
                {hasanatRow.balance}
              </Badge>
            </div>
            <StatGrid>
              <StatRow
                className="min-w-0"
                label={t("hasanat.report.colClass")}
                value={hasanatRow.class}
              />
              <StatRow
                className="min-w-0"
                label={t("hasanat.report.colFaculty")}
                value={
                  <TableCellLink
                    tap
                    muted
                    toggle
                    selected={selectedFaculty === hasanatRow.faculty}
                    onClick={() => onToggleFacultyFilter(hasanatRow.faculty)}
                  >
                    {hasanatRow.faculty}
                  </TableCellLink>
                }
              />
              <StatRow
                className="min-w-0"
                label={t("hasanat.report.colDistributed")}
                value={hasanatRow.distributed}
                ddClassName="font-semibold text-primary"
              />
              <StatRow
                className="min-w-0"
                label={t("hasanat.report.colRedeemed")}
                value={hasanatRow.redeemed}
                ddClassName="font-semibold text-success"
              />
            </StatGrid>
          </article>
        ))}
      </div>
      <div className="hidden md:block">
        <Table>
          <caption className="sr-only">{t("hasanat.report.distributionTitle")}</caption>
          <TableHeader>
            <TableRow className="border-b border-border bg-muted/30 hover:bg-muted/30">
              {headers.map((header: any) => (
                <ModuleTableHeaderCell
                  key={header.key}
                  columnKey={header.key}
                  variant={header.variant}
                  className="px-3 py-2.5"
                >
                  {header.label}
                </ModuleTableHeaderCell>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody className="divide-y divide-border/50">
            {pagedDistribution.map((hasanatRow: any) => (
              <TableRow
                key={hasanatRow.studentName}
                className={`hover:bg-muted/20 transition-colors ${selectedFaculty === hasanatRow.faculty ? "bg-primary/10" : ""}`}
              >
                <TableCell className="px-3 py-2.5 font-medium">
                  <div className="flex items-center gap-2">
                    <span className="truncate">{hasanatRow.studentName}</span>
                    {hasanatRow.tierName ? (
                      <Badge pill tone="muted" className="shrink-0 text-4xs">
                        {hasanatRow.tierName}
                      </Badge>
                    ) : null}
                  </div>
                </TableCell>
                <TableCell className="px-3 py-2.5 text-muted-foreground">
                  {hasanatRow.class}
                </TableCell>
                <TableCell className="px-3 py-2.5 text-muted-foreground">
                  <TableCellLink
                    muted
                    toggle
                    selected={selectedFaculty === hasanatRow.faculty}
                    onClick={() => onToggleFacultyFilter(hasanatRow.faculty)}
                  >
                    {hasanatRow.faculty}
                  </TableCellLink>
                </TableCell>
                <TableCell
                  variant="number"
                  noWrap
                  className="px-3 py-2.5 font-semibold text-primary"
                >
                  {hasanatRow.distributed}
                </TableCell>
                <TableCell
                  variant="number"
                  noWrap
                  className="px-3 py-2.5 font-semibold text-success"
                >
                  {hasanatRow.redeemed}
                </TableCell>
                <TableCell variant="badge" noWrap className="px-3 py-2.5">
                  <Badge as="span" pill tone={hasanatRow.balance > 0 ? "warning" : "muted"}>
                    {hasanatRow.balance}
                  </Badge>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </ReportDataGridContainer>
  );
};
