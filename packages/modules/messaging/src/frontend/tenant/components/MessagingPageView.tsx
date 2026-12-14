import { Suspense, lazy, useState } from "react";
import { ModuleOverlayLoadingFallback } from "@mms/fe-core/components/ModuleOverlayLoadingChrome";
import { MessageSquare, type LucideIcon } from "lucide-react";
import type {
  Message,
  MessageTemplate,
  StandardMessagingRecipient as MessagingRecipient,
} from "@mms/contracts";
import { ConfirmAlertDialog } from "@mms/fe-core/components/ConfirmAlertDialog";
import { ErrorState } from "@mms/fe-core/components/ErrorState";
import { ModuleScaffold } from "@mms/fe-core/components/ModuleScaffold";
import { ResponsiveAccordionTabs } from "@mms/fe-core/components/ResponsiveAccordionTabs";
import RouteStatusFallback from "@mms/fe-core/routing/RouteStatusFallback";
import { useTranslation } from "@mms/fe-core/i18n";
import type { MessagingTarget } from "../hooks/useMessageComposerState";
import { MessagingCommandMetrics } from "./MessagingCommandMetrics";
import { MessagingPageHeaderActions } from "./MessagingPageHeaderActions";
import { MessagingWorkTier } from "./MessagingWorkTier";
import { MessagingCsvImportDialog } from "./MessagingCsvImportDialog";

const MessagingReportsTier = lazy(() =>
  import("../host/moduleReports").then((m) => ({ default: m.ModuleReportsTier })),
);
const MessagingSetupTier = lazy(() =>
  import("./MessagingSetupTier").then((m) => ({ default: m.MessagingSetupTier })),
);

const MessageComposer = lazy(() => import("../host/TenantMessageComposer.js"));

export interface MessagingPageViewProps {
  canRead: boolean;
  canWrite: boolean;
  canEditSetup: boolean;
  canClearLogs: boolean;
  canRestoreLogs: boolean;
  onRestoreLog: (log: Message) => Promise<void>;
  /** Bulk restore of the selected archived logs. */
  onBulkRestore?: (ids: string[]) => Promise<void>;
  activeTab: "work" | "reports" | "setup";
  visibleTabs: { id: string; label: string; icon: LucideIcon }[];
  channelFilter: "all" | "sms" | "whatsapp" | "email";
  startingCampaign: boolean;
  messagingTarget: MessagingTarget | null;
  templates: MessageTemplate[];
  stats: { total: number; sms: number; whatsapp: number; email: number };
  metricsQueryIsError: boolean;
  deleteTemplateId: string | null;
  confirmClearLogsOpen: boolean;
  /** Registers the work tier's filtered export handler so the header exports with active filters. */
  registerExportLogs: (handler: (() => Promise<void>) | null) => void;
  isExporting: boolean;
  onExport: () => Promise<void> | void;
  handleTabChange: (tab: "work" | "reports" | "setup") => void;
  setChannelFilter: (channel: "all" | "sms" | "whatsapp" | "email") => void;
  setDeleteTemplateId: (id: string | null) => void;
  setConfirmClearLogsOpen: (open: boolean) => void;
  startCampaign: (channel: "whatsapp" | "sms" | "email") => void;
  resend: (log: Message, recipient: MessagingRecipient) => void;
  handleBulkResend: (
    logs: Message[],
    recipients: MessagingRecipient[],
    targetChannel?: "whatsapp" | "sms" | "email",
  ) => void;
  confirmDeleteTemplate: () => Promise<void>;
  confirmClearLogs: () => Promise<void>;
  handleDispatchSent: () => void;
  closeComposer: () => void;
  refetchMetrics: () => void;
}

export function MessagingPageView(p: MessagingPageViewProps): React.JSX.Element {
  const { t } = useTranslation();
  const [importOpen, setImportOpen] = useState(false);

  return (
    <ModuleScaffold
      seoTitle={`MMS - ${t("nav.messaging")}`}
      seoDescription={t("messaging.subtitle")}
      headerIcon={MessageSquare}
      headerTitle={t("messaging.title")}
      headerSubtitle={t("messaging.subtitle")}
      headerActions={
        <MessagingPageHeaderActions
          canWrite={p.canWrite}
          canExport={p.canWrite && p.activeTab === "work"}
          isExporting={p.isExporting}
          startingCampaign={p.startingCampaign}
          onStartCampaign={p.startCampaign}
          onImport={() => setImportOpen(true)}
          onExport={p.onExport}
        />
      }
      metricsStrip={
        <MessagingCommandMetrics
          canRead={p.canRead}
          isError={p.metricsQueryIsError}
          onRetry={p.refetchMetrics}
          stats={p.stats}
        />
      }
    >
      {!p.canRead ? (
        <ErrorState
          title={t("platform.actionForbidden")}
          description={t("messaging.loadFailedHint")}
        />
      ) : (
        <ResponsiveAccordionTabs
          tabs={p.visibleTabs}
          activeTab={p.activeTab}
          onTabChange={(tab) => p.handleTabChange(tab as typeof p.activeTab)}
          panelIdPrefix="messaging-tab"
        >
          {p.activeTab === "work" && (
            <div className="space-y-5">
              <MessagingWorkTier
                canWrite={p.canWrite}
                canClearLogs={p.canClearLogs}
                canRestoreLogs={p.canRestoreLogs}
                onRestoreLog={p.onRestoreLog}
                onBulkRestore={p.onBulkRestore}
                onClearLogsRequest={() => p.setConfirmClearLogsOpen(true)}
                onResend={p.resend}
                onBulkResend={p.handleBulkResend}
                channel={p.channelFilter}
                onChannelChange={p.setChannelFilter}
                onStartCampaign={p.startCampaign}
                onExportLogsRegister={p.registerExportLogs}
              />
            </div>
          )}
          {p.activeTab === "reports" && (
            <Suspense fallback={<RouteStatusFallback />}>
              <MessagingReportsTier category="messaging" />
            </Suspense>
          )}
          {p.activeTab === "setup" && (
            <Suspense fallback={<RouteStatusFallback />}>
              <MessagingSetupTier
                canWrite={p.canWrite}
                canEditSetup={p.canEditSetup}
                onDeleteRequest={p.setDeleteTemplateId}
              />
            </Suspense>
          )}
        </ResponsiveAccordionTabs>
      )}

      {p.canRead && p.messagingTarget && (
        <Suspense fallback={<ModuleOverlayLoadingFallback />}>
          <MessageComposer
            channel={p.messagingTarget.channel}
            recipients={p.messagingTarget.recipients}
            templates={p.templates}
            initialMessage={p.messagingTarget.initialMessage}
            initialSubject={p.messagingTarget.initialSubject}
            onSent={p.handleDispatchSent}
            onClose={p.closeComposer}
          />
        </Suspense>
      )}

      <ConfirmAlertDialog
        open={Boolean(p.deleteTemplateId)}
        onOpenChange={(open) => {
          if (!open) p.setDeleteTemplateId(null);
        }}
        title={t("messaging.deleteTemplateTitle")}
        description={t("messaging.deleteTemplateDesc")}
        confirmLabel={t("common.delete")}
        destructive
        onConfirm={() => void p.confirmDeleteTemplate()}
      />

      <ConfirmAlertDialog
        open={p.confirmClearLogsOpen}
        onOpenChange={p.setConfirmClearLogsOpen}
        title={t("messaging.clearLogs")}
        description={t("messaging.clearLogsDesc")}
        confirmLabel={t("messaging.clearLogsConfirm")}
        destructive
        onConfirm={() => void p.confirmClearLogs()}
      />

      <MessagingCsvImportDialog
        open={importOpen}
        onClose={() => setImportOpen(false)}
        canWrite={p.canWrite}
      />
    </ModuleScaffold>
  );
}
