import React from "react";
import { Award, Users } from "lucide-react";
import { FORM_INPUT_ERROR, Input, cn } from "@mms/ui";
import { DatePicker } from "@mms/fe-core/components/DatePicker";
import { FormSelect } from "@mms/fe-core/components/FormSelect";
import { CheckboxField } from "@mms/ui";
import { Field } from "@mms/ui/app/FormField";
import { SectionCard } from "@mms/ui";
import { useTranslation } from "@mms/fe-core/i18n";
import type { SessionClassScholarship } from "../../../lib/sessionsData";
import { DecimalInput } from "./DecimalInput";

interface ClassDetailScholarshipTabProps {
  scholarship: SessionClassScholarship;
  errors?: Record<string, string>;
  onUpdateScholarship: (patch: Partial<SessionClassScholarship>) => void;
  onUpdateEligibility: (
    patch: Partial<NonNullable<SessionClassScholarship["eligibility"]>>,
  ) => void;
}

export function ClassDetailScholarshipTab({
  scholarship,
  errors = {},
  onUpdateScholarship,
  onUpdateEligibility,
}: ClassDetailScholarshipTabProps): React.JSX.Element {
  const { t } = useTranslation();
  const eligibility = scholarship.eligibility;
  const pctError = errors.scholarshipPercentage;

  return (
    <div className="space-y-3">
      <SectionCard
        title={t("sessions.classes.detail.scholarship.rateTitle")}
        icon={Award}
        accentColor="secondary"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Field
            id="sch-pct"
            label={t("sessions.classes.detail.scholarship.percentage")}
            error={pctError}
          >
            <div className="relative">
              <DecimalInput
                id="sch-pct"
                name="percentage"
                placeholder="0"
                aria-invalid={Boolean(pctError)}
                value={scholarship.percentage}
                max={100}
                onValueChange={(percentage) => onUpdateScholarship({ percentage })}
                className={cn("pe-6", pctError && FORM_INPUT_ERROR)}
              />
              <span className="absolute end-3 top-2.5 text-xs text-muted-foreground">%</span>
            </div>
          </Field>

          <Field id="sch-expiry" label={t("sessions.classes.detail.scholarship.expiry")}>
            <DatePicker
              id="sch-expiry"
              name="expiryDate"
              value={scholarship.expiryDate || ""}
              onChange={(value) => onUpdateScholarship({ expiryDate: value })}
            />
          </Field>
        </div>
      </SectionCard>

      <SectionCard
        title={t("sessions.classes.detail.scholarship.criteriaTitle")}
        icon={Users}
        accentColor="primary"
      >
        <div className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="rounded-lg border border-border/60 p-3 hover:bg-muted/30">
              <CheckboxField
                id="scholarship-orphan"
                name="orphan"
                checked={Boolean(eligibility?.orphan)}
                onCheckedChange={(checked) => onUpdateEligibility({ orphan: checked })}
                label={t("sessions.classes.detail.scholarship.orphan")}
                description={t("sessions.classes.detail.scholarship.orphanHint")}
              />
            </div>

            <Field id="residence-type" label={t("sessions.classes.detail.scholarship.residence")}>
              <FormSelect
                id="residence-type"
                name="residence"
                value={eligibility?.residence || "rental"}
                onChange={(val) => onUpdateEligibility({ residence: val })}
                options={[
                  {
                    value: "rental",
                    label: t("sessions.classes.detail.scholarship.residence.rental"),
                  },
                  {
                    value: "owned",
                    label: t("sessions.classes.detail.scholarship.residence.owned"),
                  },
                  {
                    value: "relative",
                    label: t("sessions.classes.detail.scholarship.residence.relative"),
                  },
                  {
                    value: "other",
                    label: t("sessions.classes.detail.scholarship.residence.other"),
                  },
                ]}
                className="w-full text-xs"
              />
            </Field>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Field
              id="family-members"
              label={t("sessions.classes.detail.scholarship.familyMembers")}
            >
              <Input
                id="family-members"
                name="familyMembers"
                type="text"
                inputMode="numeric"
                placeholder="0"
                value={
                  eligibility?.familyMembers === 0 ? "" : String(eligibility?.familyMembers ?? "")
                }
                onChange={(e) => {
                  const val = e.target.value;
                  if (val === "" || /^\d+$/.test(val)) {
                    onUpdateEligibility({ familyMembers: parseInt(val, 10) || 0 });
                  }
                }}
                className="text-xs"
              />
            </Field>

            <Field
              id="earning-members"
              label={t("sessions.classes.detail.scholarship.earningMembers")}
            >
              <Input
                id="earning-members"
                name="earningMembers"
                type="text"
                inputMode="numeric"
                placeholder="0"
                value={
                  eligibility?.onJobMembers === 0 ? "" : String(eligibility?.onJobMembers ?? "")
                }
                onChange={(e) => {
                  const val = e.target.value;
                  if (val === "" || /^\d+$/.test(val)) {
                    onUpdateEligibility({ onJobMembers: parseInt(val, 10) || 0 });
                  }
                }}
                className="text-xs"
              />
            </Field>

            <Field id="studying-siblings" label={t("sessions.classes.detail.scholarship.siblings")}>
              <Input
                id="studying-siblings"
                name="studyingSiblings"
                type="text"
                inputMode="numeric"
                placeholder="0"
                value={
                  eligibility?.schoolGoingSiblings === 0
                    ? ""
                    : String(eligibility?.schoolGoingSiblings ?? "")
                }
                onChange={(e) => {
                  const val = e.target.value;
                  if (val === "" || /^\d+$/.test(val)) {
                    onUpdateEligibility({ schoolGoingSiblings: parseInt(val, 10) || 0 });
                  }
                }}
                className="text-xs"
              />
            </Field>
          </div>
        </div>
      </SectionCard>
    </div>
  );
}
