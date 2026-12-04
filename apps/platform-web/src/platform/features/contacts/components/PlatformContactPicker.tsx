import React, { useMemo, useState } from "react";
import { UserPlus } from "lucide-react";
import type { PlatformContactDto } from "@mms/contracts";
import { Button } from "@mms/ui";
import { SearchableSelectField } from "@mms/fe-core/components/SearchableSelectField";
import { useTranslation } from "@mms/fe-core/i18n";
import { notify } from "@/lib/notify";
import { usePlatformPermissions } from "@/platform/hooks/usePlatformPermissions";
import {
  useCreatePlatformContact,
  usePlatformContacts,
} from "@/platform/features/contacts/hooks/usePlatformContacts";
import {
  ContactFormModal,
  type ContactFormState,
} from "@/platform/features/contacts/components/ContactFormModal";

/** Splits a platform contact's full name into first and last name segments. */
export function splitContactName(fullName: string): { firstName: string; lastName: string } {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return { firstName: "", lastName: "" };
  if (parts.length === 1) return { firstName: parts[0], lastName: "" };
  return { firstName: parts[0], lastName: parts.slice(1).join(" ") };
}

function formatContactOptionLabel(contact: PlatformContactDto): string {
  const details = [contact.email, contact.phone].filter(Boolean).join(" · ");
  return details ? `${contact.name} (${details})` : contact.name;
}

export interface PlatformContactPickerProps {
  id?: string;
  value?: string;
  disabled?: boolean;
  required?: boolean;
  onSelect: (contact: PlatformContactDto | null) => void;
}

/**
 * Searchable picker over the Platform Contacts directory with inline quick-create.
 * Used by New Madrasa onboarding (`AdminSetup`) and Workspace Create Admin dialog.
 */
export function PlatformContactPicker({
  id = "platform-contact-picker",
  value = "",
  disabled = false,
  required = false,
  onSelect,
}: PlatformContactPickerProps): React.JSX.Element | null {
  const { t } = useTranslation();
  const { canContacts } = usePlatformPermissions();
  const [search, setSearch] = useState("");
  const [createOpen, setCreateOpen] = useState(false);

  const {
    data: contacts = [],
    isLoading,
    isError,
    refetch,
  } = usePlatformContacts({
    search: search.trim() || undefined,
    limit: 100,
  });
  const createContact = useCreatePlatformContact();

  const options = useMemo(
    () =>
      contacts.map((contact) => ({
        value: contact.id,
        label: formatContactOptionLabel(contact),
      })),
    [contacts],
  );

  if (!canContacts) return null;

  const handleChange = (contactId: string): void => {
    if (!contactId) {
      onSelect(null);
      return;
    }
    const found = contacts.find((c) => c.id === contactId) ?? null;
    onSelect(found);
  };

  const handleCreateSave = async (form: ContactFormState): Promise<void> => {
    const created = await createContact.mutateAsync({
      name: form.name.trim(),
      email: form.email.trim() || null,
      phone: form.phone.trim() || null,
      gender: form.gender || null,
      kind: form.kind,
      tags: [],
      notes: form.notes.trim() || null,
    });
    notify.success(t("platform.contacts.saved"));
    setCreateOpen(false);
    onSelect(created);
  };

  return (
    <div className="space-y-2 rounded-lg border border-border/70 bg-muted/20 p-3">
      <div className="flex flex-wrap items-end gap-2">
        <div className="min-w-0 flex-1">
          <SearchableSelectField
            id={id}
            label={t("onboarding.admin.selectContact")}
            placeholder={t("onboarding.admin.selectContactPlaceholder")}
            searchPlaceholder={t("platform.contacts.searchHint")}
            hint={t("onboarding.admin.selectContactHint")}
            loadingLabel={t("common.loading")}
            value={value}
            onChange={handleChange}
            options={options}
            onSearchChange={setSearch}
            isLoading={isLoading}
            disabled={disabled}
            required={required}
            error={isError ? t("platform.contacts.loadFailed") : undefined}
            onRetry={isError ? () => void refetch() : undefined}
            retryLabel={t("common.retry")}
          />
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          icon={UserPlus}
          className="min-h-11 shrink-0"
          disabled={disabled}
          onClick={() => setCreateOpen(true)}
        >
          {t("platform.contacts.add")}
        </Button>
      </div>

      {createOpen ? (
        <ContactFormModal
          initial={null}
          defaultKind="workspace_admin"
          saving={createContact.isPending}
          onClose={() => setCreateOpen(false)}
          onSave={handleCreateSave}
        />
      ) : null}
    </div>
  );
}
