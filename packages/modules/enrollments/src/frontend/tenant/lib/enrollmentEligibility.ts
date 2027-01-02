import {
  ageOnDate,
  evaluateEligibility,
  remainingSeats,
  staffEligibilityReasons,
  studentsShareFamily,
  type EligibilityInput,
  type EligibilityReason,
} from "@mms/contracts";
import type { Student } from "@mms/contracts";

import type { Session, Class } from "@mms/contracts";

import { normalizeGenderKey } from "@mms/ui/app/genderUi";

/**
 * Presentation adapter over the shared eligibility rule (`@mms/contracts` `evaluateEligibility`).
 *
 * The age, gender and seat rules live in `@mms/contracts` so public registration, staff enrollment
 * and promotion all decide the same way. This module only turns that verdict into the wizard
 * check rows, and adds the two checks the shared rule has no inputs for: duplicate enrollment
 * and sibling detection.
 */
export interface CheckResult {
  id: string;
  label: string;
  status: "pass" | "fail" | "warn";
  detail: string;
}

/** Legacy class rows carry `ageMin` / `ageMax` / `capacity` aliases alongside the current names. */
interface LegacyClassBounds {
  minAge?: number;
  ageMin?: number;
  maxAge?: number;
  ageMax?: number;
  capacity?: number;
}

/** Today as `YYYY-MM-DD` in the viewer timezone. */
function todayIso(): string {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
}

/** Resolved age bounds; 0 means no limit on that side, as on the server. */
export function classAgeBounds(targetClass: Class | null): { minAge: number; maxAge: number } {
  const bounds = targetClass as LegacyClassBounds | null;
  return {
    minAge: bounds?.minAge || bounds?.ageMin || 0,
    maxAge: bounds?.maxAge || bounds?.ageMax || 0,
  };
}

/**
 * The same inputs the server uses when it saves an enrollment, so the wizard never lets a student
 * through that the server then refuses. Age counts on the class's age day, then the session start.
 */
function eligibilityInput(
  student: Partial<Student>,
  session: Session,
  targetClass: Class | null,
): EligibilityInput {
  const legacy = targetClass as (Class & LegacyClassBounds) | null;
  return {
    applicant: { dateOfBirth: student.dob ?? null, gender: student.gender ?? null },
    cls: {
      gender: targetClass?.gender ?? null,
      ...classAgeBounds(targetClass),
      maxStudents: targetClass?.maxStudents || legacy?.capacity || 0,
      enrolled: targetClass?.enrolled ?? 0,
      ageCalculationDate: targetClass?.ageCalculationDate || null,
    },
    // Session state is enforced by the server with the staff (draft-allowed) rules.
    session: { status: "open", startDate: session.startDate || null },
    asOf: todayIso(),
  };
}

/** Rules that stop a staff enrollment; a missing birth date or session state does not. */
type BlockingReason = Exclude<EligibilityReason, "dob_missing" | "session_not_open">;

/** Why the server would refuse this student in this class; empty when it would accept. */
export function classIneligibleReasons(
  student: Partial<Student>,
  session: Session,
  targetClass: Class,
): BlockingReason[] {
  const { applicant, ...rest } = eligibilityInput(student, session, targetClass);
  return staffEligibilityReasons({
    student: { dob: applicant.dateOfBirth, gender: applicant.gender },
    ...rest,
  }).filter(
    (reason): reason is BlockingReason => reason !== "dob_missing" && reason !== "session_not_open",
  );
}

export function calculateAgeFromDob(dob: string): number {
  return Math.max(0, ageOnDate(dob, todayIso()) ?? 0);
}

export function studentMatchesClassGender(
  studentGender: string | null | undefined,
  classGender: string,
): boolean {
  const requirement = classGender.trim().toLowerCase();
  return (
    requirement === "any" ||
    requirement === "mixed" ||
    normalizeGenderKey(studentGender) === requirement
  );
}

/** First class that accepts the student, with a free seat if possible; else the first class. */
export function suggestClass(student: Partial<Student>, session: Session): Class | null {
  const accepting = session.classes.filter(
    (candidate) => classIneligibleReasons(student, session, candidate).length === 0,
  );
  return (
    accepting.find(
      (candidate) => remainingSeats(eligibilityInput(student, session, candidate).cls) !== 0,
    ) ??
    accepting[0] ??
    session.classes[0] ??
    null
  );
}

/** Age row, derived from the age the shared rule measured. */
function ageCheck(
  student: Partial<Student>,
  targetClass: Class | null,
  age: number | null,
): CheckResult {
  if (!student.dob) {
    return {
      id: "age",
      label: "Age Eligibility",
      status: "warn",
      detail: "Date of birth not set — cannot verify age.",
    };
  }
  const { minAge, maxAge } = classAgeBounds(targetClass);
  const resolved = age ?? calculateAgeFromDob(student.dob);
  const range = maxAge > 0 ? `${minAge}–${maxAge}` : `${minAge}+`;
  return resolved < minAge || (maxAge > 0 && resolved > maxAge)
    ? {
        id: "age",
        label: "Age Eligibility",
        status: "fail",
        detail: `Student is ${resolved} yrs old. Class requires age ${range}.`,
      }
    : {
        id: "age",
        label: "Age Eligibility",
        status: "pass",
        detail: `Age ${resolved} is within allowed range (${range}).`,
      };
}

/** Seat row, derived from the shared seat calculation. */
function capacityCheck(targetClass: Class | null, seatsLeft: number | null): CheckResult {
  if (!targetClass) {
    return {
      id: "capacity",
      label: "Class Capacity",
      status: "fail",
      detail: "No class assigned/available.",
    };
  }
  const legacy = targetClass as Class & LegacyClassBounds;
  const maxCapacity = targetClass.maxStudents || legacy.capacity || 0;
  if (seatsLeft === null) {
    return {
      id: "capacity",
      label: "Class Capacity",
      status: "pass",
      detail: "This class has no seat limit.",
    };
  }
  const spotsLeft = seatsLeft;
  if (spotsLeft <= 0) {
    return {
      id: "capacity",
      label: "Class Capacity",
      status: "fail",
      detail: `Class is full (${targetClass.enrolled ?? 0}/${maxCapacity} students).`,
    };
  }
  return spotsLeft <= 3
    ? {
        id: "capacity",
        label: "Class Capacity",
        status: "warn",
        detail: `Only ${spotsLeft} spots remaining.`,
      }
    : {
        id: "capacity",
        label: "Class Capacity",
        status: "pass",
        detail: `${spotsLeft} of ${maxCapacity} spots available.`,
      };
}

/**
 * @param family Students linked to the same parent or guardian; null while they are unknown, which
 *   leaves the sibling row out instead of claiming there is no sibling.
 */
export function runFullEligibility(
  student: Partial<Student>,
  session: Session,
  targetClass: Class | null,
  family: Student[] | null,
): CheckResult[] {
  const input = eligibilityInput(student, session, targetClass);
  const verdict = evaluateEligibility(input);

  const genderMismatch = verdict.reasons.includes("gender_mismatch");
  const checks: CheckResult[] = [
    ageCheck(student, targetClass, verdict.ageOnDate),
    targetClass && genderMismatch
      ? {
          id: "gender",
          label: "Gender Match",
          status: "fail",
          detail: `Class is ${targetClass.gender}-only. Student is ${student.gender}.`,
        }
      : {
          id: "gender",
          label: "Gender Match",
          status: "pass",
          detail: `Gender matches class requirement.`,
        },
    capacityCheck(targetClass, targetClass ? remainingSeats(input.cls) : null),
  ];

  const isEnrolled = student.enrolledSessions && student.enrolledSessions.includes(session.id);
  checks.push(
    isEnrolled
      ? {
          id: "duplicate",
          label: "Duplicate Enrollment",
          status: "fail",
          detail: "Student is already enrolled in this session.",
        }
      : {
          id: "duplicate",
          label: "Duplicate Enrollment",
          status: "pass",
          detail: "Student is not already enrolled in this session.",
        },
  );

  if (!family) return checks;
  const hasSibling = family.some(
    (candidate) =>
      String(candidate.id) !== String(student.id) &&
      candidate.status === "active" &&
      studentsShareFamily(student, candidate),
  );
  checks.push(
    hasSibling
      ? {
          id: "sibling",
          label: "Sibling Connection",
          status: "pass",
          detail: "Active sibling detected. Sibling discount eligible.",
        }
      : {
          id: "sibling",
          label: "Sibling Connection",
          status: "warn",
          detail: "No active sibling detected in the system.",
        },
  );

  return checks;
}
