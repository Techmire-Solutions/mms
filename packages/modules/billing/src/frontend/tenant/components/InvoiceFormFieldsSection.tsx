import React from "react";
import { ReceiptText, User, Hash } from "lucide-react";
import { FORM_INPUT, FORM_INPUT_ERROR } from "@mms/ui";
import { FormSelect } from "@mms/fe-core/components/FormSelect";
import { Field } from "@mms/fe-core/components/FormPrimitives";
import { Input } from "@mms/ui";
import { SectionCard } from "@mms/ui";
import { cn } from "@mms/ui";
import type { TranslationFunction } from "@mms/fe-core/i18n";
import type { FeeStructure } from "@mms/contracts";
import type { InvoiceDraft } from "../lib/invoiceFormDraft";
import { RegistryPersonSelect } from "../host/RegistryPersonSelect";
import { InvoiceFormMetadataFields } from "./InvoiceFormMetadataFields";

export interface InvoiceFormFieldsSectionProps {
  t: TranslationFunction;
  draft: InvoiceDraft;
  onFieldChange: (key: keyof InvoiceDraft, value: string) => void;
  feeStructures?: FeeStructure[];
  feeStructuresLoading?: boolean;
  feeStructuresError?: boolean;
  onApplyFeeStructure?: (structureId: string) => void;
  errors?: Record<string, string>;
}

export const InvoiceFormFieldsSection = function InvoiceFormFieldsSection({
  t,
  draft,
  onFieldChange,
  feeStructures = [],
  feeStructuresLoading = false,
  feeStructuresError = false,
  onApplyFeeStructure,
  errors = {},
}: InvoiceFormFieldsSectionProps): React.JSX.Element {
  return (
    <div className="space-y-4">
      <SectionCard
        accentColor="primary"
        icon={ReceiptText}
        title={t("finance.form.information")}
        className="shadow-sm"
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {feeStructuresLoading ? (
            <div className="sm:col-span-2">
              <p role="status" aria-live="polite" className="text-sm text-muted-foreground">
                {t("common.loading")}
              </p>
            </div>
          ) : feeStructuresError ? (
            <div className="sm:col-span-2">
              <p role="alert" className="text-sm text-destructive">
                {t("finance.loadFailed")}
              </p>
            </div>
          ) : feeStructures.length > 0 ? (
            <div className="sm:col-span-2">
              <Field id="invoice-fee-structure" label={t("finance.form.feeStructure")}>
                <FormSelect
                  id="invoice-fee-structure"
                  name="feeStructureId"
                  value={draft.feeStructureId}
                  onChange={(value) => onApplyFeeStructure?.(value)}
                  options={[
                    { value: "", label: t("common.none") },
                    ...feeStructures.map((structure) => ({
                      value: structure.id,
                      label: structure.name,
                    })),
                  ]}
                />
              </Field>
            </div>
          ) : null}

          <div className="space-y-1.5">
            <RegistryPersonSelect
              kind="student"
              id="invoice-student-id-select"
              name="studentId"
              label={t("finance.form.student")}
              searchLabel={t("finance.form.student")}
              searchPlaceholder={t("registryPerson.searchPlaceholder")}
              value={draft.studentId}
              onPick={(id: any, name: any) => {
                onFieldChange("studentId", id);
                if (name) onFieldChange("studentName", name);
              }}
              onChange={(id: any, name: any) => {
                onFieldChange("studentId", id);
                if (name) onFieldChange("studentName", name);
              }}
            />
          </div>

          <Field
            id="invoice-student-name"
            label={t("finance.form.studentName")}
            required
            error={errors.studentName}
          >
            <div className="relative flex items-center group/input">
              <User className="absolute start-3.5 w-4 h-4 text-muted-foreground/60 group-focus-within/input:text-primary transition-colors pointer-events-none" />
              <Input
                id="invoice-student-name"
                name="studentName"
                className={cn(`${FORM_INPUT} ps-10`, errors.studentName && FORM_INPUT_ERROR)}
                value={draft.studentName}
                onChange={(event) => onFieldChange("studentName", event.target.value)}
                required
              />
            </div>
          </Field>

          <Field
            id="invoice-student-id"
            label={t("finance.form.studentId")}
            required
            error={errors.studentId}
          >
            <div className="relative flex items-center group/input">
              <Hash className="absolute start-3.5 w-4 h-4 text-muted-foreground/60 group-focus-within/input:text-primary transition-colors pointer-events-none" />
              <Input
                id="invoice-student-id"
                name="studentId"
                className={cn(`${FORM_INPUT} ps-10`, errors.studentId && FORM_INPUT_ERROR)}
                value={draft.studentId}
                onChange={(event) => onFieldChange("studentId", event.target.value)}
                required
              />
            </div>
          </Field>

          <InvoiceFormMetadataFields
            draft={draft}
            onFieldChange={onFieldChange}
            errors={errors}
            t={t}
          />
        </div>
      </SectionCard>
    </div>
  );
};
