import {
  translateApiMessage,
  translateValidationMessage,
} from "@mms/fe-core/forms/translateValidationMessage";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "@mms/fe-core/i18n";
import { useFinanceCurrency } from "../host/useCurrency";
import { useWorkspaceToday } from "../host/useWorkspaceToday";
import { useSessionConfig } from "../host/useSessionConfig";
import { type Session } from "../lib/sessionsData";
import {
  DEFAULT_SESSION_CATEGORY_CODE,
  SESSIONS_MODULE_MANIFEST,
  SESSION_TRANSITIONS,
  SessionSchema,
  isSessionReadOnly,
  isSessionStructureLocked,
  normalizeSessionStatus,
  type AcademicCatalogItem,
  type AppTranslationKey,
  type SessionLifecycleState,
} from "@mms/contracts";
import { useAcademicCatalogItems } from "../host/useAcademicCatalog";
import { useModulePermissions } from "../host/usePermissions";
import { useZodDraftForm } from "@mms/fe-core/forms/useZodDraftForm";
import type { SessionSelectOption } from "../components/SessionFormSections";
import { useSessionTerm } from "./useSessionTerm";
import {
  SESSION_CURRENCIES,
  addMonthsIso,
  buildSessionDraftFromRecord,
  normalizeDefaultDuration,
  resolveSessionLockMessage,
  sessionFormDraftSnapshot,
  type SessionFormDraft,
} from "../lib/sessionFormShared";

export interface UseSessionFormControllerProps {
  session?: Session | null;
  initialDraft?: Partial<Session> | null;
  onClose: () => void;
  onSave: (session: Session) => void | Promise<void>;
}

/** Field codes listed in the "locked after start" notice, in reading order. */
const LOCKED_FIELD_KEYS = ["startDate", "category", "program", "criteria", "endDate"] as const;

export function useSessionFormController({
  session,
  initialDraft,
  onClose,
  onSave,
}: UseSessionFormControllerProps) {
  const { t, isRtl, language } = useTranslation();
  const dir: "ltr" | "rtl" = isRtl ? "rtl" : "ltr";
  const { activeCurrency } = useFinanceCurrency();
  const defaultCurrency = activeCurrency.code;
  const today = useWorkspaceToday();
  const { settings } = useSessionConfig();
  const defaultDurationMonths = normalizeDefaultDuration(settings?.defaultDuration);
  const sessionTerm = useSessionTerm();

  // Lifecycle: new sessions start as draft/open; existing ones offer only allowed transitions.
  // Cancelling stays on the dedicated action (it records a reason and ends enrollments), so the
  // form never offers `cancelled` as a plain status change.
  const currentStatus = normalizeSessionStatus(session?.status ?? "draft");
  const statusValues: SessionLifecycleState[] = session
    ? [
        currentStatus,
        ...SESSION_TRANSITIONS[currentStatus].filter((state) => state !== "cancelled"),
      ]
    : ["draft", "open"];
  const structureLocked = Boolean(session) && isSessionStructureLocked(currentStatus);
  const readOnly = Boolean(session) && isSessionReadOnly(currentStatus);
  const { canEditSetup, canOverrideLock } = useModulePermissions(SESSIONS_MODULE_MANIFEST);
  const lockStructure = structureLocked && !canOverrideLock;
  const categories = (useAcademicCatalogItems("categories").data ?? []) as AcademicCatalogItem[];
  const programsData = useAcademicCatalogItems("programs").data as
    AcademicCatalogItem[] | undefined;
  const defaultCategoryId =
    categories.find((row) => row.code === DEFAULT_SESSION_CATEGORY_CODE && !row.deletedAt)?.id ??
    "";

  const hasInitialDraft = Boolean(initialDraft);
  // New sessions suggest an end date from the workspace default duration until the user
  // edits that field. Edit and copy keep the stored dates.
  const [endDateAuto, setEndDateAuto] = useState(() => !session && !hasInitialDraft);

  const buildDraft = useCallback(
    () =>
      buildSessionDraftFromRecord((session ?? initialDraft ?? null) as Session | null, {
        defaultCurrency,
        today,
        defaultDurationMonths,
      }),
    [session, initialDraft, defaultCurrency, today, defaultDurationMonths],
  );

  const form = useZodDraftForm<SessionFormDraft, Session>(
    useMemo(() => buildDraft(), [buildDraft]),
    {
      schema: SessionSchema,
      toRecord: (draft): Session => ({
        id: session?.id || crypto.randomUUID(),
        // OCC token: without it the server cannot reject a stale edit (silent overwrite).
        updatedAt: session?.updatedAt,
        name: (draft.name || "").trim(),
        // Category/program are catalog ids; the server resolves defaults and the `type` snapshot.
        type: session?.type ?? "",
        categoryId: draft.categoryId || defaultCategoryId,
        programId: draft.programId || "",
        status: (draft.status as Session["status"]) || currentStatus,
        startDate: draft.startDate || "",
        endDate: draft.endDate || "",
        workingDays: draft.workingDays ?? [],
        baseFee: Number(draft.baseFee || 0),
        currency: draft.currency || defaultCurrency,
        description: draft.description || "",
        minAttendancePct: draft.minAttendancePct ? Number(draft.minAttendancePct) : null,
        requiresExamPass: draft.requiresExamPass ?? false,
        faculty: draft.faculty || session?.faculty || [],
        classes: draft.classes || session?.classes || [],
      }),
      resolveMessage: (message) => translateValidationMessage(message, t),
      // Domain 409s (session overlap) and contract copy are already user-facing: keep
      // them verbatim instead of collapsing them through the Zod literal resolver.
      resolveServerMessage: (message) =>
        resolveSessionLockMessage(message, t) ?? translateApiMessage(message, t),
      snapshot: sessionFormDraftSnapshot,
      earlyRules: (draft) => {
        const newErrors: Record<string, string> = {};
        if (!draft.name?.trim()) {
          newErrors.name = t("sessions.form.nameRequired", { term: sessionTerm });
        }
        if (!draft.startDate) {
          newErrors.startDate = t("sessions.form.startDateRequired");
        }
        if (!draft.endDate) {
          newErrors.endDate = t("sessions.form.endDateRequired");
        } else if (draft.startDate && draft.endDate < draft.startDate) {
          newErrors.endDate = t("sessions.form.endDateAfterStartDate");
        }
        if (
          draft.baseFee?.trim() &&
          (!Number.isFinite(Number(draft.baseFee)) || Number(draft.baseFee) < 0)
        ) {
          newErrors.baseFee = t("sessions.form.baseFeeNonNegative");
        }
        if (draft.minAttendancePct && Number(draft.minAttendancePct) > 100) {
          newErrors.minAttendancePct = t("sessions.completion.minAttendanceInvalid");
        }
        return newErrors;
      },
      saveFailedMessage: "sessions.toast.saveFailed",
    },
  );
  const {
    draft: sessionDraft,
    updateDraft: updateFormDraft,
    resetDraft,
    clearFieldError,
    isDirty,
    isSaving,
    errors,
    serverError,
    save,
  } = form;

  // Reset only when the edited record identity changes, or when async defaults arrive while the
  // form is pristine. A detail refetch/live push creates a new object with the same id and must not
  // wipe a dirty draft; a copy draft (no session id) is keyed by its source record instead.
  const draftSourceKey = session?.id
    ? `session:${session.id}`
    : initialDraft
      ? `copy:${String(initialDraft.id ?? initialDraft.name ?? "")}`
      : "new";
  const lastSourceKeyRef = useRef(draftSourceKey);
  const lastDefaultsRef = useRef(
    `${defaultCategoryId}|${defaultCurrency}|${defaultDurationMonths}`,
  );
  useEffect(() => {
    const nextDefaults = `${defaultCategoryId}|${defaultCurrency}|${defaultDurationMonths}`;
    if (lastSourceKeyRef.current !== draftSourceKey) {
      lastSourceKeyRef.current = draftSourceKey;
      lastDefaultsRef.current = nextDefaults;
      setEndDateAuto(!session?.id && !hasInitialDraft);
      resetDraft(buildDraft());
      return;
    }
    if (lastDefaultsRef.current !== nextDefaults) {
      lastDefaultsRef.current = nextDefaults;
      if (!isDirty && !isSaving) resetDraft(buildDraft());
    }
  }, [
    draftSourceKey,
    session?.id,
    hasInitialDraft,
    defaultCategoryId,
    defaultCurrency,
    defaultDurationMonths,
    isDirty,
    isSaving,
    buildDraft,
    resetDraft,
  ]);

  // Keep the suggested end date in step with the workspace default duration while the user has
  // not touched the end date. Unlike the reset above, this preserves typed fields.
  useEffect(() => {
    if (!endDateAuto) return;
    const suggested = addMonthsIso(sessionDraft.startDate ?? "", defaultDurationMonths);
    if (!suggested || suggested === sessionDraft.endDate) return;
    updateFormDraft({ endDate: suggested });
    clearFieldError("endDate");
  }, [
    defaultDurationMonths,
    endDateAuto,
    sessionDraft.startDate,
    sessionDraft.endDate,
    updateFormDraft,
    clearFieldError,
  ]);

  const updateDraft = useCallback(
    (patch: Partial<SessionFormDraft>) => {
      const next: Partial<SessionFormDraft> = { ...patch };
      if ("endDate" in patch) {
        setEndDateAuto(false);
      }
      if ("startDate" in patch && endDateAuto && !("endDate" in patch)) {
        next.endDate = addMonthsIso(next.startDate ?? "", defaultDurationMonths);
      }
      updateFormDraft(next);
      // Non-punitive validation: editing a field clears only that field's error; a start-date
      // change also clears the cross-field end-date error.
      for (const field of Object.keys(next)) clearFieldError(field);
      if ("startDate" in patch) clearFieldError("endDate");
    },
    [clearFieldError, defaultDurationMonths, endDateAuto, updateFormDraft],
  );

  const handleSave = useCallback(
    async (options?: { keepOpen?: boolean }): Promise<boolean> => {
      return save(async (payload: Session) => {
        await onSave(payload);
        if (!options?.keepOpen) {
          onClose();
        }
      });
    },
    [onClose, onSave, save],
  );

  const statusOptions: SessionSelectOption[] = statusValues.map((state) => ({
    value: state,
    label: t(`sessions.lifecycle.${state}`),
  }));

  const lockLabels = useMemo(() => {
    if (readOnly) return [t("sessions.lock.field.readOnly")];
    if (!structureLocked) return [];
    return LOCKED_FIELD_KEYS.map((code) => t(`sessions.lock.field.${code}` as AppTranslationKey));
  }, [readOnly, structureLocked, t]);

  const selectedProgramName = useMemo(() => {
    const id = sessionDraft.programId;
    if (!id) return "";
    return programsData?.find((row) => row.id === id)?.name ?? "";
  }, [programsData, sessionDraft.programId]);

  return {
    t,
    dir,
    language,
    sessionTerm,
    defaultCurrency,
    saving: isSaving,
    errors,
    sessionDraft,
    updateDraft,
    isDirty,
    serverError,
    handleSave,
    statusOptions,
    structureLocked,
    readOnly,
    lockStructure,
    canOverrideLock,
    lockLabels,
    defaultCategoryId,
    selectedProgramName,
    canCreateCatalog: canEditSetup,
    currencyOptions: SESSION_CURRENCIES,
    endDateAuto,
    defaultDurationMonths,
  };
}
