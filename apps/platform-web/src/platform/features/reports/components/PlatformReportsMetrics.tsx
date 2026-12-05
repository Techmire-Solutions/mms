import React from "react";
import { Globe, TrendingUp, ShieldCheck } from "lucide-react";
import { useTranslation } from "@mms/fe-core/i18n";
import { ModuleCommandMetricsGrid } from "@mms/fe-core/components/ModuleCommandMetricsGrid";
import { StatsSkeleton } from "@mms/ui";

interface PlatformReportsMetricsProps {
  totalWorkspaces: number;
  activeWorkspaces: number;
  activeRate: number;
  verificationRequired: number;
  isReady: boolean;
  isError: boolean;
}

export function PlatformReportsMetrics({
  totalWorkspaces,
  activeWorkspaces,
  activeRate,
  verificationRequired,
  isReady,
  isError,
}: PlatformReportsMetricsProps): React.JSX.Element | null {
  const { t } = useTranslation();

  if (isError) return null;
  if (!isReady) return <StatsSkeleton count={3} />;

  return (
    <ModuleCommandMetricsGrid
      items={[
        {
          icon: Globe,
          label: t("platform.workspaceActive"),
          value: `${activeWorkspaces} / ${totalWorkspaces}`,
          accent: "primary",
        },
        {
          icon: TrendingUp,
          label: t("platform.activationRate"),
          value: `${activeRate}%`,
          accent: "success",
        },
        {
          icon: ShieldCheck,
          label: t("platform.emailVerificationRequired"),
          value: verificationRequired,
          accent: "info",
        },
      ]}
    />
  );
}
