import React from "react";
import { MessageCircle } from "lucide-react";
import { type AppTranslationKey, type WhatsappProviderId } from "@mms/contracts";
import { FormSelect } from "@mms/fe-core/components/FormSelect";
import { PasswordInput } from "@mms/fe-core/components/PasswordInput";
import { Input, IntegrationPanelChrome, Label } from "@mms/ui";
import {
  useWhatsappIntegrationPanel,
  type WhatsappIntegrationPanelHookOptions,
} from "./useWhatsappIntegrationPanel";

export interface WhatsappIntegrationPanelProps extends WhatsappIntegrationPanelHookOptions {
  idPrefix?: string;
  descriptionKey?: AppTranslationKey;
  canWrite?: boolean;
  disableTest?: (testPhone: string) => boolean;
  secretFieldName?: string;
}

export function WhatsappIntegrationPanel({
  api,
  idPrefix = "",
  descriptionKey = "whatsapp.integrationDesc",
  canWrite = true,
  disableTest,
  secretFieldName = "whatsappAccountSecret",
  resolveTestTarget,
  resolveActionError,
  onConfigSaved,
}: WhatsappIntegrationPanelProps): React.JSX.Element {
  const {
    t,
    providers,
    loading,
    saving,
    testing,
    actionError,
    form,
    accountSecret,
    setAccountSecret,
    testPhone,
    setTestPhone,
    selectedPreset,
    setField,
    handleSave,
    handleTest,
  } = useWhatsappIntegrationPanel({
    api,
    resolveTestTarget,
    resolveActionError,
    onConfigSaved,
  });

  return (
    <IntegrationPanelChrome
      icon={MessageCircle}
      title={t("whatsapp.integrationTitle")}
      description={t(descriptionKey)}
      calloutText={t("whatsapp.separateSaveNote")}
      connected={form.connected}
      lastTestOk={form.lastTestOk}
      statusConnectedText={t("whatsapp.statusConnected")}
      statusNotConnectedText={t("whatsapp.statusNotConnected")}
      loading={loading}
      lastError={actionError ?? form.lastError}
      saving={saving}
      testing={testing}
      saveDisabled={!canWrite}
      testDisabled={disableTest ? disableTest(testPhone) : !canWrite}
      saveLabel={t("whatsapp.saveConnection")}
      testLabel={t("whatsapp.sendTest")}
      onSave={() => void handleSave()}
      onTest={() => void handleTest()}
      footerContent={
        <div className="space-y-2">
          <Label htmlFor={`${idPrefix}whatsapp-test-phone`}>
            {t("whatsapp.testPhonePlaceholder")}
          </Label>
          <Input
            id={`${idPrefix}whatsapp-test-phone`}
            name="testPhone"
            type="tel"
            value={testPhone}
            onChange={(event) => setTestPhone(event.target.value)}
            placeholder="+923001234567"
            disabled={!canWrite}
          />
        </div>
      }
    >
      <div className="space-y-2 sm:col-span-2">
        <Label htmlFor={`${idPrefix}whatsapp-provider`}>{t("whatsapp.provider")}</Label>
        <FormSelect
          id={`${idPrefix}whatsapp-provider`}
          name="providerId"
          value={form.providerId}
          onChange={(v) => setField("providerId", v as WhatsappProviderId)}
          disabled={!canWrite}
          options={providers.map((preset) => ({
            value: preset.id,
            label: t(preset.labelKey as AppTranslationKey),
          }))}
        />
        <p className="text-xs text-muted-foreground">
          {t(selectedPreset.hintKey as AppTranslationKey)}
        </p>
      </div>

      <div className="space-y-2">
        <Label htmlFor={`${idPrefix}whatsapp-account-id`}>{t("whatsapp.accountId")}</Label>
        <Input
          id={`${idPrefix}whatsapp-account-id`}
          name="accountId"
          value={form.accountId}
          onChange={(event) => setField("accountId", event.target.value)}
          placeholder={t("whatsapp.accountIdPlaceholder")}
          disabled={!canWrite}
        />
      </div>

      <div className="space-y-2">
        <Label htmlFor={`${idPrefix}whatsapp-sender-id`}>{t("whatsapp.senderId")}</Label>
        <Input
          id={`${idPrefix}whatsapp-sender-id`}
          name="senderId"
          value={form.senderId}
          onChange={(event) => setField("senderId", event.target.value)}
          placeholder={selectedPreset.senderPlaceholder}
          disabled={!canWrite}
        />
      </div>

      {selectedPreset.requiresPhoneNumberId && (
        <div className="space-y-2 sm:col-span-2">
          <Label htmlFor={`${idPrefix}whatsapp-phone-number-id`}>
            {t("whatsapp.phoneNumberId")}
          </Label>
          <Input
            id={`${idPrefix}whatsapp-phone-number-id`}
            name="phoneNumberId"
            value={form.phoneNumberId ?? ""}
            onChange={(event) => setField("phoneNumberId", event.target.value)}
            placeholder="e.g. 109876543210123"
            disabled={!canWrite}
          />
        </div>
      )}

      <div className="space-y-2 sm:col-span-2">
        <Label htmlFor={`${idPrefix}whatsapp-account-secret`}>{t("whatsapp.accountSecret")}</Label>
        <PasswordInput
          id={`${idPrefix}whatsapp-account-secret`}
          name={secretFieldName}
          value={accountSecret}
          onChange={(event) => setAccountSecret(event.target.value)}
          disabled={!canWrite}
          placeholder={
            form.hasCredentials
              ? t("whatsapp.accountSecretPlaceholderSaved")
              : t("whatsapp.accountSecretPlaceholder")
          }
          autoComplete="new-password"
        />
      </div>

      {selectedPreset.requiresBaseUrl && (
        <div className="space-y-2 sm:col-span-2">
          <Label htmlFor={`${idPrefix}whatsapp-api-base-url`}>{t("whatsapp.apiBaseUrl")}</Label>
          <Input
            id={`${idPrefix}whatsapp-api-base-url`}
            name="apiBaseUrl"
            value={form.apiBaseUrl ?? ""}
            onChange={(event) => setField("apiBaseUrl", event.target.value)}
            placeholder={selectedPreset.baseUrlPlaceholder}
            disabled={!canWrite}
          />
        </div>
      )}
    </IntegrationPanelChrome>
  );
}
