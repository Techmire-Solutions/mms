import { useMemo, useState } from "react";
import { useFacultyContractList, useFacultyByIds } from "../../../host/facultyCollection";
import {
  FACULTY_MODULE_MANIFEST,
  formatFacultyDisplayName,
  type FacultyMember,
} from "@mms/contracts";
import { useTranslation } from "@mms/fe-core/i18n";
import { notify } from "@mms/fe-core/notify";
import type { Session, SessionFaculty } from "../../../lib/sessionsData";
import { COMMON_FACULTY_ROLES } from "./facultyManagementShared";

export function useFacultyManagementState(
  session: Session,
  onUpdate: (updatedSession: Session) => void | Promise<void>,
) {
  const { t } = useTranslation();
  const [modalOpen, setModalOpen] = useState(false);
  const [editingFaculty, setEditingFaculty] = useState<SessionFaculty | null>(null);
  const [facultyId, setFacultyId] = useState("");
  const [role, setRole] = useState("Lead Instructor");
  const [customRole, setCustomRole] = useState("");
  const [status, setStatus] = useState<"active" | "inactive">("active");
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const { data: facultyData, isLoading: facultyLoading } = useFacultyContractList(
    { page: 1, limit: FACULTY_MODULE_MANIFEST.maxPageSize, status: "active" },
    modalOpen,
  );

  const facultyList = useMemo(
    () => (facultyData?.body?.faculty ?? []) as FacultyMember[],
    [facultyData?.body?.faculty],
  );

  const selectedFacultyIds = facultyId ? [facultyId] : [];
  const { data: selectedFacultyData } = useFacultyByIds(selectedFacultyIds);
  const selectedFaculty = useMemo(
    () => (selectedFacultyData ?? []) as FacultyMember[],
    [selectedFacultyData],
  );

  const allFaculty = useMemo(() => {
    const map = new Map<string, FacultyMember>();
    for (const f of facultyList) {
      if (f?.id) map.set(String(f.id), f);
    }
    for (const f of selectedFaculty) {
      if (f?.id && !map.has(String(f.id))) {
        map.set(String(f.id), f);
      }
    }
    return Array.from(map.values());
  }, [facultyList, selectedFaculty]);

  // If the modal opened before the faculty list resolved, adopt the first
  // eligible member once it arrives instead of stranding an empty required
  // select. Render-phase adjustment (no effect-triggered cascading render).
  const firstFacultyId = allFaculty[0]?.id ? String(allFaculty[0].id) : "";
  const [prevFirstFacultyId, setPrevFirstFacultyId] = useState("");
  if (
    modalOpen &&
    !editingFaculty &&
    !facultyId &&
    !facultyLoading &&
    firstFacultyId &&
    firstFacultyId !== prevFirstFacultyId
  ) {
    setPrevFirstFacultyId(firstFacultyId);
    setFacultyId(firstFacultyId);
  }

  const handleOpenAdd = () => {
    setSaveError(null);
    setEditingFaculty(null);
    setFacultyId(allFaculty[0]?.id ? String(allFaculty[0].id) : "");
    setRole("Lead Instructor");
    setCustomRole("");
    setStatus("active");
    setModalOpen(true);
  };

  const handleOpenEdit = (item: SessionFaculty) => {
    setSaveError(null);
    setEditingFaculty(item);
    setFacultyId(item.facultyId || "");
    if (COMMON_FACULTY_ROLES.some((entry) => entry.value === item.role)) {
      setRole(item.role);
      setCustomRole("");
    } else {
      setRole("Custom");
      setCustomRole(item.role);
    }
    setStatus(item.status);
    setModalOpen(true);
  };

  const handleDelete = async (id: string) => {
    try {
      const updated = (session.faculty || []).filter((f) => f.id !== id);
      await onUpdate({ ...session, faculty: updated });
    } catch (error) {
      notify.error(t("sessions.faculty.saveError"), {
        description: error instanceof Error ? error.message : undefined,
      });
    }
  };

  const handleSave = async () => {
    setSaveError(null);
    setSaving(true);
    try {
      const selectedMember = allFaculty.find((f) => String(f.id) === String(facultyId));
      const resolvedName = selectedMember
        ? formatFacultyDisplayName(selectedMember) || editingFaculty?.facultyName || ""
        : editingFaculty?.facultyName || "";

      const finalRole = role === "Custom" ? customRole.trim() || "Lead Instructor" : role;
      const updatedFaculty = [...(session.faculty || [])];

      if (editingFaculty) {
        const index = updatedFaculty.findIndex((f) => f.id === editingFaculty.id);
        if (index >= 0) {
          updatedFaculty[index] = {
            ...editingFaculty,
            facultyId: facultyId || editingFaculty.facultyId,
            facultyName: resolvedName,
            role: finalRole,
            status,
          };
        }
      } else {
        const newEntry: SessionFaculty = {
          id: crypto.randomUUID(),
          sessionId: session.id,
          facultyId: facultyId || "unassigned",
          facultyName: resolvedName,
          role: finalRole,
          status,
        };
        updatedFaculty.push(newEntry);
      }

      await onUpdate({ ...session, faculty: updatedFaculty });
      setModalOpen(false);
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : t("sessions.faculty.saveError"));
    } finally {
      setSaving(false);
    }
  };

  const changeFacultyId = (value: string) => {
    setFacultyId(value);
    setSaveError(null);
  };
  const changeRole = (value: string) => {
    setRole(value);
    setSaveError(null);
  };
  const changeCustomRole = (value: string) => {
    setCustomRole(value);
    setSaveError(null);
  };
  const changeStatus = (value: "active" | "inactive") => {
    setStatus(value);
    setSaveError(null);
  };

  return {
    modalOpen,
    setModalOpen,
    editingFaculty,
    facultyId,
    setFacultyId: changeFacultyId,
    role,
    setRole: changeRole,
    customRole,
    setCustomRole: changeCustomRole,
    status,
    setStatus: changeStatus,
    saving,
    saveError,
    allFaculty,
    facultyLoading,
    handleOpenAdd,
    handleOpenEdit,
    handleDelete,
    handleSave,
  };
}
