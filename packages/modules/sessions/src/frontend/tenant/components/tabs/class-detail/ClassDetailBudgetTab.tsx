import React from "react";
import { Coffee } from "lucide-react";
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
import type { SessionClassBudget, SessionClassRefreshment } from "../../../lib/sessionsData";
import { ClassDetailRefreshmentItem } from "./ClassDetailRefreshmentItem";
import { DecimalInput } from "./DecimalInput";

interface ClassDetailBudgetTabProps {
  budgets: SessionClassBudget[];
  refreshments: SessionClassRefreshment[];
  currencySymbol: string;
  errors?: Record<string, string>;
  onAddBudget: () => void;
  onRemoveBudget: (id: string) => void;
  onUpdateBudget: (id: string, patch: Partial<SessionClassBudget>) => void;
  onAddRefreshment: () => void;
  onRemoveRefreshment: (id: string) => void;
  onUpdateRefreshment: (id: string, patch: Partial<SessionClassRefreshment>) => void;
}

export function ClassDetailBudgetTab({
  budgets,
  refreshments,
  errors = {},
  onAddBudget,
  onRemoveBudget,
  onUpdateBudget,
  onAddRefreshment,
  onRemoveRefreshment,
  onUpdateRefreshment,
}: ClassDetailBudgetTabProps): React.JSX.Element {
  const { t } = useTranslation();

  return (
    <div className="space-y-6">
      <FormCollectionShell
        isEmpty={budgets.length === 0}
        emptyMessage={t("sessions.classes.detail.budget.empty")}
        addLabel={t("sessions.classes.detail.budget.add")}
        onAdd={onAddBudget}
        listKey="class-budgets"
      >
        {budgets.map((b, index) => {
          const amountError = errors[`budget.${b.id}.amount`];
          return (
            <FormListFieldCard
              key={b.id}
              id={b.id}
              index={index}
              typeSelect={
                <FormCardTypeSelect label={t("sessions.classes.detail.budget.title")}>
                  <FormSelect
                    id={`budget-type-${b.id}`}
                    name="budgetType"
                    aria-label={t("sessions.classes.detail.budget.title")}
                    value={b.budgetType}
                    onChange={(val) =>
                      onUpdateBudget(b.id, { budgetType: val as "income" | "expense" })
                    }
                    options={[
                      { value: "income", label: t("sessions.classes.detail.budget.income") },
                      { value: "expense", label: t("sessions.classes.detail.budget.expense") },
                    ]}
                    className={TYPE_SELECT_WIDTH}
                  />
                </FormCardTypeSelect>
              }
              removeLabel={`${t("sessions.classes.detail.removeItem")} ${t(
                b.budgetType === "income"
                  ? "sessions.classes.detail.budget.income"
                  : "sessions.classes.detail.budget.expense",
              )}`}
              onRemove={() => onRemoveBudget(b.id)}
            >
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <Input
                    id={`budget-detail-${b.id}`}
                    name={`budget-detail-${b.id}`}
                    placeholder={t("sessions.classes.detail.budget.detailPlaceholder")}
                    aria-label={t("sessions.classes.detail.budget.detailPlaceholder")}
                    value={b.detail}
                    onChange={(e) => onUpdateBudget(b.id, { detail: e.target.value })}
                    className="min-w-0 flex-1 text-xs"
                  />
                  <DecimalInput
                    id={`budget-amount-${b.id}`}
                    name={`budget-amount-${b.id}`}
                    placeholder="0.00"
                    aria-label={t("sessions.classes.detail.amount")}
                    aria-invalid={Boolean(amountError)}
                    value={b.amount}
                    onValueChange={(amount) => onUpdateBudget(b.id, { amount })}
                    className={cn("w-32 text-xs", amountError && FORM_INPUT_ERROR)}
                  />
                </div>
                <FieldErrorMessage message={amountError} />
              </div>
            </FormListFieldCard>
          );
        })}
      </FormCollectionShell>

      <FormCollectionShell
        title={t("sessions.classes.detail.refreshments.title")}
        icon={Coffee}
        isEmpty={refreshments.length === 0}
        emptyMessage={t("sessions.classes.detail.refreshments.empty")}
        addLabel={t("sessions.classes.detail.refreshments.add")}
        onAdd={onAddRefreshment}
        listKey="class-refreshments"
      >
        {refreshments.map((r, index) => (
          <FormListFieldCard
            key={r.id}
            id={r.id}
            index={index}
            removeLabel={`${t("sessions.classes.detail.removeItem")} ${
              r.item || t("sessions.classes.detail.refreshments.title")
            }`}
            onRemove={() => onRemoveRefreshment(r.id)}
          >
            <ClassDetailRefreshmentItem
              refreshment={r}
              error={errors[`refreshment.${r.id}.amount`]}
              onUpdate={onUpdateRefreshment}
              onRemove={onRemoveRefreshment}
              hideRemove
            />
          </FormListFieldCard>
        ))}
      </FormCollectionShell>
    </div>
  );
}
