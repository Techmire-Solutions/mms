import React from "react";
import { Info, Tag } from "lucide-react";
import { FORM_INPUT_ERROR, Input, cn } from "@mms/ui";
import {
  FieldErrorMessage,
  FormCardTypeSelect,
  FormCollectionShell,
  FormListFieldCard,
  FormSelect,
  TYPE_SELECT_WIDTH,
} from "@mms/fe-core/components/FormPrimitives";
import { useTranslation } from "@mms/fe-core/i18n";
import type { SessionClassFee, SessionClassDiscount } from "../../../lib/sessionsData";
import { DecimalInput } from "./DecimalInput";

interface ClassDetailFeesTabProps {
  fees: SessionClassFee[];
  discounts: SessionClassDiscount[];
  currencySymbol: string;
  sessionBaseFee?: number;
  sessionCurrency?: string;
  errors?: Record<string, string>;
  onAddFee: () => void;
  onRemoveFee: (id: string) => void;
  onUpdateFee: (id: string, patch: Partial<SessionClassFee>) => void;
  onAddDiscount: () => void;
  onRemoveDiscount: (id: string) => void;
  onUpdateDiscount: (id: string, patch: Partial<SessionClassDiscount>) => void;
}

export function ClassDetailFeesTab({
  fees,
  discounts,
  currencySymbol,
  sessionBaseFee,
  sessionCurrency,
  errors = {},
  onAddFee,
  onRemoveFee,
  onUpdateFee,
  onAddDiscount,
  onRemoveDiscount,
  onUpdateDiscount,
}: ClassDetailFeesTabProps): React.JSX.Element {
  const { t } = useTranslation();
  const baseFeeAmount =
    sessionBaseFee && sessionBaseFee > 0
      ? `${sessionCurrency || currencySymbol} ${sessionBaseFee}`.trim()
      : null;

  return (
    <div className="space-y-6">
      {baseFeeAmount ? (
        <div className="flex items-center gap-2 rounded-lg border border-border/60 bg-muted/30 px-3 py-2 text-xs text-muted-foreground">
          <Info className="size-4 shrink-0 text-primary" aria-hidden="true" />
          <span>{t("sessions.classes.fees.sessionBaseFeeHint", { amount: baseFeeAmount })}</span>
        </div>
      ) : null}

      <FormCollectionShell
        isEmpty={fees.length === 0}
        emptyMessage={t("sessions.classes.detail.fees.empty")}
        addLabel={t("sessions.classes.detail.fees.add")}
        onAdd={onAddFee}
        listKey="class-fees"
      >
        {fees.map((fee, index) => {
          const amountError = errors[`fee.${fee.id}.amount`];
          return (
            <FormListFieldCard
              key={fee.id}
              id={fee.id}
              index={index}
              removeLabel={`${t("sessions.classes.detail.removeItem")} ${
                fee.feeType || t("sessions.classes.detail.fees.typePlaceholder")
              }`}
              onRemove={() => onRemoveFee(fee.id)}
            >
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <Input
                    id={`fee-type-${fee.id}`}
                    name={`fee-type-${fee.id}`}
                    placeholder={t("sessions.classes.detail.fees.typePlaceholder")}
                    aria-label={t("sessions.classes.detail.fees.typePlaceholder")}
                    value={fee.feeType}
                    onChange={(e) => onUpdateFee(fee.id, { feeType: e.target.value })}
                    className="min-w-0 flex-1 text-xs"
                  />
                  <div className="relative w-36">
                    {currencySymbol ? (
                      <span className="absolute start-2.5 top-2 text-xs text-muted-foreground">
                        {currencySymbol}
                      </span>
                    ) : null}
                    <DecimalInput
                      id={`fee-amount-${fee.id}`}
                      name={`fee-amount-${fee.id}`}
                      placeholder={t("sessions.classes.detail.amount")}
                      aria-label={t("sessions.classes.detail.amount")}
                      aria-invalid={Boolean(amountError)}
                      value={fee.amount}
                      onValueChange={(amount) => onUpdateFee(fee.id, { amount })}
                      className={cn(
                        "text-xs",
                        currencySymbol && "ps-6",
                        amountError && FORM_INPUT_ERROR,
                      )}
                    />
                  </div>
                </div>
                <FieldErrorMessage message={amountError} />
              </div>
            </FormListFieldCard>
          );
        })}
      </FormCollectionShell>

      <FormCollectionShell
        title={t("sessions.classes.detail.discounts.title")}
        icon={Tag}
        isEmpty={discounts.length === 0}
        emptyMessage={t("sessions.classes.detail.discounts.empty")}
        addLabel={t("sessions.discounts.add")}
        onAdd={onAddDiscount}
        listKey="class-discounts"
      >
        {discounts.map((discount, index) => {
          const pctError = errors[`discount.${discount.id}.percentage`];
          return (
            <FormListFieldCard
              key={discount.id}
              id={discount.id}
              index={index}
              typeSelect={
                <FormCardTypeSelect label={t("common.status")}>
                  <FormSelect
                    id={`disc-status-${discount.id}`}
                    name="status"
                    aria-label={t("common.status")}
                    value={discount.status || "active"}
                    onChange={(val) =>
                      onUpdateDiscount(discount.id, {
                        status: val as "active" | "expired" | "inactive",
                      })
                    }
                    options={[
                      { value: "active", label: t("sessions.discounts.active") },
                      { value: "expired", label: t("sessions.classes.detail.discounts.expired") },
                      { value: "inactive", label: t("sessions.discounts.inactive") },
                    ]}
                    className={TYPE_SELECT_WIDTH}
                  />
                </FormCardTypeSelect>
              }
              removeLabel={`${t("sessions.classes.detail.removeItem")} ${
                discount.discountType || t("sessions.classes.detail.discounts.namePlaceholder")
              }`}
              onRemove={() => onRemoveDiscount(discount.id)}
            >
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <Input
                    id={`discount-name-${discount.id}`}
                    name={`discount-name-${discount.id}`}
                    placeholder={t("sessions.classes.detail.discounts.namePlaceholder")}
                    aria-label={t("sessions.classes.detail.discounts.namePlaceholder")}
                    value={discount.discountType}
                    onChange={(e) =>
                      onUpdateDiscount(discount.id, { discountType: e.target.value })
                    }
                    className="min-w-0 flex-1 text-xs"
                  />
                  <div className="relative w-24">
                    <DecimalInput
                      id={`discount-pct-${discount.id}`}
                      name={`discount-pct-${discount.id}`}
                      placeholder="0"
                      aria-label={t("sessions.discounts.type.percentage")}
                      aria-invalid={Boolean(pctError)}
                      value={discount.percentage}
                      max={100}
                      onValueChange={(percentage) => onUpdateDiscount(discount.id, { percentage })}
                      className={cn("text-xs pe-6", pctError && FORM_INPUT_ERROR)}
                    />
                    <span className="absolute end-2.5 top-2 text-xs text-muted-foreground">%</span>
                  </div>
                </div>
                <FieldErrorMessage message={pctError} />
              </div>
            </FormListFieldCard>
          );
        })}
      </FormCollectionShell>
    </div>
  );
}
