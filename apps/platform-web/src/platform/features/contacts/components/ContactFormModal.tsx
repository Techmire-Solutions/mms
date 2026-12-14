import React, { useState } from "react";
import { Input } from "@mms/ui";
import { FormModal } from "@mms/fe-core/components/FormModal";
import { Field } from "@mms/fe-core/components/FormPrimitives";
import { FormSelect } from "@mms/fe-core/components/FormSelect";
import { useTranslation } from "@mms/fe-core/i18n";
import { getPlatformErrorMessage } from "@/platform/features/auth/lib/platformAuthErrors";
import type { PlatformContactDto, PlatformContactGender } from "@mms/contracts";
import {
  PLATFORM_CONTACT_KINDS,
  PLATFORM_CONTACT_KIND_LABEL_KEYS,
  type PlatformContactKind,
} from "@/platform/features/contacts/lib/platformContactKinds";

export interface ContactFormState {
  name: string;
  email: string;
  phone: string;
  gender: PlatformContactGender | "";
  kind: PlatformContactDto["kind"];
  notes: string;
}

const EMPTY_FORM: ContactFormState = {
  name: "",
  email: "",
  phone: "",
  gender: "",
  kind: "external",
  notes: "",
};

function toFormState(
  initial: PlatformContactDto | null,
  defaultKind?: PlatformContactKind,
): ContactFormState {
  if (!initial) return { ...EMPTY_FORM, ...(defaultKind ? { kind: defaultKind } : {}) };
  return {
    name: initial.name,
    email: initial.email ?? "",
    phone: initial.phone ?? "",
    gender: initial.gender ?? "",
    kind: initial.kind,
    notes: initial.notes ?? "",
  };
}

function formsEqual(first: ContactFormState, second: ContactFormState): boolean {
  return (Object.keys(first) as Array<keyof ContactFormState>).every(
    (key) => first[key] === second[key],
  );
}

/** Create/edit platform contact (shared FormModal lifecycle). */
export function ContactFormModal({
  initial,
  defaultKind,
  saving,
  onClose,
  onSave,
}: {
  initial: PlatformContactDto | null;
  defaultKind?: PlatformContactKind;
  saving: boolean;
  onClose: () => void;
  onSave: (form: ContactFormState) => Promise<void>;
}): React.JSX.Element {
  const { t } = useTranslation();
  const [initialForm] = useState<ContactFormState>(() => toFormState(initial, defaultKind));
  const [form, setForm] = useState<ContactFormState>(initialForm);
  const [formError, setFormError] = useState<string | null>(null);

  const handleSave = async (): Promise<void> => {
    setFormError(null);
    try {
      await onSave(form);
    } catch (error) {
      setFormError(getPlatformErrorMessage(error, t, undefined, "platform.loadFailed"));
    }
  };

  return (
    <FormModal
      open
      onClose={onClose}
      title={initial ? t("platform.contacts.edit") : t("platform.contacts.add")}
      saveLabel={t("common.save")}
      onSave={handleSave}
      isDirty={!formsEqual(form, initialForm)}
      error={formError ?? undefined}
      discardUnsavedTitle={t("settings.unsavedChanges")}
      discardUnsavedDescription={t("settings.unsavedChanges")}
      saving={saving}
    >
      <div className="space-y-4">
        <Field id="c-name" label={t("platform.contacts.name")}>
          <Input
            id="c-name"
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
          />
        </Field>
        <Field id="c-email" label={t("platform.contacts.email")}>
          <Input
            id="c-email"
            value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
          />
        </Field>
        <Field id="c-phone" label={t("platform.contacts.phone")}>
          <Input
            id="c-phone"
            value={form.phone}
            onChange={(e) => setForm({ ...form, phone: e.target.value })}
          />
        </Field>
        <Field id="c-gender" label={t("platform.contacts.gender")}>
          <FormSelect
            id="c-gender"
            name="gender"
            value={form.gender}
            onChange={(value) => setForm({ ...form, gender: value as PlatformContactGender | "" })}
            placeholder={t("platform.contacts.gender")}
            options={[
              { value: "male", label: t("contacts.gender.male") },
              { value: "female", label: t("contacts.gender.female") },
            ]}
          />
        </Field>
        <Field id="c-kind" label={t("platform.contacts.kind")}>
          <FormSelect
            id="c-kind"
            name="kind"
            value={form.kind}
            onChange={(value) => setForm({ ...form, kind: value as PlatformContactKind })}
            options={PLATFORM_CONTACT_KINDS.map((o) => ({
              value: o,
              label: t(PLATFORM_CONTACT_KIND_LABEL_KEYS[o]),
            }))}
          />
        </Field>
        <Field id="c-notes" label={t("platform.contacts.notes")}>
          <Input
            id="c-notes"
            value={form.notes}
            onChange={(e) => setForm({ ...form, notes: e.target.value })}
          />
        </Field>
      </div>
    </FormModal>
  );
}
