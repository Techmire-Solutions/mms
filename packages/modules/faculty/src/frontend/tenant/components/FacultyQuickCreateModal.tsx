import React, { Suspense, lazy } from "react";
import { useTranslation } from "@mms/fe-core/i18n";
import { assertContractOk } from "@mms/fe-core/api/contractError";
import { notify } from "@mms/fe-core/notify";
import { ModuleOverlayLoadingFallback } from "@mms/fe-core/components/ModuleOverlayLoadingChrome";
import type { Faculty, FacultyRecord } from "@mms/contracts";
import { useFacultyMutations } from "../hooks/useFaculty";

const FacultyForm = lazy(() =>
  import("./FacultyForm").then((module) => ({ default: module.FacultyForm })),
);

export interface FacultyQuickCreateModalProps {
  open: boolean;
  contextLabel?: string;
  onClose: () => void;
  /** Called with the saved record so the caller can assign it immediately. */
  onCreated: (faculty: Faculty) => void;
}

/**
 * Add-new-Faculty overlay for callers outside the Faculty module. It uses the exact
 * FacultyForm (contact, employment, designations, duplicate checks, user account) and the
 * normal create mutation, so the new record lands in the Faculty directory and is invalidated
 * for every directory consumer.
 */
export function FacultyQuickCreateModal({
  open,
  contextLabel,
  onClose,
  onCreated,
}: FacultyQuickCreateModalProps): React.JSX.Element | null {
  const { t } = useTranslation();
  const { createFaculty } = useFacultyMutations();

  if (!open) return null;

  const handleSave = async (facultyToSave: Faculty): Promise<void> => {
    const response = await createFaculty.mutateAsync({
      body: facultyToSave as FacultyRecord,
    });
    assertContractOk(response, t("faculty.toast.saveFailed"));
    notify.success(t("faculty.toast.created"));
    const raw = response.body as unknown;
    let saved: Faculty = facultyToSave;
    if (raw && typeof raw === "object") {
      const envelope = raw as Record<string, unknown>;
      saved = (envelope.faculty ?? envelope.facultyMember ?? envelope) as Faculty;
    }
    onCreated(saved);
  };

  return (
    <Suspense fallback={<ModuleOverlayLoadingFallback size="xl" />}>
      <FacultyForm priority contextLabel={contextLabel} onClose={onClose} onSave={handleSave} />
    </Suspense>
  );
}
