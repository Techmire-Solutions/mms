import {
  studentsShareFamily,
  type DerivedStudentGuardianLinks,
  type Session,
  type Student,
} from "@mms/contracts";
import type { SiblingStudentItem } from "../components/StudentDetailSiblingsSection";

/**
 * Sibling candidates: other students sharing a linked father, mother or guardian,
 * or the father's name, enriched with their enrolled session names.
 */
export function buildStudentSiblings(
  student: Student,
  guardians: DerivedStudentGuardianLinks,
  allStudents: Student[],
  sessions: Session[],
): SiblingStudentItem[] {
  if (!student.id) return [];
  const family = { ...guardians, fatherName: guardians.fatherName || student.fatherName };

  const sessionNameById = new Map<string, string>();
  for (let i = 0; i < sessions.length; i++) {
    sessionNameById.set(sessions[i].id, sessions[i].name);
  }

  const matched: SiblingStudentItem[] = [];

  for (const other of allStudents) {
    if (String(other.id) === String(student.id)) continue;
    if (studentsShareFamily(family, other)) {
      const sessionNames: string[] = [];
      const enrolled = other.enrolledSessions;
      if (enrolled && enrolled.length > 0) {
        for (let i = 0; i < enrolled.length; i++) {
          const name = sessionNameById.get(enrolled[i]);
          if (name) sessionNames.push(name);
        }
      }

      matched.push({
        id: String(other.id),
        name: other.name || "",
        grNumber: other.grNumber,
        status: other.status,
        gender: other.gender,
        sessionNames,
      });
    }
  }

  return matched;
}
