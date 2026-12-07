import React from "react";
import { ExternalLink, Eye } from "lucide-react";
import type { PlatformWorkspaceRow } from "@mms/contracts";
import { useTranslation } from "@mms/fe-core/i18n";
import { usePlatformInspector } from "@/platform/features/shell/lib/PlatformInspectorContext";
import { RowActionsMenu } from "@mms/ui/app/RowActionsMenu";
import { tenantUrl } from "@/lib/config/tenantConfig";

interface PlatformDashboardFleetRowMenuProps {
  row: PlatformWorkspaceRow;
}

/** Dashboard fleet row actions — the shared 3-dot menu. */
export function PlatformDashboardFleetRowMenu({
  row,
}: PlatformDashboardFleetRowMenuProps): React.JSX.Element {
  const { t } = useTranslation();
  const { openInspector } = usePlatformInspector();

  return (
    <RowActionsMenu
      triggerLabel={t("common.actionsFor", { name: row.madrasaName })}
      newTabLabel={t("common.opensInNewTab")}
      items={[
        {
          id: "inspect",
          label: t("platform.inspectWorkspace"),
          icon: Eye,
          onSelect: () =>
            openInspector({
              kind: "workspace",
              subdomain: row.subdomain,
              madrasaName: row.madrasaName,
              enabled: row.enabled,
              createdAt: row.createdAt,
              adminEmail: row.adminEmail,
              adminName: row.adminName,
              adminGender: row.adminGender,
            }),
        },
        {
          id: "open",
          label: t("platform.openWorkspace"),
          icon: ExternalLink,
          href: tenantUrl(row.subdomain, "/"),
        },
      ]}
    />
  );
}
