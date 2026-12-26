import { useMemo, useRef, useState } from "react";
import {
  buildContactRequiredFieldsBase,
  listContactRequirableFields,
  setContactFieldRequired,
  type ContactRequirableField,
  type FieldConfig,
} from "@mms/contracts";
import { useTranslation } from "@mms/fe-core/i18n";
import { notify } from "@mms/fe-core/notify";
import {
  useContactsContractFieldConfig,
  useContactsContractUpdateFieldConfig,
} from "./useContactsQueries.js";

const requiredSignature = (config: FieldConfig): string =>
  JSON.stringify(listContactRequirableFields(config).map((row) => [row.id, row.required]));

export interface ContactsRequiredFieldsSetupState {
  rows: ContactRequirableField[];
  /** False until the saved configuration has loaded; editing and saving wait for it. */
  ready: boolean;
  loadFailed: boolean;
  isDirty: boolean;
  saving: boolean;
  setRequired: (id: string, required: boolean) => void;
  save: () => Promise<void>;
}

/** Draft + save flow for Contacts Setup → Required fields. */
export function useContactsRequiredFieldsSetup(): ContactsRequiredFieldsSetupState {
  const { t } = useTranslation();
  const query = useContactsContractFieldConfig();
  const mutation = useContactsContractUpdateFieldConfig();
  const [draft, setDraft] = useState<FieldConfig | null>(null);
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);

  const ready = query.isSuccess;
  const savedBody = query.data?.body.config as Partial<FieldConfig> | null | undefined;
  const saved = useMemo(() => buildContactRequiredFieldsBase(savedBody), [savedBody]);
  const config = draft ?? saved;
  const rows = useMemo(() => listContactRequirableFields(config), [config]);
  const isDirty = draft !== null && requiredSignature(draft) !== requiredSignature(saved);

  const setRequired = (id: string, required: boolean): void => {
    if (!ready || savingRef.current) return;
    setDraft(setContactFieldRequired(config, id, required));
  };

  const save = async (): Promise<void> => {
    // Synchronous guard: a double click must not send two PUTs.
    if (!ready || !isDirty || !draft || savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    try {
      await mutation.mutateAsync({
        body: {
          version: draft.version,
          enabledTabs: draft.enabledTabs,
          requiredTabs: draft.requiredTabs,
          fields: Object.fromEntries(
            Object.entries(draft.fields).map(([tabId, fields]) => [
              tabId,
              fields.map((field) => ({ ...field })),
            ]),
          ),
        },
      });
      notify.success(t("contacts.setup.requiredFieldsSaved"));
      setDraft(null);
    } catch {
      notify.error(t("contacts.saveFailed"));
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  return { rows, ready, loadFailed: query.isError, isDirty, saving, setRequired, save };
}
