import React, { useState } from "react";
import { Code2 } from "lucide-react";
import { formatDate } from "@mms/contracts";
import { useTranslation } from "@mms/fe-core/i18n";
import { CopyButton } from "@mms/ui";
import { SubTabBar } from "@mms/ui/app/SubTabBar";
import { DetailDrawerShell } from "@mms/fe-core/components/DetailDrawerShell";
import type { PlatformActivityLogItem } from "@/platform/features/activity-logs/hooks/usePlatformActivityLogs";

interface ActivityLogDetailDrawerProps {
  log: PlatformActivityLogItem | null;
  onClose: () => void;
}

/** Platform activity-log inspection drawer (same content as the retired inspect modal). */
export function ActivityLogDetailDrawer({
  log,
  onClose,
}: ActivityLogDetailDrawerProps): React.JSX.Element | null {
  const { t } = useTranslation();
  const [activeTab, setActiveTab] = useState<"full" | "payload">("full");

  if (!log) return null;

  const hasMetadata = Boolean(log.metadataMessage && log.metadataMessage.trim().length > 0);
  const metadataJson = hasMetadata ? log.metadataMessage : t("platform.logs.metadataEmpty");
  const fullJson = JSON.stringify(log, null, 2);

  const displayedContent = activeTab === "payload" ? metadataJson : fullJson;
  const copyText = (activeTab === "payload" && hasMetadata ? log.metadataMessage : fullJson) ?? "";

  return (
    <DetailDrawerShell
      open
      onClose={onClose}
      title={t("platform.logs.inspectJson")}
      subtitle={`${log.action} — ${formatDate(log.createdAt)}`}
      icon={Code2}
      size="lg"
    >
      <div className="space-y-4 text-start">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <SubTabBar
            tabs={[
              { key: "full", label: t("platform.logs.viewFullEvent") },
              { key: "payload", label: t("platform.logs.viewPayload") },
            ]}
            value={activeTab}
            onChange={(k) => setActiveTab(k as "full" | "payload")}
          />
          <CopyButton
            text={copyText}
            label={
              activeTab === "payload" ? t("platform.logs.copyPayload") : t("platform.logs.copyJson")
            }
            labelCopied={t("platform.logs.copied")}
            variant="outline"
          />
        </div>

        <div className="relative rounded-xl border border-border/60 bg-muted/60 p-4 font-mono text-xs overflow-x-auto max-h-80 select-all">
          <pre>{displayedContent}</pre>
        </div>

        <div className="flex items-center justify-between pt-2 text-2xs text-muted-foreground font-mono">
          <span>ID: {log.id}</span>
          <span>{log.ipAddress || "—"}</span>
        </div>
      </div>
    </DetailDrawerShell>
  );
}
