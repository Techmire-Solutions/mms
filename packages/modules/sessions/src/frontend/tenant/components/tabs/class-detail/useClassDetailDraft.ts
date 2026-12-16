import { useCallback, useState } from "react";
import type { FacultyMember } from "@mms/contracts";
import type { Class } from "../../../lib/sessionsData";
import { useWorkspaceToday } from "../../../host/useWorkspaceToday";
import { EMPTY_CLASS } from "./classDetailDraftDefaults";
import { useClassDetailAcademicDraft } from "./useClassDetailAcademicDraft";
import { useClassDetailFinancialDraft } from "./useClassDetailFinancialDraft";

export { EMPTY_CLASS } from "./classDetailDraftDefaults";

export interface UseClassDetailDraftOptions {
  open: boolean;
  sessionClass: Class | null;
  /** Create-mode draft overrides (e.g. a copied record, or class-creation defaults). */
  initialDraft?: Partial<Class> | null;
  allFaculty: FacultyMember[];
}

export function useClassDetailDraft({
  open,
  sessionClass,
  initialDraft = null,
  allFaculty,
}: UseClassDetailDraftOptions) {
  const today = useWorkspaceToday() || "";
  const buildSeed = () =>
    sessionClass
      ? { ...sessionClass }
      : { ...EMPTY_CLASS, ...(initialDraft ?? {}), id: crypto.randomUUID() };

  const [classDraft, setClassDraft] = useState<Class>(buildSeed);

  // Re-seed only when the modal opens or the edited class identity changes. A parent refetch
  // returns a new object with the same id; that must not wipe the in-progress draft.
  // Previous-value comparison lives in state (the documented "adjust state during render"
  // pattern) instead of a render-mutated ref, which the React Compiler forbids.
  const [prevSeed, setPrevSeed] = useState({ open, id: sessionClass?.id ?? null });
  if (prevSeed.open !== open || prevSeed.id !== (sessionClass?.id ?? null)) {
    setPrevSeed({ open, id: sessionClass?.id ?? null });
    if (open) {
      setClassDraft(buildSeed());
    }
  }

  const updateDraft = useCallback(<K extends keyof Class>(field: K, value: Class[K]) => {
    setClassDraft((prev) => ({ ...prev, [field]: value }));
  }, []);

  const resetToBlank = useCallback(() => {
    setClassDraft({ ...EMPTY_CLASS, id: crypto.randomUUID() });
  }, []);

  const financial = useClassDetailFinancialDraft(setClassDraft, today);
  const academic = useClassDetailAcademicDraft(classDraft, setClassDraft, allFaculty, today);

  return {
    classDraft,
    setClassDraft,
    updateDraft,
    resetToBlank,
    // Fees
    addFeeRow: financial.addFeeRow,
    removeFeeRow: financial.removeFeeRow,
    updateFeeRow: financial.updateFeeRow,
    // Discounts
    addDiscountRow: financial.addDiscountRow,
    removeDiscountRow: financial.removeDiscountRow,
    updateDiscountRow: financial.updateDiscountRow,
    // Schedules & Timetables
    addScheduleRow: academic.addScheduleRow,
    removeScheduleRow: academic.removeScheduleRow,
    updateScheduleRow: academic.updateScheduleRow,
    activeTimetable: academic.activeTimetable,
    addPeriodRow: academic.addPeriodRow,
    removePeriodRow: academic.removePeriodRow,
    updatePeriodRow: academic.updatePeriodRow,
    // Budgets & Refreshments
    addBudgetRow: financial.addBudgetRow,
    removeBudgetRow: financial.removeBudgetRow,
    updateBudgetRow: financial.updateBudgetRow,
    addRefreshmentRow: financial.addRefreshmentRow,
    removeRefreshmentRow: financial.removeRefreshmentRow,
    updateRefreshmentRow: financial.updateRefreshmentRow,
    // Scholarships
    activeScholarship: academic.activeScholarship,
    updateScholarship: academic.updateScholarship,
    updateEligibility: academic.updateEligibility,
  };
}
