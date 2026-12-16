import { useCallback, useMemo } from "react";
import type { Dispatch, SetStateAction } from "react";
import {
  activeAcademicCatalogItems,
  formatFacultyDisplayName,
  type FacultyMember,
} from "@mms/contracts";
import { useAcademicCatalogItems } from "../../../host/useAcademicCatalog";
import type {
  Class,
  SessionClassSchedule,
  SessionClassTimetable,
  SessionClassTimetablePeriod,
  SessionClassScholarship,
} from "../../../lib/sessionsData";
import {
  createEmptyTimetable,
  createEmptyScholarship,
  createEmptyEligibility,
} from "./classDetailDraftDefaults";

/**
 * Replaces the *first* timetable's periods and keeps every sibling timetable.
 *
 * The class tabs edit only the first dated timetable, but the persist layer replaces the whole
 * `timetables` child collection: rebuilding the array as a single element deleted the class's
 * other dated timetables on save.
 */
export function patchFirstTimetable(
  prev: Class,
  periods: SessionClassTimetable["periods"],
  today = "",
): Class["timetables"] {
  const timetable = prev.timetables?.[0] ?? createEmptyTimetable(prev.id, today);
  const [first, ...rest] = prev.timetables ?? [];
  return first ? [{ ...first, periods }, ...rest] : [{ ...timetable, periods }];
}

/** Replaces the *first* scholarship and keeps every sibling scholarship. */
export function patchFirstScholarship(
  prev: Class,
  patch: Partial<SessionClassScholarship>,
): Class["scholarships"] {
  const [first, ...rest] = prev.scholarships ?? [];
  return first
    ? [{ ...first, ...patch }, ...rest]
    : [{ ...createEmptyScholarship(prev.id), ...patch }, ...rest];
}

export function useClassDetailAcademicDraft(
  classDraft: Class,
  setClassDraft: Dispatch<SetStateAction<Class>>,
  allFaculty: FacultyMember[],
  today = "",
) {
  const subjectsQuery = useAcademicCatalogItems("subjects");
  const defaultSubject = useMemo(
    () => activeAcademicCatalogItems(subjectsQuery.data ?? [])[0],
    [subjectsQuery.data],
  );
  const addScheduleRow = useCallback(() => {
    setClassDraft((prev) => {
      const newSchedule: SessionClassSchedule = {
        id: crypto.randomUUID(),
        classId: prev.id,
        scheduleType: "daily",
        startDate: "",
        endDate: "",
      };
      return { ...prev, schedules: [...(prev.schedules || []), newSchedule] };
    });
  }, [setClassDraft]);

  const removeScheduleRow = useCallback(
    (id: string) => {
      setClassDraft((prev) => ({
        ...prev,
        schedules: (prev.schedules || []).filter((s) => s.id !== id),
      }));
    },
    [setClassDraft],
  );

  const updateScheduleRow = useCallback(
    (id: string, patch: Partial<SessionClassSchedule>) => {
      setClassDraft((prev) => ({
        ...prev,
        schedules: (prev.schedules || []).map((s) => (s.id === id ? { ...s, ...patch } : s)),
      }));
    },
    [setClassDraft],
  );

  const activeTimetable = useMemo(
    () => classDraft.timetables?.[0] ?? createEmptyTimetable(classDraft.id, today),
    [classDraft.timetables, classDraft.id, today],
  );

  const addPeriodRow = useCallback(() => {
    const firstFaculty = allFaculty[0];
    const initialFacultyName = formatFacultyDisplayName(firstFaculty) || "";
    setClassDraft((prev) => {
      const timetable = prev.timetables?.[0] ?? createEmptyTimetable(prev.id, today);
      const facultyIdStr = firstFaculty?.id ? String(firstFaculty.id) : "";
      const newPeriod: SessionClassTimetablePeriod = {
        id: crypto.randomUUID(),
        timetableId: timetable.id,
        startTime: "08:00",
        endTime: "09:00",
        subject: defaultSubject?.name ?? "",
        subjectId: defaultSubject?.id ?? "",
        facultyId: facultyIdStr,
        facultyName: initialFacultyName,
      };
      return {
        ...prev,
        timetables: patchFirstTimetable(prev, [...(timetable.periods || []), newPeriod], today),
      };
    });
  }, [allFaculty, defaultSubject, setClassDraft, today]);

  const removePeriodRow = useCallback(
    (id: string) => {
      setClassDraft((prev) => {
        const timetable = prev.timetables?.[0] ?? createEmptyTimetable(prev.id, today);
        return {
          ...prev,
          timetables: patchFirstTimetable(
            prev,
            (timetable.periods || []).filter((p) => p.id !== id),
            today,
          ),
        };
      });
    },
    [setClassDraft, today],
  );

  const updatePeriodRow = useCallback(
    (id: string, patch: Partial<SessionClassTimetablePeriod>) => {
      setClassDraft((prev) => {
        const timetable = prev.timetables?.[0] ?? createEmptyTimetable(prev.id, today);
        return {
          ...prev,
          timetables: patchFirstTimetable(
            prev,
            (timetable.periods || []).map((p) => (p.id === id ? { ...p, ...patch } : p)),
            today,
          ),
        };
      });
    },
    [setClassDraft, today],
  );

  const activeScholarship = useMemo(
    () => classDraft.scholarships?.[0] ?? createEmptyScholarship(classDraft.id),
    [classDraft.scholarships, classDraft.id],
  );

  const updateScholarship = useCallback(
    (patch: Partial<SessionClassScholarship>) => {
      setClassDraft((prev) => {
        return { ...prev, scholarships: patchFirstScholarship(prev, patch) };
      });
    },
    [setClassDraft],
  );

  const updateEligibility = useCallback(
    (patch: Partial<NonNullable<SessionClassScholarship["eligibility"]>>) => {
      setClassDraft((prev) => {
        const current = prev.scholarships?.[0] ?? createEmptyScholarship(prev.id);
        const eligibility = current.eligibility ?? createEmptyEligibility();
        return {
          ...prev,
          scholarships: patchFirstScholarship(prev, { eligibility: { ...eligibility, ...patch } }),
        };
      });
    },
    [setClassDraft],
  );

  return {
    addScheduleRow,
    removeScheduleRow,
    updateScheduleRow,
    activeTimetable,
    addPeriodRow,
    removePeriodRow,
    updatePeriodRow,
    activeScholarship,
    updateScholarship,
    updateEligibility,
  };
}
