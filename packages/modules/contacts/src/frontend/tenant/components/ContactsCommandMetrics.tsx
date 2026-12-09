import React, { useCallback, useMemo } from "react";
import { Users, Filter, Clock, AlertTriangle, Copy } from "lucide-react";
import { Button } from "@mms/ui";
import { useTranslation } from "@mms/fe-core/i18n";
import { useContactsMetrics } from "../hooks/useContacts";
import { ModuleCommandMetricsGrid } from "@mms/fe-core/components/ModuleCommandMetricsGrid";

export interface ContactsCommandMetricsProps {
  shown?: number;
  pendingCount: number;
  conflictCount: number;
  flushing: boolean;
  onFlushPending?: () => void;
  onReviewConflicts?: () => void;
  onReviewDuplicates?: () => void;
}

/** Permission-scoped quick metrics for the Contacts module command centre (globle1 §2.1). */
export const ContactsCommandMetrics = React.memo(function ContactsCommandMetrics({
  shown,
  pendingCount,
  conflictCount,
  flushing,
  onFlushPending,
  onReviewConflicts,
  onReviewDuplicates,
}: ContactsCommandMetricsProps): React.JSX.Element {
  const { t } = useTranslation();
  const {
    data: serverMetrics,
    isLoading: metricsLoading,
    isError: metricsError,
    refetch: refetchMetrics,
  } = useContactsMetrics();

  const metrics = useMemo(
    () => ({
      total: serverMetrics?.total ?? 0,
      newThisPeriod: serverMetrics?.newThisPeriod ?? 0,
      whatsappCount: serverMetrics?.whatsappCount ?? 0,
      incompleteCount: serverMetrics?.incompleteCount ?? 0,
      duplicatePairCount: serverMetrics?.duplicatePairCount ?? 0,
    }),
    [serverMetrics],
  );

  // Server-backed counts render as "—" until the metrics query settles, and stay
  // unknown if it failed — a false "0" would read as a real, empty directory. The
  // inline retry below is the only affordance that can turn the failure around.
  const serverValue = useCallback(
    (value: number): number | string => (metricsLoading || metricsError ? "—" : value),
    [metricsLoading, metricsError],
  );

  const items = useMemo(
    () => [
      {
        icon: Users,
        label: t("contacts.metrics.total"),
        value: serverValue(metrics.total),
        accent: "primary" as const,
      },
      ...(shown !== undefined
        ? [
            {
              icon: Filter,
              label: t("contacts.metrics.filtered"),
              value: shown,
              accent: "info" as const,
            },
          ]
        : []),
      {
        icon: Clock,
        label: t("contacts.metrics.pendingSync"),
        value: pendingCount,
        accent: "warning" as const,
        onClick: pendingCount > 0 && !flushing && onFlushPending ? onFlushPending : undefined,
      },
      {
        icon: AlertTriangle,
        label: t("contacts.metrics.syncConflicts"),
        value: conflictCount,
        accent: "destructive" as const,
        onClick: conflictCount > 0 ? onReviewConflicts : undefined,
      },
      {
        icon: Copy,
        label: t("contacts.metrics.duplicates"),
        value: serverValue(metrics.duplicatePairCount),
        accent: "warning" as const,
        onClick:
          metrics.duplicatePairCount > 0 && onReviewDuplicates ? onReviewDuplicates : undefined,
      },
    ],
    [
      t,
      metrics.total,
      shown,
      pendingCount,
      flushing,
      onFlushPending,
      conflictCount,
      onReviewConflicts,
      metrics.duplicatePairCount,
      serverValue,
      onReviewDuplicates,
    ],
  );

  return (
    <div className="space-y-2">
      <ModuleCommandMetricsGrid items={items} />
      {metricsError ? (
        <div
          role="status"
          className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground"
        >
          <span>{t("contacts.metrics.unavailable")}</span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              void refetchMetrics();
            }}
          >
            {t("common.retry")}
          </Button>
        </div>
      ) : null}
    </div>
  );
});
