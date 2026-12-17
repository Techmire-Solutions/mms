import React from "react";
import { Award, Calendar, Coffee } from "lucide-react";
import type { FacultyMember } from "@mms/contracts";
import type { SessionsFacultyQuickCreateComponent } from "../../host";
import { DisclosureSection } from "@mms/ui/app/DisclosureSection";
import { useTranslation } from "@mms/fe-core/i18n";
import {
  type ClassDetailDisclosureId,
  type ClassDetailTabId,
  ClassDetailBasicsTab,
  ClassDetailFacultyTab,
  ClassDetailSectionsTab,
  ClassDetailFeesTab,
  ClassDetailScheduleTab,
  ClassDetailBudgetTab,
  ClassDetailScholarshipTab,
  type useClassDetailDraft,
} from "./class-detail";

type DraftHookResult = ReturnType<typeof useClassDetailDraft>;

export interface ClassDetailTabBodyProps {
  activeTab: ClassDetailTabId;
  isEdit: boolean;
  classDraft: DraftHookResult["classDraft"];
  savedSectionIds: ReadonlySet<string>;
  updateDraft: DraftHookResult["updateDraft"];
  errors: Record<string, string>;
  openDisclosures: Record<ClassDetailDisclosureId, boolean>;
  onDisclosureChange: (id: ClassDetailDisclosureId, open: boolean) => void;
  allFaculty: FacultyMember[];
  activeFaculty: FacultyMember[];
  facultyLoading?: boolean;
  facultyError?: boolean;
  onRetryFaculty?: () => void;
  QuickCreateFacultyModal?: SessionsFacultyQuickCreateComponent;
  currencySymbol: string;
  sessionBaseFee?: number;
  sessionCurrency?: string;
  addFeeRow: DraftHookResult["addFeeRow"];
  removeFeeRow: DraftHookResult["removeFeeRow"];
  updateFeeRow: DraftHookResult["updateFeeRow"];
  addDiscountRow: DraftHookResult["addDiscountRow"];
  removeDiscountRow: DraftHookResult["removeDiscountRow"];
  updateDiscountRow: DraftHookResult["updateDiscountRow"];
  addScheduleRow: DraftHookResult["addScheduleRow"];
  removeScheduleRow: DraftHookResult["removeScheduleRow"];
  updateScheduleRow: DraftHookResult["updateScheduleRow"];
  activeTimetable: DraftHookResult["activeTimetable"];
  addPeriodRow: DraftHookResult["addPeriodRow"];
  removePeriodRow: DraftHookResult["removePeriodRow"];
  updatePeriodRow: DraftHookResult["updatePeriodRow"];
  addBudgetRow: DraftHookResult["addBudgetRow"];
  removeBudgetRow: DraftHookResult["removeBudgetRow"];
  updateBudgetRow: DraftHookResult["updateBudgetRow"];
  addRefreshmentRow: DraftHookResult["addRefreshmentRow"];
  removeRefreshmentRow: DraftHookResult["removeRefreshmentRow"];
  updateRefreshmentRow: DraftHookResult["updateRefreshmentRow"];
  activeScholarship: DraftHookResult["activeScholarship"];
  updateScholarship: DraftHookResult["updateScholarship"];
  updateEligibility: DraftHookResult["updateEligibility"];
}

export function ClassDetailTabBody({
  activeTab,
  isEdit,
  classDraft,
  savedSectionIds,
  updateDraft,
  errors,
  openDisclosures,
  onDisclosureChange,
  allFaculty,
  activeFaculty,
  facultyLoading,
  facultyError,
  onRetryFaculty,
  QuickCreateFacultyModal,
  currencySymbol,
  sessionBaseFee,
  sessionCurrency,
  addFeeRow,
  removeFeeRow,
  updateFeeRow,
  addDiscountRow,
  removeDiscountRow,
  updateDiscountRow,
  addScheduleRow,
  removeScheduleRow,
  updateScheduleRow,
  activeTimetable,
  addPeriodRow,
  removePeriodRow,
  updatePeriodRow,
  addBudgetRow,
  removeBudgetRow,
  updateBudgetRow,
  addRefreshmentRow,
  removeRefreshmentRow,
  updateRefreshmentRow,
  activeScholarship,
  updateScholarship,
  updateEligibility,
}: ClassDetailTabBodyProps): React.JSX.Element {
  const { t } = useTranslation();
  const errorKeys = Object.keys(errors);
  const hasScheduleError = errorKeys.some(
    (k) => k.startsWith("schedule.") || k.startsWith("period."),
  );
  const hasBudgetError = errorKeys.some(
    (k) => k.startsWith("budget.") || k.startsWith("refreshment."),
  );
  const hasScholarshipError = Boolean(errors.scholarshipPercentage);

  const schedulesCount = (classDraft.schedules ?? []).length;
  const periodsCount = (activeTimetable.periods ?? []).length;
  const budgetsCount = (classDraft.budgets ?? []).length;
  const refreshmentsCount = (classDraft.refreshments ?? []).length;
  const scholarshipPct = activeScholarship.percentage ?? 0;

  return (
    <div className="space-y-4">
      {activeTab === "basics" && (
        <ClassDetailBasicsTab
          classDraft={classDraft}
          isEdit={isEdit}
          admissionOpen={openDisclosures.admissionRules}
          onAdmissionOpenChange={(open) => onDisclosureChange("admissionRules", open)}
          updateDraft={updateDraft}
          errors={errors}
        />
      )}

      {activeTab === "people" && (
        <div className="space-y-6">
          <ClassDetailFacultyTab
            classDraft={classDraft}
            updateDraft={updateDraft}
            errors={errors}
            activeFaculty={activeFaculty}
            allFaculty={allFaculty}
            facultyLoading={facultyLoading}
            facultyError={facultyError}
            onRetryFaculty={onRetryFaculty}
            QuickCreateFacultyModal={QuickCreateFacultyModal}
          />
          <ClassDetailSectionsTab
            classId={classDraft.id}
            sections={classDraft.sections ?? []}
            savedSectionIds={savedSectionIds}
            allFaculty={allFaculty}
            errors={errors}
            onChange={(sections) => updateDraft("sections", sections)}
          />
        </div>
      )}

      {activeTab === "fees" && (
        <ClassDetailFeesTab
          fees={classDraft.fees || []}
          discounts={classDraft.discounts || []}
          currencySymbol={currencySymbol}
          sessionBaseFee={sessionBaseFee}
          sessionCurrency={sessionCurrency}
          errors={errors}
          onAddFee={addFeeRow}
          onRemoveFee={removeFeeRow}
          onUpdateFee={updateFeeRow}
          onAddDiscount={addDiscountRow}
          onRemoveDiscount={removeDiscountRow}
          onUpdateDiscount={updateDiscountRow}
        />
      )}

      {activeTab === "more" && (
        <div className="space-y-3">
          <DisclosureSection
            id="class-more-schedule-section"
            icon={Calendar}
            title={t("sessions.classes.detail.tab.schedule")}
            summary={
              schedulesCount + periodsCount === 0
                ? t("sessions.classes.more.notSet")
                : t("sessions.classes.more.scheduleSummary", {
                    schedules: schedulesCount,
                    periods: periodsCount,
                  })
            }
            open={openDisclosures.schedule}
            onOpenChange={(open) => onDisclosureChange("schedule", open)}
            hasError={hasScheduleError}
            errorLabel={t("sessions.form.sectionHasErrors")}
          >
            <ClassDetailScheduleTab
              schedules={classDraft.schedules || []}
              periods={activeTimetable.periods || []}
              allFaculty={allFaculty}
              errors={errors}
              onAddSchedule={addScheduleRow}
              onRemoveSchedule={removeScheduleRow}
              onUpdateSchedule={updateScheduleRow}
              onAddPeriod={addPeriodRow}
              onRemovePeriod={removePeriodRow}
              onUpdatePeriod={updatePeriodRow}
            />
          </DisclosureSection>

          <DisclosureSection
            id="class-more-budget-section"
            icon={Coffee}
            title={t("sessions.classes.detail.tab.budget")}
            summary={
              budgetsCount + refreshmentsCount === 0
                ? t("sessions.classes.more.notSet")
                : t("sessions.classes.more.budgetSummary", {
                    budgets: budgetsCount,
                    refreshments: refreshmentsCount,
                  })
            }
            open={openDisclosures.budget}
            onOpenChange={(open) => onDisclosureChange("budget", open)}
            hasError={hasBudgetError}
            errorLabel={t("sessions.form.sectionHasErrors")}
          >
            <ClassDetailBudgetTab
              budgets={classDraft.budgets || []}
              refreshments={classDraft.refreshments || []}
              currencySymbol={currencySymbol}
              errors={errors}
              onAddBudget={addBudgetRow}
              onRemoveBudget={removeBudgetRow}
              onUpdateBudget={updateBudgetRow}
              onAddRefreshment={addRefreshmentRow}
              onRemoveRefreshment={removeRefreshmentRow}
              onUpdateRefreshment={updateRefreshmentRow}
            />
          </DisclosureSection>

          <DisclosureSection
            id="class-more-scholarship-section"
            icon={Award}
            title={t("sessions.classes.detail.tab.scholarship")}
            summary={
              scholarshipPct > 0
                ? t("sessions.classes.more.scholarshipSummary", { pct: scholarshipPct })
                : t("sessions.classes.more.notSet")
            }
            open={openDisclosures.scholarship}
            onOpenChange={(open) => onDisclosureChange("scholarship", open)}
            hasError={hasScholarshipError}
            errorLabel={t("sessions.form.sectionHasErrors")}
          >
            <ClassDetailScholarshipTab
              scholarship={activeScholarship}
              errors={errors}
              onUpdateScholarship={updateScholarship}
              onUpdateEligibility={updateEligibility}
            />
          </DisclosureSection>
        </div>
      )}
    </div>
  );
}
