import type { SystemUser } from "@mms/contracts";
import { ENTITY_CARD_OVERFLOW_TRIGGER_CLASS } from "@mms/ui/app/entityCardChrome";
import { DirectoryCardFooterActions } from "@mms/fe-core/components/DirectoryCardFooterActions";
import { useTranslation } from "@mms/fe-core/i18n";
import { UsersRowActions } from "./UsersRowActions";

export interface UserCardActionsProps {
  user: SystemUser;
  canWrite: boolean;
  canDelete: boolean;
  showDeleted: boolean;
  onView: (user: SystemUser) => void;
  onEdit: (user: SystemUser) => void;
  onDelete: (id: string) => void;
  onRestore: (id: string) => void;
  onResetPassword: (user: SystemUser) => void;
}

/** Contacts-shaped card footer: View + remaining icon actions. */
export function UserCardActions({
  user,
  canWrite,
  canDelete,
  showDeleted,
  onView,
  onEdit,
  onDelete,
  onRestore,
  onResetPassword,
}: UserCardActionsProps): React.JSX.Element {
  const { t } = useTranslation();

  return (
    <DirectoryCardFooterActions
      onView={() => onView(user)}
      viewLabel={t("users.actionViewShort")}
      viewAriaLabel={t("users.actionView", { name: user.name })}
      overflowActions={
        <UsersRowActions
          user={user}
          canWrite={canWrite}
          canDelete={canDelete}
          showDeleted={showDeleted}
          hideViewItem
          triggerClassName={ENTITY_CARD_OVERFLOW_TRIGGER_CLASS}
          onView={onView}
          onEdit={onEdit}
          onDelete={onDelete}
          onRestore={onRestore}
          onResetPassword={onResetPassword}
        />
      }
    />
  );
}
