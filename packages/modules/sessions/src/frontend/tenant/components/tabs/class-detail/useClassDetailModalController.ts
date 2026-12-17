import { useCallback, useMemo, useState } from "react";
import type { FacultyMember } from "@mms/contracts";
import { useTranslation } from "@mms/fe-core/i18n";
import { useDirtySnapshot } from "@mms/fe-core/forms/useDirtySnapshot";
import { mapApiFormError } from "@mms/fe-core/forms/serverFormErrors";
import { scrollAndFocusFirstError } from "@mms/fe-core/forms/formAutoScroll";
import { useFacultyByIds, useFacultyDirectory } from "../../../host/facultyCollection";
import { getSessionsHost } from "../../../host";
import type { Class } from "../../../lib/sessionsData";
import {
  CLASS_DETAIL_TABS,
  classErrorDisclosure,
  classErrorElementId,
  classErrorTab,
  wrapDraftActionsWithErrorClear,
  type ClassDetailDisclosureId,
  type ClassDetailTabId,
  useClassDetailDraft,
} from "./index";
import { validateClassDraft } from "./classDetailValidation";
import { normalizeClassFacultyRolesForSave } from "./useClassFacultyRoles";

function hasAdmissionRulesConfigured(source: Partial<Class> | null | undefined): boolean {
  if (!source) return false;
  return Boolean(
    (source.minAge ?? 0) > 0 ||
    (source.maxAge ?? 0) > 0 ||
    (source.maxStudents ?? 0) > 0 ||
    source.ageCalculationDate ||
    source.enrollmentDeadline ||
    source.dropDeadline,
  );
}

const DEFAULT_DISCLOSURES = (
  source: Partial<Class> | null | undefined,
): Record<ClassDetailDisclosureId, boolean> => ({
  admissionRules: hasAdmissionRulesConfigured(source),
  schedule: false,
  budget: false,
  scholarship: false,
});

const PREFIX_BY_FIELD: Readonly<Record<string, string>> = {
  facultyRoles: "facultyRoles.",
  sections: "section.",
  schedules: "schedule.",
  timetables: "period.",
  fees: "fee.",
  discounts: "discount.",
  budgets: "budget.",
  refreshments: "refreshment.",
};

export function useClassDetailModalController({
  open,
  sessionClass,
  initialDraft = null,
  seededFromName = null,
  onSave,
}: {
  open: boolean;
  sessionClass: Class | null;
  initialDraft?: Partial<Class> | null;
  seededFromName?: string | null;
  onSave: (updatedClass: Class) => boolean | void | Promise<boolean | void>;
}) {
  const { t } = useTranslation();
  const FacultyQuickCreateModal = getSessionsHost().FacultyQuickCreateModal;
  const [activeTab, setActiveTab] = useState<ClassDetailTabId>("basics");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [blankResetCount, setBlankResetCount] = useState(0);
  const [prefilledFromName, setPrefilledFromName] = useState<string | null>(() =>
    sessionClass ? null : seededFromName,
  );
  const [openDisclosures, setOpenDisclosures] = useState<Record<ClassDetailDisclosureId, boolean>>(
    () => DEFAULT_DISCLOSURES(sessionClass ?? initialDraft),
  );

  const {
    data: facultyData,
    isLoading: facultyDirectoryLoading,
    isError: facultyDirectoryError,
    refetch: refetchFacultyDirectory,
  } = useFacultyDirectory("active", open);
  const facultyList = useMemo(() => (facultyData ?? []) as FacultyMember[], [facultyData]);

  const { classDraft, updateDraft, resetToBlank, ...draftActions } = useClassDetailDraft({
    open,
    sessionClass,
    initialDraft,
    allFaculty: facultyList,
  });
  const { isDirty } = useDirtySnapshot(
    classDraft,
    `${open}|${sessionClass?.id ?? "new"}|${blankResetCount}`,
  );

  const selectedFacultyIds = useMemo(() => {
    const ids = new Set<string>();
    for (const role of classDraft.facultyRoles ?? []) {
      for (const member of role.members ?? []) {
        if (member.facultyId) ids.add(member.facultyId);
      }
    }
    if (classDraft.facultyId) ids.add(classDraft.facultyId);
    return Array.from(ids);
  }, [classDraft.facultyRoles, classDraft.facultyId]);
  const { data: selectedFacultyData } = useFacultyByIds(selectedFacultyIds);
  const selectedFaculty = useMemo(
    () => (selectedFacultyData ?? []) as FacultyMember[],
    [selectedFacultyData],
  );

  const allFaculty = useMemo(() => {
    const map = new Map<string, FacultyMember>();
    for (const member of facultyList) if (member?.id) map.set(String(member.id), member);
    for (const member of selectedFaculty) {
      if (member?.id && !map.has(String(member.id))) map.set(String(member.id), member);
    }
    return Array.from(map.values());
  }, [facultyList, selectedFaculty]);

  const updateDraftAndClear = useCallback(
    (field: Parameters<typeof updateDraft>[0], value: Parameters<typeof updateDraft>[1]) => {
      updateDraft(field, value);
      setServerError(null);
      const key = String(field);
      const prefix = PREFIX_BY_FIELD[key] ?? null;
      setErrors((prev) => {
        if (!prev[key] && !(prefix && Object.keys(prev).some((k) => k.startsWith(prefix)))) {
          return prev;
        }
        const next = { ...prev };
        delete next[key];
        if (prefix) {
          for (const fieldKey of Object.keys(next)) {
            if (fieldKey.startsWith(prefix)) delete next[fieldKey];
          }
        }
        return next;
      });
    },
    [updateDraft],
  );

  const clearErrorKeys = useCallback((...keys: string[]) => {
    setServerError(null);
    setErrors((prev) => {
      if (!keys.some((key) => prev[key] !== undefined)) return prev;
      const next = { ...prev };
      for (const key of keys) delete next[key];
      return next;
    });
  }, []);

  const wrappedDraftActions = useMemo(
    () => wrapDraftActionsWithErrorClear(draftActions, clearErrorKeys),
    [clearErrorKeys, draftActions],
  );

  const formTabs = useMemo(() => {
    const counts: Partial<Record<ClassDetailTabId, number>> = {};
    for (const key of Object.keys(errors)) {
      const tab = classErrorTab(key);
      counts[tab] = (counts[tab] ?? 0) + 1;
    }
    return CLASS_DETAIL_TABS.map((tab) => ({
      key: tab.id,
      label: t(tab.labelKey),
      icon: tab.icon,
      ...(counts[tab.id] ? { badge: counts[tab.id], tone: "destructive" as const } : {}),
    }));
  }, [errors, t]);

  const [prevOpen, setPrevOpen] = useState(open);
  const [prevSessionClass, setPrevSessionClass] = useState(sessionClass);
  const [prevSeededFromName, setPrevSeededFromName] = useState(seededFromName);
  if (
    prevOpen !== open ||
    prevSessionClass !== sessionClass ||
    prevSeededFromName !== seededFromName
  ) {
    setPrevOpen(open);
    setPrevSessionClass(sessionClass);
    setPrevSeededFromName(seededFromName);
    if (open) {
      setActiveTab("basics");
      setErrors({});
      setServerError(null);
      setPrefilledFromName(sessionClass ? null : seededFromName);
      setOpenDisclosures(DEFAULT_DISCLOSURES(sessionClass ?? initialDraft));
    }
  }

  const jumpToError = useCallback(
    (key: string) => {
      const targetTab = classErrorTab(key);
      if (targetTab !== activeTab) setActiveTab(targetTab);
      const disclosure = classErrorDisclosure(key);
      if (disclosure) setOpenDisclosures((prev) => ({ ...prev, [disclosure]: true }));
      const elementId = classErrorElementId(key);
      if (elementId) scrollAndFocusFirstError([elementId]);
    },
    [activeTab],
  );

  const handleStartBlank = useCallback(() => {
    resetToBlank();
    setBlankResetCount((c) => c + 1);
    setPrefilledFromName(null);
    setErrors({});
    setServerError(null);
    setOpenDisclosures(DEFAULT_DISCLOSURES(null));
  }, [resetToBlank]);

  const handleSave = async () => {
    setServerError(null);
    const validation = validateClassDraft(classDraft, t);
    const firstErrorKey = Object.keys(validation.errors)[0];
    if (firstErrorKey) {
      setErrors(validation.errors);
      setActiveTab(validation.tab);
      const firstMatch =
        Object.keys(validation.errors).find((k) => classErrorTab(k) === validation.tab) ??
        firstErrorKey;
      const disclosure = classErrorDisclosure(firstMatch);
      if (disclosure) setOpenDisclosures((prev) => ({ ...prev, [disclosure]: true }));
      const firstErrorId = classErrorElementId(firstMatch);
      if (firstErrorId) scrollAndFocusFirstError([firstErrorId]);
      return false;
    }
    setErrors({});
    const resolved = normalizeClassFacultyRolesForSave(
      classDraft.facultyRoles,
      classDraft,
      allFaculty,
    );

    try {
      const saved = await onSave({ ...classDraft, ...resolved });
      return saved !== false;
    } catch (error) {
      const mapped = mapApiFormError(error);
      if (mapped.fieldErrors) {
        setErrors(mapped.fieldErrors);
        const firstKey = Object.keys(mapped.fieldErrors)[0];
        if (firstKey) jumpToError(firstKey);
      }
      setServerError(mapped.message ?? t("settings.serverSaveFailed"));
      return false;
    }
  };

  const errorMessages = [
    ...Object.entries(errors).map(([field, message]) => ({
      message,
      onSelect: () => jumpToError(field),
    })),
    ...(serverError ? [{ message: serverError }] : []),
  ];

  return {
    activeTab,
    setActiveTab,
    classDraft,
    draftActions: wrappedDraftActions,
    updateDraftAndClear,
    errors,
    errorMessages,
    isDirty,
    formTabs,
    openDisclosures,
    setOpenDisclosures,
    prefilledFromName,
    handleStartBlank,
    handleSave,
    allFaculty,
    facultyList,
    facultyDirectoryLoading,
    facultyDirectoryError,
    refetchFacultyDirectory,
    FacultyQuickCreateModal,
  };
}
