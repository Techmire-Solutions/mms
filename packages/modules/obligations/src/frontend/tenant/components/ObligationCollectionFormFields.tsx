import React from "react";
import { Receipt, Coins, DollarSign, Users } from "lucide-react";
import {
  PAYMENT_MODES,
  type ObligationType,
  type MujtahidRep,
  type Mujtahid,
} from "../lib/obligationsData";
import { DEFAULT_CURRENCIES, type AppTranslationKey } from "@mms/contracts";
import ContactPicker from "../host/ContactPicker";
import { useTranslation } from "@mms/fe-core/i18n";
import { DatePicker } from "@mms/fe-core/components/DatePicker";
import { Input } from "@mms/ui";
import { FormSelect } from "@mms/fe-core/components/FormSelect";
import { Field } from "@mms/fe-core/components/FormPrimitives";
import { Card } from "@mms/ui";
import { SectionCard } from "@mms/ui";
import { ObligationCollectionWakalaSection } from "./ObligationCollectionWakalaSection";
import { cn } from "@mms/ui";
import { CARD_STRIPE_INSET } from "@mms/fe-core/ui/semanticTone";
import { useObligationDebitAccountOptions } from "../hooks/useObligationDebitAccountOptions";

export type ObligationCollectionFormState = {
  receipt_no: string;
  received_date: string;
  sender_id: string;
  reference_id: string;
  amount: string;
  currency_id: string;
  payment_mode: string;
  debit_account_id: string;
  obligation_type_id: string;
  mujtahid_representative_id: string;
  received_by: string;
  /** "Apply commission?" answer; asked only when the reference contact has a commission rate. */
  commission_applied?: "" | "yes" | "no";
};

export interface ObligationCollectionFormFieldsProps {
  form: ObligationCollectionFormState;
  setForm: React.Dispatch<React.SetStateAction<ObligationCollectionFormState>>;
  errors: Partial<Record<keyof ObligationCollectionFormState, AppTranslationKey>>;
  autoGenerate: boolean;
  obligationTypes: ObligationType[];
  eligibleReps: MujtahidRep[];
  getMujtahid: (repId: string) => Mujtahid | null | undefined;
  selectedMujtahid: Mujtahid | null | undefined;
  canAddType?: boolean;
  canAddRep?: boolean;
  onOpenAddType?: () => void;
  onOpenAddRep?: () => void;
  currencies?: Array<{ id: string; code: string; name: string; symbol: string }>;
  commissionSection?: React.ReactNode;
}

export function ObligationCollectionFormFields({
  form,
  setForm,
  errors,
  autoGenerate,
  obligationTypes,
  eligibleReps,
  getMujtahid,
  selectedMujtahid,
  canAddType = false,
  canAddRep = false,
  onOpenAddType,
  onOpenAddRep,
  currencies = DEFAULT_CURRENCIES,
  commissionSection,
}: ObligationCollectionFormFieldsProps): React.JSX.Element {
  const { t } = useTranslation();
  const { options: debitAccountOptions } = useObligationDebitAccountOptions(form.payment_mode);

  const formField = (
    key: keyof ObligationCollectionFormState,
    label: string,
    required: boolean,
    children: React.ReactNode,
  ) => (
    <Field
      id={`obligation-${key}`}
      label={label}
      required={required}
      error={errors[key] ? t(errors[key]!) : undefined}
    >
      {children}
    </Field>
  );

  return (
    <div className="space-y-3">
      {autoGenerate ? (
        <Card
          accentColor="primary"
          className={cn(
            "p-4 flex items-center gap-3.5 bg-primary/5 border-primary/25",
            CARD_STRIPE_INSET,
          )}
        >
          <Receipt className="w-5 h-5 text-primary" aria-hidden="true" />
          <div className="min-w-0 flex-1">
            <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wide m-0">
              {t("obligations.form.receiptAuto")}
            </h3>
            <p className="text-sm text-muted-foreground m-0">
              {t("obligations.form.receiptAutoPending")}
            </p>
          </div>
        </Card>
      ) : (
        formField(
          "receipt_no",
          t("obligations.form.receiptNoLabel"),
          true,
          <Input
            id="obligation-receipt_no"
            name="receipt_no"
            value={form.receipt_no}
            onChange={(event: any) => setForm({ ...form, receipt_no: event.target.value })}
            placeholder={t("obligations.form.receiptNoPlaceholder")}
          />,
        )
      )}

      <SectionCard
        accentColor="primary"
        icon={Receipt}
        title={t("obligations.form.section.metadata")}
        className="p-0 text-start"
      >
        <fieldset className="space-y-4 border-0 m-0 p-0 text-start">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {formField(
              "received_date",
              t("obligations.form.receivedDate"),
              true,
              <DatePicker
                id="received_date"
                name="received_date"
                value={form.received_date}
                onChange={(val: any) => setForm({ ...form, received_date: val })}
                required
              />,
            )}
            {formField(
              "payment_mode",
              t("obligations.form.paymentMode"),
              true,
              <FormSelect
                id="obligation-payment_mode"
                name="payment_mode"
                value={form.payment_mode}
                onChange={(val: any) =>
                  setForm({ ...form, payment_mode: val, debit_account_id: "" })
                }
                options={PAYMENT_MODES.map((mode: any) => ({
                  value: mode,
                  label:
                    mode === "Cash"
                      ? t("obligations.paymentMode.cash")
                      : t("obligations.paymentMode.online"),
                }))}
                className="w-full"
              />,
            )}
          </div>
          {formField(
            "debit_account_id",
            t("obligations.form.debitAccount"),
            true,
            <div className="space-y-1 w-full">
              <FormSelect
                id="obligation-debit_account_id"
                name="debit_account_id"
                value={form.debit_account_id}
                onChange={(val: any) => setForm({ ...form, debit_account_id: val })}
                placeholder={t("obligations.form.selectDebitAccount")}
                options={debitAccountOptions}
                className="w-full"
              />
              {debitAccountOptions.length === 0 && (
                <p className="text-xs text-muted-foreground m-0">
                  {form.payment_mode === "Cash"
                    ? t("obligations.form.noCashAccounts")
                    : t("obligations.form.noBankAccounts")}
                </p>
              )}
            </div>,
          )}
        </fieldset>
      </SectionCard>

      <SectionCard
        accentColor="primary"
        icon={Users}
        title={t("obligations.form.section.sender")}
        className="p-0 text-start z-sticky"
      >
        <fieldset className="space-y-4 border-0 m-0 p-0 text-start">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {formField(
              "sender_id",
              t("obligations.form.sender"),
              true,
              <ContactPicker
                label={t("obligations.form.sender")}
                value={form.sender_id || null}
                onChange={(contactId: any) =>
                  setForm({ ...form, sender_id: contactId != null ? String(contactId) : "" })
                }
                searchPlaceholder={t("contacts.picker.searchPlaceholder")}
              />,
            )}
            {formField(
              "reference_id",
              t("obligations.form.reference"),
              false,
              <ContactPicker
                label={t("obligations.form.reference")}
                value={form.reference_id || null}
                onChange={(contactId: any) =>
                  setForm({
                    ...form,
                    reference_id: contactId != null ? String(contactId) : "",
                    commission_applied: "",
                  })
                }
                allowCreate={false}
                searchPlaceholder={t("contacts.picker.searchPlaceholder")}
              />,
            )}
          </div>
        </fieldset>
      </SectionCard>

      {commissionSection}
      <SectionCard
        accentColor="primary"
        icon={Coins}
        title={t("obligations.form.section.financial")}
        className="p-0 text-start z-elevated"
      >
        <fieldset className="space-y-4 border-0 m-0 p-0 text-start">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {formField(
              "amount",
              t("obligations.form.amount"),
              true,
              <div className="relative flex items-center group/input w-full">
                <DollarSign className="absolute start-3.5 w-4 h-4 text-muted-foreground/60 group-focus-within/input:text-primary transition-colors pointer-events-none z-elevated" />
                <Input
                  id="obligation-amount"
                  name="amount"
                  type="text"
                  inputMode="decimal"
                  value={form.amount}
                  onChange={(event: any) => setForm({ ...form, amount: event.target.value })}
                  placeholder="0.00"
                  className="ps-10 w-full"
                />
              </div>,
            )}
            {formField(
              "currency_id",
              t("obligations.form.currency"),
              true,
              <FormSelect
                id="obligation-currency_id"
                name="currency_id"
                value={form.currency_id}
                onChange={(val: any) => setForm({ ...form, currency_id: val })}
                options={currencies.map((currency: any) => ({
                  value: currency.id,
                  label: `${currency.code} – ${currency.name}`,
                }))}
                className="w-full"
              />,
            )}
          </div>
        </fieldset>
      </SectionCard>

      <ObligationCollectionWakalaSection
        form={form}
        setForm={setForm}
        errors={errors}
        obligationTypes={obligationTypes}
        eligibleReps={eligibleReps}
        getMujtahid={getMujtahid}
        selectedMujtahid={selectedMujtahid}
        canAddType={canAddType}
        canAddRep={canAddRep}
        onOpenAddType={onOpenAddType}
        onOpenAddRep={onOpenAddRep}
        formField={formField}
      />
    </div>
  );
}
