import { translateValidationMessage } from "@mms/fe-core/forms/translateValidationMessage";
import { useRef, useState } from "react";
import { Star } from "lucide-react";

import { FormModal } from "@mms/fe-core/components/FormModal";
import { useHasanatConfig } from "../hooks/useHasanatConfig";
import { useTranslation } from "@mms/fe-core/i18n";
import { useAuth } from "@mms/fe-core/auth/AuthContext";
import { useWorkspaceToday } from "../hooks/useWorkspaceToday";
import { type Denomination, type Distribution, type StockBatch } from "../lib/hasanatData";
import { generateClientEntityId, hasanatDistributionCreateSchema } from "@mms/contracts";
import { mapZodFormErrors } from "@mms/fe-core/forms/mapZodFormErrors";
import { DistributeModalFields } from "./DistributeModalFields.js";
import type { DistributionFieldUpdate } from "./DistributeRecipientFields.js";

/** Workspace-local date, so a shifted timezone never defaults to yesterday/tomorrow. */
const emptyDist = (today: string): Partial<Distribution> => ({
  denominationId: "",
  recipientType: "student",
  recipientStudentId: "",
  recipientFacultyId: "",
  recipientClass: "",
  quantity: 1,
  reason: "",
  issuedDate: today,
  issuedByUserId: "",
});

export interface DistributeModalProps {
  open: boolean;
  initialDraft?: Partial<Distribution> | null;
  denoms: Denomination[];
  batches: StockBatch[];
  onClose: () => void;
  /** `clientRequestId` rides along so a replayed submit returns the original card, not a second one. */
  onSave: (dist: Distribution & { clientRequestId?: string }) => void | Promise<void>;
  onDenomsChange?: (denoms: Denomination[]) => Promise<void> | void;
}

export function DistributeModal({
  open,
  initialDraft = null,
  denoms,
  batches,
  onClose,
  onSave,
  onDenomsChange,
}: DistributeModalProps) {
  const { t } = useTranslation();
  const { user: authUser } = useAuth();
  const today = useWorkspaceToday();
  const [submitting, setSubmitting] = useState(false);
  /** Synchronous guard: two events in the same frame both read `submitting === false`. */
  const submittingRef = useRef(false);
  const [requestId, setRequestId] = useState<string>(() => generateClientEntityId("hdreq"));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const buildSeed = (): Partial<Distribution> => ({
    ...emptyDist(today),
    ...(initialDraft
      ? {
          denominationId: initialDraft.denominationId ?? (denoms[0]?.id || ""),
          recipientType: initialDraft.recipientType ?? "student",
          recipientStudentId: initialDraft.recipientStudentId ?? "",
          recipientFacultyId: initialDraft.recipientFacultyId ?? "",
          recipientClass: initialDraft.recipientClass ?? "",
          quantity: initialDraft.quantity ?? 1,
          reason: initialDraft.reason ?? "",
          issuedDate: initialDraft.issuedDate || today,
        }
      : { denominationId: denoms[0]?.id || "" }),
    issuedByUserId: authUser?.id || "",
  });

  const [data, setData] = useState<Partial<Distribution>>(buildSeed);
  const [previousOpen, setPreviousOpen] = useState(open);
  const [previousInitialDraft, setPreviousInitialDraft] = useState(initialDraft);

  const updateField: DistributionFieldUpdate = (field, value) => {
    setData((previousData: Partial<Distribution>) => ({ ...previousData, [field]: value }));
    if (errors[field]) {
      setErrors((previousErrors) => {
        const next = { ...previousErrors };
        delete next[field];
        return next;
      });
    }
  };

  // Seed only on the closed → open transition; Query refetches must never wipe a dirty draft.
  if (previousOpen !== open || previousInitialDraft !== initialDraft) {
    setPreviousOpen(open);
    setPreviousInitialDraft(initialDraft);
    if (open) {
      setData(buildSeed());
      setErrors({});
      setSubmitError(null);
      // One idempotency key per opened draft: a retried submit replays instead of awarding twice.
      setRequestId(generateClientEntityId("hdreq"));
    }
  }

  // A catalog that arrives after open fills the empty/invalid default only; other fields stay.
  const firstDenomId = denoms[0]?.id ?? "";
  const denominationMissing =
    Boolean(data.denominationId) &&
    denoms.length > 0 &&
    !denoms.some((denomination) => denomination.id === data.denominationId);
  if (open && firstDenomId && (!data.denominationId || denominationMissing)) {
    setData((previousData) => ({ ...previousData, denominationId: firstDenomId }));
  }

  const selectedDenomination = denoms.find(
    (denomination) => denomination.id === data.denominationId,
  );
  const availableBatches = batches.filter(
    (batch) => batch.denominationId === data.denominationId && batch.remaining > 0,
  );
  const totalAvailable = availableBatches.reduce(
    (sum: number, batch: StockBatch) => sum + batch.remaining,
    0,
  );

  const { orderedFields, isFieldEnabled, isFieldRequired } = useHasanatConfig();

  const handleSave = async () => {
    if (submittingRef.current) return;

    // Cheap, domain-specific rules first: they carry copy the generic write schema cannot.
    const earlyErrors: Record<string, string> = {};
    const recipientId =
      data.recipientType === "faculty" ? data.recipientFacultyId : data.recipientStudentId;
    if (!recipientId) {
      earlyErrors.recipientName = t("common.required");
    }
    if (totalAvailable === 0) {
      earlyErrors.quantity = t("hasanat.form.noStockAvailable");
    } else if (!data.quantity || Number(data.quantity) < 1) {
      earlyErrors.quantity = t("common.required");
    } else if (Number(data.quantity) > totalAvailable) {
      earlyErrors.quantity = t("hasanat.form.quantityExceedsAvailable", {
        available: totalAvailable,
      });
    }
    for (const field of orderedFields) {
      if (!isFieldEnabled(field.id) || !isFieldRequired(field.id)) continue;
      if (field.id === "recipientClass" && !data.recipientClass?.trim()) {
        earlyErrors.recipientClass = t("common.required");
      }
      if (field.id === "reason" && !data.reason?.trim()) {
        earlyErrors.reason = t("common.required");
      }
      if (field.id === "issuedBy" && !data.issuedByUserId && !authUser?.id) {
        earlyErrors.issuedBy = t("common.required");
      }
    }
    if (Object.keys(earlyErrors).length > 0) {
      setErrors(earlyErrors);
      setSubmitError(t("common.formPleaseFixErrors"));
      return;
    }

    setSubmitError(null);
    const denomination = denoms.find((candidate) => candidate.id === data.denominationId);
    const batch = batches.find(
      (candidate) => candidate.denominationId === data.denominationId && candidate.remaining > 0,
    );

    // The shared write contract is the single source of validation: types, bounds, dates and the
    // recipient exclusivity rule all come from `hasanatDistributionCreateSchema`.
    const parsed = hasanatDistributionCreateSchema.safeParse({
      id: generateClientEntityId("dist"),
      batchId: batch?.id ?? "",
      denominationId: data.denominationId ?? "",
      denominationName: denomination?.name ?? "",
      recipientType: data.recipientType ?? "student",
      recipientStudentId:
        data.recipientType === "faculty" ? null : (data.recipientStudentId ?? null),
      recipientFacultyId:
        data.recipientType === "faculty" ? (data.recipientFacultyId ?? null) : null,
      recipientName: data.recipientName ?? "",
      recipientClass: data.recipientClass ?? "",
      classId: data.classId ?? null,
      sessionId: data.sessionId ?? null,
      quantity: Number(data.quantity),
      expiresOn: data.expiresOn ?? null,
      reason: data.reason ?? "",
      issuedDate: data.issuedDate ?? "",
      issuedByUserId: data.issuedByUserId || authUser?.id || null,
      issuedBy: data.issuedBy ?? null,
      clientRequestId: requestId,
    });
    if (!parsed.success) {
      const fieldErrors = mapZodFormErrors(parsed.error, (message) =>
        translateValidationMessage(message, t),
      );
      // Map contract paths onto the field ids this form renders.
      const recipientError = fieldErrors.recipientStudentId ?? fieldErrors.recipientFacultyId;
      setErrors({
        ...fieldErrors,
        ...(recipientError ? { recipientName: recipientError } : {}),
        ...(fieldErrors.batchId ? { denominationId: fieldErrors.batchId } : {}),
      });
      setSubmitError(t("common.formPleaseFixErrors"));
      return;
    }

    const payload = {
      ...parsed.data,
      id: parsed.data.id ?? generateClientEntityId("dist"),
      clientRequestId: requestId,
      status: "active" as const,
    };

    submittingRef.current = true;
    setSubmitting(true);
    try {
      await onSave(payload);
    } catch (error: unknown) {
      // The DB rejects an over-issue (`hasanat_batches_remaining_chk`) and the API answers 409;
      // show that message instead of dropping the failure.
      setSubmitError(error instanceof Error ? error.message : t("common.formPleaseFixErrors"));
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  return (
    <FormModal
      open={open}
      onClose={onClose}
      title={t("hasanat.distributeCards")}
      icon={Star}
      cancelLabel={t("common.cancel")}
      saveLabel={t("hasanat.form.distributeAction")}
      saving={submitting}
      error={submitError || undefined}
      onSave={handleSave}
      saveDisabled={totalAvailable === 0 || submitting}
      formId="distribute-modal-form"
    >
      <form
        id="distribute-modal-form"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          if (totalAvailable > 0 && !submitting) void handleSave();
        }}
      >
        <DistributeModalFields
          denoms={denoms}
          data={data}
          selectedDenomination={selectedDenomination}
          totalAvailable={totalAvailable}
          setData={setData}
          updateField={updateField}
          errors={errors}
          onDenomsChange={onDenomsChange}
        />
      </form>
    </FormModal>
  );
}
