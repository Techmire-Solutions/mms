import React from "react";
import { Download, Mail, Plus, Upload } from "lucide-react";
import type { TranslationFunction } from "@mms/fe-core/i18n";
import { Button } from "@mms/ui";

export interface UsersPageHeaderActionsProps {
  visible: boolean;
  canExport: boolean;
  /** True while the server export is queued/starting. */
  isExporting?: boolean;
  canWrite: boolean;
  /** Admin-level capability required to assign a role on create/invite. */
  canCreateUsers: boolean;
  showDeleted: boolean;
  onExportCSV: () => void | Promise<void>;
  onOpenImport: () => void;
  onInviteUser: () => void;
  onAddUser: () => void;
  t: TranslationFunction;
}

/** Header action bar for Users Work directory. */
export function UsersPageHeaderActions({
  visible,
  canExport,
  isExporting = false,
  canWrite,
  canCreateUsers,
  showDeleted,
  onExportCSV,
  onOpenImport,
  onInviteUser,
  onAddUser,
  t,
}: UsersPageHeaderActionsProps): React.JSX.Element | null {
  if (!visible) return null;

  return (
    <div className="flex flex-wrap items-center gap-2">
      {canExport && !showDeleted ? (
        <Button
          variant="ghost"
          icon={Download}
          disabled={isExporting}
          loading={isExporting}
          onClick={() => {
            void onExportCSV();
          }}
        >
          {t("users.exportCsv")}
        </Button>
      ) : null}
      {canWrite && !showDeleted ? (
        <Button variant="outline" icon={Upload} onClick={onOpenImport}>
          {t("common.import")}
        </Button>
      ) : null}
      {canCreateUsers && !showDeleted ? (
        <>
          <Button variant="outline" icon={Mail} onClick={onInviteUser}>
            {t("users.invite")}
          </Button>
          <Button variant="primary" icon={Plus} onClick={onAddUser}>
            {t("users.add")}
          </Button>
        </>
      ) : null}
    </div>
  );
}
