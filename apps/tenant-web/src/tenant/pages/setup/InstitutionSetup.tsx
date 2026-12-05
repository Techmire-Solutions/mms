import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Building2, Sparkles, CheckCircle2, ArrowRight } from "lucide-react";
import {
  mergeBrandingIdentityOverServerBaseline,
  mergeBrandingSettings,
  type BrandingSettings,
} from "@mms/contracts";

import { useTranslation } from "@mms/fe-core/i18n";
import { useBranding } from "@/tenant/hooks/useBranding";
import { saveBrandingSettings } from "@/lib/db";
import { fetchBrandingFromServer } from "@/lib/brandingHydration";
import { serverSyncErrorKey } from "@mms/fe-core/lib/serverSyncErrors";
import { ROUTES } from "@mms/fe-core/config/routes";
import { notify } from "@mms/fe-core/notify";
import { Button } from "@mms/ui";
import BrandingIdentityPreview from "@/components/branding/BrandingIdentityPreview";
import EntryPageHead, { formatEntryTitle } from "@/components/entry/EntryPageHead";
import { useMarkInstitutionSetupComplete } from "@/tenant/hooks/useInstitutionSetupStatus";
import {
  InstitutionSetupFormSections,
  type InstitutionSetupFieldErrors,
} from "@/tenant/pages/setup/InstitutionSetupFormSections";

const REQUIRED_SETUP_FIELDS = [
  "tagline",
  "email",
  "phone",
  "addressLine1",
  "city",
  "country",
  "postalCode",
] as const;

export default function InstitutionSetup(): React.JSX.Element {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const currentBranding = useBranding();
  const markInstitutionSetupComplete = useMarkInstitutionSetupComplete();

  // Latest hydrated branding baseline plus only the fields the operator has edited.
  // When branding hydrates after mount (e.g. right after re-signin following a
  // forced password change), untouched fields automatically reflect the fresh record.
  const baseline = mergeBrandingSettings(currentBranding);
  const [draftEdits, setDraftEdits] = useState<Partial<BrandingSettings>>({});
  const data: BrandingSettings = { ...baseline, ...draftEdits };
  const [errors, setErrors] = useState<InstitutionSetupFieldErrors>({});
  const [saving, setSaving] = useState(false);

  const updateField = <K extends keyof BrandingSettings>(
    field: K,
    value: BrandingSettings[K],
  ): void => {
    setDraftEdits((prev) => ({ ...prev, [field]: value }));
    if (errors[field as keyof InstitutionSetupFieldErrors]) {
      setErrors((prev) => ({ ...prev, [field]: undefined }));
    }
  };

  const validate = (): { valid: boolean; firstError?: string } => {
    const nextErrors: InstitutionSetupFieldErrors = {};
    const reqKey = t("institutionSetup.fieldRequired");

    if (!data.tagline.trim()) nextErrors.tagline = reqKey;
    if (!data.email.trim()) nextErrors.email = reqKey;
    if (!data.phone.trim()) nextErrors.phone = reqKey;
    if (!data.addressLine1.trim()) nextErrors.addressLine1 = reqKey;
    if (!data.city.trim()) nextErrors.city = reqKey;
    if (!data.country.trim()) nextErrors.country = reqKey;
    if (!data.postalCode.trim()) nextErrors.postalCode = reqKey;
    if (data.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email.trim())) {
      nextErrors.email = t("institutionSetup.invalidEmail");
    }
    if (data.phone.trim() && !/^[+()\-\s\d]{6,24}$/.test(data.phone.trim())) {
      nextErrors.phone = t("institutionSetup.invalidPhone");
    }
    if (data.website.trim() && !/^https?:\/\/[^\s.]+\.[^\s]+$/.test(data.website.trim())) {
      nextErrors.website = t("institutionSetup.invalidWebsite");
    }

    setErrors(nextErrors);
    const firstError = Object.values(nextErrors).find(Boolean);
    return { valid: !firstError, firstError };
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    const validation = validate();
    if (!validation.valid) {
      notify.error(t("common.formPleaseFixErrors"), {
        description: validation.firstError ?? t("institutionSetup.fieldRequired"),
      });
      return;
    }

    setSaving(true);
    try {
      // Server-authoritative save: overlay edited identity fields AND every
      // required setup field visible on screen (so pre-filled defaults like
      // `tagline` are persisted even when left as-is).
      const serverBaseline = (await fetchBrandingFromServer()) ?? baseline;
      const normalizedDraft = mergeBrandingSettings(data);
      const merged = mergeBrandingIdentityOverServerBaseline(
        normalizedDraft,
        baseline,
        serverBaseline,
      );
      for (const field of REQUIRED_SETUP_FIELDS) {
        if (!merged[field].trim() && normalizedDraft[field].trim()) {
          merged[field] = normalizedDraft[field];
        }
      }
      const res = await saveBrandingSettings(merged);
      if (!res.ok) {
        const message = res.errorKey || t(serverSyncErrorKey(res.status));
        throw new Error(message);
      }
      markInstitutionSetupComplete();
      notify.success(t("institutionSetup.success"), {
        description: t("branding.savedToastDesc"),
      });
      navigate(ROUTES.home, { replace: true });
    } catch (err: unknown) {
      notify.error(err instanceof Error ? err.message : t("settings.serverSaveFailed"));
    } finally {
      setSaving(false);
    }
  };

  const pageTitle = formatEntryTitle(t("institutionSetup.title"), t("entry.productName"));

  return (
    <>
      <EntryPageHead title={pageTitle} description={t("institutionSetup.subtitle")} />

      <main className="min-h-screen bg-muted/20 py-8 px-4 sm:px-6 lg:px-8">
        <div className="w-full max-w-none space-y-6">
          {/* Header Banner */}
          <div className="rounded-2xl border border-primary/20 bg-gradient-to-r from-primary/10 via-primary/5 to-transparent p-6 sm:p-8">
            <div className="flex items-start gap-4">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-sm">
                <Building2 className="h-6 w-6" aria-hidden />
              </div>
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <h1 className="text-xl font-bold tracking-tight text-foreground sm:text-2xl">
                    {t("institutionSetup.title")}
                  </h1>
                  <span className="inline-flex items-center gap-1 rounded-md bg-primary/15 px-2.5 py-0.5 text-xs font-semibold text-primary">
                    <Sparkles className="h-3 w-3" />
                    {t("common.required")}
                  </span>
                </div>
                <p className="text-sm leading-relaxed text-muted-foreground">
                  {t("institutionSetup.subtitle")}
                </p>
              </div>
            </div>
          </div>

          <form onSubmit={(e) => void handleSubmit(e)} noValidate className="space-y-6">
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
              {/* Form inputs (2 cols) */}
              <div className="lg:col-span-2">
                <InstitutionSetupFormSections
                  data={data}
                  errors={errors}
                  updateField={updateField}
                />
              </div>

              {/* Sidebar Preview (1 col) */}
              <div className="space-y-6">
                <div className="sticky top-6 space-y-4">
                  <div className="space-y-1">
                    <h2 className="text-sm font-semibold text-foreground">
                      {t("branding.previewTitle")}
                    </h2>
                    <p className="text-xs text-muted-foreground">{t("branding.previewSubtitle")}</p>
                  </div>
                  <BrandingIdentityPreview data={data} />

                  <div className="rounded-xl border border-border bg-card p-4 shadow-sm space-y-3">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      {t("common.actions")}
                    </h3>
                    <Button
                      type="submit"
                      disabled={saving}
                      className="w-full min-h-11 rounded-xl text-sm font-semibold shadow-sm"
                    >
                      {saving ? (
                        t("institutionSetup.saving")
                      ) : (
                        <span className="inline-flex items-center gap-2">
                          <CheckCircle2 className="h-4 w-4" />
                          {t("institutionSetup.submit")}
                          <ArrowRight className="h-4 w-4" />
                        </span>
                      )}
                    </Button>
                  </div>
                </div>
              </div>
            </div>
          </form>
        </div>
      </main>
    </>
  );
}
