import { useState } from "react";
import {
  getPrimaryEmail,
  getPrimaryPhone,
  ownContactPatchBodySchema,
  type EmailAddress,
  type PhoneNumber,
} from "@mms/contracts";
import { useTranslation } from "@mms/fe-core/i18n";
import { useTenantProfile } from "../host/useTenantProfile";
import type { TenantProfileData } from "../lib/profileTypes";

import { getApiValidationMessage } from "@mms/fe-core/api/validationMessage";
import { mapZodFormErrors } from "@mms/fe-core/forms/mapZodFormErrors";
import { mapApiFormError } from "@mms/fe-core/forms/serverFormErrors";
import { translateValidationMessage } from "@mms/fe-core/forms/translateValidationMessage";
import { useSubmitGuard } from "@mms/fe-core/forms/useSubmitGuard";
import { notify } from "@mms/fe-core/notify";
import { useAuth } from "@mms/fe-core/auth/AuthContext";
import { useQueryClient } from "@tanstack/react-query";
import { TENANT_PROFILE_KEY } from "../lib/profileTypes";
import { tsrClient } from "@mms/fe-core/api/tsRest";
import { assertContractOk } from "@mms/fe-core/api/contractError";

/** Replaces the primary phone entry, preserving any secondary numbers. */
function upsertPrimaryPhone(existing: readonly PhoneNumber[], number: string): PhoneNumber[] {
  const idx = existing.findIndex((phone) => phone.isPrimary);
  if (idx >= 0) {
    const next = [...existing];
    next[idx] = {
      ...existing[idx],
      number,
      isPrimary: true,
      label: existing[idx].label || "Primary",
    };
    return next;
  }
  return [{ label: "Primary", number, isPrimary: true }, ...existing];
}

/** Replaces the primary email entry, preserving secondaries; resets verification on change. */
function upsertPrimaryEmail(existing: readonly EmailAddress[], address: string): EmailAddress[] {
  const idx = existing.findIndex((email) => email.isPrimary);
  if (idx >= 0) {
    const next = [...existing];
    const changed = existing[idx].address !== address;
    next[idx] = {
      ...existing[idx],
      address,
      isPrimary: true,
      label: existing[idx].label || "Primary",
      isVerified: changed ? undefined : existing[idx].isVerified,
    };
    return next;
  }
  return [{ label: "Primary", address, isPrimary: true }, ...existing];
}

/** Editable contact-field values derived from the profile payload. */
function contactFieldSeed(profile: TenantProfileData | undefined): {
  name: string;
  phone: string;
  contactEmail: string;
} {
  if (!profile) return { name: "", phone: "", contactEmail: "" };
  return {
    name: profile.contact?.name ?? profile.name ?? "",
    phone: profile.contact
      ? getPrimaryPhone(profile.contact) || ""
      : String(Reflect.get(profile, "phone") ?? ""),
    contactEmail: profile.contact
      ? getPrimaryEmail(profile.contact) || ""
      : String(Reflect.get(profile, "email") ?? ""),
  };
}

export function useAccountProfileContactActions() {
  const { t } = useTranslation();
  const { checkUserAuth } = useAuth();
  const queryClient = useQueryClient();
  const { data: profile, refetch } = useTenantProfile();

  const updateContactMutation = tsrClient.profile.updateContact.useMutation();

  const seededFields = contactFieldSeed(profile);
  const [name, setName] = useState(seededFields.name);
  const [phone, setPhone] = useState(seededFields.phone);
  const [contactEmail, setContactEmail] = useState(seededFields.contactEmail);
  const [baseline, setBaseline] = useState(seededFields);
  const [contactErrors, setContactErrors] = useState<Record<string, string>>({});
  const [savingContact, setSavingContact] = useState(false);
  const guardContactSave = useSubmitGuard();
  const [previousProfile, setPreviousProfile] = useState(profile);
  const [previousUserId, setPreviousUserId] = useState<string | undefined>(
    typeof profile?.id === "string" ? profile.id : undefined,
  );

  const isDirty =
    name !== baseline.name || phone !== baseline.phone || contactEmail !== baseline.contactEmail;
  const currentUserId = typeof profile?.id === "string" ? profile.id : undefined;

  // Re-seed editable fields only when the profile user changes or the form is clean,
  // so a background refetch / WebSocket invalidation never clobbers dirty user edits.
  if (previousProfile !== profile) {
    setPreviousProfile(profile);
    if (profile && (!isDirty || currentUserId !== previousUserId)) {
      setPreviousUserId(currentUserId);
      const nextFields = contactFieldSeed(profile);
      setName(nextFields.name);
      setPhone(nextFields.phone);
      setContactEmail(nextFields.contactEmail);
      setBaseline(nextFields);
    }
  }

  /** Persists the own-contact patch (shared by Save and avatar crop). Empty arrays clear. */
  const persistOwnContact = async (avatar: string | undefined): Promise<void> => {
    if (!profile?.contact) return;
    await guardContactSave(async () => {
      setSavingContact(true);
      setContactErrors({});
      try {
        const trimmedName = name.trim();
        const trimmedPhone = phone.trim();
        const trimmedEmail = contactEmail.trim().toLowerCase();
        const existingPhones = profile.contact!.phones ?? [];
        const existingEmails = profile.contact!.emails ?? [];
        // Empty array is authoritative — clears the collection (form-architecture §3).
        const phones = trimmedPhone ? upsertPrimaryPhone(existingPhones, trimmedPhone) : [];
        const emails = trimmedEmail ? upsertPrimaryEmail(existingEmails, trimmedEmail) : [];
        const checked = ownContactPatchBodySchema.safeParse({
          name: trimmedName,
          phone: trimmedPhone,
          phones,
          emails,
          avatar,
        });
        if (!checked.success) {
          setContactErrors(
            mapZodFormErrors(checked.error, (msg) => translateValidationMessage(msg, t)),
          );
          notify.error(t("common.formPleaseFixErrors"));
          return;
        }

        const response = await updateContactMutation.mutateAsync({
          body: checked.data,
        });
        assertContractOk(response, t("errors.boundary.description"));
        setBaseline({ name: trimmedName, phone: trimmedPhone, contactEmail: trimmedEmail });

        await queryClient.invalidateQueries({ queryKey: TENANT_PROFILE_KEY });
        await refetch();
        await checkUserAuth();
        notify.success(t("account.contactSaved"));
      } catch (error: unknown) {
        const mapped = mapApiFormError(error, (msg) => translateValidationMessage(msg, t));
        if (mapped.fieldErrors) setContactErrors(mapped.fieldErrors);
        const validationMessage = getApiValidationMessage(error);
        const message = mapped.message || validationMessage || t("errors.boundary.description");
        notify.error(validationMessage ? t("account.contactUniqueConflict") : message, {
          description: validationMessage || undefined,
        });
      } finally {
        setSavingContact(false);
      }
    });
  };

  const handleSaveContact = (): Promise<void> =>
    persistOwnContact(profile?.contact?.avatar ?? undefined);

  const handleAvatarCrop = (url: string): Promise<void> => persistOwnContact(url);

  const updateName = (value: string): void => {
    setName(value);
    if (contactErrors.name) setContactErrors((prev) => ({ ...prev, name: "" }));
  };
  const updatePhone = (value: string): void => {
    setPhone(value);
    if (contactErrors.phone || contactErrors.phones) {
      setContactErrors((prev) => ({ ...prev, phone: "", phones: "" }));
    }
  };
  const updateContactEmail = (value: string): void => {
    setContactEmail(value);
    if (contactErrors.emails || contactErrors.email) {
      setContactErrors((prev) => ({ ...prev, emails: "", email: "" }));
    }
  };
  const discardContactDraft = (): void => {
    setName(baseline.name);
    setPhone(baseline.phone);
    setContactEmail(baseline.contactEmail);
    setContactErrors({});
  };

  return {
    name,
    phone,
    contactEmail,
    contactErrors,
    isContactDirty: isDirty,
    savingContact,
    setName: updateName,
    setPhone: updatePhone,
    setContactEmail: updateContactEmail,
    discardContactDraft,
    handleSaveContact,
    handleAvatarCrop,
  };
}
