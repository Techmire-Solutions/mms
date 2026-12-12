import { useState } from "react";
import { todayISO, type Student } from "@mms/contracts";
import { apiContract } from "@mms/fe-core/api/tsRest";
import { createCopyDraft } from "@mms/fe-core/forms";

/** Create/edit Student form overlay state for Students Work. */
export function useStudentsPageFormState() {
  const [showStudentForm, setShowStudentForm] = useState(false);
  const [editStudent, setEditStudent] = useState<Student | null>(null);
  const [copyStudentDraft, setCopyStudentDraft] = useState<Partial<Student> | null>(null);

  const openCreateForm = () => {
    setCopyStudentDraft(null);
    setEditStudent(null);
    setShowStudentForm(true);
  };

  const openEditForm = (studentToEdit: Student) => {
    setCopyStudentDraft(null);
    setEditStudent(studentToEdit);
    setShowStudentForm(true);
  };

  const openCopyForm = async (studentToCopy: Student) => {
    const id = String(studentToCopy.id);
    let source: Student = studentToCopy;
    try {
      const res = await apiContract.students.resolve({ body: { ids: [id] } });
      const resolved = (res.body as { students?: Student[] } | null)?.students?.[0];
      if (resolved) source = resolved;
    } catch {
      // Fall back to the list row if resolve fails.
    }
    const draft = createCopyDraft(source, {
      omitKeys: [
        "grNumber",
        "contactId",
        "name",
        "gender",
        "dob",
        "phone",
        "email",
        "city",
        "cnic",
        "avatar",
        "enrolledSessions",
        "enrollmentDate",
        "studentId",
        "fatherContactId",
        "motherContactId",
        "guardianContactId",
        "fatherName",
        "motherName",
        "guardianName",
        "discountType",
        "discountPct",
        "registrationType",
      ],
      overrides: {
        status: "active",
        registeredDate: todayISO(),
      },
    });
    setEditStudent(null);
    setCopyStudentDraft(draft);
    setShowStudentForm(true);
  };

  const closeStudentForm = () => {
    setShowStudentForm(false);
    setEditStudent(null);
    setCopyStudentDraft(null);
  };

  return {
    showStudentForm,
    editStudent,
    copyStudentDraft,
    setEditStudent,
    openCreateForm,
    openEditForm,
    openCopyForm,
    closeStudentForm,
  };
}
