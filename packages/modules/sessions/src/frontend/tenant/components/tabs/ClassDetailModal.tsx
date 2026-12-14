/** Orchestrator FormModal for configuring Class General Rules, Fees, Schedules, Budgets, Scholarships. */
import React, { useCallback, useMemo, useState } from "react";
import { GraduationCap } from "lucide-react";
import { FormModal } from "@mms/fe-core/components/FormModal";
import { useTranslation } from "@mms/fe-core/i18n";
import { useFacultyContractList, useFacultyByIds } from "../../host/facultyCollection";
import { useFinanceCurrency } from "../../host/useCurrency";
import {
  FACULTY_MODULE_MANIFEST,
  formatFacultyDisplayName,
  type FacultyMember,
} from "@mms/contracts";
import type { Class } from "../../lib/sessionsData";
import {
  CLASS_DETAIL_TABS,
  ClassDetailSectionsTab,
  type ClassDetailTabId,
  useClassDetailDraft,
} from "./class-detail";
import { useAcademicTerms } from "../../host/useAcademicTerms";
import { ClassDetailTabBody } from "./ClassDetailTabBody";
import { useDirtySnapshot } from "@mms/fe-core/forms/useDirtySnapshot";
import { mapApiFormError } from "@mms/fe-core/forms/serverFormErrors";
import { scrollAndFocusFirstError } from "@mms/fe-core/forms/formAutoScroll";
import { validateClassDraft } from "./class-detail/classDetailValidation";

function classErrorTab(key: string): ClassDetailTabId {
  if (key.startsWith("section.")) return "sections";
  if (key.startsWith("schedule.") || key.startsWith("period.")) return "schedule";
  if (key.startsWith("fee.") || key.startsWith("discount.")) return "fees";
  if (key.startsWith("budget.") || key.startsWith("refreshment.")) return "budget";
  if (key === "scholarshipPercentage") return "scholarship";
  return "general";
}

function classErrorElementId(key: string): string | undefined {
  if (key === "name") return "class-name";
  if (key === "maxAge") return "class-max-age";
  if (key === "maxStudents") return "class-capacity";
  const section = /^section\.([^.]+)\.(name|capacity|room)$/.exec(key);
  if (section) return `section-${section[2]}-${section[1]}`;
  const fee = /^fee\.([^.]+)\.amount$/.exec(key);
  if (fee) return `fee-amount-${fee[1]}`;
  const discount = /^discount\.([^.]+)\.percentage$/.exec(key);
  if (discount) return `discount-pct-${discount[1]}`;
  const budget = /^budget\.([^.]+)\.amount$/.exec(key);
  if (budget) return `budget-amount-${budget[1]}`;
  const refreshment = /^refreshment\.([^.]+)\.amount$/.exec(key);
  if (refreshment) return `refreshment-price-${refreshment[1]}`;
  const period = /^period\.([^.]+)\.time$/.exec(key);
  if (period) return `period-subject-${period[1]}`;
  return undefined;
}

interface ClassDetailModalProps {
  open: boolean;
  sessionClass: Class | null;
  /** Create-mode draft overrides (copy draft, or class-creation defaults). */
  initialDraft?: Partial<Class> | null;
  onClose: () => void;
  onSave: (updatedClass: Class) => boolean | void | Promise<boolean | void>;
  saving?: boolean;
}

export function ClassDetailModal({
  open,
  sessionClass,
  initialDraft = null,
  onClose,
  onSave,
  saving = false,
}: ClassDetailModalProps): React.JSX.Element {
  const { t } = useTranslation();
  const terms = useAcademicTerms();
  const { activeCurrency } = useFinanceCurrency();
  const currencySymbol = activeCurrency?.symbol || "";
  const [activeTab, setActiveTab] = useState<ClassDetailTabId>("general");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [serverError, setServerError] = useState<string | null>(null);

  const { data: facultyData } = useFacultyContractList(
    { page: 1, limit: FACULTY_MODULE_MANIFEST.maxPageSize, status: "active" },
    open,
  );
  const facultyList = useMemo(
    () => (facultyData?.body?.faculty ?? []) as FacultyMember[],
    [facultyData?.body?.faculty],
  );

  const {
    classDraft,
    updateDraft,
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
  } = useClassDetailDraft({ open, sessionClass, initialDraft, allFaculty: facultyList });
  const { isDirty } = useDirtySnapshot(classDraft, `${open}|${sessionClass?.id ?? "new"}`);

  // Ensure a faculty member assigned outside the active page is still resolved by id.
  const activeFacultyId = classDraft.facultyId;
  const selectedFacultyId = activeFacultyId ? [activeFacultyId] : [];
  const { data: selectedFacultyData } = useFacultyByIds(selectedFacultyId);
  const selectedFaculty = useMemo(
    () => (selectedFacultyData ?? []) as FacultyMember[],
    [selectedFacultyData],
  );

  const allFaculty = useMemo(() => {
    const map = new Map<string, FacultyMember>();
    for (const member of facultyList) {
      if (member?.id) map.set(String(member.id), member);
    }
    for (const member of selectedFaculty) {
      if (member?.id && !map.has(String(member.id))) {
        map.set(String(member.id), member);
      }
    }
    return Array.from(map.values());
  }, [facultyList, selectedFaculty]);

  const updateDraftAndClear = useCallback(
    (field: Parameters<typeof updateDraft>[0], value: Parameters<typeof updateDraft>[1]) => {
      updateDraft(field, value);
      setServerError(null);
      const key = String(field);
      const prefix =
        key === "sections"
          ? "section."
          : key === "schedules"
            ? "schedule."
            : key === "timetables"
              ? "period."
              : key === "fees"
                ? "fee."
                : key === "discounts"
                  ? "discount."
                  : key === "budgets"
                    ? "budget."
                    : key === "refreshments"
                      ? "refreshment."
                      : null;
      setErrors((prev) => {
        if (!prev[key] && !(prefix && Object.keys(prev).some((k) => k.startsWith(prefix)))) {
          return prev;
        }
        const next = { ...prev };
        delete next[key];
        if (prefix) {
          for (const fieldKey of Object.keys(next)) {
            if (fieldKey.startsWith(prefix)) delete next[fieldKey];
          }
        }
        return next;
      });
    },
    [updateDraft],
  );

  const errorTabCounts = useMemo(() => {
    const counts: Partial<Record<ClassDetailTabId, number>> = {};
    for (const key of Object.keys(errors)) {
      const tab = classErrorTab(key);
      counts[tab] = (counts[tab] ?? 0) + 1;
    }
    return counts;
  }, [errors]);

  const formTabs = useMemo(
    () =>
      CLASS_DETAIL_TABS.map((tab: any) => ({
        key: tab.id,
        label: tab.id === "sections" ? terms.section.plural : t(tab.labelKey),
        icon: tab.icon,
        ...(errorTabCounts[tab.id as ClassDetailTabId]
          ? { badge: errorTabCounts[tab.id as ClassDetailTabId], tone: "destructive" as const }
          : {}),
      })),
    [errorTabCounts, t, terms],
  );

  // Every (re)open starts on the General tab with no errors (render-phase reset, no effect).
  const [prevOpen, setPrevOpen] = useState(open);
  const [prevSessionClass, setPrevSessionClass] = useState(sessionClass);
  if (prevOpen !== open || prevSessionClass !== sessionClass) {
    setPrevOpen(open);
    setPrevSessionClass(sessionClass);
    if (open) {
      setActiveTab("general");
      setErrors({});
      setServerError(null);
    }
  }

  const handleSave = async () => {
    setServerError(null);
    const validation = validateClassDraft(classDraft, t);
    const firstErrorKey = Object.keys(validation.errors)[0];
    if (firstErrorKey) {
      setErrors(validation.errors);
      setActiveTab(validation.tab);
      const firstErrorId = classErrorElementId(firstErrorKey);
      if (firstErrorId) scrollAndFocusFirstError([firstErrorId]);
      return false;
    }
    setErrors({});

    const activeFacultyId = classDraft.facultyId;
    let resolvedFacultyName = classDraft.facultyName;
    if (activeFacultyId) {
      const member = allFaculty.find(
        (candidate) => String(candidate.id) === String(activeFacultyId),
      );
      if (member) {
        resolvedFacultyName = formatFacultyDisplayName(member) || resolvedFacultyName;
      }
    }

    try {
      const saved = await onSave({
        ...classDraft,
        facultyId: activeFacultyId,
        facultyName: resolvedFacultyName,
      });
      return saved !== false;
    } catch (error) {
      const mapped = mapApiFormError(error);
      if (mapped.fieldErrors) {
        setErrors(mapped.fieldErrors);
        const firstErrorKey = Object.keys(mapped.fieldErrors)[0];
        if (firstErrorKey) {
          setActiveTab(classErrorTab(firstErrorKey));
          const firstErrorId = classErrorElementId(firstErrorKey);
          if (firstErrorId) scrollAndFocusFirstError([firstErrorId]);
        }
      }
      setServerError(mapped.message ?? t("settings.serverSaveFailed"));
      return false;
    }
  };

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
      cancelLabel={t("common.cancel")}
      saveLabel={t("common.save")}
      onSave={handleSave}
      saveOnTabChange={false}
      saving={saving}
      saveDisabled={saving || (Boolean(sessionClass?.id) && !isDirty)}
      isDirty={isDirty}
      discardUnsavedTitle={t("settings.unsavedChanges")}
      discardUnsavedDescription={t("enrollments.ops.discardDescription")}
      discardConfirmLabel={t("common.yes")}
      discardCancelLabel={t("common.cancel")}
      error={serverError ?? undefined}
      formId="class-detail-modal-form"
    >
      <form
        id="class-detail-modal-form"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          if (saving || (sessionClass?.id && !isDirty)) return;
          void handleSave();
        }}
        className="w-full space-y-3"
      >
        {activeTab === "sections" ? (
          <ClassDetailSectionsTab
            classId={classDraft.id}
            sections={classDraft.sections ?? []}
            savedSectionIds={new Set((sessionClass?.sections ?? []).map((section) => section.id))}
            allFaculty={allFaculty}
            errors={errors}
            onChange={(sections) => updateDraft("sections", sections)}
          />
        ) : (
          <ClassDetailTabBody
            activeTab={activeTab}
            classDraft={classDraft}
            updateDraft={updateDraftAndClear}
            errors={errors}
            allFaculty={allFaculty}
            currencySymbol={currencySymbol}
            addFeeRow={addFeeRow}
            removeFeeRow={removeFeeRow}
            updateFeeRow={updateFeeRow}
            addDiscountRow={addDiscountRow}
            removeDiscountRow={removeDiscountRow}
            updateDiscountRow={updateDiscountRow}
            addScheduleRow={addScheduleRow}
            removeScheduleRow={removeScheduleRow}
            updateScheduleRow={updateScheduleRow}
            activeTimetable={activeTimetable}
            addPeriodRow={addPeriodRow}
            removePeriodRow={removePeriodRow}
            updatePeriodRow={updatePeriodRow}
            addBudgetRow={addBudgetRow}
            removeBudgetRow={removeBudgetRow}
            updateBudgetRow={updateBudgetRow}
            addRefreshmentRow={addRefreshmentRow}
            removeRefreshmentRow={removeRefreshmentRow}
            updateRefreshmentRow={updateRefreshmentRow}
            activeScholarship={activeScholarship}
            updateScholarship={updateScholarship}
            updateEligibility={updateEligibility}
          />
        )}
      </form>
    </FormModal>
  );
}
