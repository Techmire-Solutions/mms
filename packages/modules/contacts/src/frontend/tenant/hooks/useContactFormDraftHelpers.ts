import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type Dispatch,
  type SetStateAction,
} from "react";
import { formatContactPhoneDisplay } from "@mms/fe-core/lib/contactI18n";
import { prepareAvatarPreview } from "@mms/mod-contacts/frontend/tenant/lib/avatarPreview";
import { notify } from "@mms/fe-core/notify";
import { useTranslation } from "@mms/fe-core/i18n";
import { useIdentityReset } from "@mms/fe-core/forms/useIdentityReset";
import { imageUploadErrorDetail, imageUploadErrorKey } from "@mms/fe-core/lib/imageUploadErrors";
import {
  isContactCustomCollectionTab,
  REMOVED_FORM_FIELD_KEYS,
  validatePhoneNumberByCountry,
  type Contact,
  type FieldDefinition,
  type ValidationError,
} from "@mms/contracts";

export function useContactFormDraftHelpers({
  formInstanceId: _formInstanceId,
  open,
  contactId,
  defaultCountryCode,
  validationErrors,
  setValidationErrors,
  contactDraft,
  setContactDraft,
  isTabFieldEnabled,
  isTabFieldRequired,
  fields,
}: {
  formInstanceId: string;
  open: boolean;
  contactId?: string;
  defaultCountryCode: string;
  validationErrors: ValidationError[];
  setValidationErrors?: Dispatch<SetStateAction<ValidationError[]>>;
  contactDraft: Partial<Contact>;
  setContactDraft: Dispatch<SetStateAction<Partial<Contact>>>;
  isTabFieldEnabled?: (tabId: string, fieldId: string) => boolean;
  isTabFieldRequired?: (tabId: string, fieldId: string) => boolean;
  fields?: Record<string, FieldDefinition[]>;
}) {
  const { t } = useTranslation();
  const [cropSrc, setCropSrcState] = useState<string | null>(null);
  const cropPreviewCleanupRef = useRef<(() => void) | null>(null);

  /** Revokes the cropper object URL when replaced or when the draft unmounts. */
  const setCropSrc = useCallback((next: string | null) => {
    if (next === null) {
      cropPreviewCleanupRef.current?.();
      cropPreviewCleanupRef.current = null;
    }
    setCropSrcState(next);
  }, []);

  // An unfinished avatar crop belongs to one form session; reopening (or
  // switching record) must not resurrect the previous cropper.
  useIdentityReset(`${open}:${contactId ?? "new"}`, () => {
    setCropSrc(null);
  });

  useEffect(
    () => () => {
      cropPreviewCleanupRef.current?.();
      cropPreviewCleanupRef.current = null;
    },
    [],
  );

  const collectionCounts = useMemo(() => {
    const filledPhones = (contactDraft.phones || []).filter((phone) =>
      (phone.number || "").trim(),
    ).length;
    const filledEmails = (contactDraft.emails || []).filter((email) =>
      (email.address || "").trim(),
    ).length;
    const filledAddresses = (contactDraft.addresses || []).filter((address) =>
      (address.line1 || "").trim(),
    ).length;
    const filledSocials = (contactDraft.socials || []).filter((social) =>
      (social.url || "").trim(),
    ).length;
    const filledEducation = (contactDraft.education || []).filter((edu) =>
      (edu.institution || edu.fieldOfStudy || "").trim(),
    ).length;
    const filledExperience = (contactDraft.experience || []).filter((exp) =>
      (exp.title || exp.organization || "").trim(),
    ).length;
    const filledSkills = (contactDraft.skills || []).filter((skill) =>
      (skill.name || "").trim(),
    ).length;
    const filledRelationships = (contactDraft.relationshipContacts || []).filter(
      (link) => link.contactId,
    ).length;
    const filledBankDetails = (contactDraft.bankDetails || []).filter((b) =>
      (b.accountNumber || b.bankName || b.accountTitle || "").trim(),
    ).length;
    const customCollectionCounts: Record<string, number> = {};
    for (const tabId of Object.keys(fields ?? {})) {
      if (!isContactCustomCollectionTab(tabId)) continue;
      const rows = (contactDraft as Record<string, unknown>)[tabId];
      customCollectionCounts[tabId] = Array.isArray(rows) ? rows.length : 0;
    }
    return {
      ...customCollectionCounts,
      filledPhones,
      filledEmails,
      filledAddresses,
      filledSocials,
      filledEducation,
      filledExperience,
      filledSkills,
      filledRelationships,
      filledBankDetails,
    };
  }, [contactDraft, fields]);

  const isFieldEnabled = useCallback(
    (tabId: string, fieldId: string) => {
      if ((REMOVED_FORM_FIELD_KEYS as readonly string[]).includes(fieldId)) return false;
      if (isTabFieldEnabled) return isTabFieldEnabled(tabId, fieldId);
      return true;
    },
    [isTabFieldEnabled],
  );

  const isFieldRequired = useCallback(
    (tabId: string, fieldId: string) => {
      if (tabId === "basic" && (fieldId === "firstName" || fieldId === "gender")) return true;
      if (isTabFieldRequired) return isTabFieldRequired(tabId, fieldId);
      return false;
    },
    [isTabFieldRequired],
  );

  const getFieldError = useCallback(
    (fieldId: string) => {
      const found = validationErrors.find(
        (err) => err.fieldId === fieldId && err.index === undefined,
      );
      return found?.message;
    },
    [validationErrors],
  );

  const getListItemError = useCallback(
    (tabId: string, fieldId: string, index: number) => {
      const found = validationErrors.find(
        (err) => err.tabId === tabId && err.fieldId === fieldId && err.index === index,
      );
      return found?.message;
    },
    [validationErrors],
  );

  const updateDraft = useCallback(
    (patch: Partial<Contact>) => {
      setContactDraft((prev) => {
        const next = { ...prev, ...patch };
        if (patch.firstName !== undefined || patch.lastName !== undefined) {
          const first = next.firstName || "";
          const last = next.lastName || "";
          next.name = [first, last].filter(Boolean).join(" ");
        }
        return next;
      });
    },
    [setContactDraft],
  );

  const handleAvatarFileSelect = useCallback(
    (file: File) => {
      void (async () => {
        try {
          const prepared = await prepareAvatarPreview(file);
          cropPreviewCleanupRef.current?.();
          cropPreviewCleanupRef.current = prepared.cleanup;
          setCropSrcState(prepared.url);
        } catch (error) {
          const detail = imageUploadErrorDetail(error);
          notify.error(t(imageUploadErrorKey(error)), detail ? { description: detail } : undefined);
        }
      })();
    },
    [t],
  );

  const handleAvatarChange = useCallback(
    (event: ChangeEvent<HTMLInputElement>) => {
      const file = event.target.files?.[0];
      if (file) handleAvatarFileSelect(file);
      event.target.value = "";
    },
    [handleAvatarFileSelect],
  );

  const handlePhoneBlur = useCallback(
    (index: number) => {
      setContactDraft((prev) => {
        const currentPhones = prev.phones || [];
        const phone = currentPhones[index];
        if (!phone || !phone.number) return prev;
        const previousNumber = phone.number.trim();
        const effectiveCountry = phone.countryCode || defaultCountryCode;
        const { countryCode, formattedNumber: number } = formatContactPhoneDisplay(
          phone.number,
          effectiveCountry,
        );

        if (setValidationErrors) {
          const res = validatePhoneNumberByCountry(number, countryCode, { t });
          setValidationErrors((errs) => {
            const filtered = errs.filter(
              (e) => !(e.tabId === "phones" && e.fieldId === "number" && e.index === index),
            );
            if (!res.isValid) {
              filtered.push({
                tabId: "phones",
                fieldId: "number",
                index,
                message: res.error || t("contacts.validation.phoneInvalidGeneric"),
              });
            }
            return filtered;
          });
        }

        const updatedPhones = [...currentPhones];
        if (previousNumber !== number.trim()) {
          const { whatsappStatus: _cleared, ...rest } = phone;
          void _cleared;
          updatedPhones[index] = { ...rest, countryCode, number };
        } else {
          updatedPhones[index] = { ...phone, countryCode, number };
        }
        return { ...prev, phones: updatedPhones };
      });
    },
    [defaultCountryCode, setContactDraft, setValidationErrors, t],
  );

  return {
    cropSrc,
    setCropSrc,
    collectionCounts,
    isFieldEnabled,
    isFieldRequired,
    getFieldError,
    getListItemError,
    updateDraft,
    handleAvatarChange,
    handleAvatarFileSelect,
    handlePhoneBlur,
  };
}
