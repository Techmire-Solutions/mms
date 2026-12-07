import React from "react";
import { Card } from "@mms/ui";
import { EmptyState } from "@mms/ui";
import { CARD_STRIPE_INSET } from "@mms/fe-core/ui/semanticTone";
import { cn } from "@mms/ui";
import { isRtlLanguage } from "@mms/contracts";
import { useTranslation } from "@mms/fe-core/i18n";

// Recharts is deferred: cards, legend and the sr-only table paint first.
const RevenueExpensesChart = React.lazy(() =>
  import("./AccountingDashboardChartPlots").then((m) => ({ default: m.RevenueExpensesChart })),
);
const ExpenseBreakdownChart = React.lazy(() =>
  import("./AccountingDashboardChartPlots").then((m) => ({ default: m.ExpenseBreakdownChart })),
);
export interface ExpenseBreakdownItem {
  name: string;
  value: number;
}

export interface AccountingDashboardChartsProps {
  monthlyData: Array<{ month: string; revenue: number; expenses: number }>;
  expenseBreakdown: ExpenseBreakdownItem[];
  primary: string;
  secondary: string;
  pieColors: readonly string[];
  formatCurrency: (amount: number) => string;
}

export function AccountingDashboardCharts({
  monthlyData,
  expenseBreakdown,
  primary,
  secondary,
  pieColors,
  formatCurrency,
}: AccountingDashboardChartsProps) {
  const { t, language } = useTranslation();
  // Charts follow the page direction: in ar/ur/fa the time axis and legend read
  // right-to-left like the surrounding text, instead of always left-to-right.
  const isRtl = isRtlLanguage(language);
  const legendItems = isRtl ? [...expenseBreakdown].reverse() : expenseBreakdown;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
      <Card accentColor="primary" className={cn("lg:col-span-2 p-5", CARD_STRIPE_INSET)}>
        <h3 className="text-sm font-bold text-foreground mb-4 m-0">
          {t("accounting.dashboard.revenueVsExpenses")}
        </h3>
        {monthlyData.length === 0 ? (
          <EmptyState
            title={t("accounting.dashboard.noPostedData")}
            compact
            icon={null}
            className="h-48"
          />
        ) : (
          <>
            <div aria-hidden="true">
              <React.Suspense
                fallback={<div className="h-[200px] w-full animate-pulse rounded-lg bg-muted/40" />}
              >
                <RevenueExpensesChart
                  monthlyData={monthlyData}
                  primary={primary}
                  secondary={secondary}
                  isRtl={isRtl}
                  formatCurrency={formatCurrency}
                  revenueLabel={t("accounting.dashboard.revenue")}
                  expensesLabel={t("accounting.dashboard.expenses")}
                />
              </React.Suspense>
            </div>
            {/* intentional: sr-only accessible data table for the Recharts BarChart (WCAG 1.1.1).
                Do NOT migrate to WorkBatchTable — this is an invisible a11y annotation that must
                remain co-located with the chart and visually hidden via the .sr-only class. */}
            <table className="sr-only">
              <caption>{t("accounting.dashboard.revenueVsExpensesTable")}</caption>
              <thead>
                <tr>
                  <th scope="col">{t("accounting.columns.journal.date")}</th>
                  <th scope="col">{t("accounting.dashboard.revenue")}</th>
                  <th scope="col">{t("accounting.dashboard.expenses")}</th>
                </tr>
              </thead>
              <tbody>
                {monthlyData.map((month) => (
                  <tr key={month.month}>
                    <th scope="row">{month.month}</th>
                    <td>{formatCurrency(month.revenue)}</td>
                    <td>{formatCurrency(month.expenses)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}
      </Card>

      <Card accentColor="info" className={cn("p-5", CARD_STRIPE_INSET)}>
        <h3 className="text-sm font-bold text-foreground mb-4 m-0">
          {t("accounting.dashboard.expenseBreakdown")}
        </h3>
        {expenseBreakdown.length === 0 ? (
          <EmptyState
            title={t("accounting.dashboard.noExpenseData")}
            compact
            icon={null}
            className="h-48"
          />
        ) : (
          <>
            <div aria-hidden="true">
              <React.Suspense
                fallback={<div className="h-[150px] w-full animate-pulse rounded-lg bg-muted/40" />}
              >
                <ExpenseBreakdownChart
                  expenseBreakdown={expenseBreakdown}
                  pieColors={pieColors}
                  formatCurrency={formatCurrency}
                />
              </React.Suspense>
            </div>
            <div className="space-y-1 mt-2">
              {legendItems.map((item, index) => (
                <div
                  key={index}
                  className="flex min-w-0 items-center gap-2 text-xs"
                  aria-label={`${item.name}: ${formatCurrency(item.value)}`}
                >
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-xs"
                    style={{ background: pieColors[index % pieColors.length] }}
                    aria-hidden="true"
                  />
                  <span className="min-w-0 flex-1 truncate text-muted-foreground">{item.name}</span>
                  <span className="shrink-0 font-mono font-semibold text-foreground">
                    {formatCurrency(item.value)}
                  </span>
                </div>
              ))}
            </div>
          </>
        )}
      </Card>
    </div>
  );
}
