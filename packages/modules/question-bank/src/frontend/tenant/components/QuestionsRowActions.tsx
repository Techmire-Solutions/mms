import type { JSX } from "react";
import { ModuleRowActionsMenu } from "@mms/ui/app/ModuleRowActionsMenu";
import { useTranslation } from "@mms/fe-core/i18n";
import type { QuestionBankQuestion as Question } from "@mms/contracts";

export interface QuestionsRowActionsProps {
  question: Question;
  canWrite: boolean;
  canDelete: boolean;
  canTrashRows: boolean;
  showDeleted: boolean;
  /** When true, omit the View item (cards expose a header/View control). */
  hideViewItem?: boolean;
  triggerClassName?: string;
  onEditQuestion: (question: Question) => void;
  onCopyQuestion?: (question: Question) => void;
  onTrashAction: (id: string) => void;
}

/**
 * Question Bank row/card actions — thin adapter over the shared
 * {@link ModuleRowActionsMenu}; Edit is the module's primary item and Archive /
 * Restore route to the trash action.
 */
export function QuestionsRowActions({
  question,
  canWrite,
  canDelete,
  canTrashRows,
  showDeleted,
  hideViewItem = false,
  triggerClassName,
  onEditQuestion,
  onCopyQuestion,
  onTrashAction,
}: QuestionsRowActionsProps): JSX.Element {
  const { t } = useTranslation();

  return (
    <ModuleRowActionsMenu
      triggerLabel={t("common.actionsFor", { name: question.text })}
      editLabel={t("questionBank.editQuestion")}
      copyLabel={t("common.copy")}
      deleteLabel={t("common.delete")}
      restoreLabel={t("questionBank.trash.restore")}
      archived={showDeleted}
      canWrite={canWrite}
      canDelete={canDelete && canTrashRows}
      onView={undefined}
      onEdit={canWrite && !showDeleted ? () => onEditQuestion(question) : undefined}
      onCopy={
        canWrite && !showDeleted && onCopyQuestion ? () => onCopyQuestion(question) : undefined
      }
      onDelete={() => onTrashAction(question.id)}
      onRestore={showDeleted && canTrashRows ? () => onTrashAction(question.id) : undefined}
      hideViewItem={hideViewItem}
      triggerClassName={triggerClassName}
    />
  );
}
