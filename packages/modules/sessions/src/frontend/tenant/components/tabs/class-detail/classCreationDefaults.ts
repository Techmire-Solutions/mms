import { getClassPrimaryFaculty } from "@mms/contracts";
import type { Class } from "../../../lib/sessionsData";
import { EMPTY_CLASS } from "./classDetailDraftDefaults";

/** Class-name column limit (`session_classes.name` is varchar(255)). */
const CLASS_NAME_MAX = 255;

const normalizeName = (name: string) => name.trim().replace(/\s+/g, " ").toLowerCase();

/**
 * A class name that the session's unique index accepts. The DB uniqueness is on the trimmed,
 * single-spaced, lower-cased name, so the same normalization is used here; a numeric suffix is
 * appended (`Class A` → `Class A 2`, `Class 2` → `Class 3`) because the seed copies the most
 * recently created class and its name is by definition already taken.
 */
export function suggestUniqueClassName(base: string, existingNames: readonly string[]): string {
  const clean = base.trim().replace(/\s+/g, " ").slice(0, CLASS_NAME_MAX) || "Class";
  const taken = new Set(existingNames.map(normalizeName).filter(Boolean));
  if (!taken.has(normalizeName(clean))) return clean;

  const numbered = /^(.*\S)\s+(\d+)$/.exec(clean);
  const stem = numbered ? numbered[1] : clean;
  let next = numbered ? Number(numbered[2]) + 1 : 2;
  for (;;) {
    const suffix = ` ${next}`;
    // Truncate the stem before appending: slicing the whole candidate would return the original
    // (taken) 255-character name forever.
    const candidate = `${stem.slice(0, Math.max(1, CLASS_NAME_MAX - suffix.length))}${suffix}`;
    if (!taken.has(normalizeName(candidate))) return candidate;
    next += 1;
  }
}

/**
 * Draft for a NEW class in a session.
 *
 * - The first class of a session gets the standard blank form (`EMPTY_CLASS`).
 * - Every later class is pre-filled from the most recently created class in that session so the
 *   operator only adjusts what differs (fees, age range, teacher, schedule…). Every field stays
 *   editable before saving.
 *
 * Fresh ids are minted for the class and every nested row (fees, schedules, budgets, discounts,
 * timetables + periods, refreshments, scholarships + eligibility, sections): the persist layer
 * upserts children by id, so reusing the source ids would overwrite the previous class's rows.
 * Derived/identity values (`enrolled`, section class-teacher/enrolled projections) are cleared.
 */
export function createClassCreationSeed(
  latest: Class | null | undefined,
  existingNames: readonly string[],
): Class {
  const classId = crypto.randomUUID();
  if (!latest) return { ...EMPTY_CLASS, id: classId };
  const newId = () => crypto.randomUUID();

  const facultyRoles = (latest.facultyRoles ?? []).map((role) => ({
    ...role,
    id: newId(),
    members: (role.members ?? []).map((member) => ({ ...member, id: newId() })),
  }));
  const primaryFaculty = getClassPrimaryFaculty(facultyRoles);

  const timetables: Class["timetables"] = (latest.timetables ?? []).map((timetable) => {
    const timetableId = newId();
    return {
      ...timetable,
      id: timetableId,
      classId,
      periods: (timetable.periods ?? []).map((period) => ({
        ...period,
        id: newId(),
        timetableId,
      })),
    };
  });

  return {
    ...EMPTY_CLASS,
    id: classId,
    name: suggestUniqueClassName(latest.name, existingNames),
    gender: latest.gender,
    ageCalculationDate: latest.ageCalculationDate ?? "",
    minAge: latest.minAge,
    maxAge: latest.maxAge,
    maxStudents: latest.maxStudents,
    enrolled: 0,
    enrollmentDeadline: latest.enrollmentDeadline ?? "",
    dropDeadline: latest.dropDeadline ?? "",
    status: latest.status,
    facultyId: primaryFaculty?.facultyId ?? latest.facultyId ?? "",
    facultyName: primaryFaculty?.facultyName ?? latest.facultyName ?? "",
    facultyRoles,
    room: latest.room ?? "",
    programId: latest.programId ?? "",
    fees: (latest.fees ?? []).map((fee) => ({ ...fee, id: newId(), classId })),
    schedules: (latest.schedules ?? []).map((schedule) => ({
      ...schedule,
      id: newId(),
      classId,
    })),
    budgets: (latest.budgets ?? []).map((budget) => ({ ...budget, id: newId(), classId })),
    discounts: (latest.discounts ?? []).map((discount) => ({
      ...discount,
      id: newId(),
      classId,
    })),
    refreshments: (latest.refreshments ?? []).map((refreshment) => ({
      ...refreshment,
      id: newId(),
      classId,
    })),
    scholarships: (latest.scholarships ?? []).map((scholarship) => {
      const eligibility = scholarship.eligibility
        ? { ...scholarship.eligibility, id: newId() }
        : undefined;
      return {
        ...scholarship,
        id: newId(),
        classId,
        ...(eligibility
          ? { eligibility, scholarshipEligibilityId: eligibility.id }
          : { scholarshipEligibilityId: undefined }),
      };
    }),
    timetables,
    sections: (latest.sections ?? []).map((section) => ({
      id: newId(),
      classId,
      name: section.name,
      capacity: section.capacity,
      room: section.room ?? "",
      status: section.status ?? "active",
    })),
  };
}
