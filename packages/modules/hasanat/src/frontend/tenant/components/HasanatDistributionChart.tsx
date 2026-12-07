import React from "react";
import { PieChart, Pie, Cell, Tooltip } from "recharts";
import { SafeResponsiveContainer } from "@mms/ui/app/SafeResponsiveContainer";
import { chartTooltipStyle } from "@mms/ui/app/ChartGrid";
import { useTranslation } from "@mms/fe-core/i18n";

export interface HasanatDistributionDatum {
  name: string;
  value: number;
  color: string;
}

export interface HasanatDistributionChartProps {
  data: HasanatDistributionDatum[];
}

/**
 * Card-distribution donut for the Hasanat dashboard.
 *
 * Split out of `HasanatDashboard` and loaded with `React.lazy` so the Recharts
 * runtime (~528 KB raw / ~146 KB gzip) streams in after the KPI strip and
 * progress bars paint instead of blocking the page's first render.
 */
export default function HasanatDistributionChart({
  data,
}: HasanatDistributionChartProps): React.JSX.Element {
  const { t } = useTranslation();
  return (
    <SafeResponsiveContainer height={130}>
      <PieChart>
        <Pie
          data={data}
          cx="50%"
          cy="50%"
          innerRadius={38}
          outerRadius={58}
          dataKey="value"
          paddingAngle={3}
        >
          {data.map((entry) => (
            <Cell key={entry.name} fill={entry.color} />
          ))}
        </Pie>
        <Tooltip
          formatter={(value) => [t("hasanat.dashboard.cardsCount", { count: Number(value) }), ""]}
          contentStyle={chartTooltipStyle()}
        />
      </PieChart>
    </SafeResponsiveContainer>
  );
}
