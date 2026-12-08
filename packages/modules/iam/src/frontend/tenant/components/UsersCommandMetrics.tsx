import React from "react";
import { Users as UsersIcon, ShieldAlert, ShieldCheck, UserCheck } from "lucide-react";
import type { UsersCommandMetricsSnapshot } from "@mms/contracts";
import { useTranslation } from "@mms/fe-core/i18n";
import { ModuleCommandMetricsGrid } from "@mms/fe-core/components/ModuleCommandMetricsGrid";
import { useUsersMetrics } from "../hooks/useUsersApi";

interface UsersCommandMetricsProps {
  /** Rows currently matching the Work filters (`undefined` = no filtered view). */
  shown?: number;
}

type MetricValue = number | string;

/** Shown until the metrics query settles, so the strip never flashes a false zero. */
const PENDING = "—";

export const UsersCommandMetrics = function UsersCommandMetrics({
  shown,
}: UsersCommandMetricsProps): React.JSX.Element {
  const { t } = useTranslation();
  const { data: metrics, isLoading } = useUsersMetrics();

  // The server metrics cover the whole workspace; `shown` is the filtered page total.
  // `isLoading` (not `isFetching`) keeps a background refetch from flickering to dashes.
  const value = (next: number | undefined): MetricValue =>
    isLoading || next === undefined ? PENDING : next;

  const snapshot: Partial<UsersCommandMetricsSnapshot> = metrics ?? {};

  const items = [
    {
      icon: UsersIcon,
      label: t("users.stats.total"),
      value: value(snapshot.total),
      accent: "primary" as const,
    },
    ...(shown !== undefined
      ? [
          {
            icon: UsersIcon,
            label: t("users.stats.filtered"),
            value: shown as MetricValue,
            accent: "info" as const,
          },
        ]
      : []),
    {
      icon: UserCheck,
      label: t("users.status.active"),
      value: value(snapshot.active),
      accent: "success" as const,
    },
    {
      icon: ShieldAlert,
      label: t("users.status.suspended"),
      value: value(snapshot.suspended),
      accent: "destructive" as const,
    },
    // The two security metrics the backend already computes but never surfaced.
    {
      icon: ShieldCheck,
      label: t("users.stats.admin"),
      value: value(snapshot.admins),
      accent: "warning" as const,
    },
    {
      icon: ShieldCheck,
      label: t("users.stats.twoFa"),
      value: value(snapshot.twoFaEnabled),
      accent: "info" as const,
    },
  ];

  return <ModuleCommandMetricsGrid items={items} />;
};
