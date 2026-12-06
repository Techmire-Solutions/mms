import React, { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Mail, MessageCircle, MessageSquare } from "lucide-react";
import {
  Badge,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  CardSkeleton,
  ToggleRow,
} from "@mms/ui";
import { SEMANTIC_BADGE } from "@mms/fe-core/ui/semanticTone";
import { ErrorState } from "@mms/fe-core/components/ErrorState";
import { SetupReadOnlyMessage } from "@mms/ui/app/SetupReadOnlyMessage";
import { useTranslation } from "@mms/fe-core/i18n";
import { notify } from "@/lib/notify";
import { Alert } from "@/components/app/Alert";
import { EmailIntegrationPanel } from "@mms/mod-messaging/frontend/components/IntegrationPanels/EmailIntegrationPanel";
import { SmsIntegrationPanel } from "@mms/mod-messaging/frontend/components/IntegrationPanels/SmsIntegrationPanel";
import { WhatsappIntegrationPanel } from "@/components/app/IntegrationPanels/WhatsappIntegrationPanel";
import { getPlatformErrorMessage } from "@/platform/features/auth/lib/platformAuthErrors";
import { usePlatformPermissions } from "@/platform/hooks/usePlatformPermissions";
import {
  usePlatformSettingsQuery,
  useUpdatePlatformSettings,
} from "@/platform/features/settings/hooks/usePlatformSettings";
import {
  PLATFORM_EMAIL_INTEGRATION_API,
  PLATFORM_SMS_INTEGRATION_API,
  PLATFORM_WHATSAPP_INTEGRATION_API,
} from "@/platform/features/settings/lib/platformIntegrationAdapters";
import {
  PLATFORM_EMAIL_INTEGRATION_QUERY_KEY,
  PLATFORM_SMS_INTEGRATION_QUERY_KEY,
  PLATFORM_WHATSAPP_INTEGRATION_QUERY_KEY,
  usePlatformGatewaysStatus,
} from "@/platform/features/messaging/hooks/usePlatformGatewaysStatus";
import { PlatformGatewayChannelCard } from "@/platform/features/messaging/components/PlatformGatewayChannelCard";

type PlatformGatewayChannel = "sms" | "whatsapp" | "email";

/**
 * Platform Messaging → Setup → Preferences.
 * Mirrors the tenant MessagingGatewayStatusOverview layout: active-channel
 * badges, 3 gateway status cards (SMS, WhatsApp, Email), and inline channel
 * toggle + provider configuration panels.
 */
export function PlatformMessagingPreferences(): React.JSX.Element {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const { canSettings } = usePlatformPermissions();
  const settingsQuery = usePlatformSettingsQuery();
  const updateSettings = useUpdatePlatformSettings();
  const gateways = usePlatformGatewaysStatus();

  const [selectedChannel, setSelectedChannel] = useState<PlatformGatewayChannel>("sms");
  const [toggling, setToggling] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (settingsQuery.isLoading) return <CardSkeleton count={2} />;
  if (settingsQuery.isError) {
    return (
      <ErrorState
        title={t("messaging.loadFailed")}
        description={t("messaging.loadFailedHint")}
        onRetry={() => void settingsQuery.refetch()}
      />
    );
  }

  const emailEnabled = Boolean(settingsQuery.data?.emailNotifications);
  const smsEnabled = Boolean(settingsQuery.data?.smsNotifications);
  const whatsappEnabled = Boolean(settingsQuery.data?.whatsAppNotifications);

  const activeChannels: PlatformGatewayChannel[] = [
    ...(emailEnabled ? (["email"] as const) : []),
    ...(smsEnabled ? (["sms"] as const) : []),
    ...(whatsappEnabled ? (["whatsapp"] as const) : []),
  ];

  const handleToggleChannel = async (
    field: "emailNotifications" | "smsNotifications" | "whatsAppNotifications",
    value: boolean,
  ): Promise<void> => {
    if (!canSettings || toggling !== null) return;
    setError(null);
    setToggling(field);
    try {
      await updateSettings.mutateAsync({ [field]: value });
      notify.success(t("settings.savedBadge"));
    } catch (err) {
      const msg = getPlatformErrorMessage(err, t, undefined, "messaging.preferences.saveFailed");
      setError(msg);
      notify.error(t("messaging.preferences.saveFailed"), { description: msg });
    } finally {
      setToggling(null);
    }
  };

  const toggleDisabled = !canSettings || toggling !== null;

  return (
    <div className="space-y-4 text-start">
      {!canSettings ? <SetupReadOnlyMessage title={t("messaging.setup.readOnly")} /> : null}

      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle className="text-base font-semibold text-balance">
                {t("messaging.gateways.title")}
              </CardTitle>
              <CardDescription className="text-xs text-pretty">
                {t("platform.notificationsDesc")}
              </CardDescription>
            </div>
            <div
              className="flex flex-wrap items-center gap-2 text-xs font-medium"
              aria-live="polite"
            >
              <span className="text-muted-foreground">
                {t("global.notificationsActiveChannel")}:
              </span>
              {activeChannels.length === 0 ? (
                <Badge variant="outline" className={`text-3xs font-medium ${SEMANTIC_BADGE.muted}`}>
                  {t("global.notificationsChannelNone")}
                </Badge>
              ) : (
                activeChannels.map((ch) => (
                  <Badge
                    key={ch}
                    variant="outline"
                    className={`text-3xs font-medium ${SEMANTIC_BADGE.primary}`}
                  >
                    {ch === "email" && t("global.notificationsChannelEmail")}
                    {ch === "sms" && t("global.notificationsChannelSms")}
                    {ch === "whatsapp" && t("global.notificationsChannelWhatsApp")}
                  </Badge>
                ))
              )}
            </div>
          </div>
        </CardHeader>

        <CardContent className="space-y-4">
          {error ? (
            <Alert tone="destructive" density="compact" role="alert" description={error} />
          ) : null}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <PlatformGatewayChannelCard
              id="sms"
              name={t("messaging.channel.sms")}
              icon={MessageSquare}
              item={gateways.sms}
              isEnabled={smsEnabled}
              isSelected={selectedChannel === "sms"}
              canWrite={!toggleDisabled}
              onSelect={() => setSelectedChannel("sms")}
              onToggleDelivery={(val) => void handleToggleChannel("smsNotifications", val)}
            />
            <PlatformGatewayChannelCard
              id="whatsapp"
              name={t("messaging.channel.whatsapp")}
              icon={MessageCircle}
              item={gateways.whatsapp}
              isEnabled={whatsappEnabled}
              isSelected={selectedChannel === "whatsapp"}
              canWrite={!toggleDisabled}
              onSelect={() => setSelectedChannel("whatsapp")}
              onToggleDelivery={(val) => void handleToggleChannel("whatsAppNotifications", val)}
            />
            <PlatformGatewayChannelCard
              id="email"
              name={t("messaging.channel.email")}
              icon={Mail}
              item={gateways.email}
              isEnabled={emailEnabled}
              isSelected={selectedChannel === "email"}
              canWrite={!toggleDisabled}
              onSelect={() => setSelectedChannel("email")}
              onToggleDelivery={(val) => void handleToggleChannel("emailNotifications", val)}
            />
          </div>

          <div className="mt-4 pt-4 border-t border-border space-y-3">
            {selectedChannel === "sms" && (
              <div className="space-y-3">
                <ToggleRow
                  id="platform-sms-notifications"
                  label={t("global.smsNotifications")}
                  description={t("global.smsNotificationsDesc")}
                  checked={smsEnabled}
                  disabled={toggleDisabled}
                  onCheckedChange={(val) => void handleToggleChannel("smsNotifications", val)}
                />
                <SmsIntegrationPanel
                  api={PLATFORM_SMS_INTEGRATION_API}
                  idPrefix="platform-"
                  descriptionKey="platformSms.integrationDesc"
                  secretFieldName="platformSmsAccountSecret"
                  canWrite={canSettings}
                  disableTest={(testPhone) => !canSettings || !testPhone.trim()}
                  validateTestTarget
                  resolveTestTarget={(_config, testPhone) => testPhone.trim()}
                  onConfigSaved={() => {
                    void queryClient.invalidateQueries({
                      queryKey: PLATFORM_SMS_INTEGRATION_QUERY_KEY,
                    });
                  }}
                />
              </div>
            )}

            {selectedChannel === "whatsapp" && (
              <div className="space-y-3">
                <ToggleRow
                  id="platform-whatsapp-notifications"
                  label={t("global.whatsAppNotifications")}
                  description={t("global.whatsAppNotificationsDesc")}
                  checked={whatsappEnabled}
                  disabled={toggleDisabled}
                  onCheckedChange={(val) => void handleToggleChannel("whatsAppNotifications", val)}
                />
                <WhatsappIntegrationPanel
                  api={PLATFORM_WHATSAPP_INTEGRATION_API}
                  idPrefix="platform-"
                  secretFieldName="platformWhatsappAccountSecret"
                  canWrite={canSettings}
                  disableTest={(testPhone) => !canSettings || !testPhone.trim()}
                  resolveTestTarget={(_config, testPhone) => testPhone.trim()}
                  onConfigSaved={() => {
                    void queryClient.invalidateQueries({
                      queryKey: PLATFORM_WHATSAPP_INTEGRATION_QUERY_KEY,
                    });
                  }}
                />
              </div>
            )}

            {selectedChannel === "email" && (
              <div className="space-y-3">
                <ToggleRow
                  id="platform-email-notifications"
                  label={t("global.emailNotifications")}
                  description={t("global.emailNotificationsDesc")}
                  checked={emailEnabled}
                  disabled={toggleDisabled}
                  onCheckedChange={(val) => void handleToggleChannel("emailNotifications", val)}
                />
                <EmailIntegrationPanel
                  api={PLATFORM_EMAIL_INTEGRATION_API}
                  idPrefix="platform-"
                  descriptionKey="platformEmail.integrationDesc"
                  secretFieldName="platformEmailSmtpPassword"
                  canWrite={canSettings}
                  onConfigSaved={() => {
                    void queryClient.invalidateQueries({
                      queryKey: PLATFORM_EMAIL_INTEGRATION_QUERY_KEY,
                    });
                  }}
                />
              </div>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
