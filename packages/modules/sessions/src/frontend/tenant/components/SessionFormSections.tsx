import type React from "react";
import { Wallet } from "lucide-react";
import { Field } from "@mms/fe-core/components/FormPrimitives";
import { FormSelect } from "@mms/fe-core/components/FormSelect";
import { AcademicCatalogSelect } from "../../components/AcademicCatalogSelect.js";
import { FORM_INPUT, FORM_TEXTAREA, Input, Textarea, cn } from "@mms/ui";
import { useTranslation } from "@mms/fe-core/i18n";
import type { SessionFormDraft } from "../lib/sessionFormShared";

export interface SessionSelectOption {
  value: string;
  label: string;
}

interface SessionSectionBaseProps {
  sessionDraft: SessionFormDraft;
  errors: Record<string, string>;
  onDraftChange: (patch: Partial<SessionFormDraft>) => void;
}

interface SessionOptionalDetailsSectionProps extends SessionSectionBaseProps {
  /** Show inline quick-create on catalog pickers (Sessions setup permission). */
  canCreateCatalog: boolean;
  /** Program is structural: locked after the session starts without an override. */
  disabled: boolean;
  descriptionDisabled: boolean;
}

/** Optional program & notes fields rendered inside the Program disclosure section. */
export function SessionOptionalDetailsSection({
  canCreateCatalog,
  disabled,
  descriptionDisabled,
  errors,
  sessionDraft,
  onDraftChange,
}: SessionOptionalDetailsSectionProps): React.JSX.Element {
  const { t } = useTranslation();
  const lockedHint = disabled ? t("sessions.lock.fieldLockedHint") : undefined;

  return (
    <div className="space-y-4">
      <Field
        label={t("sessions.form.program")}
        id="session-program"
        hint={lockedHint}
        error={errors.programId}
      >
        <AcademicCatalogSelect
          kind="programs"
          id="session-program"
          name="programId"
          value={sessionDraft.programId || ""}
          onChange={(id: string) => onDraftChange({ programId: id })}
          canCreate={canCreateCatalog}
          disabled={disabled}
          allowNone
        />
      </Field>

      <Field
        label={t("sessions.form.description")}
        id="session-description"
        hint={descriptionDisabled ? t("sessions.lock.fieldLockedHint") : undefined}
        error={errors.description}
      >
        <Textarea
          id="session-description"
          name="description"
          value={sessionDraft.description || ""}
          onChange={(event) => onDraftChange({ description: event.target.value })}
          placeholder={t("sessions.form.descriptionPlaceholder")}
          maxLength={2000}
          disabled={descriptionDisabled}
          className={cn(FORM_TEXTAREA, "min-h-textarea-lg")}
        />
      </Field>
    </div>
  );
}

interface SessionFinancialSectionProps extends SessionSectionBaseProps {
  currencyOptions: string[];
  defaultCurrency: string;
  /** Fee changes after start require an audited override. */
  disabled: boolean;
}

export function SessionFinancialSection({
  currencyOptions,
  defaultCurrency,
  disabled,
  errors,
  sessionDraft,
  onDraftChange,
}: SessionFinancialSectionProps): React.JSX.Element {
  const { t } = useTranslation();
  const feeHint = disabled ? t("sessions.lock.fieldLockedHint") : t("sessions.form.feeHint");

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
      <Field
        label={t("sessions.form.baseFee")}
        id="session-baseFee"
        error={errors.baseFee}
        hint={feeHint}
      >
        <div className="relative flex items-center group/input">
          <Wallet className="absolute start-3.5 w-4 h-4 text-muted-foreground/60 group-focus-within/input:text-primary transition-colors pointer-events-none" />
          <Input
            id="session-baseFee"
            name="baseFee"
            type="text"
            inputMode="decimal"
            placeholder="0.00"
            value={sessionDraft.baseFee || ""}
            onChange={(event) => onDraftChange({ baseFee: event.target.value })}
            disabled={disabled}
            className={cn(FORM_INPUT, "ps-10")}
          />
        </div>
      </Field>

      <Field
        label={t("sessions.form.currency")}
        id="session-currency"
        hint={disabled ? t("sessions.lock.fieldLockedHint") : undefined}
        error={errors.currency}
      >
        <FormSelect
          id="session-currency"
          name="currency"
          value={sessionDraft.currency || defaultCurrency}
          onChange={(val) => onDraftChange({ currency: val })}
          options={currencyOptions}
          disabled={disabled}
        />
      </Field>
    </div>
  );
}
