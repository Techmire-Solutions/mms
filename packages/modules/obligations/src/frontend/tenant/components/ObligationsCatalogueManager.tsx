import React, { useState } from "react";
import { Pencil, Trash2, Users, UserCheck, Tag } from "lucide-react";
import type { Mujtahid, MujtahidRep, ObligationType, WakalaType } from "@mms/contracts";
import { Button, EmptyState, SectionCard } from "@mms/ui";
import { ConfirmAlertDialog } from "@mms/fe-core/components/ConfirmAlertDialog";
import { useTranslation } from "@mms/fe-core/i18n";
import { notify } from "@mms/fe-core/notify";
import { MujtahidNameFormModal } from "./MujtahidNameFormModal";
import { ObligationTypeFormModal } from "./ObligationTypeFormModal";
import { DESIGNATED_LABEL_KEYS, type DesignatedFor } from "../lib/obligationTypeManagerShared";

export interface ObligationsCatalogueManagerProps {
  mujtahids: Mujtahid[];
  reps: MujtahidRep[];
  obligationTypes: ObligationType[];
  wakalaTypes: WakalaType[];
  onChangeMujtahids: (mujtahids: Mujtahid[]) => Promise<void>;
  onChangeReps: (reps: MujtahidRep[]) => Promise<void>;
  onChangeTypes: (types: ObligationType[]) => Promise<void>;
}

type CatalogueModal =
  | { kind: "mujtahid"; item: Mujtahid }
  | { kind: "rep"; item: MujtahidRep }
  | { kind: "type"; item: ObligationType }
  | null;

type DeleteTarget =
  | { kind: "mujtahid"; id: string; label: string }
  | { kind: "rep"; id: string; label: string }
  | { kind: "type"; id: string; label: string }
  | null;

export function ObligationsCatalogueManager({
  mujtahids,
  reps,
  obligationTypes,
  wakalaTypes,
  onChangeMujtahids,
  onChangeReps,
  onChangeTypes,
}: ObligationsCatalogueManagerProps): React.JSX.Element {
  const { t } = useTranslation();
  const [modal, setModal] = useState<CatalogueModal>(null);
  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget>(null);

  const mujtahidById = new Map(mujtahids.map((m) => [m.id, m]));
  const mujtahidsWithReps = new Set(reps.map((r) => r.mujtahid_id));
  const repsWithWakala = new Set(wakalaTypes.map((w) => w.mujtahid_representative_id));
  const typesWithWakala = new Set(wakalaTypes.map((w) => w.obligation_type_id));

  const handleConfirmDelete = async (): Promise<void> => {
    if (!deleteTarget) return;
    try {
      if (deleteTarget.kind === "mujtahid") {
        await onChangeMujtahids(mujtahids.filter((m) => m.id !== deleteTarget.id));
      } else if (deleteTarget.kind === "rep") {
        await onChangeReps(reps.filter((r) => r.id !== deleteTarget.id));
      } else {
        await onChangeTypes(obligationTypes.filter((o) => o.id !== deleteTarget.id));
      }
      setDeleteTarget(null);
    } catch (error: unknown) {
      notify.error(
        error instanceof Error ? error.message : t("obligations.catalogue.cannotDeleteInUse"),
      );
      setDeleteTarget(null);
    }
  };

  return (
    <div className="space-y-4">
      <SectionCard
        accentColor="primary"
        icon={Users}
        title={t("obligations.catalogue.mujtahidsTitle")}
      >
        {mujtahids.length === 0 ? (
          <EmptyState variant="dashed" title={t("obligations.wakala.empty")} compact />
        ) : (
          <ul className="divide-y divide-border">
            {mujtahids.map((m) => {
              const inUse = mujtahidsWithReps.has(m.id);
              const repCount = reps.filter((r) => r.mujtahid_id === m.id).length;
              return (
                <li key={m.id} className="flex items-center justify-between gap-3 py-2.5">
                  <div className="min-w-0">
                    <p className="m-0 truncate text-sm font-medium text-foreground">{m.name}</p>
                    <p className="m-0 text-xs text-muted-foreground">
                      {t("obligations.catalogue.repsTitle")}: {repCount}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      aria-label={`${t("common.edit")} ${m.name}`}
                      onClick={() => setModal({ kind: "mujtahid", item: m })}
                    >
                      <Pencil className="h-4 w-4" aria-hidden="true" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={inUse}
                      title={inUse ? t("obligations.catalogue.inUseHint") : t("common.delete")}
                      aria-label={`${t("common.delete")} ${m.name}`}
                      onClick={() => setDeleteTarget({ kind: "mujtahid", id: m.id, label: m.name })}
                    >
                      <Trash2 className="h-4 w-4 text-destructive" aria-hidden="true" />
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </SectionCard>

      <SectionCard
        accentColor="primary"
        icon={UserCheck}
        title={t("obligations.catalogue.repsTitle")}
      >
        {reps.length === 0 ? (
          <EmptyState variant="dashed" title={t("obligations.wakala.noRepYet")} compact />
        ) : (
          <ul className="divide-y divide-border">
            {reps.map((r) => {
              const inUse = repsWithWakala.has(r.id);
              const mujtahidName = mujtahidById.get(r.mujtahid_id)?.name ?? "—";
              return (
                <li key={r.id} className="flex items-center justify-between gap-3 py-2.5">
                  <div className="min-w-0">
                    <p className="m-0 truncate text-sm font-medium text-foreground">{r.name}</p>
                    <p className="m-0 text-xs text-muted-foreground">{mujtahidName}</p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      aria-label={`${t("common.edit")} ${r.name}`}
                      onClick={() => setModal({ kind: "rep", item: r })}
                    >
                      <Pencil className="h-4 w-4" aria-hidden="true" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={inUse}
                      title={inUse ? t("obligations.catalogue.inUseHint") : t("common.delete")}
                      aria-label={`${t("common.delete")} ${r.name}`}
                      onClick={() => setDeleteTarget({ kind: "rep", id: r.id, label: r.name })}
                    >
                      <Trash2 className="h-4 w-4 text-destructive" aria-hidden="true" />
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </SectionCard>

      <SectionCard accentColor="primary" icon={Tag} title={t("obligations.catalogue.typesTitle")}>
        {obligationTypes.length === 0 ? (
          <EmptyState variant="dashed" title={t("obligations.wakala.empty")} compact />
        ) : (
          <ul className="divide-y divide-border">
            {obligationTypes.map((ot) => {
              const inUse = typesWithWakala.has(ot.id);
              const designatedLabel = t(DESIGNATED_LABEL_KEYS[ot.designated_for as DesignatedFor]);
              return (
                <li key={ot.id} className="flex items-center justify-between gap-3 py-2.5">
                  <div className="min-w-0">
                    <p className="m-0 truncate text-sm font-medium text-foreground">{ot.name}</p>
                    <p className="m-0 text-xs text-muted-foreground">{designatedLabel}</p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      aria-label={`${t("common.edit")} ${ot.name}`}
                      onClick={() => setModal({ kind: "type", item: ot })}
                    >
                      <Pencil className="h-4 w-4" aria-hidden="true" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={inUse}
                      title={inUse ? t("obligations.catalogue.inUseHint") : t("common.delete")}
                      aria-label={`${t("common.delete")} ${ot.name}`}
                      onClick={() => setDeleteTarget({ kind: "type", id: ot.id, label: ot.name })}
                    >
                      <Trash2 className="h-4 w-4 text-destructive" aria-hidden="true" />
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </SectionCard>

      {modal?.kind === "mujtahid" && (
        <MujtahidNameFormModal
          title={t("common.edit")}
          label={t("obligations.mujtahids.nameLabel")}
          initial={modal.item}
          onSave={async (updated) => {
            await onChangeMujtahids(
              mujtahids.map((m) =>
                m.id === modal.item.id ? { ...m, name: String(updated.name ?? m.name) } : m,
              ),
            );
            setModal(null);
          }}
          onClose={() => setModal(null)}
        />
      )}

      {modal?.kind === "rep" && (
        <MujtahidNameFormModal
          title={t("common.edit")}
          label={t("obligations.mujtahids.repNameLabel")}
          initial={modal.item}
          mujtahids={mujtahids}
          onSave={async (updated) => {
            const nextRep = updated as Partial<MujtahidRep>;
            await onChangeReps(
              reps.map((r) =>
                r.id === modal.item.id
                  ? {
                      ...r,
                      name: String(nextRep.name ?? r.name),
                      mujtahid_id: String(nextRep.mujtahid_id ?? r.mujtahid_id),
                    }
                  : r,
              ),
            );
            setModal(null);
          }}
          onClose={() => setModal(null)}
        />
      )}

      {modal?.kind === "type" && (
        <ObligationTypeFormModal
          title={t("common.edit")}
          initial={modal.item}
          onSave={async (updated) => {
            await onChangeTypes(
              obligationTypes.map((ot) =>
                ot.id === modal.item.id ? ({ ...ot, ...updated } as ObligationType) : ot,
              ),
            );
            setModal(null);
          }}
          onClose={() => setModal(null)}
        />
      )}

      <ConfirmAlertDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open: boolean) => {
          if (!open) setDeleteTarget(null);
        }}
        title={
          deleteTarget?.kind === "mujtahid"
            ? t("obligations.catalogue.mujtahidDeleteConfirm")
            : deleteTarget?.kind === "rep"
              ? t("obligations.catalogue.repDeleteConfirm")
              : t("obligations.catalogue.typeDeleteConfirm")
        }
        description={deleteTarget?.label ?? ""}
        confirmLabel={t("common.delete")}
        cancelLabel={t("common.cancel")}
        destructive
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
}

export default ObligationsCatalogueManager;
