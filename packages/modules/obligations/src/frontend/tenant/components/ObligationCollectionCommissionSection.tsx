import React from "react";
import { Percent } from "lucide-react";
import { formatMoney, type AppTranslationKey } from "@mms/contracts";
import { SectionCard } from "@mms/ui";
import { CompactSegmentedControl } from "@mms/ui/app/CompactSegmentedControl";
import { Field } from "@mms/fe-core/components/FormPrimitives";
import { useTranslation } from "@mms/fe-core/i18n";
import type { ObligationCollectionFormState } from "./ObligationCollectionFormFields";
import { previewObligationCommission } from "../lib/obligationCollectionFormHelpers";

export interface ObligationCollectionCommissionSectionProps {
  form: ObligationCollectionFormState;
  setForm: React.Dispatch<React.SetStateAction<ObligationCollectionFormState>>;
  /** The reference contact's configured commission %. */
  percentage: number;
  referenceName: string;
  error?: AppTranslationKey;
}

type CommissionChoice = NonNullable<ObligationCollectionFormState["commission_applied"]>;

/**
 * "Apply commission?" prompt, shown only when the receipt's reference contact has a commission
 * rate in Obligations → Setup → Commission. Yes credits the commission to the contact and leaves
 * the remainder for the wakala split; No distributes 100% per the wakala.
 */
export function ObligationCollectionCommissionSection({
  form,
  setForm,
  percentage,
  referenceName,
  error,
}: ObligationCollectionCommissionSectionProps): React.JSX.Element {
  const { t } = useTranslation();
  const choice: CommissionChoice = form.commission_applied ?? "";
  const preview = choice === "yes" ? previewObligationCommission(form.amount, percentage) : null;

  return (
    <SectionCard
      accentColor="primary"
      icon={Percent}
      title={t("obligations.form.section.commission")}
      className="p-0 text-start"
    >
      <Field
        id="obligation-commission_applied"
        label={t("obligations.form.applyCommission", { name: referenceName, percentage })}
        required
        error={error ? t(error) : undefined}
      >
        <CompactSegmentedControl<CommissionChoice>
          ariaLabel={t("obligations.form.applyCommission", { name: referenceName, percentage })}
          value={choice}
          onChange={(next) => setForm((prev) => ({ ...prev, commission_applied: next }))}
          options={[
            { value: "yes", label: t("common.yes") },
            { value: "no", label: t("common.no") },
          ]}
          tone="primary"
          fill
        />
      </Field>
      <p className="m-0 mt-2 text-xs text-muted-foreground" aria-live="polite">
        {choice === "no"
          ? t("obligations.form.commissionNotApplied")
          : preview
            ? t("obligations.form.commissionPreview", {
                commission: formatMoney(preview.commission),
                name: referenceName,
                remainder: formatMoney(preview.remainder),
              })
            : t("obligations.form.commissionHint")}
      </p>
    </SectionCard>
  );
}
