import {
  translateApiMessage,
  translateValidationMessage,
} from "@mms/fe-core/forms/translateValidationMessage";
import React, { useState } from "react";
import { ReceiptText } from "lucide-react";
import { FormModal } from "@mms/fe-core/components/FormModal";
import { useFinanceCurrency } from "../host/useCurrency.js";
import {
  formatMoney,
  invoiceTotalsFromLines,
  invoiceRecordInsertSchema,
  isValidExchangeRate,
  previewConvertedAmount,
  type InvoiceCreateInput,
} from "@mms/contracts";
import { useTranslation } from "@mms/fe-core/i18n";
import { notify } from "@mms/fe-core/notify";
import { useFinanceConfig } from "../host/useFinanceConfig";
import { NotifiedMutationError } from "@mms/fe-core/lib/notifiedMutationError";
import { mapZodFormErrors } from "@mms/fe-core/forms/mapZodFormErrors";
import { mapApiFormError } from "@mms/fe-core/forms/serverFormErrors";
import { InvoiceFormFieldsSection } from "./InvoiceFormFieldsSection";
import { InvoiceFormSummarySection } from "./InvoiceFormSummarySection";
import {
  buildInvoiceCreatePayload,
  canSaveInvoiceDraft,
  computeInvoiceAmounts,
  createInitialDraft,
  nextInvoiceId,
  type InvoiceDraft,
} from "../lib/invoiceFormDraft";
import { useFinanceFeeStructures } from "../hooks/useFinanceFeeStructures";
import { useDocumentCurrency } from "../host/useDocumentCurrency";
import { useSubmitGuard } from "@mms/fe-core/forms/useSubmitGuard";
import { DocumentCurrencyFields } from "@mms/fe-core/components/DocumentCurrencyFields";

export interface InvoiceFormProps {
  open: boolean;
  initialDraft?: Partial<import("../lib/financeData").Invoice> | null;
  saving?: boolean;
  onClose: () => void;
  onSave: (invoice: InvoiceCreateInput) => void | Promise<void>;
}

export const InvoiceForm = function InvoiceForm({
  open,
  initialDraft = null,
  saving = false,
  onClose,
  onSave,
}: InvoiceFormProps): React.JSX.Element {
  const { t } = useTranslation();
  const { settings } = useFinanceConfig();
  const { formatCurrency } = useFinanceCurrency();
  const {
    data: feeStructures = [],
    isLoading: feeStructuresLoading,
    isError: feeStructuresError,
  } = useFinanceFeeStructures(open);

  const buildSeedDraft = (): InvoiceDraft => {
    const base = createInitialDraft(settings.dueDays);
    if (!initialDraft) return base;
    return {
      ...base,
      studentId: initialDraft.studentId ?? "",
      studentName: initialDraft.studentName ?? "",
      class: initialDraft.class ?? "",
      session: initialDraft.session ?? "",
      baseFee: initialDraft.baseFee != null ? String(initialDraft.baseFee) : "",
      discountType: initialDraft.discountType ?? "",
      discountValue: initialDraft.discountAmt != null ? String(initialDraft.discountAmt) : "0",
      dueDate: initialDraft.dueDate || base.dueDate,
      feeStructureId: initialDraft.feeStructureId ?? "",
    };
  };

  const [draft, setDraft] = useState<InvoiceDraft>(buildSeedDraft);
  const [submitting, setSubmitting] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | undefined>();
  const fx = useDocumentCurrency({ date: draft.dueDate });
  const formatDocumentAmount = fx.isForeign
    ? (amount: number) => formatMoney(amount, fx.currency, { useSymbol: true })
    : formatCurrency;

  // Fresh draft when the dialog (re)opens or the due-date policy changes (render-phase reset).
  const [prevOpen, setPrevOpen] = useState(open);
  const [prevDueDays, setPrevDueDays] = useState(settings.dueDays);
  const [prevInitialDraft, setPrevInitialDraft] = useState(initialDraft);
  if (prevOpen !== open || prevDueDays !== settings.dueDays || prevInitialDraft !== initialDraft) {
    setPrevOpen(open);
    setPrevDueDays(settings.dueDays);
    setPrevInitialDraft(initialDraft);
    if (open) {
      setDraft(buildSeedDraft());
      setErrors({});
      setSubmitError(undefined);
    }
  }

  const { baseFee, discountValue, discountAmt, finalAmt } = computeInvoiceAmounts(
    draft.baseFee,
    draft.discountValue,
  );
  const canSave = (() => canSaveInvoiceDraft(draft, baseFee))();

  const setField = (key: keyof InvoiceDraft, value: string): void => {
    setDraft((currentDraft) => ({ ...currentDraft, [key]: value }));
    setErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
    setSubmitError(undefined);
  };

  const applyFeeStructure = (structureId: string): void => {
    const structure = feeStructures.find((item: any) => item.id === structureId);
    const totals = structure
      ? invoiceTotalsFromLines(
          structure.items.map((item: any) => ({
            quantity: 1,
            amount: item.amount,
            discountAmt: 0,
          })),
        )
      : null;
    setDraft((currentDraft) => ({
      ...currentDraft,
      feeStructureId: structureId,
      class: structure?.className || currentDraft.class,
      session: structure?.session || currentDraft.session,
      baseFee: totals ? String(totals.baseFee) : currentDraft.baseFee,
    }));
    setErrors((prev) => {
      if (!prev.baseFee && !prev.class && !prev.session) return prev;
      const next = { ...prev };
      delete next.baseFee;
      delete next.class;
      delete next.session;
      return next;
    });
  };

  const resetAndClose = (): void => {
    setDraft(createInitialDraft(settings.dueDays));
    setErrors({});
    setSubmitError(undefined);
    if (fx.functionalCurrency) fx.setCurrency(fx.functionalCurrency);
    onClose();
  };

  const guard = useSubmitGuard();

  const handleSubmit = (): Promise<void | undefined> =>
    guard(async () => {
      const newErrors: Record<string, string> = {};
      if (!draft.studentName.trim()) newErrors.studentName = t("common.required");
      if (!draft.studentId.trim()) newErrors.studentId = t("common.required");
      if (!draft.class.trim()) newErrors.class = t("common.required");
      if (!draft.session.trim()) newErrors.session = t("common.required");
      if (!draft.baseFee.trim() || baseFee <= 0) newErrors.baseFee = t("finance.amountRequired");
      if (!draft.dueDate.trim()) newErrors.dueDate = t("finance.dateRequired");
      if (fx.needsRate && !isValidExchangeRate(fx.rate)) {
        newErrors.exchangeRate = t("fx.field.rateMissing");
      }

      if (Object.keys(newErrors).length > 0 || !canSave) {
        setErrors(newErrors);
        setSubmitError(t("finance.fixErrors"));
        return;
      }

      const payload = {
        ...buildInvoiceCreatePayload(
          draft,
          baseFee,
          discountValue,
          discountAmt,
          finalAmt,
          nextInvoiceId(settings),
          feeStructures,
        ),
        // Functional-currency invoices omit both fields (stored as rate 1).
        ...(fx.isForeign ? { currency: fx.currency, exchangeRate: fx.rate.trim() } : {}),
      };

      const parsed = invoiceRecordInsertSchema.safeParse(payload);
      if (!parsed.success) {
        setErrors((prev) => ({
          ...prev,
          ...mapZodFormErrors(parsed.error, (message) => translateValidationMessage(message, t)),
        }));
        setSubmitError(t("finance.fixErrors"));
        return;
      }

      setSubmitting(true);
      try {
        await onSave(parsed.data);
        notify.success(t("finance.invoiceSaved"));
        resetAndClose();
      } catch (error: unknown) {
        const mapped = mapApiFormError(error, (message) => translateApiMessage(message, t));
        if (mapped.fieldErrors) {
          setErrors((prev) => ({ ...prev, ...mapped.fieldErrors }));
        }
        setSubmitError(mapped.message ?? t("finance.invoiceSaveFailed"));
        if (!mapped.fieldErrors && !(error instanceof NotifiedMutationError)) {
          notify.error(t("finance.invoiceSaveFailed"), {
            description: mapped.message ?? (error instanceof Error ? error.message : String(error)),
          });
        }
      } finally {
        setSubmitting(false);
      }
    });

  return (
    <FormModal
      open={open}
      onClose={resetAndClose}
      title={t("finance.newInvoice")}
      subtitle={t("finance.form.subtitle")}
      icon={ReceiptText}
      cancelLabel={t("common.cancel")}
      saveLabel={t("finance.form.create")}
      onSave={handleSubmit}
      saving={saving || submitting}
      saveDisabled={!canSave}
      error={submitError}
      formId="invoice-form"
    >
      <form
        id="invoice-form"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          if (canSave && !saving && !submitting) void handleSubmit();
        }}
        className="space-y-3 text-start"
      >
        <InvoiceFormFieldsSection
          t={t}
          draft={draft}
          onFieldChange={setField}
          feeStructures={feeStructures}
          feeStructuresLoading={feeStructuresLoading}
          feeStructuresError={feeStructuresError}
          onApplyFeeStructure={applyFeeStructure}
          errors={errors}
        />
        <DocumentCurrencyFields
          t={t}
          idPrefix="invoice"
          fx={fx}
          error={errors.exchangeRate}
          preview={{
            label: t("fx.field.functionalEquivalent"),
            value: (() => {
              const converted = previewConvertedAmount(
                finalAmt,
                fx.currency,
                fx.functionalCurrency,
                fx.rate,
              );
              return converted === null
                ? "—"
                : formatMoney(converted, fx.functionalCurrency, { useSymbol: true });
            })(),
          }}
        />
        <InvoiceFormSummarySection
          t={t}
          baseFee={baseFee}
          discountAmt={discountAmt}
          finalAmt={finalAmt}
          formatCurrency={formatDocumentAmount}
        />
      </form>
    </FormModal>
  );
};
