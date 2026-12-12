import type { Student, toMessagingRecipient } from "@mms/contracts";
import { ENTITY_CARD_OVERFLOW_TRIGGER_CLASS } from "@mms/ui/app/entityCardChrome";
import { DirectoryCardFooterActions } from "@mms/fe-core/components/DirectoryCardFooterActions";
import { useTranslation } from "@mms/fe-core/i18n";
import { StudentsRowActions } from "./StudentsRowActions";

export interface StudentCardActionsProps {
  student: Student;
  studentId: string;
  displayName: string;
  viewingDeleted: boolean;
  canWrite: boolean;
  canDelete: boolean;
  canWriteMessaging?: boolean;
  onViewStudent: (student: Student) => void;
  onEdit: (student: Student) => void;
  onCopy?: (student: Student) => void;
  onDelete: (id: string) => void;
  onRestore?: (id: string) => void;
  onOpenComposer?: (
    channel: "sms" | "whatsapp" | "email",
    recipients: ReturnType<typeof toMessagingRecipient>[],
  ) => void;
}

/** Contacts-shaped card footer: View + remaining icon actions. */
export function StudentCardActions({
  student,
  studentId,
  displayName,
  viewingDeleted,
  canWrite,
  canDelete,
  canWriteMessaging = false,
  onViewStudent,
  onEdit,
  onCopy,
  onDelete,
  onRestore,
  onOpenComposer,
}: StudentCardActionsProps): React.JSX.Element {
  const { t } = useTranslation();

  return (
    <DirectoryCardFooterActions
      onView={() => onViewStudent(student)}
      viewLabel={t("students.actionViewShort")}
      viewAriaLabel={`${t("students.list.viewProfile")} - ${displayName}`}
      overflowActions={
        <StudentsRowActions
          student={student}
          studentId={studentId}
          viewingDeleted={viewingDeleted}
          canWrite={canWrite}
          canDelete={canDelete}
          includeMessaging={Boolean(onOpenComposer) && canWriteMessaging && !viewingDeleted}
          hideViewItem
          triggerClassName={ENTITY_CARD_OVERFLOW_TRIGGER_CLASS}
          contentClassName="w-40"
          iconClassName="w-3.5 h-3.5"
          onViewStudent={onViewStudent}
          onEdit={onEdit}
          onCopy={onCopy}
          onDelete={onDelete}
          onRestore={onRestore}
          onOpenComposer={onOpenComposer}
        />
      }
    />
  );
}
