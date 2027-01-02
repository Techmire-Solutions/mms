import React, { useState } from "react";
import { GraduationCap, UserPen } from "lucide-react";
import { FormModal } from "@mms/fe-core/components/FormModal";
import { ConfirmAlertDialog } from "@mms/fe-core/components/ConfirmAlertDialog";
import { Alert, Button } from "@mms/ui";
import { StatusBadge } from "@mms/fe-core/components/StatusBadge";
import { FormFooterEntityChip } from "@mms/ui/app/FormFooterChip";
import { Badge } from "@mms/ui";
import ContactEditModal from "../host/ContactEditModal";
import { useModulePermissions } from "../host/usePermissions";
import { findStudentContactErrorTab } from "../lib/studentContactErrors";
import { StudentFormTabContent } from "./StudentFormTabContent";
import { useStudentFormState } from "../hooks/useStudentFormState";
import { CONTACTS_MODULE_MANIFEST, type Student } from "@mms/contracts";

export interface StudentFormProps {
  student?: Partial<Student> | null;
  initialDraft?: Partial<Student> | null;
  onClose: () => void;
  onSave: (student: Student) => void | Promise<void>;
  priority?: boolean;
}

export const StudentForm = function StudentForm({
  student,
  initialDraft,
  onClose,
  onSave,
  priority = false,
}: StudentFormProps): React.JSX.Element {
  const form = useStudentFormState({ student, initialDraft, onClose, onSave });
  // The avatar lives on the linked contact, so changing it is a second write
  // this form does not own. Hold the picked URL and commit it only on confirm.
  const [pendingAvatarUrl, setPendingAvatarUrl] = useState<string | null>(null);

  // Contact form tab to open in the popup; `null` keeps it closed.
  const [contactEditTab, setContactEditTab] = useState<string | null>(null);
  const { canWrite: canWriteContacts } = useModulePermissions(CONTACTS_MODULE_MANIFEST);
  const canEditContact = Boolean(form.linkedContact?.id) && canWriteContacts;
  const contactErrorTab = canEditContact
    ? findStudentContactErrorTab(form.validationErrors ?? [])
    : null;

  const confirmAvatarChange = async (): Promise<void> => {
    if (!pendingAvatarUrl) return;
    await form.handleStudentAvatarChange(pendingAvatarUrl);
    setPendingAvatarUrl(null);
  };

  const footerStart = form.linkedContact?.name ? (
    <div className="flex flex-wrap items-center gap-2.5 text-xs">
      <FormFooterEntityChip>{form.linkedContact.name}</FormFooterEntityChip>
      <div className="flex items-center gap-1.5">
        {form.isFieldEnabled("grNumber") && form.studentDraft.grNumber ? (
          <Badge
            as="span"
            size="sm"
            tone="primary"
            className="px-1.5 py-0.5 rounded font-bold uppercase tracking-wider"
          >
            {form.studentDraft.grNumber}
          </Badge>
        ) : null}
        {form.isFieldEnabled("status") ? (
          <StatusBadge
            status={form.studentDraft.status || "active"}
            size="sm"
            config={form.statusBadgeConfig}
          />
        ) : null}
      </div>
    </div>
  ) : form.isFieldEnabled("contactId") ? (
    form.validationErrorSummary ? (
      <Alert
        tone="destructive"
        density="compact"
        description={form.t("students.form.contactRequired")}
      />
    ) : (
      <p className="m-0 text-xs text-muted-foreground">
        {form.t("students.form.contactRequiredHint")}
      </p>
    )
  ) : null;

  return (
    <>
      <FormModal
        open
        onClose={onClose}
        title={student ? form.t("students.form.editTitle") : form.t("students.form.addTitle")}
        subtitle={form.t("students.form.subtitle")}
        icon={GraduationCap}
        tall
        priority={priority}
        dir={form.dir}
        cancelLabel={form.t("common.cancel")}
        saveLabel={
          form.saving
            ? form.t("students.form.saving")
            : student
              ? form.t("students.form.saveUpdate")
              : form.t("students.form.saveRegister")
        }
        onSave={form.handleSave}
        isDirty={form.isDirty}
        saving={form.saving}
        discardUnsavedTitle={form.t("students.form.discardUnsavedTitle")}
        discardUnsavedDescription={form.t("students.form.discardUnsavedDescription")}
        discardConfirmLabel={form.t("students.form.discardChanges")}
        discardCancelLabel={form.t("students.form.keepEditing")}
        saveDisabled={
          (form.isFieldEnabled("contactId") && !form.studentDraft.contactId) ||
          (Boolean(student?.id) && !form.isDirty)
        }
        error={form.validationErrorSummary ?? form.formError ?? (form.errorSummary || undefined)}
        errorAction={
          contactErrorTab ? (
            <Button
              type="button"
              variant="outline"
              className="min-h-11 w-full sm:w-auto"
              data-testid="student-fix-contact"
              onClick={() => setContactEditTab(contactErrorTab)}
            >
              <UserPen className="h-4 w-4" aria-hidden />
              {form.t("contacts.form.editTitle")}
            </Button>
          ) : undefined
        }
        footerStart={footerStart}
        formId={form.formInstanceId}
      >
        <form
          id={form.formInstanceId}
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            // React bubbles submits of forms portalled from in here (contact popups).
            if (e.target !== e.currentTarget) return;
            if (!(
              (form.isFieldEnabled("contactId") && !form.studentDraft.contactId) ||
              (Boolean(student?.id) && !form.isDirty)
            )) {
              void form.handleSave();
            }
          }}
        >
          <StudentFormTabContent
            formInstanceId={form.formInstanceId}
            studentDraft={form.studentDraft}
            linkedContact={form.linkedContact}
            linkedGenderRaw={form.linkedGenderRaw}
            linkedGenderLabel={form.linkedGenderLabel}
            linkedDob={form.linkedDob}
            rawDob={form.rawDob}
            excludeIds={form.excludeIds}
            isGrAutoAssigned={form.isGrAutoAssigned}
            grInputDisabled={form.grInputDisabled}
            autoGenerateId={form.autoGenerateId}
            isCreate={form.isCreate}
            nextGrNumber={form.nextGrNumber}
            statusSelectOptions={form.statusSelectOptions}
            statuses={form.statuses}
            onUpdateStatuses={form.onUpdateStatuses}
            fields={form.fields}
            isFieldEnabled={form.isFieldEnabled}
            isFieldRequired={form.isFieldRequired}
            getFieldError={form.getFieldError}
            onEditContact={canEditContact ? () => setContactEditTab("relationship") : undefined}
            onContactSelect={form.handleContactSelect}
            onStudentAvatarChange={(avatarUrl) => setPendingAvatarUrl(avatarUrl)}
            onStudentDobChange={canEditContact ? form.handleStudentDobChange : undefined}
            onGrNumberChange={form.handleGrNumberChange}
            onDraftChange={form.updateDraft}
          />
        </form>
      </FormModal>
      <ContactEditModal
        open={contactEditTab !== null}
        contact={form.linkedContact}
        initialTab={contactEditTab ?? undefined}
        onClose={() => setContactEditTab(null)}
        onSaved={form.handleLinkedContactSaved}
      />
      <ConfirmAlertDialog
        open={form.duplicateConfirmOpen}
        onOpenChange={form.handleDuplicateDialogOpenChange}
        title={student ? form.t("students.form.editTitle") : form.t("students.form.addTitle")}
        description={
          form.typedDuplicateReason
            ? form.t("students.form.duplicateSaveWarning", {
                message: [
                  form.t(form.duplicateErrorKeys[form.typedDuplicateReason]),
                  form.duplicateMatchLabel,
                ]
                  .filter(Boolean)
                  .join(" "),
              })
            : ""
        }
        confirmLabel={form.t("students.form.saveAnyway")}
        cancelLabel={form.t("students.form.reviewDuplicate")}
        onConfirm={form.confirmDuplicateSave}
      />
      <ConfirmAlertDialog
        open={pendingAvatarUrl !== null}
        onOpenChange={(open) => {
          if (!open) setPendingAvatarUrl(null);
        }}
        title={form.t("students.form.avatarContactSyncTitle")}
        description={form.t("students.form.avatarContactSyncDescription")}
        confirmLabel={form.t("contacts.form.applyPhoto")}
        cancelLabel={form.t("common.cancel")}
        onConfirm={confirmAvatarChange}
      />
    </>
  );
};
export { StudentForm as StudentFormModal };
export default StudentForm;
