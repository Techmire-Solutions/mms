import type { TranslationFunction } from "@mms/fe-core/i18n";

/**
 * Below this many records in the previous window a percentage is noise
 * (1 → 450 reads "+44900%"), so the card shows the absolute change instead.
 */
export const MIN_GROWTH_PERCENT_BASELINE = 5;

export interface GrowthRateDisplay {
  value: string;
  trend: "up" | "down" | "flat";
  sub: string;
}

function signed(n: number): string {
  return n > 0 ? `+${n}` : String(n);
}

/** Growth of new records in the last window versus the one before it. */
export function computeGrowthRate(
  recent: number,
  prior: number,
  t: TranslationFunction,
): GrowthRateDisplay {
  const delta = recent - prior;
  const trend = delta > 0 ? "up" : delta < 0 ? "down" : "flat";
  if (prior === 0) {
    return {
      value: signed(recent),
      trend,
      sub: t("reports.kpi.sub.growthNewLast30d", { count: recent }),
    };
  }
  const sub = t("reports.kpi.sub.growthVsPrevious", { recent, prior });
  if (prior < MIN_GROWTH_PERCENT_BASELINE) {
    return { value: signed(delta), trend, sub };
  }
  const percentage = Math.round((delta / prior) * 100);
  return { value: `${signed(percentage)}%`, trend, sub };
}
