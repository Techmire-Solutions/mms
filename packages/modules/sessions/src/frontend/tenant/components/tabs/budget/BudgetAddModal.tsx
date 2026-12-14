import React, { useState } from "react";
import { useDirtySnapshot } from "@mms/fe-core/forms/useDirtySnapshot";
import { Wallet } from "lucide-react";
import { FormModal } from "@mms/fe-core/components/FormModal";
import { useSubmitGuard } from "@mms/fe-core/forms/useSubmitGuard";
import { FormSelect } from "@mms/fe-core/components/FormSelect";
import { Input } from "@mms/ui";
import { Field } from "@mms/fe-core/components/FormPrimitives";
import { useTranslation } from "@mms/fe-core/i18n";
import { useAcademicTerms } from "../../../host/useAcademicTerms";
import { scrollAndFocusFirstError } from "@mms/fe-core/forms/formAutoScroll";
import { toMoneyNumber } from "@mms/contracts";
import type { Class } from "../../../lib/sessionsData";

interface BudgetAddModalProps {
  open: boolean;
  onClose: () => void;
  budgetType: "income" | "expense";
  classes: Class[];
  targetClassId: string;
  onTargetClassIdChange: (id: string) => void;
  detail: string;
  onDetailChange: (detail: string) => void;
  amount: number | string;
  onAmountChange: (amount: number) => void;
  currencyLabel: string;
  saving: boolean;
  onSave: () => Promise<void> | void;
}

export function BudgetAddModal({
  open,
  onClose,
  budgetType,
  classes,
  targetClassId,
  onTargetClassIdChange,
  detail,
  onDetailChange,
  amount,
  onAmountChange,
  currencyLabel,
  saving,
  onSave,
}: BudgetAddModalProps): React.JSX.Element {
  const { t } = useTranslation();
  const terms = useAcademicTerms();
  const classLabel = terms.class?.singular || t("sessions.classes.fallbackName");
  const [serverError, setServerError] = useState<string | null>(null);
  const [attempted, setAttempted] = useState(false);
  const openKey = `${open}|${budgetType}`;
  const [prevOpenKey, setPrevOpenKey] = useState(openKey);
  if (prevOpenKey !== openKey) {
    setPrevOpenKey(openKey);
    if (open) setAttempted(false);
  }
  const { isDirty } = useDirtySnapshot(
    { targetClassId, detail, amount, budgetType },
    `${open}|${budgetType}`,
  );
  const detailInvalid = !detail.trim();
  const numAmount = typeof amount === "number" ? amount : (toMoneyNumber(amount) ?? 0);
  const amountInvalid = !amount || numAmount <= 0;

  const guardSave = useSubmitGuard();
  // The footer button and the native Enter submit must share one awaited path;
  // the previous Enter handler called the raw parent save, so `serverError` was
  // dead and a failure left an unhandled rejection.
  const handleSave = async (): Promise<void> => {
    setAttempted(true);
    if (!targetClassId || detailInvalid || amountInvalid) {
      const firstInvalid = !targetClassId
        ? "target-class"
        : detailInvalid
          ? "budget-detail"
          : "budget-amount";
      scrollAndFocusFirstError([firstInvalid]);
      return;
    }
    await guardSave(async () => {
      setServerError(null);
      try {
        await onSave();
      } catch (error) {
        setServerError(error instanceof Error ? error.message : t("errors.state.generic"));
      }
    });
  };

  return (
    <FormModal
      open={open}
      onClose={onClose}
      title={
        budgetType === "income"
          ? t("sessions.budget.addIncomeTitle")
          : t("sessions.budget.addExpenseTitle")
      }
      icon={Wallet}
      cancelLabel={t("common.cancel")}
      saveLabel={t("common.save")}
      onSave={handleSave}
      saving={saving}
      saveDisabled={saving}
      isDirty={isDirty}
      discardUnsavedTitle={t("settings.unsavedChanges")}
      discardUnsavedDescription={t("enrollments.ops.discardDescription")}
      discardConfirmLabel={t("common.yes")}
      discardCancelLabel={t("common.cancel")}
      error={serverError ?? undefined}
      formId="budget-add-form"
    >
      <form
        id="budget-add-form"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          if (!saving) void handleSave();
        }}
        className="space-y-4"
      >
        <Field
          id="target-class"
          label={classLabel}
          required
          error={attempted && !targetClassId ? t("common.formPleaseFixErrors") : undefined}
        >
          <FormSelect
            id="target-class"
            name="targetClassId"
            value={targetClassId}
            onChange={(value) => {
              onTargetClassIdChange(value);
              setServerError(null);
            }}
            options={classes.map((c) => ({ value: c.id, label: c.name }))}
            className="w-full"
          />
        </Field>

        <Field
          id="budget-detail"
          label={t("sessions.budget.form.note")}
          required
          error={attempted && detailInvalid ? t("common.formPleaseFixErrors") : undefined}
        >
          <Input
            id="budget-detail"
            name="detail"
            value={detail}
            onChange={(e) => {
              onDetailChange(e.target.value);
              setServerError(null);
            }}
            placeholder={t("sessions.budget.detailPlaceholder")}
          />
        </Field>

        <Field
          id="budget-amount"
          label={
            currencyLabel
              ? t("sessions.budget.form.amount", { currency: currencyLabel })
              : t("sessions.budget.form.amountPlain")
          }
          required
          error={attempted && amountInvalid ? t("common.formPleaseFixErrors") : undefined}
        >
          <Input
            id="budget-amount"
            name="amount"
            type="text"
            inputMode="decimal"
            placeholder="0.00"
            value={amount ? String(amount) : ""}
            onChange={(e) => {
              const val = e.target.value;
              if (val === "" || /^\d*(\.\d{0,2})?$/.test(val)) {
                onAmountChange(parseFloat(val) || 0);
                setServerError(null);
              }
            }}
          />
        </Field>
      </form>
    </FormModal>
  );
}
