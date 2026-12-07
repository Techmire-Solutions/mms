import { useMemo, useState } from "react";
import { TrendingUp, TrendingDown, ArrowUpDown, AlertTriangle } from "lucide-react";
import { ModuleFilterDropdown, ModuleFilterRadioGroup } from "@mms/ui/app/ModuleFiltersMenuButton";
import { Alert } from "@mms/ui";
import { centsToMoney, type JournalEntry, type Account } from "../index";
import { ModuleCommandMetricsGrid } from "@mms/fe-core/components/ModuleCommandMetricsGrid";
import { ModuleWorkToolbar } from "@mms/fe-core/components/ModuleWorkToolbar";
import { buildDataTableRegistry, toColumnCustomizer } from "@mms/fe-core/components/data-table";
import { useModuleColumnLayout } from "@mms/fe-core/hooks/useModuleColumnLayout";
import { useWorkDirectoryViewMode } from "@mms/fe-core/tenant";
import { useTranslation } from "@mms/fe-core/i18n";
import { useAccountingCurrency } from "../hooks/useAccountingCurrency";

import {
  buildCashbookRows,
  countCashbookRowsByType,
  resolveCashAccountIds,
  sumCashbookTotals,
  type EntryType,
} from "../index";
import { CashbookViewTable } from "./CashbookViewTable";
import { useCashbookColumns, type CashbookVoucherAction } from "./useCashbookColumns";

interface CashbookViewProps {
  entries: JournalEntry[];
  accounts: Account[];
  /**
   * Cash/bank account configured in Setup → posting rules, when the caller has
   * it. It is always treated as cash even if its code/name look nothing like it.
   */
  configuredCashAccountId?: string | null;
  pageScopeLabel?: string;
  voucher?: CashbookVoucherAction;
}

export function CashbookView({
  entries,
  accounts,
  configuredCashAccountId,
  pageScopeLabel,
  voucher,
}: CashbookViewProps) {
  const { t } = useTranslation();
  const { formatCurrency } = useAccountingCurrency();
  const [search, setSearch] = useState("");
  const [filterType, setFilterType] = useState<EntryType | "all">("all");
  const { viewMode, setViewMode } = useWorkDirectoryViewMode();
  const { columns } = useCashbookColumns(formatCurrency, voucher);
  const tenantRegistry = useMemo(() => buildDataTableRegistry(columns), [columns]);
  const columnLayout = useModuleColumnLayout({ moduleId: "accounting.cashbook", tenantRegistry });

  /**
   * Cash accounts are resolved from the chart itself (Asset accounts whose
   * code/subtype/name say cash or bank) instead of the seed chart's literal ids,
   * which only existed for workspaces seeded with that exact chart.
   */
  const cashAccountIds = (() => resolveCashAccountIds(accounts, configuredCashAccountId))();

  const rows = (() => buildCashbookRows(entries, search, filterType, t, { cashAccountIds }))();
  const countByType = (() => countCashbookRowsByType(rows))();

  /**
   * Totals are summed in integer cents (see `sumCashbookTotals`) and converted
   * exactly once — currency is money, and a float reduce can turn 0.1 + 0.2 into
   * 0.30000000000000004 in the figures the user reconciles against.
   */
  const { totalIn, totalOut, balance } = (() => {
    const { totalInCents, totalOutCents, balanceCents } = sumCashbookTotals(rows);
    return {
      totalIn: centsToMoney(totalInCents),
      totalOut: centsToMoney(totalOutCents),
      balance: centsToMoney(balanceCents),
    };
  })();

  return (
    <div className="space-y-4">
      {pageScopeLabel && (
        <p className="m-0 text-xs text-muted-foreground" role="status">
          {pageScopeLabel}
        </p>
      )}
      <section aria-label={t("accounting.cashbook.summaryAria")}>
        <ModuleCommandMetricsGrid
          items={[
            {
              icon: TrendingUp,
              label: t("accounting.cashbook.moneyIn"),
              value: formatCurrency(totalIn),
              accent: "success",
            },
            {
              icon: TrendingDown,
              label: t("accounting.cashbook.moneyOut"),
              value: formatCurrency(totalOut),
              accent: "destructive",
            },
            {
              icon: ArrowUpDown,
              label: t("accounting.cashbook.netBalance"),
              value: formatCurrency(Math.abs(balance)),
              accent: balance >= 0 ? "success" : "destructive",
            },
          ]}
        />
      </section>

      {/*
        Classification is only as good as the chart: say so out loud rather than
        rendering a silently empty or all-transfer cashbook.
      */}
      {cashAccountIds.size === 0 && (
        <Alert density="compact" description={t("accounting.cashbook.noCashAccount")} />
      )}
      {countByType.unclassified > 0 && (
        <p
          role="status"
          className="flex items-start gap-2 rounded-xl border border-border bg-muted/30 px-3 py-2 text-xs font-semibold text-muted-foreground m-0"
        >
          <AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0" aria-hidden="true" />
          {t("accounting.cashbook.unclassifiedCount", { count: countByType.unclassified })}
        </p>
      )}

      <ModuleWorkToolbar
        regionLabel={t("accounting.cashbook.filterAria")}
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder={t("reports.widgets.searchRecords")}
        searchId="cashbook-search"
        searchShortcutHint={false}
        hasActiveFilters={search.length > 0 || filterType !== "all"}
        onClearFilters={() => {
          setSearch("");
          setFilterType("all");
        }}
        clearFiltersLabel={t("common.clearFilters")}
        filterButton={
          // Entry type is a facet: it lives in the Filters menu, never as a pill row.
          <ModuleFilterDropdown
            label={t("common.filters")}
            activeCount={filterType === "all" ? 0 : 1}
            clearLabel={t("common.clearFilters")}
            onClear={() => setFilterType("all")}
          >
            <ModuleFilterRadioGroup
              label={t("accounting.cashbook.filterAria")}
              options={[
                { value: "all", label: t("accounting.cashbook.all") },
                { value: "in", label: t("accounting.cashbook.moneyIn") },
                { value: "out", label: t("accounting.cashbook.moneyOut") },
                { value: "transfer", label: t("accounting.cashbook.transfers") },
                { value: "unclassified", label: t("accounting.cashbook.unclassified") },
              ]}
              value={filterType}
              onValueChange={(value) => setFilterType(value as EntryType | "all")}
            />
          </ModuleFilterDropdown>
        }
        viewModeToggle={{ viewMode, onViewModeChange: setViewMode }}
        columnCustomizer={toColumnCustomizer(columnLayout)}
      />

      <CashbookViewTable
        rows={rows}
        totalIn={totalIn}
        totalOut={totalOut}
        formatCurrency={formatCurrency}
        viewMode={viewMode}
        columnLayout={columnLayout}
        voucher={voucher}
      />
    </div>
  );
}
