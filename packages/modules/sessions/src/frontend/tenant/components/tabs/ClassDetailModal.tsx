/** Orchestrator FormModal for configuring Class Basics, Teachers & Sections, Fees, and More. */
import React from "react";
import { GraduationCap } from "lucide-react";
import { Button } from "@mms/ui";
import { FormModal } from "@mms/fe-core/components/FormModal";
import { useTranslation } from "@mms/fe-core/i18n";
import { useFinanceCurrency } from "../../host/useCurrency";
import { useAcademicTerms } from "../../host/useAcademicTerms";
import type { Class } from "../../lib/sessionsData";
import type { ClassDetailTabId } from "./class-detail";
import { useClassDetailModalController } from "./class-detail/useClassDetailModalController";
import { ClassDetailTabBody } from "./ClassDetailTabBody";

interface ClassDetailModalProps {
  open: boolean;
  sessionClass: Class | null;
  /** Create-mode draft overrides (copy draft, or class-creation defaults). */
  initialDraft?: Partial<Class> | null;
  /** Name of the source class when `initialDraft` pre-fills a new class. */
  seededFromName?: string | null;
  sessionBaseFee?: number;
  sessionCurrency?: string;
  onClose: () => void;
  onSave: (updatedClass: Class) => boolean | void | Promise<boolean | void>;
  saving?: boolean;
}

export function ClassDetailModal({
  open,
  sessionClass,
  initialDraft = null,
  seededFromName = null,
  sessionBaseFee,
  sessionCurrency,
  onClose,
  onSave,
  saving = false,
}: ClassDetailModalProps): React.JSX.Element {
  const { t } = useTranslation();
  const terms = useAcademicTerms();
  const { activeCurrency } = useFinanceCurrency();
  const currencySymbol = activeCurrency?.symbol || "";

  const {
    activeTab,
    setActiveTab,
    classDraft,
    draftActions,
    updateDraftAndClear,
    errors,
    errorMessages,
    isDirty,
    formTabs,
    openDisclosures,
    setOpenDisclosures,
    prefilledFromName,
    handleStartBlank,
    handleSave,
    allFaculty,
    facultyList,
    facultyDirectoryLoading,
    facultyDirectoryError,
    refetchFacultyDirectory,
    FacultyQuickCreateModal,
  } = useClassDetailModalController({
    open,
    sessionClass,
    initialDraft,
    seededFromName,
    onSave,
  });

  const isEdit = Boolean(sessionClass?.id);
  const prefillBanner =
    !isEdit && prefilledFromName ? (
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border/60 bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
        <span>{t("sessions.classes.form.prefilledBanner", { name: prefilledFromName })}</span>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          className="h-auto min-h-9 px-2 font-medium text-primary"
          onClick={handleStartBlank}
        >
          {t("sessions.classes.form.startBlank")}
        </Button>
      </div>
    ) : undefined;

  return (
    <FormModal<ClassDetailTabId>
      open={open}
      onClose={onClose}
      title={
        classDraft.name
          ? t("sessions.classes.detail.title", {
              name: classDraft.name,
              term: terms.class.singular,
            })
          : t("sessions.classes.detail.newTitle", { term: terms.class.singular })
      }
      icon={GraduationCap}
      tall
      size="xl"
      tabs={formTabs}
      activeTab={activeTab}
      onTabChange={setActiveTab}
      showTabProgress={false}
      headerExtra={prefillBanner}
      cancelLabel={t("common.cancel")}
      saveLabel={
        isEdit
          ? t("sessions.classes.action.save")
          : t("sessions.classes.action.create", { term: terms.class.singular })
      }
      onSave={handleSave}
      saveOnTabChange={false}
      saving={saving}
      saveDisabled={saving || (isEdit && !isDirty)}
      isDirty={isDirty}
      discardUnsavedTitle={t("settings.unsavedChanges")}
      discardUnsavedDescription={t("enrollments.ops.discardDescription")}
      discardConfirmLabel={t("common.yes")}
      discardCancelLabel={t("common.cancel")}
      error={errorMessages}
      formId="class-detail-modal-form"
    >
      <form
        id="class-detail-modal-form"
        noValidate
        onSubmit={(event) => {
          // A nested quick-create form (for example the Faculty form) is portaled out of this
          // DOM but still bubbles its React submit event to this ancestor form. Only the class
          // form itself may trigger a class save.
          if (event.target !== event.currentTarget) return;
          event.preventDefault();
          if (saving || (isEdit && !isDirty)) return;
          void handleSave();
        }}
        className="w-full space-y-3"
      >
        <ClassDetailTabBody
          activeTab={activeTab}
          isEdit={isEdit}
          classDraft={classDraft}
          savedSectionIds={new Set((sessionClass?.sections ?? []).map((section) => section.id))}
          updateDraft={updateDraftAndClear}
          errors={errors}
          openDisclosures={openDisclosures}
          onDisclosureChange={(id, next) => setOpenDisclosures((prev) => ({ ...prev, [id]: next }))}
          allFaculty={allFaculty}
          activeFaculty={facultyList}
          facultyLoading={facultyDirectoryLoading}
          facultyError={facultyDirectoryError}
          onRetryFaculty={
            refetchFacultyDirectory ? () => void refetchFacultyDirectory() : undefined
          }
          QuickCreateFacultyModal={FacultyQuickCreateModal}
          currencySymbol={currencySymbol}
          sessionBaseFee={sessionBaseFee}
          sessionCurrency={sessionCurrency}
          {...draftActions}
        />
      </form>
    </FormModal>
  );
}
