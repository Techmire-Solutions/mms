import { STUDENTS_MODULE_MANIFEST, studentFamilyContactIds, type Student } from "@mms/contracts";
import { useStudentsContractList } from "../host/studentsCollection";

/**
 * Active students linked to the same father, mother or guardian. Null while they load or when the
 * lookup fails, so callers never report "no sibling" without having looked.
 */
export function useStudentFamily(student: Student | null | undefined): Student[] | null {
  const relatedContactIds = studentFamilyContactIds(student);
  const fatherName = student?.fatherName?.trim() ?? "";
  const enabled = relatedContactIds.length > 0 || fatherName !== "";
  const query = useStudentsContractList(
    {
      page: 1,
      limit: STUDENTS_MODULE_MANIFEST.maxPageSize,
      status: "active",
      relatedContactIds: relatedContactIds.join(",") || undefined,
      fatherName: fatherName || undefined,
      excludeId: student?.id ? String(student.id) : undefined,
    },
    enabled,
  ) as { data?: { body?: unknown }; isPlaceholderData?: boolean; isError?: boolean };
  if (!enabled) return student ? [] : null;
  if (query.isError || query.isPlaceholderData || !query.data) return null;
  return (query.data.body as { students?: Student[] } | null)?.students ?? [];
}
