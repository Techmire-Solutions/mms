import { lazy, Suspense } from "react";
import { AnimatePresence } from "framer-motion";
import type { Contact, StandardMessagingRecipient } from "@mms/contracts";
import {
  ModuleDrawerLoadingSkeleton,
  ModuleOverlayLoadingFallback,
} from "@mms/fe-core/components/ModuleOverlayLoadingChrome";
import { DetailDrawerOverlay } from "@mms/fe-core/components/DetailDrawerOverlay";
import { ContactsPageConfirmDialogs } from "./ContactsPageConfirmDialogs.js";
import { ContactsCsvImportDialog } from "./ContactsCsvImportDialog.js";
import { ContactsImportDialog } from "./ContactsImportDialog.js";
import { useContactConfig } from "@mms/mod-contacts/frontend/tenant/components/ContactConfigContext";
import React from "react";

const ContactForm = lazy(() => import("./ContactForm.js"));
const DuplicateDetection = lazy(() => import("./DuplicateDetection.js"));
const MessageComposer = lazy(() => import("./TenantMessageComposer.js"));
const ContactDetail = lazy(() => import("./ContactDetail.js"));

export interface ContactsPageOverlaysProps {
  canWrite: boolean;
  canDelete: boolean;
  showForm: boolean;
  editContact: Contact | null;
  copyDraft?: Partial<Contact> | null;
  defaultCountry: string;
  defaultCity: string;
  defaultProvince: string;
  onCloseForm: () => void;
  onSave: (contact: Contact) => void | Promise<void>;
  showDuplicates: boolean;
  onCloseDuplicates: () => void;
  onMerge: (
    keepId: string | number,
    deleteId: string | number,
    mergedData: Contact,
    keepUpdatedAt?: string,
    options?: { silent?: boolean; skipInvalidation?: boolean },
  ) => Promise<Contact | void>;
  importOpen: boolean;
  onCloseImport: () => void;
  onImportContacts: (
    contacts: Contact[],
    options?: { onProgress?: (progress: { imported: number; total: number }) => void },
  ) =>
    | void
    | { succeeded: number; failed: number }
    | Promise<void | { succeeded: number; failed: number }>;
  csvImportOpen?: boolean;
  onCloseCsvImport?: () => void;
  messagingTarget: {
    channel: "whatsapp" | "sms" | "email";
    recipients: StandardMessagingRecipient[];
  } | null;
  onCloseComposer: () => void;
  viewContact: Contact | null;
  onCloseView: () => void;
  onEditFromDrawer: (contact: Contact) => void;
  onNavigateToContactFromDrawer?: (contactId: string | number) => void;
  onRestoreFromDrawer?: (contactId: string | number) => void;
  onWhatsApp?: (contacts: Contact[]) => void;
  onSms?: (contacts: Contact[]) => void;
  onEmail?: (contacts: Contact[]) => void;
  allContactsForLinks: Contact[];
  onUpdateContact?: (contact: Contact) => Promise<void>;
  bulkDeleteOpen: boolean;
  onBulkDeleteOpenChange: (open: boolean) => void;
  selectedCount: number;
  onConfirmBulkDelete: (reason?: string) => void;
  deleteTarget: { id: string | number; name?: string } | null;
  onDeleteTargetOpenChange: (open: boolean) => void;
  onConfirmSingleDelete: (reason?: string) => void;
  bulkRestoreOpen: boolean;
  onBulkRestoreOpenChange: (open: boolean) => void;
  onConfirmBulkRestore: () => void;
}

export function ContactsPageOverlays({
  canWrite,
  canDelete,
  showForm,
  editContact,
  copyDraft,
  defaultCountry,
  defaultCity,
  defaultProvince,
  onCloseForm,
  onSave,
  showDuplicates,
  onCloseDuplicates,
  onMerge,
  importOpen,
  onCloseImport,
  onImportContacts,
  csvImportOpen,
  onCloseCsvImport,
  messagingTarget,
  onCloseComposer,
  viewContact,
  onCloseView,
  onEditFromDrawer,
  onNavigateToContactFromDrawer,
  onRestoreFromDrawer,
  onWhatsApp,
  onSms,
  onEmail,
  allContactsForLinks,
  onUpdateContact,
  bulkDeleteOpen,
  onBulkDeleteOpenChange,
  selectedCount,
  onConfirmBulkDelete,
  deleteTarget,
  onDeleteTargetOpenChange,
  onConfirmSingleDelete,
  bulkRestoreOpen,
  onBulkRestoreOpenChange,
  onConfirmBulkRestore,
}: ContactsPageOverlaysProps): React.JSX.Element {
  const { formTabsReady } = useContactConfig();
  const formNeedsTabs = showForm || Boolean(viewContact);
  const tabsPending = formNeedsTabs && !formTabsReady;

  return (
    <>
      {tabsPending ? (
        showForm ? (
          <ModuleOverlayLoadingFallback size="xl" />
        ) : (
          <ModuleDrawerLoadingSkeleton />
        )
      ) : null}

      <Suspense fallback={<ModuleOverlayLoadingFallback size="xl" />}>
        <AnimatePresence>
          {formTabsReady ? (
            <ContactForm
              open={showForm}
              contact={editContact ?? undefined}
              initialDraft={copyDraft ?? undefined}
              defaultCountry={defaultCountry}
              defaultCity={defaultCity}
              defaultProvince={defaultProvince}
              onClose={onCloseForm}
              onSave={onSave}
            />
          ) : null}
          {showDuplicates && (
            <DuplicateDetection
              onClose={onCloseDuplicates}
              onMerge={onMerge}
              canWrite={canWrite}
              canDelete={canDelete}
            />
          )}
          {messagingTarget && (
            <MessageComposer
              channel={messagingTarget.channel}
              recipients={messagingTarget.recipients}
              onClose={onCloseComposer}
            />
          )}
        </AnimatePresence>
      </Suspense>

      <ContactsImportDialog
        open={importOpen}
        onClose={onCloseImport}
        onImport={onImportContacts}
        canWrite={canWrite}
      />

      {csvImportOpen !== undefined && onCloseCsvImport ? (
        <ContactsCsvImportDialog
          open={csvImportOpen}
          onClose={onCloseCsvImport}
          canWrite={canWrite}
        />
      ) : null}

      <DetailDrawerOverlay>
        <AnimatePresence>
          {viewContact && formTabsReady ? (
            <ContactDetail
              contact={viewContact}
              onClose={onCloseView}
              onEdit={onEditFromDrawer}
              onWhatsApp={onWhatsApp}
              onSms={onSms}
              onEmail={onEmail}
              allContacts={allContactsForLinks}
              onUpdateContact={onUpdateContact}
              canWrite={canWrite}
              canDelete={canDelete}
              onRestore={onRestoreFromDrawer}
              onNavigateToContact={onNavigateToContactFromDrawer}
            />
          ) : null}
        </AnimatePresence>
      </DetailDrawerOverlay>

      <ContactsPageConfirmDialogs
        bulkDeleteOpen={bulkDeleteOpen}
        onBulkDeleteOpenChange={onBulkDeleteOpenChange}
        selectedCount={selectedCount}
        onConfirmBulkDelete={onConfirmBulkDelete}
        deleteTarget={deleteTarget}
        onDeleteTargetOpenChange={onDeleteTargetOpenChange}
        onConfirmSingleDelete={onConfirmSingleDelete}
        bulkRestoreOpen={bulkRestoreOpen}
        onBulkRestoreOpenChange={onBulkRestoreOpenChange}
        onConfirmBulkRestore={onConfirmBulkRestore}
      />
    </>
  );
}
