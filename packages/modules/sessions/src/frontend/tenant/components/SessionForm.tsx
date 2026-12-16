import React, { useState } from "react";
import { Award, Calendar, CalendarDays, Info, Wallet } from "lucide-react";
import { FormModal } from "@mms/fe-core/components/FormModal";
import { scrollAndFocusFirstError } from "@mms/fe-core/forms/formAutoScroll";
import { Alert } from "@mms/ui";
import { DisclosureSection } from "@mms/ui/app/DisclosureSection";
import { type Session } from "../lib/sessionsData";
import {
  formatSessionCompletionSummary,
  formatSessionFeeSummary,
  formatSessionProgramSummary,
  formatSessionWorkingDaysSummary,
  sessionFieldElementId,
  sessionFieldSectionId,
  type SessionDisclosureKey,
} from "../lib/sessionFormShared";
import { SessionCompletionCriteriaSection } from "./SessionCompletionCriteriaSection";
import { SessionFormBasics } from "./SessionFormBasics";
import { SessionFormFooter } from "./SessionFormFooter";
import { SessionFinancialSection, SessionOptionalDetailsSection } from "./SessionFormSections";
import { SessionScheduleSection } from "./SessionScheduleSection";
import { useSessionFormController } from "../hooks/useSessionFormController";

export interface SessionFormProps {
  open?: boolean;
  session?: Session | null;
  initialDraft?: Partial<Session> | null;
  onClose: () => void;
  onSave: (session: Session) => void | Promise<void>;
}

const DEFAULT_OPEN_SECTIONS: Record<SessionDisclosureKey, boolean> = {
  fee: false,
  days: false,
  completion: false,
  program: false,
};

export const SessionForm = function SessionForm({
  open = true,
  session,
  initialDraft,
  onClose,
  onSave,
}: SessionFormProps): React.JSX.Element {
  const {
    t,
    dir,
    language,
    sessionTerm,
    defaultCurrency,
    saving,
    errors,
    sessionDraft,
    updateDraft,
    isDirty,
    serverError,
    handleSave,
    statusOptions,
    readOnly,
    lockStructure,
    canOverrideLock,
    lockLabels,
    defaultCategoryId,
    selectedProgramName,
    canCreateCatalog,
    currencyOptions,
    endDateAuto,
    defaultDurationMonths,
  } = useSessionFormController({ session, initialDraft, onClose, onSave });

  const [openSections, setOpenSections] =
    useState<Record<SessionDisclosureKey, boolean>>(DEFAULT_OPEN_SECTIONS);
  const [prevKey, setPrevKey] = useState(`${open}|${session?.id ?? "new"}`);
  const nextKey = `${open}|${session?.id ?? "new"}`;
  if (prevKey !== nextKey) {
    setPrevKey(nextKey);
    if (open) setOpenSections(DEFAULT_OPEN_SECTIONS);
  }

  const errorEntries = Object.entries(errors);
  const sectionHasError = (section: SessionDisclosureKey): boolean =>
    errorEntries.some(([field]) => sessionFieldSectionId(field) === section);

  const handleSelectError = (field: string): void => {
    const target = sessionFieldSectionId(field);
    if (target !== "basics") {
      setOpenSections((prev) => ({ ...prev, [target]: true }));
    }
    scrollAndFocusFirstError([sessionFieldElementId(field)]);
  };

  const errorMessages = [
    ...errorEntries.map(([field, message]) => ({
      message,
      onSelect: () => handleSelectError(field),
    })),
    ...(serverError ? [{ message: serverError }] : []),
  ];

  const lockNotice =
    lockLabels.length > 0 ? (
      <Alert
        density="compact"
        title={t("sessions.lock.title")}
        description={
          readOnly ? (
            <span>
              {t("sessions.lock.readOnlyHint")}
              {canOverrideLock ? ` ${t("sessions.lock.overrideDescription")}` : ""}
            </span>
          ) : (
            <div className="space-y-1">
              <p>
                {canOverrideLock ? t("sessions.lock.overrideDescription") : t("sessions.lock.hint")}
              </p>
              <ul className="list-disc ps-5 text-xs">
                {lockLabels.map((label) => (
                  <li key={label}>{label}</li>
                ))}
              </ul>
            </div>
          )
        }
      />
    ) : undefined;

  const saveDisabled = saving || (Boolean(session?.id) && !isDirty);
  const setSectionOpen = (key: SessionDisclosureKey, next: boolean) =>
    setOpenSections((prev) => ({ ...prev, [key]: next }));

  return (
    <FormModal
      open={open}
      onClose={onClose}
      priority
      title={
        session
          ? t("sessions.form.editTitle", { term: sessionTerm })
          : t("sessions.form.addTitle", { term: sessionTerm })
      }
      icon={Calendar}
      size="lg"
      dir={dir}
      headerExtra={lockNotice}
      cancelLabel={t("common.cancel")}
      saveLabel={
        session ? t("sessions.action.update") : t("sessions.action.create", { term: sessionTerm })
      }
      onSave={handleSave}
      isDirty={isDirty}
      saving={saving}
      error={errorMessages}
      saveDisabled={saveDisabled}
      footerStart={
        <SessionFormFooter
          sessionName={sessionDraft.name}
          sessionStatus={sessionDraft.status}
          startDate={sessionDraft.startDate}
          endDate={sessionDraft.endDate}
        />
      }
      formId="session-form"
    >
      <form
        id="session-form"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          if (saveDisabled) return;
          void handleSave();
        }}
        className="space-y-4 text-start"
      >
        <SessionFormBasics
          sessionDraft={sessionDraft}
          sessionTerm={sessionTerm}
          errors={errors}
          statusOptions={statusOptions}
          defaultCategoryId={defaultCategoryId}
          canCreateCatalog={canCreateCatalog}
          lockStructure={lockStructure}
          readOnly={readOnly}
          originalEndDate={session?.endDate || undefined}
          endDateAuto={endDateAuto}
          defaultDurationMonths={defaultDurationMonths}
          onDraftChange={updateDraft}
        />

        <div className="space-y-3">
          <DisclosureSection
            id="session-section-fee"
            icon={Wallet}
            title={t("sessions.form.sectionFinancial")}
            summary={formatSessionFeeSummary(
              sessionDraft.baseFee,
              sessionDraft.currency || defaultCurrency,
              t,
            )}
            open={openSections.fee}
            onOpenChange={(next) => setSectionOpen("fee", next)}
            hasError={sectionHasError("fee")}
            errorLabel={t("sessions.form.sectionHasErrors")}
          >
            <SessionFinancialSection
              sessionDraft={sessionDraft}
              errors={errors}
              currencyOptions={currencyOptions}
              defaultCurrency={defaultCurrency}
              disabled={lockStructure}
              onDraftChange={updateDraft}
            />
          </DisclosureSection>

          <DisclosureSection
            id="session-section-days"
            icon={CalendarDays}
            title={t("sessions.form.sectionSchedule")}
            summary={formatSessionWorkingDaysSummary(sessionDraft.workingDays, language, t)}
            open={openSections.days}
            onOpenChange={(next) => setSectionOpen("days", next)}
            hasError={sectionHasError("days")}
            errorLabel={t("sessions.form.sectionHasErrors")}
          >
            <SessionScheduleSection
              sessionDraft={sessionDraft}
              disabled={lockStructure}
              onDraftChange={updateDraft}
            />
          </DisclosureSection>

          <DisclosureSection
            id="session-section-completion"
            icon={Award}
            title={t("sessions.completion.criteriaTitle")}
            summary={formatSessionCompletionSummary(
              sessionDraft.minAttendancePct,
              sessionDraft.requiresExamPass,
              t,
            )}
            open={openSections.completion}
            onOpenChange={(next) => setSectionOpen("completion", next)}
            hasError={sectionHasError("completion")}
            errorLabel={t("sessions.form.sectionHasErrors")}
          >
            <SessionCompletionCriteriaSection
              sessionDraft={sessionDraft}
              errors={errors}
              disabled={lockStructure}
              onDraftChange={updateDraft}
            />
          </DisclosureSection>

          <DisclosureSection
            id="session-section-program"
            icon={Info}
            title={t("sessions.form.sectionOptional")}
            summary={formatSessionProgramSummary(selectedProgramName, sessionDraft.description, t)}
            open={openSections.program}
            onOpenChange={(next) => setSectionOpen("program", next)}
            hasError={sectionHasError("program")}
            errorLabel={t("sessions.form.sectionHasErrors")}
          >
            <SessionOptionalDetailsSection
              sessionDraft={sessionDraft}
              errors={errors}
              canCreateCatalog={canCreateCatalog}
              disabled={lockStructure}
              descriptionDisabled={readOnly && lockStructure}
              onDraftChange={updateDraft}
            />
          </DisclosureSection>
        </div>
      </form>
    </FormModal>
  );
};
