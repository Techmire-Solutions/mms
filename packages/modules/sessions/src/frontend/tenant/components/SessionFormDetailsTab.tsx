import type React from "react";
import { Calendar } from "lucide-react";
import { DatePicker } from "@mms/fe-core/components/DatePicker";
import { Field } from "@mms/fe-core/components/FormPrimitives";
import { FormSelect } from "@mms/fe-core/components/FormSelect";
import { AcademicCatalogSelect } from "../../components/AcademicCatalogSelect.js";
import { FORM_INPUT } from "@mms/ui";
import { Input } from "@mms/ui";
import { cn } from "@mms/ui";
import { useTranslation } from "@mms/fe-core/i18n";
import type { SessionFormDraft } from "../lib/sessionFormShared";
import type { SessionSelectOption } from "./SessionFormSections";

export interface SessionFormDetailsTabProps {
  sessionDraft: SessionFormDraft;
  /** Tenant's singular Session label (e.g. "Academic Year"). */
  sessionTerm: string;
  errors: Record<string, string>;
  statusOptions: SessionSelectOption[];
  /** Pre-selected "Academic Year" category for new sessions. */
  defaultCategoryId: string;
  /** Show inline quick-create on catalog pickers (Sessions setup permission). */
  canCreateCatalog: boolean;
  /** Started session without `sessions.override_lock`: structural fields are disabled. */
  lockStructure: boolean;
  /** Terminal session without override rights: even free-text edits are refused. */
  readOnly: boolean;
  /** Stored end date; a started session may extend but not shrink it. */
  originalEndDate?: string;
  /** True while the end date is still derived from the workspace default duration. */
  endDateAuto: boolean;
  defaultDurationMonths: number;
  onDraftChange: (patch: Partial<SessionFormDraft>) => void;
}

/**
 * Landing tab of the Session form: the five controls needed to create a runnable
 * session (name, classification, lifecycle and dates). Everything optional lives on
 * the second tab.
 */
export function SessionFormDetailsTab({
  sessionDraft,
  sessionTerm,
  errors,
  statusOptions,
  defaultCategoryId,
  canCreateCatalog,
  lockStructure,
  readOnly,
  originalEndDate,
  endDateAuto,
  defaultDurationMonths,
  onDraftChange,
}: SessionFormDetailsTabProps): React.JSX.Element {
  const { t } = useTranslation();
  const status = sessionDraft.status ?? "draft";
  const statusHint =
    status === "archived"
      ? t("sessions.form.statusHint")
      : status === "draft"
        ? t("sessions.form.statusHelp")
        : undefined;
  const endDateMin = lockStructure
    ? originalEndDate || sessionDraft.startDate || undefined
    : sessionDraft.startDate || undefined;

  return (
    <div className="space-y-4 text-start">
      <Field
        label={t("sessions.form.name", { term: sessionTerm })}
        id="session-name"
        required
        error={errors.name}
      >
        <div className="relative flex items-center group/input">
          <Calendar className="absolute start-3.5 w-4 h-4 text-muted-foreground/60 group-focus-within/input:text-primary transition-colors pointer-events-none" />
          <Input
            id="session-name"
            name="name"
            value={sessionDraft.name || ""}
            onChange={(event) => onDraftChange({ name: event.target.value })}
            placeholder={t("sessions.form.namePlaceholder")}
            maxLength={255}
            disabled={readOnly && lockStructure}
            className={cn(FORM_INPUT, "ps-10")}
          />
        </div>
      </Field>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <Field label={t("sessions.form.category")} id="session-category" error={errors.categoryId}>
          <AcademicCatalogSelect
            kind="categories"
            id="session-category"
            name="categoryId"
            value={sessionDraft.categoryId || defaultCategoryId}
            onChange={(id: any) => onDraftChange({ categoryId: id })}
            canCreate={canCreateCatalog}
            disabled={lockStructure}
          />
        </Field>

        <Field
          label={t("sessions.form.status")}
          id="session-status"
          hint={statusHint}
          error={errors.status}
        >
          <FormSelect
            id="session-status"
            name="status"
            value={status}
            onChange={(val) => onDraftChange({ status: val as SessionFormDraft["status"] })}
            options={statusOptions}
          />
        </Field>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <Field
          label={t("sessions.form.startDate")}
          required
          error={errors.startDate}
          id="session-start-date"
        >
          <DatePicker
            id="session-start-date"
            name="startDate"
            value={sessionDraft.startDate || undefined}
            onChange={(dateStr) => onDraftChange({ startDate: dateStr })}
            // While the end date follows the start, a max would block moving the start past
            // the current suggested end. Manual end dates keep the original guard.
            max={endDateAuto ? undefined : sessionDraft.endDate || undefined}
            disabled={lockStructure}
            required
            allowManualInput
          />
        </Field>

        <Field
          label={t("sessions.form.endDate")}
          required
          error={errors.endDate}
          id="session-end-date"
          hint={
            endDateAuto && sessionDraft.endDate
              ? t("sessions.form.endDateSuggested", { duration: defaultDurationMonths })
              : undefined
          }
        >
          <DatePicker
            id="session-end-date"
            name="endDate"
            value={sessionDraft.endDate || undefined}
            onChange={(dateStr) => onDraftChange({ endDate: dateStr })}
            min={endDateMin}
            disabled={readOnly && lockStructure}
            required
            allowManualInput
          />
        </Field>
      </div>
    </div>
  );
}
