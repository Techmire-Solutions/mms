import { translateValidationMessage } from "@mms/fe-core/forms/translateValidationMessage";
import React, { useRef, useState } from "react";
import { Package } from "lucide-react";
import { type Denomination, type StockBatch } from "../lib/hasanatData";
import { DatePicker } from "@mms/fe-core/components/DatePicker";
import { FormModal } from "@mms/fe-core/components/FormModal";
import { Field } from "@mms/fe-core/components/FormPrimitives";
import { UserActorSelect } from "./UserActorSelect.js";
import { FORM_INPUT } from "@mms/ui";
import { Input } from "@mms/ui";
import { FormSelectWithQuickCreate } from "@mms/fe-core/components/FormPrimitives";
import { generateClientEntityId, hasanatBatchCreateSchema } from "@mms/contracts";
import { mapZodFormErrors } from "@mms/fe-core/forms/mapZodFormErrors";
import { useTranslation } from "@mms/fe-core/i18n";
import { useWorkspaceToday } from "../hooks/useWorkspaceToday";
import { useDirtySnapshot } from "@mms/fe-core/forms/useDirtySnapshot";
import { DenominationModal } from "./DenominationModal.js";
import { DenominationIcon } from "./DenominationIcon.js";

interface StockAddBatchModalProps {
  open: boolean;
  denoms: Denomination[];
  onClose: () => void;
  onSave: (batch: StockBatch) => void | Promise<void>;
  onDenomsChange?: (denoms: Denomination[]) => void | Promise<void>;
}

export function StockAddBatchModal({
  open,
  denoms,
  onClose,
  onSave,
  onDenomsChange,
}: StockAddBatchModalProps): React.JSX.Element {
  const { t } = useTranslation();
  const today = useWorkspaceToday();
  const [submitting, setSubmitting] = useState(false);
  /** Synchronous guard: two events in the same frame both read `submitting === false`. */
  const submittingRef = useRef(false);
  const [createDenomOpen, setCreateDenomOpen] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [data, setData] = useState<Partial<StockBatch>>({
    denominationId: denoms[0]?.id || "",
    quantity: 0,
    addedDate: today,
    addedByUserId: "",
    note: "",
  });
  const [previousOpen, setPreviousOpen] = useState(open);
  const resetBatch = (): Partial<StockBatch> => ({
    denominationId: denoms[0]?.id || "",
    quantity: 0,
    addedDate: today,
    addedByUserId: "",
    note: "",
  });
  const { isDirty } = useDirtySnapshot(data, `${open}:new`, resetBatch());

  const updateField = <K extends keyof StockBatch>(field: K, value: StockBatch[K]) => {
    setData((previousData: Partial<StockBatch>) => ({ ...previousData, [field]: value }));
    if (errors[field as string]) {
      setErrors((previousErrors) => {
        const next = { ...previousErrors };
        delete next[field as string];
        return next;
      });
    }
  };

  const selectedDenomination = denoms.find(
    (denomination) => denomination.id === data.denominationId,
  );

  // Seed only on the closed → open transition; a catalog refetch must not wipe the draft.
  if (previousOpen !== open) {
    setPreviousOpen(open);
    if (open) {
      setData({
        denominationId: denoms[0]?.id || "",
        quantity: 0,
        addedDate: today,
        addedByUserId: "",
        note: "",
      });
      setErrors({});
      setSubmitError(null);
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

  const handleSave = async () => {
    if (submittingRef.current) return;

    setSubmitError(null);
    const denomination = denoms.find((candidate) => candidate.id === data.denominationId);
    // The shared batch contract owns the bounds (positive quantity, ISO added date).
    const parsed = hasanatBatchCreateSchema.safeParse({
      id: generateClientEntityId("bat"),
      denominationId: data.denominationId ?? "",
      denominationName: denomination?.name ?? "",
      quantity: Number(data.quantity ?? 0),
      addedDate: data.addedDate ?? "",
      addedByUserId: data.addedByUserId || null,
      addedBy: data.addedBy ?? null,
      note: data.note ?? "",
    });
    if (!parsed.success) {
      setErrors(
        mapZodFormErrors(parsed.error, (message) => translateValidationMessage(message, t)),
      );
      setSubmitError(t("common.formPleaseFixErrors"));
      return;
    }

    const payload: StockBatch = {
      id: parsed.data.id ?? generateClientEntityId("bat"),
      denominationId: parsed.data.denominationId,
      denominationName: parsed.data.denominationName ?? "",
      quantity: parsed.data.quantity,
      // The DB projects `remaining` from quantity minus live cards; this is only the starting view.
      remaining: parsed.data.remaining ?? parsed.data.quantity,
      addedDate: parsed.data.addedDate,
      addedByUserId: parsed.data.addedByUserId ?? null,
      addedBy: parsed.data.addedBy ?? null,
      note: parsed.data.note ?? "",
    };

    submittingRef.current = true;
    setSubmitting(true);
    try {
      await onSave(payload);
    } catch (error: unknown) {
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
      title={t("hasanat.stock.addBatchTitle")}
      icon={Package}
      cancelLabel={t("common.cancel")}
      saveLabel={t("hasanat.stock.addBatchAction")}
      saving={submitting}
      isDirty={isDirty}
      discardUnsavedTitle={t("settings.unsavedChanges")}
      discardUnsavedDescription={t("common.discardUnsavedDescription")}
      error={submitError || undefined}
      onSave={handleSave}
      saveDisabled={denoms.length === 0 || submitting}
      formId="stock-add-batch-modal-form"
    >
      <form
        id="stock-add-batch-modal-form"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          if (denoms.length > 0 && !submitting) void handleSave();
        }}
        className="space-y-3"
      >
        <Field
          id="batch-denom"
          label={t("hasanat.form.denomination")}
          required
          error={errors.denominationId}
        >
          <FormSelectWithQuickCreate
            id="batch-denom"
            name="denominationId"
            value={data.denominationId || ""}
            onChange={(value) => updateField("denominationId", value)}
            options={denoms
              .filter((denomination) => denomination.active)
              .map((denomination) => ({
                value: denomination.id,
                label: `${denomination.name} (${t("hasanat.form.pointsShort", { points: denomination.points })})`,
              }))}
            canAdd={typeof onDenomsChange === "function"}
            onOpenAdd={() => setCreateDenomOpen(true)}
            addAriaLabel={t("hasanat.denominations.new")}
          />
        </Field>
        {selectedDenomination && (
          <div
            className="h-10 rounded-xl flex items-center gap-2 px-3 text-primary-foreground text-sm font-semibold"
            style={{ background: selectedDenomination.color }}
          >
            <DenominationIcon name={selectedDenomination.icon} className="h-4 w-4" />
            <span>{selectedDenomination.name}</span>
          </div>
        )}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Field id="batch-qty" label={t("hasanat.form.quantity")} required error={errors.quantity}>
            <Input
              id="batch-qty"
              name="quantity"
              type="text"
              inputMode="numeric"
              className={FORM_INPUT}
              value={data.quantity || ""}
              onChange={(event) => {
                const sanitized = event.target.value.replace(/[^0-9]/g, "");
                updateField("quantity", sanitized ? Number(sanitized) : 0);
              }}
              placeholder="0"
            />
          </Field>
          <Field id="add-date" label={t("hasanat.stock.date")}>
            <DatePicker
              id="add-date"
              name="addedDate"
              value={data.addedDate || ""}
              onChange={(value) => updateField("addedDate", value)}
            />
          </Field>
        </div>
        <UserActorSelect
          id="added-by"
          label={t("hasanat.stock.addedBy")}
          value={data.addedByUserId || ""}
          onChange={(id: string) => updateField("addedByUserId", id)}
          allowEmpty
        />
        <Field id="batch-note" label={t("hasanat.stock.note")}>
          <Input
            id="batch-note"
            name="note"
            className={FORM_INPUT}
            value={data.note || ""}
            onChange={(event) => updateField("note", event.target.value)}
            placeholder={t("hasanat.stock.notePlaceholder")}
          />
        </Field>
      </form>
      {typeof onDenomsChange === "function" ? (
        <DenominationModal
          open={createDenomOpen}
          denom={null}
          existingDenoms={denoms}
          onClose={() => setCreateDenomOpen(false)}
          onSave={async (denom) => {
            await onDenomsChange([...denoms, denom]);
            updateField("denominationId", denom.id);
            setCreateDenomOpen(false);
          }}
        />
      ) : null}
    </FormModal>
  );
}
