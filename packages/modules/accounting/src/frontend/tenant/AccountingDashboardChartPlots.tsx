import React from "react";
import { BarChart, Bar, XAxis, YAxis, Tooltip, PieChart, Pie, Cell } from "recharts";
import { SafeResponsiveContainer } from "@mms/ui/app/SafeResponsiveContainer";
import { ChartGrid, chartAxisTick, chartTooltipStyle } from "@mms/ui/app/ChartGrid";

export interface RevenueExpensesChartProps {
  monthlyData: Array<{ month: string; revenue: number; expenses: number }>;
  primary: string;
  secondary: string;
  isRtl: boolean;
  formatCurrency: (amount: number) => string;
  revenueLabel: string;
  expensesLabel: string;
}

/**
 * Recharts bar plot for the accounting dashboard.
 *
 * Split from `AccountingDashboardCharts` so the page ships its cards, legend and
 * accessible data table first; the chart runtime streams in behind Suspense.
 */
export function RevenueExpensesChart({
  monthlyData,
  primary,
  secondary,
  isRtl,
  formatCurrency,
  revenueLabel,
  expensesLabel,
}: RevenueExpensesChartProps): React.JSX.Element {
  return (
    <SafeResponsiveContainer height={200}>
      <BarChart data={monthlyData} barGap={4}>
        <ChartGrid />
        <XAxis dataKey="month" tick={chartAxisTick(11)} reversed={isRtl} />
        <YAxis
          tick={chartAxisTick(11)}
          tickFormatter={(val) =>
            val === 0
              ? formatCurrency(0)
              : val >= 1000 || val <= -1000
                ? `${formatCurrency(Math.round(val / 1000))}k`
                : formatCurrency(val)
          }
        />
        <Tooltip
          formatter={(val) => (val !== undefined ? formatCurrency(Number(val)) : "")}
          contentStyle={chartTooltipStyle()}
        />
        <Bar dataKey="revenue" name={revenueLabel} fill={primary} radius={[4, 4, 0, 0]} />
        <Bar dataKey="expenses" name={expensesLabel} fill={secondary} radius={[4, 4, 0, 0]} />
      </BarChart>
    </SafeResponsiveContainer>
  );
}

export interface ExpenseBreakdownChartProps {
  expenseBreakdown: Array<{ name: string; value: number }>;
  pieColors: readonly string[];
  formatCurrency: (amount: number) => string;
}

export function ExpenseBreakdownChart({
  expenseBreakdown,
  pieColors,
  formatCurrency,
}: ExpenseBreakdownChartProps): React.JSX.Element {
  return (
    <SafeResponsiveContainer height={150}>
      <PieChart>
        <Pie
          data={expenseBreakdown}
          cx="50%"
          cy="50%"
          innerRadius={40}
          outerRadius={65}
          dataKey="value"
          paddingAngle={2}
        >
          {expenseBreakdown.map((_, index) => (
            <Cell key={index} fill={pieColors[index % pieColors.length]} />
          ))}
        </Pie>
        <Tooltip
          formatter={(val) => (val !== undefined ? formatCurrency(Number(val)) : "")}
          contentStyle={chartTooltipStyle()}
        />
      </PieChart>
    </SafeResponsiveContainer>
  );
}
