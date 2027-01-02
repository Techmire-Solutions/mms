import React, { useMemo, useState } from "react";
import { Pencil, Percent, Plus, Trash2 } from "lucide-react";
import type { ObligationContactCommission } from "@mms/contracts";
import { Button, EmptyState, ErrorState, SectionCard } from "@mms/ui";
import {
  DataTable,
  DataTableRowActions,
  type DataTableColumn,
} from "@mms/fe-core/components/data-table";
import { ConfirmAlertDialog } from "@mms/fe-core/components/ConfirmAlertDialog";
import { useTranslation } from "@mms/fe-core/i18n";
import { notify } from "@mms/fe-core/notify";
import {
  useObligationCommissionMutations,
  useObligationCommissions,
} from "../../hooks/useObligationCommissions";
import { useMergedObligationContacts } from "../../hooks/useObligationLookups";
import { useDistributionAccountOptions } from "../../hooks/useDistributionAccountOptions";
import { ObligationCommissionFormModal } from "./ObligationCommissionFormModal";

type CommissionRow = ObligationContactCommission & { contactName: string; accountLabel: string };
type ModalState = { row: ObligationContactCommission | null } | null;

/**
 * Obligations → Setup → Commission: one commission % and credit account per reference contact.
 * A receipt whose reference contact appears here asks "Apply commission?" on entry.
 */
export function ObligationsCommissionManager(): React.JSX.Element {
  const { t } = useTranslation();
  const { commissions, isPending, isError, refetch } = useObligationCommissions();
  const { saveCommission, removeCommission } = useObligationCommissionMutations();
  const contacts = useMergedObligationContacts(commissions.map((row) => row.contact_id));
  const accountOptions = useDistributionAccountOptions("Liability");
  const [modal, setModal] = useState<ModalState>(null);
  const [deleteTarget, setDeleteTarget] = useState<CommissionRow | null>(null);

  const rows = useMemo<CommissionRow[]>(() => {
    const nameById = new Map(contacts.map((contact) => [String(contact.id), contact.name]));
    const accountById = new Map(accountOptions.map((option) => [option.value, option.label]));
    const accountsLoaded = accountOptions.some((option) => option.value !== "");
    return commissions.map((row) => ({
      ...row,
      contactName: nameById.get(row.contact_id) ?? row.contact_id,
      accountLabel: accountById.get(row.account_id) ?? (accountsLoaded ? row.account_id : "—"),
    }));
  }, [commissions, contacts, accountOptions]);

  const configuredContactIds = useMemo(
    () =>
      new Set(commissions.filter((row) => row.id !== modal?.row?.id).map((row) => row.contact_id)),
    [commissions, modal],
  );

  const columns: DataTableColumn<CommissionRow>[] = [
    {
      id: "contact",
      kind: "person",
      label: t("obligations.commission.contact"),
      fixed: true,
      searchValue: (row) => row.contactName,
      render: (row) => <span className="font-medium text-foreground">{row.contactName}</span>,
    },
    {
      id: "percentage",
      kind: "number",
      label: t("obligations.commission.percentage"),
      render: (row) => <span className="tabular-nums">{row.percentage}%</span>,
    },
    {
      id: "account",
      kind: "reference",
      label: t("obligations.commission.account"),
      searchValue: (row) => row.accountLabel,
      render: (row) => <span className="text-muted-foreground">{row.accountLabel}</span>,
    },
  ];

  const handleConfirmDelete = async (): Promise<void> => {
    if (!deleteTarget) return;
    try {
      await removeCommission(deleteTarget.id);
      notify.success(t("obligations.commission.removed"));
    } catch (error: unknown) {
      notify.error(error instanceof Error ? error.message : t("obligations.saveFailed"));
    } finally {
      setDeleteTarget(null);
    }
  };

  return (
    <SectionCard
      accentColor="primary"
      icon={Percent}
      title={t("obligations.commission.title")}
      subtitle={t("obligations.commission.description")}
      actions={
        <Button type="button" size="sm" onClick={() => setModal({ row: null })}>
          <Plus className="h-4 w-4" aria-hidden="true" />
          {t("obligations.commission.add")}
        </Button>
      }
    >
      {isError ? (
        <ErrorState
          title={t("obligations.commission.loadFailed")}
          description={t("obligations.loadFailedHint")}
          onRetry={refetch}
        />
      ) : (
        <DataTable
          tableId="obligations.commissions"
          label={t("obligations.commission.title")}
          data={rows}
          columns={columns}
          isLoading={isPending}
          card={{ title: (row) => row.contactName }}
          renderRowActions={(row) => (
            <DataTableRowActions
              triggerLabel={t("common.actionsFor", { name: row.contactName })}
              actions={[
                {
                  id: "edit",
                  label: t("common.edit"),
                  icon: Pencil,
                  onClick: () => setModal({ row }),
                },
                {
                  id: "delete",
                  label: t("common.delete"),
                  icon: Trash2,
                  tone: "destructive",
                  onClick: () => setDeleteTarget(row),
                },
              ]}
            />
          )}
          emptyState={
            <EmptyState
              icon={Percent}
              title={t("obligations.commission.empty")}
              compact
              variant="dashed"
            />
          }
        />
      )}

      {modal && (
        <ObligationCommissionFormModal
          initial={modal.row}
          configuredContactIds={configuredContactIds}
          onClose={() => setModal(null)}
          onSave={async (row) => {
            await saveCommission(row);
            notify.success(t("obligations.commission.saved"));
            setModal(null);
          }}
        />
      )}

      <ConfirmAlertDialog
        open={deleteTarget !== null}
        onOpenChange={(open: boolean) => {
          if (!open) setDeleteTarget(null);
        }}
        title={t("obligations.commission.removeTitle")}
        description={t("obligations.commission.removeDescription", {
          name: deleteTarget?.contactName ?? "",
        })}
        confirmLabel={t("common.delete")}
        cancelLabel={t("common.cancel")}
        destructive
        onConfirm={handleConfirmDelete}
      />
    </SectionCard>
  );
}
