/** Orchestrator FormModal for configuring Class General Rules, Fees, Schedules, Budgets, Scholarships. */
import React, { useCallback, useMemo, useState } from "react";
import { GraduationCap } from "lucide-react";
import { FormModal } from "@mms/fe-core/components/FormModal";
import { useTranslation } from "@mms/fe-core/i18n";
import { useFacultyByIds, useFacultyDirectory } from "../../host/facultyCollection";
import { useFinanceCurrency } from "../../host/useCurrency";
import {
  formatFacultyDisplayName,
  getClassPrimaryFaculty,
  normalizeClassFacultyRoles,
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
  if (key.startsWith("facultyRoles.")) return "faculty";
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
  if (key.startsWith("facultyRoles.")) {
    const roleName = /^facultyRoles\.([^.]+)\.name$/.exec(key);
    if (roleName) return `class-faculty-role-name-${roleName[1]}`;
    const role = /^facultyRoles\.([^.]+)/.exec(key);
    if (role) return `class-faculty-role-${role[1]}`;
  }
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

  const {
    data: facultyData,
    isLoading: facultyDirectoryLoading,
    isError: facultyDirectoryError,
    refetch: refetchFacultyDirectory,
  } = useFacultyDirectory("active", open);
  const facultyList = useMemo(() => (facultyData ?? []) as FacultyMember[], [facultyData]);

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

  // Ensure faculty assigned outside the active page (or now inactive) still resolve by id.
  const selectedFacultyIds = useMemo(() => {
    const ids = new Set<string>();
    for (const role of classDraft.facultyRoles ?? []) {
      for (const member of role.members ?? []) {
        if (member.facultyId) ids.add(member.facultyId);
      }
    }
    if (classDraft.facultyId) ids.add(classDraft.facultyId);
    return Array.from(ids);
  }, [classDraft.facultyRoles, classDraft.facultyId]);
  const { data: selectedFacultyData } = useFacultyByIds(selectedFacultyIds);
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
        key === "facultyRoles"
          ? "facultyRoles."
          : key === "sections"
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

    const normalizedRoles = normalizeClassFacultyRoles(classDraft.facultyRoles, classDraft).map(
      (role) => ({
        ...role,
        id: role.id || crypto.randomUUID(),
        members: (role.members ?? []).map((member) => {
          const faculty = allFaculty.find(
            (candidate) => String(candidate.id) === String(member.facultyId),
          );
          return {
            ...member,
            id: member.id || crypto.randomUUID(),
            facultyName: faculty ? formatFacultyDisplayName(faculty) : member.facultyName || "",
            isPrimary: Boolean(member.isPrimary),
          };
        }),
      }),
    );
    let resolvedRoles = normalizedRoles as Class["facultyRoles"];
    if (!resolvedRoles.some((role) => role.members?.some((member) => member.isPrimary))) {
      const firstRoleIndex = resolvedRoles.findIndex((role) => (role.members?.length ?? 0) > 0);
      if (firstRoleIndex >= 0) {
        resolvedRoles = resolvedRoles.map((role, index) =>
          index === firstRoleIndex
            ? {
                ...role,
                members: role.members.map((member, memberIndex) =>
                  memberIndex === 0 ? { ...member, isPrimary: true } : member,
                ),
              }
            : role,
        );
      }
    }
    const primary = getClassPrimaryFaculty(resolvedRoles);
    const resolvedFacultyId = primary?.facultyId ?? "";
    const resolvedFacultyName = primary?.facultyName ?? "";

    try {
      const saved = await onSave({
        ...classDraft,
        facultyRoles: resolvedRoles,
        facultyId: resolvedFacultyId,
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
            activeFaculty={facultyList}
            facultyLoading={facultyDirectoryLoading}
            facultyError={facultyDirectoryError}
            onRetryFaculty={
              refetchFacultyDirectory ? () => void refetchFacultyDirectory() : undefined
            }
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
