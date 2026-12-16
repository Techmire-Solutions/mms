import React, { useMemo, useState } from "react";
import { Plus, GraduationCap } from "lucide-react";
import { type Session, type Class } from "../../lib/sessionsData";
import { useTranslation } from "@mms/fe-core/i18n";
import { useAcademicTerms } from "../../host/useAcademicTerms";
import { useFacultyByIds } from "../../host/facultyCollection";
import { collectFacultyIdsFromClasses } from "@mms/fe-core/lib/registryResolve";
import {
  assignClassFaculty,
  resolveClassFacultyId,
  resolveClassFacultyName,
} from "../../host/facultyAssignment";
import { Button } from "@mms/ui";
import { EmptyState } from "@mms/ui";
import { SectionHeader } from "@mms/ui";
import { useMessageComposerState } from "../../host/useMessageComposerState";
import { ConfirmAlertDialog } from "@mms/fe-core/components/ConfirmAlertDialog";
import { ClassCard } from "./ClassCard";
import { ClassModal } from "./ClassModal";
import { createClassCreationSeed } from "./class-detail/classCreationDefaults";

import { isSessionStructureLocked } from "@mms/contracts";
import { createCopyDraft } from "@mms/fe-core/forms";
import { notify } from "@mms/fe-core/notify";
import { SessionStructureLockContext } from "./sessionStructureLock";
import { TenantMessageComposerLauncher } from "../../host/TenantMessageComposerLauncher";

interface ClassesTabProps {
  session: Session;
  onUpdate: (session: Session) => void | Promise<void>;
  canWrite: boolean;
}

/**
 * Create-mode overrides for a NEW class, spread over `EMPTY_CLASS` by `useClassDetailDraft`.
 *
 * The first class of a session gets the standard blank form; every later class is pre-filled from
 * the most recently created one (`createClassCreationSeed`) so the operator only adjusts what
 * differs. `session.classes` is append-ordered, so the last entry is the newest class. The
 * fresh class id and child ids are minted downstream, so the seed carries no persisted identity.
 */
function buildNewClassDraft(classes: readonly Class[]): Partial<Class> {
  const latest = classes.length > 0 ? classes[classes.length - 1] : null;
  const {
    id: _id,
    fees: _fees,
    schedules: _schedules,
    budgets: _budgets,
    discounts: _discounts,
    timetables: _timetables,
    refreshments: _refreshments,
    scholarships: _scholarships,
    sections: _sections,
    ...seed
  } = createClassCreationSeed(
    latest,
    classes.map((sessionClass) => sessionClass.name),
  );
  return seed;
}

/**
 * ClassesTab Component
 *
 * Renders the classes tab for a session, allowing managing individual classes.
 */
export function ClassesTab({ session, onUpdate, canWrite }: ClassesTabProps) {
  const { t } = useTranslation();
  const terms = useAcademicTerms();
  const locked = isSessionStructureLocked(session.status);
  const lockContext = useMemo(
    () => ({ locked, savedClassIds: new Set((session.classes ?? []).map((cls) => cls.id)) }),
    [locked, session.classes],
  );
  const facultyIds = (() => collectFacultyIdsFromClasses(session.classes))();
  const { data: facultyMembers = [] } = useFacultyByIds(facultyIds);
  const { messagingTarget, openComposer, closeComposer } = useMessageComposerState();
  const [showModal, setShowModal] = useState(false);
  const [classBeingEdited, setClassBeingEdited] = useState<Class | null>(null);
  const [copyClassDraft, setCopyClassDraft] = useState<Partial<Class> | null>(null);
  const [seededFromName, setSeededFromName] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Class | null>(null);
  const [saving, setSaving] = useState(false);
  const deletePendingRef = React.useRef(false);

  const handleClassMessage = (channel: "sms" | "whatsapp" | "email", sessionClass: Class) => {
    const assignedFacultyId = resolveClassFacultyId(sessionClass);
    const assignedFaculty = facultyMembers.find((f: any) => f.id === assignedFacultyId);
    const fallbackName = resolveClassFacultyName(sessionClass) || sessionClass.name;
    const recipientName =
      (assignedFaculty ? assignedFaculty.name : fallbackName) || t("sessions.classes.fallbackName");
    const phoneStr: string = assignedFaculty?.phone ?? "";
    const emailStr: string | undefined = assignedFaculty?.email ?? undefined;
    openComposer(channel, [
      { id: sessionClass.id, name: recipientName, phone: phoneStr, email: emailStr },
    ]);
  };

  const handleSave = async (sessionClass: Class) => {
    const assignedFacultyId = resolveClassFacultyId(sessionClass);
    const facultyFields = assignClassFaculty(assignedFacultyId);
    const updatedClass = { ...sessionClass, ...facultyFields };

    const classes = session.classes || [];
    const existing = classes.find((classItem) => classItem.id === updatedClass.id);
    const updatedClasses = existing
      ? classes.map((classItem) => (classItem.id === updatedClass.id ? updatedClass : classItem))
      : [...classes, updatedClass];
    setSaving(true);
    try {
      await onUpdate({ ...session, classes: updatedClasses });
      setShowModal(false);
      setClassBeingEdited(null);
      setCopyClassDraft(null);
      setSeededFromName(null);
      return true;
    } catch {
      // The update handler already surfaced the error; keep the editor open to retry.
      return false;
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    deletePendingRef.current = true;
    try {
      await onUpdate({
        ...session,
        classes: session.classes.filter((classItem) => classItem.id !== deleteTarget.id),
      });
      setDeleteTarget(null);
    } catch {
      // Keep the confirmation open; the update handler toasted the failure.
    } finally {
      deletePendingRef.current = false;
    }
  };

  const createClass = () => {
    const classes = session.classes ?? [];
    const latest = classes.length > 0 ? classes[classes.length - 1] : null;
    setClassBeingEdited(null);
    setCopyClassDraft(buildNewClassDraft(classes));
    setSeededFromName(latest?.name ?? null);
    setShowModal(true);
  };

  const handleEdit = (sessionClass: Class) => {
    setCopyClassDraft(null);
    setSeededFromName(null);
    setClassBeingEdited(sessionClass);
    setShowModal(true);
  };

  const handleCopy = (sessionClass: Class) => {
    setClassBeingEdited(null);
    setSeededFromName(sessionClass.name);
    const copy = createCopyDraft(sessionClass, { omitKeys: ["enrolled"] });
    copy.facultyRoles = (sessionClass.facultyRoles ?? []).map((role) => ({
      ...role,
      id: crypto.randomUUID(),
      members: (role.members ?? []).map((member) => ({
        ...member,
        id: crypto.randomUUID(),
      })),
    }));
    setCopyClassDraft(copy);
    setShowModal(true);
  };

  return (
    <section
      aria-label={t("sessions.classes.ariaLabel", { classes: terms.class.plural })}
      className="space-y-4"
    >
      <SectionHeader
        noMargin
        title={t("sessions.classes.count", {
          count: session.classes?.length || 0,
          classes: terms.class.plural,
        })}
        actions={
          canWrite && (
            <Button
              onClick={createClass}
              className="flex min-h-11 w-full items-center justify-center gap-1.5 rounded-lg bg-primary px-3.5 py-2 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90 sm:w-auto"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" /> {terms.class.singular}
            </Button>
          )
        }
      />

      {!session.classes || session.classes.length === 0 ? (
        <EmptyState
          variant="dashed"
          icon={GraduationCap}
          title={t("sessions.classes.emptyTitle", { classes: terms.class.plural })}
          description={t("sessions.classes.emptySubtitle", { class: terms.class.singular })}
          action={
            canWrite ? (
              <Button type="button" size="sm" className="min-h-11" onClick={createClass}>
                <Plus className="size-4" aria-hidden="true" /> {terms.class.singular}
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {session.classes.map((sessionClass) => (
            <ClassCard
              key={sessionClass.id}
              sessionClass={sessionClass}
              faculty={facultyMembers}
              onEdit={handleEdit}
              onCopy={handleCopy}
              onDelete={() =>
                locked
                  ? notify.warning(
                      t("sessions.lock.blocked", { fields: t("sessions.lock.field.classRemoved") }),
                    )
                  : setDeleteTarget(sessionClass)
              }
              onMessage={handleClassMessage}
              canWrite={canWrite}
              canDelete={!locked}
            />
          ))}
        </div>
      )}

      <SessionStructureLockContext.Provider value={lockContext}>
        <ClassModal
          open={showModal}
          sessionClass={classBeingEdited}
          initialDraft={copyClassDraft}
          seededFromName={seededFromName}
          sessionBaseFee={session.baseFee}
          sessionCurrency={session.currency}
          onClose={() => {
            if (!saving) {
              setShowModal(false);
              setClassBeingEdited(null);
              setCopyClassDraft(null);
              setSeededFromName(null);
            }
          }}
          onSave={handleSave}
          saving={saving}
        />
      </SessionStructureLockContext.Provider>

      {canWrite && (
        <TenantMessageComposerLauncher messagingTarget={messagingTarget} onClose={closeComposer} />
      )}
      <ConfirmAlertDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open && !deletePendingRef.current) setDeleteTarget(null);
        }}
        title={t("sessions.classes.confirmDeleteTitle", { class: terms.class.singular })}
        description={t("sessions.classes.confirmDeleteDescription", {
          name: deleteTarget?.name ?? "",
        })}
        confirmLabel={t("common.delete")}
        destructive
        onConfirm={() => {
          void handleDelete();
        }}
      />
    </section>
  );
}
