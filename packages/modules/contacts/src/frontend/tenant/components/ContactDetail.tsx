import React from "react";
import { DetailDrawerShell } from "@mms/fe-core/components/DetailDrawerShell";
import { getDisplayName, type Contact } from "@mms/contracts";
import { useTranslation } from "@mms/fe-core/i18n";
import { useContactDetailAttachments } from "../hooks/useContactDetailAttachments";
import { useContactDetailViewModel } from "../hooks/useContactDetailViewModel";
import { ConfirmAlertDialog } from "@mms/fe-core/components/ConfirmAlertDialog";
import { ErrorState } from "@mms/fe-core/components/ErrorState";
import { Skeleton } from "@mms/ui";
import { ContactDetailDrawerContent } from "./detail/ContactDetailDrawerContent.js";
import {
  ContactDetailDrawerArchivedBanner,
  ContactDetailDrawerFooter,
  ContactDetailDrawerHeaderActions,
  ContactDetailDrawerTabBar,
} from "./detail/ContactDetailDrawerChrome.js";

export interface ContactDetailProps {
  contact: Contact;
  onClose: () => void;
  onEdit: (contact: Contact) => void;
  onWhatsApp?: (contacts: Contact[]) => void;
  onSms?: (contacts: Contact[]) => void;
  onEmail?: (contacts: Contact[]) => void;
  allContacts?: Contact[];
  onUpdateContact?: (contact: Contact) => Promise<void>;
  canWrite?: boolean;
  canDelete?: boolean;
  onRestore?: (contactId: string | number) => void | Promise<void>;
  onNavigateToContact?: (contactId: string | number) => void;
}

/**
 * Contacts Detail DetailDrawerShell: orchestrates tab state, timeline notes, file uploads,
 * communications actions, and soft-delete/restore operations within {@link DetailDrawerShell}.
 */
export function ContactDetail({
  contact: initialContact,
  onClose,
  onEdit,
  onWhatsApp,
  onSms,
  onEmail,
  allContacts = [],
  onUpdateContact,
  canWrite = false,
  canDelete = false,
  onRestore,
  onNavigateToContact,
}: ContactDetailProps): React.JSX.Element {
  const { t } = useTranslation();

  const {
    contactState,
    setContactState,
    canPersistContact,
    detailTabs,
    activeTab,
    setActiveTab,
    grouped,
    formatFieldValue,
    visibleCollectionFields,
    combinedActivities,
    primaryPhone,
    primaryEmail,
    handleAddNote,
    handleNavigateToContact,
    isHydrating,
    hydrationFailed,
    retryHydration,
  } = useContactDetailViewModel({
    initialContact,
    allContacts,
    onUpdateContact,
    canWrite,
    onNavigateToContact,
  });

  const displayName = getDisplayName(contactState);
  const isArchived = Boolean(contactState.deletedAt);
  const hasFooterStamp = Boolean(contactState.updatedAt || contactState.createdAt);

  const {
    isDragging,
    setIsDragging,
    isUploading,
    pendingAttachmentDelete,
    setPendingAttachmentDelete,
    fileInputRef,
    handleFiles,
    handleFileChange,
    confirmAttachmentDelete,
  } = useContactDetailAttachments({
    contactState,
    setContactState,
    canPersistContact,
    onUpdateContact,
  });

  const headerActionsNode = (
    <ContactDetailDrawerHeaderActions
      canWrite={canWrite}
      canDelete={canDelete}
      contact={contactState}
      onEdit={onEdit}
      onRestore={onRestore}
    />
  );

  const headerExtraNode = (
    <div className="space-y-2">
      <ContactDetailDrawerArchivedBanner contact={contactState} />
      <ContactDetailDrawerTabBar
        detailTabs={detailTabs}
        activeTab={activeTab}
        onTabChange={setActiveTab}
      />
    </div>
  );

  const footerNode = hasFooterStamp ? <ContactDetailDrawerFooter contact={contactState} /> : null;

  return (
    <DetailDrawerShell
      onClose={onClose}
      title={displayName}
      subtitle={isArchived ? t("contacts.detail.archivedSubtitle") : undefined}
      ariaLabel={t("contacts.detail.ariaLabel", { name: displayName })}
      headerActions={headerActionsNode}
      headerExtra={headerExtraNode}
      footer={footerNode}
    >
      {isHydrating ? (
        <div role="status" aria-live="polite" aria-busy="true" className="space-y-3">
          <span className="sr-only">{t("common.loading")}</span>
          <Skeleton className="h-24 w-full rounded-2xl" aria-hidden="true" />
          <Skeleton className="h-11 w-full rounded-xl" aria-hidden="true" />
          <Skeleton className="h-24 w-full rounded-2xl" aria-hidden="true" />
        </div>
      ) : hydrationFailed ? (
        <ErrorState
          title={t("contacts.detail.loadFailed")}
          description={t("contacts.loadFailedHint")}
          onRetry={() => void retryHydration()}
        />
      ) : (
        <ContactDetailDrawerContent
          activeTab={activeTab}
          contactState={contactState}
          allContacts={allContacts}
          grouped={grouped}
          formatFieldValue={formatFieldValue}
          visibleCollectionFields={visibleCollectionFields}
          primaryPhone={primaryPhone}
          primaryEmail={primaryEmail}
          onWhatsApp={!isArchived ? onWhatsApp : undefined}
          onSms={!isArchived ? onSms : undefined}
          onEmail={!isArchived ? onEmail : undefined}
          onNavigateToContact={handleNavigateToContact}
          activities={combinedActivities}
          canPersistContact={!isArchived && canPersistContact}
          onAddNote={handleAddNote}
          isDragging={isDragging}
          isUploading={isUploading}
          fileInputRef={fileInputRef}
          onDraggingChange={setIsDragging}
          onFiles={handleFiles}
          onFileChange={handleFileChange}
          onRequestDelete={setPendingAttachmentDelete}
        />
      )}
      <ConfirmAlertDialog
        open={pendingAttachmentDelete !== null}
        onOpenChange={(open) => {
          if (!open) setPendingAttachmentDelete(null);
        }}
        title={t("contacts.detail.confirmDeleteAttachmentTitle")}
        description={t("contacts.detail.confirmDeleteAttachmentDescription", {
          name: pendingAttachmentDelete?.name ?? "",
        })}
        confirmLabel={t("common.delete")}
        onConfirm={() => {
          void confirmAttachmentDelete();
        }}
        destructive
      />
    </DetailDrawerShell>
  );
}

export const ContactDrawer = ContactDetail;
export default ContactDetail;
