import React, { useMemo, useState } from "react";
import { Calendar, SlidersHorizontal } from "lucide-react";
import { FormModal } from "@mms/fe-core/components/FormModal";
import { scrollAndFocusFirstError } from "@mms/fe-core/forms/formAutoScroll";
import { Alert } from "@mms/ui";
import type { SubTab } from "@mms/ui/app/SubTabBar";
import { type Session } from "../lib/sessionsData";
import {
  sessionFieldElementId,
  sessionFieldTabId,
  type SessionFormTab,
} from "../lib/sessionFormShared";
import { SessionFormDetailsTab } from "./SessionFormDetailsTab";
import { SessionFormFooter } from "./SessionFormFooter";
import { SessionFormMoreTab } from "./SessionFormMoreTab";
import { useSessionFormController } from "../hooks/useSessionFormController";

export interface SessionFormProps {
  open?: boolean;
  session?: Session | null;
  initialDraft?: Partial<Session> | null;
  onClose: () => void;
  onSave: (session: Session) => void | Promise<void>;
}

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
    canCreateCatalog,
    currencyOptions,
    endDateAuto,
    defaultDurationMonths,
  } = useSessionFormController({ session, initialDraft, onClose, onSave });

  const [activeTab, setActiveTab] = useState<SessionFormTab>("details");

  const errorEntries = Object.entries(errors);
  const detailsErrorCount = errorEntries.filter(
    ([field]) => sessionFieldTabId(field) === "details",
  ).length;
  const moreErrorCount = errorEntries.filter(
    ([field]) => sessionFieldTabId(field) === "more",
  ).length;
  const handleSelectError = (field: string): void => {
    const targetTab = sessionFieldTabId(field);
    if (targetTab !== activeTab) setActiveTab(targetTab);
    scrollAndFocusFirstError([sessionFieldElementId(field)]);
  };
  const errorMessages = [
    ...errorEntries.map(([field, message]) => ({
      message,
      onSelect: () => handleSelectError(field),
    })),
    ...(serverError ? [{ message: serverError }] : []),
  ];

  const tabs = useMemo<readonly SubTab<SessionFormTab>[]>(
    () => [
      {
        key: "details",
        label: t("common.details"),
        icon: Calendar,
        ...(detailsErrorCount > 0
          ? { badge: detailsErrorCount, tone: "destructive" as const }
          : {}),
      },
      {
        key: "more",
        label: t("sessions.form.moreOptions"),
        icon: SlidersHorizontal,
        ...(moreErrorCount > 0 ? { badge: moreErrorCount, tone: "destructive" as const } : {}),
      },
    ],
    [detailsErrorCount, moreErrorCount, t],
  );

  const lockNotice =
    lockLabels.length > 0 ? (
      <Alert
        density="compact"
        title={t("sessions.lock.title")}
        description={
          readOnly
            ? `${t("sessions.lock.readOnlyHint")}${
                canOverrideLock ? ` ${t("sessions.lock.overrideDescription")}` : ""
              }`
            : `${t("sessions.lock.blocked", { fields: lockLabels.join(", ") })}${
                canOverrideLock
                  ? ` ${t("sessions.lock.overrideDescription")}`
                  : ` ${t("sessions.lock.hint")}`
              }`
        }
      />
    ) : undefined;

  const saveDisabled = saving || (Boolean(session?.id) && !isDirty);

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
      subtitle={t("sessions.form.completeRequired")}
      icon={Calendar}
      size="lg"
      tabs={tabs}
      activeTab={activeTab}
      onTabChange={setActiveTab}
      saveOnTabChange={false}
      showTabProgress={false}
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
      >
        {activeTab === "details" ? (
          <SessionFormDetailsTab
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
        ) : (
          <SessionFormMoreTab
            sessionDraft={sessionDraft}
            errors={errors}
            canCreateCatalog={canCreateCatalog}
            lockStructure={lockStructure}
            readOnly={readOnly}
            defaultCurrency={defaultCurrency}
            currencyOptions={currencyOptions}
            onDraftChange={updateDraft}
          />
        )}
      </form>
    </FormModal>
  );
};
