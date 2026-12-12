import { useCallback, useMemo, useState } from "react";
import { useContactById } from "../host/contacts";
import { useFacultyLinkedContactIds, useFacultyNextEmployeeId } from "./useFaculty";
import {
  type FacultyMember,
  type FacultySettings,
  type FieldDefinition,
  getContactQualification,
  getContactSpecialization,
} from "@mms/contracts";
import {
  DEFAULT_USER_ACCOUNT_DRAFT,
  extractEmployeeId,
  getInitialFacultyDraft,
  facultyDraftSnapshot,
} from "../lib/facultyFormDraft";
import type { FacultyUserAccountDraft } from "../components/FacultyUserAccountSection";

export interface UseFacultyDraftStateInput {
  faculty?: FacultyMember;
  initialDraft?: Partial<FacultyMember>;
  defaultSpecialization: string;
  autoGenerateId: boolean;
  idPrefix: string;
  settings: FacultySettings;
  /** Workspace-local today for new effective dates. */
  today?: string;
}

function buildInitialDraft({
  faculty,
  initialDraft,
  defaultSpecialization,
  settings,
  today,
}: Pick<
  UseFacultyDraftStateInput,
  "faculty" | "initialDraft" | "defaultSpecialization" | "settings" | "today"
>): Partial<FacultyMember> {
  return getInitialFacultyDraft({
    faculty: faculty ?? (initialDraft as FacultyMember | undefined),
    defaultSpecialization,
    fields: settings.fields as Record<string, FieldDefinition[]> | undefined,
    today,
  });
}

export function useFacultyDraftState({
  faculty,
  initialDraft,
  defaultSpecialization,
  autoGenerateId,
  idPrefix,
  settings,
  today,
}: UseFacultyDraftStateInput) {
  // Seed both states from ONE draft build — the baseline snapshot must be the
  // snapshot of the exact draft the form starts from.
  const [facultyDraft, setFacultyDraft] = useState<Partial<FacultyMember>>(() =>
    buildInitialDraft({ faculty, initialDraft, defaultSpecialization, settings, today }),
  );
  const [baselineSnapshot, setBaselineSnapshot] = useState(() =>
    facultyDraftSnapshot(facultyDraft),
  );
  const [userAccountDraft, setUserAccountDraft] = useState<FacultyUserAccountDraft>(
    DEFAULT_USER_ACCOUNT_DRAFT,
  );
  const [prevFacultyId, setPrevFacultyId] = useState(faculty?.id ?? null);
  const [prevDefaultSpec, setPrevDefaultSpec] = useState(defaultSpecialization);

  const facultyId = faculty?.id ?? null;
  if (prevFacultyId !== facultyId) {
    // Record identity changed (edit A → create, or edit A → edit B): full re-seed.
    setPrevFacultyId(facultyId);
    setPrevDefaultSpec(defaultSpecialization);
    const nextDraft = buildInitialDraft({ faculty, defaultSpecialization, settings, today });
    setFacultyDraft(nextDraft);
    setBaselineSnapshot(facultyDraftSnapshot(nextDraft));
    setUserAccountDraft(DEFAULT_USER_ACCOUNT_DRAFT);
  } else if (prevDefaultSpec !== defaultSpecialization) {
    // Async Setup defaults arrived: fill the field only while the draft is
    // untouched, never overwrite what the user already typed.
    setPrevDefaultSpec(defaultSpecialization);
    setFacultyDraft((prev) =>
      prev.specialization ? prev : { ...prev, specialization: defaultSpecialization },
    );
  }

  const updateDraft = useCallback((patch: Partial<FacultyMember>) => {
    setFacultyDraft((prev) => ({ ...prev, ...patch }));
  }, []);

  // Memoised: the draft only changes on edit, but the form re-renders for other
  // reasons too (query ticks, linked-contact hydration) and stringifying the whole
  // draft on every render is wasted work.
  const draftSnapshot = useMemo(() => facultyDraftSnapshot(facultyDraft), [facultyDraft]);
  const isDirty = draftSnapshot !== baselineSnapshot || userAccountDraft.enabled;

  const { data: linkedContact } = useContactById(
    facultyDraft.contactId ? String(facultyDraft.contactId) : undefined,
    Boolean(facultyDraft.contactId),
  );

  const [syncedContactId, setSyncedContactId] = useState<string | null>(null);
  const currentContactId = linkedContact ? String(linkedContact.id) : null;
  if (currentContactId && currentContactId !== syncedContactId) {
    setSyncedContactId(currentContactId);
    const qual = getContactQualification(linkedContact);
    const spec = getContactSpecialization(linkedContact);
    const nextQual = qual || facultyDraft.qualification || "";
    const nextSpec = spec || facultyDraft.specialization || "";
    if (facultyDraft.qualification !== nextQual || facultyDraft.specialization !== nextSpec) {
      setFacultyDraft((prev) => ({ ...prev, qualification: nextQual, specialization: nextSpec }));
    }
  }

  const { data: linkedFacultyContactIds = [] } = useFacultyLinkedContactIds(
    faculty?.id ? String(faculty.id) : undefined,
  );

  const {
    data: nextEmployeeId,
    refetch: refetchNextEmployeeId,
    isFetching: isFetchingNextEmployeeId,
  } = useFacultyNextEmployeeId({
    prefix: idPrefix,
    template: settings.idTemplate,
    digits: settings.employeeIdSequenceDigits ?? settings.idDigits,
    startSeq: settings.idStartSeq,
    restartAnnually: settings.idRestartAnnually,
    enabled: !faculty?.id && autoGenerateId,
  });

  const [syncedEmployeeId, setSyncedEmployeeId] = useState<string | null>(null);
  const resolvedEmployeeId =
    !faculty?.id && autoGenerateId ? extractEmployeeId(nextEmployeeId) : null;
  if (resolvedEmployeeId && !facultyDraft.employeeId && resolvedEmployeeId !== syncedEmployeeId) {
    setSyncedEmployeeId(resolvedEmployeeId);
    const nextDraft = { ...facultyDraft, employeeId: resolvedEmployeeId };
    setFacultyDraft(nextDraft);
    setBaselineSnapshot(facultyDraftSnapshot(nextDraft));
  }

  const handleRegenerateEmployeeId = useCallback(async () => {
    const res = await refetchNextEmployeeId();
    const nextId = extractEmployeeId(res.data);
    if (nextId) setFacultyDraft((prev) => ({ ...prev, employeeId: nextId }));
  }, [refetchNextEmployeeId]);

  return {
    facultyDraft,
    setFacultyDraft,
    baselineSnapshot,
    setBaselineSnapshot,
    updateDraft,
    isDirty,
    userAccountDraft,
    setUserAccountDraft,
    linkedContact,
    linkedFacultyContactIds,
    nextEmployeeId,
    isFetchingNextEmployeeId,
    handleRegenerateEmployeeId,
  };
}
