import { useTranslation } from "@mms/fe-core/i18n";
import { ModuleRowActionsMenu } from "@mms/ui/app/ModuleRowActionsMenu";
import type { Session } from "../lib/sessionsData";

interface SessionListRowActionsProps {
  session: Session;
  showDeleted: boolean;
  canWrite?: boolean;
  canDelete: boolean;
  /** When true, omit View (card already exposes a View control). */
  hideViewItem?: boolean;
  triggerClassName?: string;
  onCopy?: (session: Session) => void;
  onRequestDelete: (id: string) => void;
  onRestore: (id: string) => void;
  onView?: (session: Session) => void;
}

/** Sessions row/card actions — thin adapter over the shared ModuleRowActionsMenu. */
export function SessionListRowActions({
  session,
  showDeleted,
  canWrite = false,
  canDelete,
  hideViewItem = false,
  triggerClassName,
  onCopy,
  onRequestDelete,
  onRestore,
  onView,
}: SessionListRowActionsProps): React.JSX.Element {
  const { t } = useTranslation();

  return (
    <ModuleRowActionsMenu
      triggerLabel={t("common.actionsFor", { name: session.name })}
      viewLabel={t("sessions.table.viewProfile")}
      copyLabel={t("common.copy")}
      deleteLabel={t("common.delete")}
      restoreLabel={t("sessions.restore")}
      archived={showDeleted}
      canWrite={false}
      canCopy={canWrite}
      canDelete={canDelete}
      onView={onView ? () => onView(session) : undefined}
      onEdit={undefined}
      onCopy={onCopy ? () => onCopy(session) : undefined}
      onDelete={() => onRequestDelete(session.id)}
      onRestore={showDeleted ? () => onRestore(session.id) : undefined}
      hideViewItem={hideViewItem}
      triggerClassName={triggerClassName}
    />
  );
}
