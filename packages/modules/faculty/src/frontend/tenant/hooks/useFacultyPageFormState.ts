import { useState } from "react";
import { todayISO, type Faculty } from "@mms/contracts";
import { apiContract } from "@mms/fe-core/api/tsRest";
import { createCopyDraft } from "@mms/fe-core/forms";

/** Create/edit Faculty form overlay state (Students-shaped page form state). */
export function useFacultyPageFormState() {
  const [showForm, setShowForm] = useState(false);
  const [editFaculty, setEditFaculty] = useState<Faculty | null>(null);
  const [copyFacultyDraft, setCopyFacultyDraft] = useState<Partial<Faculty> | null>(null);

  const openCreate = () => {
    setCopyFacultyDraft(null);
    setEditFaculty(null);
    setShowForm(true);
  };

  const openEdit = (facultyToEdit: Faculty) => {
    setCopyFacultyDraft(null);
    setEditFaculty(facultyToEdit);
    setShowForm(true);
  };

  const openCopy = async (facultyToCopy: Faculty) => {
    const id = String(facultyToCopy.id);
    let source: Faculty = facultyToCopy;
    try {
      const res = await apiContract.faculty.resolve({ body: { ids: [id] } });
      const resolved = (res.body as { faculty?: Faculty[] } | null)?.faculty?.[0];
      if (resolved) source = resolved;
    } catch {
      // Fall back to the list row if resolve fails.
    }
    const draft = createCopyDraft(source, {
      omitKeys: [
        "employeeId",
        "contactId",
        "userId",
        "employDesignationId",
        "name",
        "phone",
        "email",
        "gender",
        "avatar",
        "contact",
        "subordinates",
        "subordinateCount",
        "reportingFacultyName",
      ],
      overrides: {
        status: "active",
        employmentStartDate: todayISO(),
        designationStartDate: todayISO(),
      },
    });
    setEditFaculty(null);
    setCopyFacultyDraft(draft);
    setShowForm(true);
  };

  const close = () => {
    setShowForm(false);
    setEditFaculty(null);
    setCopyFacultyDraft(null);
  };

  return {
    showForm,
    editFaculty,
    copyFacultyDraft,
    setEditFaculty,
    setShowForm,
    openCreate,
    openEdit,
    openCopy,
    close,
  };
}
