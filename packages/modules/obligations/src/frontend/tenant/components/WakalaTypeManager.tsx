import React from "react";
import { Plus } from "lucide-react";
import { DistributionFormModal } from "./DistributionFormModal";
import { WakalaFormModal } from "./WakalaFormModal";
import { Button } from "@mms/ui";
import { EmptyState } from "@mms/ui";
import { SectionHeader } from "@mms/ui";
import { ConfirmAlertDialog } from "@mms/fe-core/components/ConfirmAlertDialog";
import { WakalaTypeCard } from "./WakalaTypeCard";
import { useWakalaTypeManager } from "../hooks/useWakalaTypeManager";
import type { WakalaTypeManagerProps } from "../lib/wakalaTypeManagerTypes";

export type { DistributionType, WakalaTypeManagerProps } from "../lib/wakalaTypeManagerTypes";

export function WakalaTypeManager(props: WakalaTypeManagerProps) {
  const {
    wakalaTypes,
    obligationTypes,
    mujtahids,
    reps,
    onChangeMujtahids,
    onChangeReps,
    onChangeTypes,
  } = props;
  const {
    t,
    modal,
    setModal,
    deleteWakalaTargetId,
    setDeleteWakalaTargetId,
    deleteDistTargetId,
    setDeleteDistTargetId,
    emDash,
    distributionTypeConfig,
    getRep,
    getMujtahid,
    getObType,
    getDistributions,
    totalPct,
    handleSaveWakala,
    handleConfirmDeleteWakala,
    handleSaveDist,
    handleConfirmDeleteDist,
  } = useWakalaTypeManager(props);

  return (
    <div className="space-y-4">
      <SectionHeader
        noMargin
        title={
          <span className="m-0 min-w-0 text-sm text-muted-foreground">
            {t("obligations.wakala.count", { count: wakalaTypes.length })}
          </span>
        }
        actions={
          <Button
            type="button"
            onClick={() =>
              setModal({
                mode: "add",
                data: {
                  mujtahid_representative_id: reps[0]?.id || "",
                  obligation_type_id: obligationTypes[0]?.id || "",
                },
              })
            }
            className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-primary px-3 py-2 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90 sm:w-auto"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" /> {t("obligations.wakala.add")}
          </Button>
        }
      />

      <section aria-label={t("obligations.wakala.listAria")} className="space-y-3">
        {wakalaTypes.length === 0 && (
          <EmptyState variant="dashed" title={t("obligations.wakala.empty")} compact />
        )}
        {wakalaTypes.map((wakalaType: any) => {
          const rep = getRep(wakalaType.mujtahid_representative_id);
          const mujtahid = rep ? getMujtahid(rep.mujtahid_id) : null;
          const obligationType = getObType(wakalaType.obligation_type_id);
          const wakalaDistributions = getDistributions(wakalaType.id);
          const total = totalPct(wakalaType.id);
          const isComplete = Math.abs(total - 100) < 0.01;
          const typeName = obligationType?.name || emDash;

          return (
            <WakalaTypeCard
              key={wakalaType.id}
              wakalaType={wakalaType}
              typeName={typeName}
              repName={rep?.name || emDash}
              mujtahidName={mujtahid?.name || emDash}
              wakalaDistributions={wakalaDistributions}
              total={total}
              isComplete={isComplete}
              distributionTypeConfig={distributionTypeConfig}
              t={t}
              onEdit={() => setModal({ mode: "edit", data: { ...wakalaType } })}
              onCopy={() =>
                setModal({
                  mode: "add",
                  data: { ...wakalaType, id: undefined },
                  copySourceId: wakalaType.id,
                } as any)
              }
              onDelete={() => setDeleteWakalaTargetId(wakalaType.id)}
              onEditDistribution={(distribution: any) =>
                setModal({ mode: "edit-dist", distMode: "edit", data: { ...distribution } })
              }
              onCopyDistribution={(distribution: any) =>
                setModal({
                  mode: "add-dist",
                  distMode: "add",
                  data: { ...distribution, id: undefined },
                })
              }
              onDeleteDistribution={(distributionId: any) => setDeleteDistTargetId(distributionId)}
              onAddDistribution={() =>
                setModal({
                  mode: "add-dist",
                  distMode: "add",
                  data: {
                    name: "",
                    percentage: 0,
                    wakala_type_id: wakalaType.id,
                    type: "Liability",
                  },
                })
              }
            />
          );
        })}
      </section>

      {modal && (modal.mode === "add" || modal.mode === "edit") ? (
        <WakalaFormModal
          title={
            modal.mode === "add"
              ? t("obligations.wakala.addTitle")
              : t("obligations.wakala.editTitle")
          }
          initial={modal.data}
          initialDistributions={
            (modal.mode === "edit" && typeof modal.data.id === "string") ||
            typeof (modal as { copySourceId?: string }).copySourceId === "string"
              ? getDistributions(
                  modal.mode === "edit"
                    ? (modal.data.id as string)
                    : ((modal as { copySourceId?: string }).copySourceId as string),
                ).map((distribution: any) => ({
                  id: modal.mode === "edit" ? distribution.id : crypto.randomUUID(),
                  name: distribution.name,
                  percentage: distribution.percentage,
                  type: distribution.type as "Income" | "Liability",
                  account_id: distribution.account_id,
                }))
              : undefined
          }
          reps={reps}
          mujtahids={mujtahids}
          obligationTypes={obligationTypes}
          onSave={handleSaveWakala}
          onClose={() => setModal(null)}
          onChangeMujtahids={onChangeMujtahids}
          onChangeReps={onChangeReps}
          onChangeTypes={onChangeTypes}
        />
      ) : null}

      {modal && (modal.mode === "add-dist" || modal.mode === "edit-dist") ? (
        <DistributionFormModal
          title={
            modal.distMode === "add"
              ? t("obligations.wakala.distAddTitle")
              : t("obligations.wakala.distEditTitle")
          }
          initial={modal.data}
          onSave={handleSaveDist}
          onClose={() => setModal(null)}
        />
      ) : null}

      <ConfirmAlertDialog
        open={Boolean(deleteWakalaTargetId)}
        onOpenChange={(open: any) => {
          if (!open) setDeleteWakalaTargetId(null);
        }}
        title={t("obligations.wakala.deleteConfirm")}
        description={t("obligations.wakala.deleteConfirm")}
        confirmLabel={t("common.delete")}
        cancelLabel={t("common.cancel")}
        destructive
        onConfirm={handleConfirmDeleteWakala}
      />

      <ConfirmAlertDialog
        open={Boolean(deleteDistTargetId)}
        onOpenChange={(open: any) => {
          if (!open) setDeleteDistTargetId(null);
        }}
        title={t("obligations.wakala.distDeleteConfirm")}
        description={t("obligations.wakala.distDeleteConfirm")}
        confirmLabel={t("common.delete")}
        cancelLabel={t("common.cancel")}
        destructive
        onConfirm={handleConfirmDeleteDist}
      />
    </div>
  );
}
