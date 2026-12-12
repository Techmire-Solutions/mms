import React from "react";
import {
  type Contact,
  getDisplayName,
  getPrimaryEmail,
  getPrimaryPhone,
  hasWhatsApp,
} from "@mms/contracts";
import { useTranslation } from "@mms/fe-core/i18n";
import { ModuleRowActionsMenu } from "@mms/ui/app/ModuleRowActionsMenu";
import { PersonMessagingRowActionsExtras } from "@mms/fe-core/components/PersonMessagingRowActionsExtras";

export interface ContactsRowActionsProps {
  contact: Contact;
  onView?: (contact: Contact) => void;
  onEdit: (contact: Contact) => void;
  onCopy?: (contact: Contact) => void;
  onDelete: (id: string | number) => void;
  onRestore?: (id: string | number) => void;
  onPermanentDelete?: (id: string | number) => void;
  /** Omit when messaging is forbidden (RBAC) or archive mode. */
  onWhatsApp?: (contacts: Contact[]) => void;
  onSms?: (contacts: Contact[]) => void;
  onEmail?: (contacts: Contact[]) => void;
  showArchived?: boolean;
  canWrite?: boolean;
  canDelete?: boolean;
  triggerClassName?: string;
  /** When true, omit View (face header/footer already opens the profile). */
  hideViewItem?: boolean;
  /** When true, omit messaging items (face icon strip already covers channels). */
  hideMessagingItems?: boolean;
}

/**
 * Contacts row/card actions — thin adapter over the shared
 * {@link ModuleRowActionsMenu}; messaging items are injected as module extras
 * and omitted (not disabled) when handlers are undefined or the channel is unavailable.
 */
export const ContactsRowActions = React.memo(function ContactsRowActions({
  contact,
  onView,
  onEdit,
  onCopy,
  onDelete,
  onRestore,
  onPermanentDelete,
  onWhatsApp,
  onSms,
  onEmail,
  showArchived = false,
  canWrite = false,
  canDelete = false,
  triggerClassName,
  hideViewItem = false,
  hideMessagingItems = false,
}: ContactsRowActionsProps): React.JSX.Element {
  const { t } = useTranslation();
  const primaryEmail = getPrimaryEmail(contact);
  const primaryPhone = getPrimaryPhone(contact);

  return (
    <ModuleRowActionsMenu
      triggerLabel={t("common.actionsFor", { name: getDisplayName(contact) })}
      viewLabel={t("contacts.table.viewProfile")}
      editLabel={t("contacts.table.edit")}
      copyLabel={t("common.copy")}
      deleteLabel={t("contacts.table.deleteContact")}
      restoreLabel={t("contacts.restoreContact")}
      permanentDeleteLabel={t("contacts.trash.permanentDelete")}
      archived={showArchived}
      canWrite={canWrite}
      canDelete={canDelete}
      onView={onView ? () => onView(contact) : undefined}
      onEdit={() => onEdit(contact)}
      onCopy={onCopy ? () => onCopy(contact) : undefined}
      onDelete={() => onDelete(contact.id)}
      onRestore={onRestore ? () => onRestore(contact.id) : undefined}
      onPermanentDelete={onPermanentDelete ? () => onPermanentDelete(contact.id) : undefined}
      hideViewItem={hideViewItem}
      triggerClassName={triggerClassName}
      extras={
        <PersonMessagingRowActionsExtras
          phone={primaryPhone}
          email={primaryEmail}
          hasWhatsApp={hasWhatsApp(contact)}
          hideMessagingItems={hideMessagingItems || showArchived}
          onWhatsApp={() => onWhatsApp?.([contact])}
          onSms={() => onSms?.([contact])}
          onEmail={() => onEmail?.([contact])}
          labels={{
            whatsapp: t("contacts.whatsapp"),
            sms: t("contacts.sms"),
            email: t("contacts.detail.emailAction"),
          }}
        />
      }
    />
  );
});
