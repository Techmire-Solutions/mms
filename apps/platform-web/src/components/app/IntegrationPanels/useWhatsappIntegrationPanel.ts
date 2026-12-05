import { useCallback, useEffect, useRef, useState } from "react";
import {
  DEFAULT_WHATSAPP_INTEGRATION,
  listWhatsappProviderPresets,
  type AppTranslationKey,
  type WhatsappIntegrationConfig,
} from "@mms/contracts";
import { useTranslation } from "@mms/fe-core/i18n";
import { notify } from "@mms/fe-core/notify";
import type {
  ResolveActionError,
  ResolvedActionError,
  WhatsappIntegrationApi,
} from "@mms/ui/app/IntegrationPanels/types";

export type WhatsappIntegrationSavePayload = WhatsappIntegrationConfig & {
  accountSecret?: string;
};

export interface WhatsappIntegrationPanelHookOptions {
  api: WhatsappIntegrationApi;
  resolveTestTarget?: (config: WhatsappIntegrationConfig, testPhone: string) => string;
  resolveActionError?: ResolveActionError;
  onConfigSaved?: (config: WhatsappIntegrationConfig) => void;
}

export function useWhatsappIntegrationPanel(options: WhatsappIntegrationPanelHookOptions) {
  const { t } = useTranslation();
  const optionsRef = useRef(options);
  useEffect(() => {
    optionsRef.current = options;
  });

  const providers = listWhatsappProviderPresets();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [form, setForm] = useState<WhatsappIntegrationConfig>(DEFAULT_WHATSAPP_INTEGRATION);
  const [accountSecret, setAccountSecret] = useState("");
  const [testPhone, setTestPhone] = useState("");

  const loadAbortRef = useRef<AbortController | null>(null);
  const load = useCallback(async (): Promise<void> => {
    loadAbortRef.current?.abort();
    const controller = new AbortController();
    loadAbortRef.current = controller;
    try {
      const config = await optionsRef.current.api.fetchConfig(controller.signal);
      if (controller.signal.aborted) return;
      if (config) setForm(config);
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
    return () => loadAbortRef.current?.abort();
  }, [load]);

  const selectedPreset = providers.find((p) => p.id === form.providerId) ?? providers[0];

  const setField = <K extends keyof WhatsappIntegrationConfig>(
    key: K,
    value: WhatsappIntegrationConfig[K],
  ): void => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const buildSavePayload = (secret: string): WhatsappIntegrationSavePayload => ({
    ...form,
    apiBaseUrl: form.apiBaseUrl || selectedPreset.baseUrlPlaceholder,
    accountSecret: secret.trim() || undefined,
  });

  const handleActionError = (error: unknown, failedKey: AppTranslationKey): void => {
    const resolved =
      optionsRef.current.resolveActionError?.(error, failedKey) ??
      ({
        description: error instanceof Error ? error.message : undefined,
      } satisfies ResolvedActionError);
    setActionError(resolved.inlineMessage ?? (error instanceof Error ? error.message : null));
    notify.error(t(failedKey), { description: resolved.description });
  };

  const handleSave = async (): Promise<void> => {
    setActionError(null);
    setSaving(true);
    try {
      const saved = await optionsRef.current.api.saveConfig(buildSavePayload(accountSecret));
      setForm(saved);
      setAccountSecret("");
      optionsRef.current.onConfigSaved?.(saved);
      notify.success(t("whatsapp.saveSuccess"), { description: t("whatsapp.saveSuccessDesc") });
    } catch (error) {
      handleActionError(error, "whatsapp.saveFailed");
    } finally {
      setSaving(false);
    }
  };

  const handleTest = async (): Promise<void> => {
    const target = optionsRef.current.resolveTestTarget?.(form, testPhone) ?? testPhone.trim();
    if (!target) {
      notify.error(t("whatsapp.testPhonePlaceholder"));
      return;
    }
    setActionError(null);
    setTesting(true);
    try {
      if (accountSecret.trim()) {
        const saved = await optionsRef.current.api.saveConfig(buildSavePayload(accountSecret));
        setForm(saved);
        setAccountSecret("");
      }
      const config = await optionsRef.current.api.testConfig(target);
      setForm(config);
      optionsRef.current.onConfigSaved?.(config);
      notify.success(t("whatsapp.testSuccess"), { description: t("whatsapp.testSuccessDesc") });
    } catch (error) {
      handleActionError(error, "whatsapp.testFailed");
    } finally {
      setTesting(false);
    }
  };

  return {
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
  };
}
