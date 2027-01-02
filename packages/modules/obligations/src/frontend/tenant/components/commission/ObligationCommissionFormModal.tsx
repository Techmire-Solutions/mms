import React, { useRef, useState } from "react";
import { Percent } from "lucide-react";
import type { AppTranslationKey, ObligationContactCommission } from "@mms/contracts";
import { Input } from "@mms/ui";
import { FormModal } from "@mms/fe-core/components/FormModal";
import { Field } from "@mms/fe-core/components/FormPrimitives";
import { FormSelect } from "@mms/fe-core/components/FormSelect";
import { useTranslation } from "@mms/fe-core/i18n";
import { useDirtySnapshot } from "@mms/fe-core/forms/useDirtySnapshot";
import { mapApiFormError } from "@mms/fe-core/forms/serverFormErrors";
import { translateApiMessage } from "@mms/fe-core/forms/translateValidationMessage";
import ContactPicker from "../../host/ContactPicker";
import { useDistributionAccountOptions } from "../../hooks/useDistributionAccountOptions";

export interface ObligationCommissionFormModalProps {
  /** The row being edited, or `null` to add a new rate. */
  initial: ObligationContactCommission | null;
  /** Contacts that already have a rate (excluding the edited row), to stop duplicates early. */
  configuredContactIds: ReadonlySet<string>;
  onSave: (row: ObligationContactCommission) => Promise<unknown>;
  onClose: () => void;
}

type FormErrors = Partial<Record<"contact_id" | "percentage" | "account_id", AppTranslationKey>>;

interface CommissionDraft {
  contact_id: string;
  percentage: string;
  account_id: string;
}

const PERCENTAGE_TEXT_RE = /^\d{1,3}(\.\d{1,2})?$/;

/** Validates the draft; the server re-validates with the shared Zod schema. */
export function validateCommissionDraft(
  draft: CommissionDraft,
  configuredContactIds: ReadonlySet<string>,
): FormErrors {
  const errors: FormErrors = {};
  if (!draft.contact_id) errors.contact_id = "obligations.commission.contactRequired";
  else if (configuredContactIds.has(draft.contact_id)) {
    errors.contact_id = "obligations.commission.contactAlreadyConfigured";
  }
  const percentageText = draft.percentage.trim();
  const percentage = Number(percentageText);
  if (
    !percentageText ||
    !PERCENTAGE_TEXT_RE.test(percentageText) ||
    !Number.isFinite(percentage) ||
    percentage <= 0 ||
    percentage > 100
  ) {
    errors.percentage = "obligations.commission.percentageInvalid";
  }
  if (!draft.account_id) errors.account_id = "obligations.commission.accountRequired";
  return errors;
}

export function ObligationCommissionFormModal({
  initial,
  configuredContactIds,
  onSave,
  onClose,
}: ObligationCommissionFormModalProps): React.JSX.Element {
  const { t } = useTranslation();
  const accountOptions = useDistributionAccountOptions("Liability");
  const initialDraft: CommissionDraft = {
    contact_id: initial?.contact_id ?? "",
    percentage: initial ? String(initial.percentage) : "",
    account_id: initial?.account_id ?? "",
  };
  const [draft, setDraft] = useState<CommissionDraft>(initialDraft);
  const [errors, setErrors] = useState<FormErrors>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const inFlightRef = useRef(false);
  const { isDirty } = useDirtySnapshot(draft, `commission:${initial?.id ?? "new"}`, initialDraft);

  const handleSave = async (): Promise<void> => {
    const validation = validateCommissionDraft(draft, configuredContactIds);
    setErrors(validation);
    if (Object.keys(validation).length > 0 || inFlightRef.current) return;
    inFlightRef.current = true;
    setSaving(true);
    setServerError(null);
    try {
      await onSave({
        id: initial?.id ?? `cm${crypto.randomUUID()}`,
        contact_id: draft.contact_id,
        percentage: Number(draft.percentage),
        account_id: draft.account_id,
      });
    } catch (error: unknown) {
      setServerError(
        mapApiFormError(error, (message: string) => translateApiMessage(message, t)).message ??
          t("obligations.saveFailed"),
      );
    } finally {
      inFlightRef.current = false;
      setSaving(false);
    }
  };

  const fieldError = (key: keyof FormErrors) => (errors[key] ? t(errors[key]!) : undefined);

  return (
    <FormModal
      open
      onClose={onClose}
      title={initial ? t("obligations.commission.editTitle") : t("obligations.commission.addTitle")}
      icon={Percent}
      cancelLabel={t("common.cancel")}
      saveLabel={t("common.save")}
      onSave={handleSave}
      saving={saving}
      saveDisabled={saving}
      isDirty={isDirty}
      discardUnsavedTitle={t("settings.unsavedChanges")}
      discardUnsavedDescription={t("common.discardUnsavedDescription")}
      error={serverError ?? undefined}
      formId="obligation-commission-form"
    >
      <form
        id="obligation-commission-form"
        noValidate
        className="space-y-4"
        onSubmit={(event: React.FormEvent) => {
          event.preventDefault();
          if (!saving && !inFlightRef.current) void handleSave();
        }}
      >
        <ContactPicker
          id="obligation-commission-contact"
          label={t("obligations.commission.contact")}
          required
          error={Boolean(errors.contact_id)}
          errorMessage={fieldError("contact_id")}
          value={draft.contact_id || null}
          onChange={(contactId: string | number | null) =>
            setDraft({ ...draft, contact_id: contactId != null ? String(contactId) : "" })
          }
          allowCreate={false}
          disabled={saving || Boolean(initial)}
          searchPlaceholder={t("contacts.picker.searchPlaceholder")}
        />
        <Field
          id="obligation-commission-percentage"
          label={t("obligations.commission.percentage")}
          required
          error={fieldError("percentage")}
        >
          <Input
            id="obligation-commission-percentage"
            name="percentage"
            type="text"
            inputMode="decimal"
            value={draft.percentage}
            onChange={(event: React.ChangeEvent<HTMLInputElement>) =>
              setDraft({ ...draft, percentage: event.target.value })
            }
            placeholder={t("obligations.commission.percentagePlaceholder")}
            disabled={saving}
          />
        </Field>
        <Field
          id="obligation-commission-account"
          label={t("obligations.commission.account")}
          hint={t("obligations.commission.accountHint")}
          required
          error={fieldError("account_id")}
        >
          <FormSelect
            id="obligation-commission-account"
            name="account_id"
            value={draft.account_id}
            onChange={(value: string) => setDraft({ ...draft, account_id: value })}
            options={accountOptions.filter((option) => option.value !== "")}
            placeholder={t("obligations.commission.selectAccount")}
            disabled={saving}
            className="w-full"
          />
        </Field>
      </form>
    </FormModal>
  );
}
