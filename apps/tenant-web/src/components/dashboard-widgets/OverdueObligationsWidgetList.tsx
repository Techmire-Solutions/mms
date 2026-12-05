import React from "react";
import { Link } from "react-router-dom";
import { Scale } from "lucide-react";
import { ROUTES } from "@mms/fe-core/config/routes";
import { useTranslation } from "@mms/fe-core/i18n";
import { DateText } from "@mms/ui/app/DateText";
import { formatMoney, formatDate } from "@mms/contracts";
import { UserAvatar } from "@mms/ui/app/UserAvatar";
import { EmptyState } from "@mms/ui";
import { SearchBar } from "@mms/fe-core/components/SearchBar";
import { ListPagination } from "@mms/fe-core/components/ListPagination";
import { ModuleTableHeaderCell } from "@mms/fe-core/components/ModuleTableHeaderCell";
import { Table, TableHeader, TableBody, TableRow, TableCell } from "@mms/ui";
import {
  OverdueUrgencyBadge,
  OverdueRemindButton,
  type OverdueStudent,
} from "@/components/dashboard-widgets/OverdueObligationsWidgetParts";
import { OverdueObligationsWidgetMobileList } from "@/components/dashboard-widgets/OverdueObligationsWidgetMobileList";

export interface OverdueObligationsWidgetListProps {
  expanded: boolean;
  searchQuery: string;
  onSearchChange: (value: string) => void;
  paginatedStudents: OverdueStudent[];
  students: Array<{ id: string | number; phone?: string | null }>;
  remindedIds: Set<string>;
  canWriteMessaging: boolean;
  activeCurrencyCode: string;
  currentPage: number;
  totalPages: number;
  onPageChange: (page: number) => void;
  onRemind: (overdueStudent: OverdueStudent) => void;
}

export function OverdueObligationsWidgetList({
  expanded,
  searchQuery,
  onSearchChange,
  paginatedStudents,
  students,
  remindedIds,
  canWriteMessaging,
  activeCurrencyCode,
  currentPage,
  totalPages,
  onPageChange,
  onRemind,
}: OverdueObligationsWidgetListProps): React.ReactElement | null {
  const { t } = useTranslation();

  const studentsById = (() => new Map(students.map((entry) => [String(entry.id), entry])))();

  if (!expanded) return null;

  return (
    <>
      <div className="p-3 px-6 border-b border-border/40 flex items-center gap-2 bg-muted/10">
        <SearchBar
          placeholder={t("dashboard.widgets.searchStudents")}
          value={searchQuery}
          onChange={onSearchChange}
          className="flex-1 max-w-sm"
        />
      </div>

      <div className="space-y-3 p-3 md:hidden">
        <OverdueObligationsWidgetMobileList
          paginatedStudents={paginatedStudents}
          students={students}
          remindedIds={remindedIds}
          canWriteMessaging={canWriteMessaging}
          activeCurrencyCode={activeCurrencyCode}
          onRemind={onRemind}
          t={t}
        />
      </div>

      <div className="hidden overflow-x-auto md:block">
        <Table className="w-full text-sm">
          <TableHeader sticky>
            <TableRow className="border-b border-border/45 bg-muted/30 hover:bg-muted/30">
              <ModuleTableHeaderCell columnKey="student" className="px-5 py-3 select-none">
                {t("hasanat.columns.redemption.student")}
              </ModuleTableHeaderCell>
              <ModuleTableHeaderCell
                columnKey="obligation"
                className="hidden px-3 py-3 select-none"
              >
                {t("nav.obligations")}
              </ModuleTableHeaderCell>
              <ModuleTableHeaderCell columnKey="dueDate" noWrap className="px-3 py-3 select-none">
                {t("finance.columns.dueDate")}
              </ModuleTableHeaderCell>
              <ModuleTableHeaderCell
                columnKey="amount"
                noWrap
                variant="currency"
                className="px-3 py-3 select-none"
              >
                {t("finance.columns.amount")}
              </ModuleTableHeaderCell>
              <ModuleTableHeaderCell
                columnKey="status"
                noWrap
                variant="badge"
                className="px-3 py-3 select-none"
              >
                {t("hasanat.columns.distribution.status")}
              </ModuleTableHeaderCell>
              {canWriteMessaging && (
                <ModuleTableHeaderCell
                  columnKey="actions"
                  noWrap
                  variant="action"
                  className="px-3 py-3 select-none"
                >
                  {t("common.actions")}
                </ModuleTableHeaderCell>
              )}
            </TableRow>
          </TableHeader>
          <TableBody className="divide-y divide-border/50">
            {paginatedStudents.length === 0 ? (
              <TableRow>
                <TableCell colSpan={canWriteMessaging ? 5 : 4} className="p-0">
                  <EmptyState
                    title={t("finance.report.noInvoicesMatch")}
                    compact
                    icon={null}
                    className="select-none"
                  />
                </TableCell>
              </TableRow>
            ) : (
              paginatedStudents.map((overdueStudent) => {
                const reminded = remindedIds.has(overdueStudent.id);
                const student = studentsById.get(String(overdueStudent.id));
                const hasPhone = Boolean(student?.phone);
                return (
                  <TableRow
                    key={`${overdueStudent.id}-${overdueStudent.dueDate}-${overdueStudent.amount}`}
                    className="hover:bg-muted/20 transition-colors"
                  >
                    <TableCell className="px-5 py-3">
                      <div className="flex items-center gap-2 min-w-0">
                        <UserAvatar
                          id={overdueStudent.id}
                          name={overdueStudent.name}
                          size="sm"
                          className="shrink-0"
                        />
                        <span
                          title={overdueStudent.name}
                          className="font-semibold text-foreground text-xs truncate"
                        >
                          {overdueStudent.name}
                        </span>
                      </div>
                    </TableCell>
                    <TableCell truncate className="hidden px-3 py-3">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <Scale
                          className="w-3.5 h-3.5 text-muted-foreground shrink-0"
                          aria-hidden="true"
                        />
                        <span
                          title={overdueStudent.obligationType}
                          className="text-xs text-foreground font-medium truncate max-w-36"
                        >
                          {overdueStudent.obligationType}
                        </span>
                      </div>
                    </TableCell>
                    <TableCell noWrap className="px-3 py-3">
                      <div>
                        <p className="text-xs text-foreground font-semibold m-0 whitespace-nowrap tabular-nums">
                          <DateText>{formatDate(overdueStudent.dueDate)}</DateText>
                        </p>
                        <p className="text-xs text-destructive font-bold mt-0.5 m-0 whitespace-nowrap uppercase tracking-wide tabular-nums">
                          {t("dashboard.widgets.daysOverdue", {
                            count: overdueStudent.daysOverdue,
                          })}
                        </p>
                      </div>
                    </TableCell>
                    <TableCell variant="currency" noWrap className="px-3 py-3">
                      <span className="text-xs font-bold text-foreground">
                        {formatMoney(
                          overdueStudent.amount,
                          overdueStudent.currency || activeCurrencyCode,
                          { useSymbol: true },
                        )}
                      </span>
                    </TableCell>
                    <TableCell variant="badge" noWrap className="px-3 py-3">
                      <OverdueUrgencyBadge daysOverdue={overdueStudent.daysOverdue} t={t} />
                    </TableCell>
                    {canWriteMessaging && (
                      <TableCell variant="action" noWrap className="px-3 py-3">
                        <OverdueRemindButton
                          overdueStudent={overdueStudent}
                          reminded={reminded}
                          hasPhone={hasPhone}
                          onRemind={onRemind}
                          t={t}
                        />
                      </TableCell>
                    )}
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </div>

      <footer className="px-5 py-3.5 border-t border-border/45 flex flex-wrap items-center justify-between gap-2 bg-muted/10 select-none">
        <div className="flex flex-wrap items-center gap-4">
          <p className="text-xs font-bold text-success/90 uppercase tracking-wider m-0">
            {remindedIds.size > 0 &&
              t("dashboard.widgets.remindersSent", { count: remindedIds.size })}
          </p>
          <ListPagination
            variant="compact"
            page={currentPage}
            total={totalPages}
            limit={1}
            onPageChange={onPageChange}
          />
        </div>
        <Link
          to={ROUTES.finance}
          className="inline-flex min-h-11 items-center text-xs font-bold text-primary hover:underline"
        >
          {t("dashboard.widgets.viewAllOutstanding")}
        </Link>
      </footer>
    </>
  );
}
