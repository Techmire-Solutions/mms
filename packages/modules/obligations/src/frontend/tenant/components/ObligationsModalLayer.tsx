import React, { lazy } from "react";
import { AnimatePresence } from "framer-motion";
import {
  ModuleDrawerLoadingSkeleton,
  ModuleOverlayLoadingFallback,
} from "@mms/fe-core/components/ModuleOverlayLoadingChrome";
import type { MessageComposerProps } from "../host/MessageComposer";
import type {
  ObligationCollection,
  ObligationDistribution,
  ObligationType,
  Mujtahid,
  MujtahidRep,
  WakalaType,
} from "../lib/obligationsData";

const ObligationCollectionDetail: React.ComponentType<any> = lazy(() =>
  import("./ObligationCollectionDetail").then((m: any) => ({
    default: m.ObligationCollectionDetail,
  })),
);
const ObligationCollectionForm: React.ComponentType<any> = lazy(() =>
  import("./ObligationCollectionForm").then((m: any) => ({
    default: m.ObligationCollectionForm,
  })),
);

const ObligationVoucherModal: React.ComponentType<any> = lazy(() =>
  import("./ObligationVoucherModal").then((m: any) => ({
    default: m.ObligationVoucherModal,
  })),
);

const MessageComposer: React.ComponentType<any> = React.lazy(
  () => import("../host/MessageComposer"),
);

interface MessagingTarget {
  channel: "sms" | "whatsapp" | "email";
  recipients: MessageComposerProps["recipients"];
}

interface ObligationsModalLayerProps {
  showForm: boolean;
  initialDraft?: Partial<ObligationCollection> | null;
  canWrite: boolean;
  showDeleted: boolean;
  canDelete?: boolean;
  viewCollection: ObligationCollection | null;
  obligationTypes: ObligationType[];
  reps: MujtahidRep[];
  mujtahids: Mujtahid[];
  wakalaTypes: WakalaType[];
  distributions: ObligationDistribution[];
  messagingTarget: MessagingTarget | null;
  voucherCollection?: ObligationCollection | null;
  onViewVoucher?: (collection: ObligationCollection) => void;
  onCloseVoucher?: () => void;
  onSaveCollection: (collection: ObligationCollection) => Promise<void>;
  onChangeTypes?: (types: ObligationType[]) => Promise<void> | void;
  onChangeMujtahids?: (mujtahids: Mujtahid[]) => Promise<void> | void;
  onChangeReps?: (reps: MujtahidRep[]) => Promise<void> | void;
  onChangeWakala?: (wakala: WakalaType[]) => Promise<void> | void;
  onRestore?: (id: string) => void | Promise<void>;
  onCloseForm: () => void;
  onCloseDetail: () => void;
  onCloseComposer: () => void;
}

export function ObligationsModalLayer({
  showForm,
  initialDraft = null,
  canWrite,
  showDeleted,
  canDelete = false,
  viewCollection,
  obligationTypes,
  reps,
  mujtahids,
  wakalaTypes,
  distributions,
  messagingTarget,
  voucherCollection,
  onViewVoucher,
  onCloseVoucher,
  onSaveCollection,
  onChangeTypes,
  onChangeMujtahids,
  onChangeReps,
  onChangeWakala,
  onRestore,
  onCloseForm,
  onCloseDetail,
  onCloseComposer,
}: ObligationsModalLayerProps) {
  return (
    <>
      <AnimatePresence>
        {showForm && canWrite && !showDeleted && (
          <React.Suspense fallback={<ModuleOverlayLoadingFallback />}>
            <ObligationCollectionForm
              initialDraft={initialDraft}
              obligationTypes={obligationTypes}
              reps={reps}
              mujtahids={mujtahids}
              wakalaTypes={wakalaTypes}
              distributions={distributions}
              onSave={onSaveCollection}
              onChangeTypes={onChangeTypes}
              onChangeMujtahids={onChangeMujtahids}
              onChangeReps={onChangeReps}
              onChangeWakala={onChangeWakala}
              onClose={onCloseForm}
            />
          </React.Suspense>
        )}
        {viewCollection && (
          <React.Suspense fallback={<ModuleDrawerLoadingSkeleton />}>
            <ObligationCollectionDetail
              collection={viewCollection}
              obligationTypes={obligationTypes}
              reps={reps}
              mujtahids={mujtahids}
              wakalaTypes={wakalaTypes}
              distributions={distributions}
              canDelete={canDelete}
              onRestore={onRestore}
              onClose={onCloseDetail}
              onViewVoucher={onViewVoucher}
            />
          </React.Suspense>
        )}
      </AnimatePresence>

      {voucherCollection && (
        <React.Suspense fallback={<ModuleDrawerLoadingSkeleton size="3xl" />}>
          <ObligationVoucherModal
            collection={voucherCollection}
            onClose={onCloseVoucher ?? (() => {})}
          />
        </React.Suspense>
      )}

      {messagingTarget && (
        <React.Suspense fallback={<ModuleOverlayLoadingFallback />}>
          <MessageComposer
            channel={messagingTarget.channel}
            recipients={messagingTarget.recipients}
            onClose={onCloseComposer}
          />
        </React.Suspense>
      )}
    </>
  );
}
