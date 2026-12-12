import {
  translateApiMessage,
  translateValidationMessage,
} from "@mms/fe-core/forms/translateValidationMessage";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BookOpen } from "lucide-react";
import { useForm, useWatch, type Resolver } from "react-hook-form";
import { FormModal } from "@mms/fe-core/components/FormModal";
import { useTranslation } from "@mms/fe-core/i18n";
import { notify } from "@mms/fe-core/notify";
import {
  getLanguageDirection,
  normalizeAppLanguage,
  questionBankQuestionWriteSchema,
  type AppLanguageCode,
  type QuestionCategory,
  type QuestionDifficulty,
  type QuestionBankQuestion as Question,
  type QuestionSourceBook,
} from "@mms/contracts";
import { createZodFormResolver } from "@mms/fe-core/forms/createZodFormResolver";
import { mapApiFormError } from "@mms/fe-core/forms/serverFormErrors";
import { useQuestionBankConfig } from "../hooks/useQuestionBankConfig";
import { QuestionFormClassificationSection } from "./QuestionFormClassificationSection";
import { QuestionFormContentSection } from "./QuestionFormContentSection";
import { QuestionFormFooterSummary } from "./QuestionFormFooterSummary";
import { QuestionFormSourcesSection } from "./QuestionFormSourcesSection";
import { sanitizeQuestionDraft } from "../lib/questionFormPayload";
import { mapZodFormErrors } from "@mms/fe-core/forms/mapZodFormErrors";

import type { QuestionFormDraft, QuestionFormProps } from "../lib/questionFormTypes";

type QuestionFormValues = QuestionFormDraft & { id: string };

function buildQuestionValues(
  question: Question | null,
  language: string,
  initialDraft?: Partial<Question> | null,
): QuestionFormValues {
  const seed = question ?? initialDraft ?? null;
  const defaultLang = normalizeAppLanguage(language);
  return {
    id: question?.id ?? `q${crypto.randomUUID()}`,
    categoryIds: seed?.categoryIds ?? [],
    type: seed?.type ?? "mcq",
    difficulty: (seed?.difficulty as QuestionDifficulty) ?? "easy",
    questionLanguage: (seed?.questionLanguage as AppLanguageCode) ?? defaultLang,
    text: seed?.text ?? "",
    options: seed?.options ? [...seed.options] : ["", "", "", ""],
    answer: seed?.answer ?? "",
    sourceCitations: seed?.sourceCitations ? [...seed.sourceCitations] : [],
    version: question?.version,
  } as QuestionFormValues;
}

export function QuestionForm({
  open,
  question,
  initialDraft = null,
  questions,
  onClose,
  onSave,
}: QuestionFormProps): React.JSX.Element {
  const { t, language } = useTranslation();
  const { settings, categories, sourceBooks, updateSettingsAsync } =
    useQuestionBankConfig(questions);
  const [saving, setSaving] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  // Shared validation contract: same resolver + ValidationError shape as the other forms.
  const resolver = useMemo(
    () =>
      createZodFormResolver(questionBankQuestionWriteSchema, {
        resolveMessage: (message: any) => translateValidationMessage(message, t),
      }) as unknown as Resolver<QuestionFormValues>,
    [t],
  );

  const [defaultValues] = useState(() => buildQuestionValues(question, language, initialDraft));
  const { setValue, setError, clearErrors, handleSubmit, reset, control, formState } =
    useForm<QuestionFormValues>({
      resolver,
      defaultValues,
      mode: "onSubmit",
    });

  // The locale is read through a ref so it is NOT part of the reset identity:
  // switching language must not discard in-progress edits. The ref updates on
  // every locale change, so the next open/question change still resets with the
  // current language.
  const languageRef = useRef(language);
  useEffect(() => {
    languageRef.current = language;
  }, [language]);

  // Banner cleanup is a render adjustment (React's adjust-state pattern): when the
  // form target changes, the previous server error no longer applies. Keeping it
  // out of effects avoids a cascading setState-in-effect render.
  const [lastResetTarget, setLastResetTarget] = useState({ open, question, initialDraft });
  if (
    lastResetTarget.open !== open ||
    lastResetTarget.question !== question ||
    lastResetTarget.initialDraft !== initialDraft
  ) {
    setLastResetTarget({ open, question, initialDraft });
    setServerError(null);
  }

  // Re-sync the draft when editing another question record or reopening.
  useEffect(() => {
    if (!open) return;
    reset(buildQuestionValues(question, languageRef.current, initialDraft));
  }, [open, question, initialDraft, reset]);

  // `useWatch` subscribes through useSyncExternalStore (React-Compiler-safe)
  // where `watch()` would recreate the values object on every render.
  const questionDraft = useWatch({ control }) as QuestionFormValues;

  const errors = useMemo(() => {
    const map: Record<string, string> = {};
    const collect = (source: unknown, prefix = ""): void => {
      if (!source || typeof source !== "object") return;
      for (const [key, value] of Object.entries(source as Record<string, unknown>)) {
        const field = prefix ? `${prefix}.${key}` : key;
        if (value && typeof value === "object" && "message" in value) {
          const message = (value as { message?: unknown }).message;
          if (typeof message === "string") map[field] = message;
          continue;
        }
        collect(value, field);
      }
    };
    collect(formState.errors);
    return map;
  }, [formState.errors]);

  // Stable identity: the memoized form sections compare it by reference.
  const updateDraft = useCallback(
    (patch: Partial<QuestionFormDraft>) => {
      for (const [key, value] of Object.entries(patch)) {
        setValue(key as keyof QuestionFormValues, value as never, {
          shouldDirty: true,
          shouldValidate: false,
        });
      }
    },
    [setValue],
  );

  // Inline category/source-book creation in the question form persists to the
  // typed Question Bank preferences (`PUT /api/question-bank/config/preferences`)
  // — never the legacy `question_bank_settings` document-store object.
  const handleCreateCategory = async (created: QuestionCategory): Promise<QuestionCategory[]> => {
    const next = [...(settings.categories ?? []), created];
    await updateSettingsAsync({ ...settings, categories: next });
    return next;
  };

  const handlePersistSourceBook = async (book: QuestionSourceBook): Promise<void> => {
    const current = settings.sourceBooks ?? [];
    const index = current.findIndex((entry: any) => entry.id === book.id);
    const next =
      index >= 0
        ? current.map((entry: any) => (entry.id === book.id ? book : entry))
        : [...current, book];
    await updateSettingsAsync({ ...settings, sourceBooks: next });
  };

  const handleRemoveSourceBook = async (bookId: string): Promise<void> => {
    const next = (settings.sourceBooks ?? []).filter((entry: any) => entry.id !== bookId);
    await updateSettingsAsync({ ...settings, sourceBooks: next });
  };

  const onValid = async (data: QuestionFormValues) => {
    setServerError(null);
    const sanitized = sanitizeQuestionDraft(data);
    const parsed = questionBankQuestionWriteSchema.safeParse(sanitized);
    if (!parsed.success) {
      const fieldErrors = mapZodFormErrors(parsed.error, (message: any) =>
        translateValidationMessage(message, t),
      );
      for (const [path, message] of Object.entries(fieldErrors)) {
        setError(path as Parameters<typeof setError>[0], { type: "server", message });
      }
      setServerError(t("common.formPleaseFixErrors"));
      return;
    }
    clearErrors();
    setSaving(true);
    try {
      await onSave(parsed.data as Question);
      notify.success(question ? t("questionBank.updated") : t("questionBank.saved"));
      onClose();
    } catch (err: unknown) {
      const mapping = mapApiFormError(err, (message: any) => translateApiMessage(message, t));
      const fieldErrors = mapping.fieldErrors ?? {};
      for (const [path, message] of Object.entries(fieldErrors)) {
        // Same paths the resolver uses, so the server copy lands under the field it belongs to.
        setError(path as Parameters<typeof setError>[0], { type: "server", message });
      }
      // Banner keeps only the residual form-level message; field copy stays inline.
      const fieldMessages = new Set(Object.values(fieldErrors));
      const residual =
        mapping.message && !fieldMessages.has(mapping.message) ? mapping.message : null;
      setServerError(
        residual ?? (Object.keys(fieldErrors).length > 0 ? null : t("questionBank.saveFailed")),
      );
    } finally {
      setSaving(false);
    }
  };

  const handleSave = () =>
    handleSubmit(onValid, () => notify.error(t("questionBank.validationFailed")))();

  const footerStart = <QuestionFormFooterSummary questionDraft={questionDraft} />;

  return (
    <FormModal
      open={open}
      onClose={onClose}
      title={question ? t("questionBank.editQuestion") : t("questionBank.addQuestion")}
      subtitle={t("questionBank.form.subtitle")}
      icon={BookOpen}
      dir={getLanguageDirection(language)}
      cancelLabel={t("questionBank.cancel")}
      saveLabel={t("questionBank.saveQuestion")}
      onSave={handleSave}
      saving={saving}
      error={serverError ? [serverError] : undefined}
      isDirty={formState.isDirty}
      discardUnsavedTitle={t("settings.unsavedChanges")}
      discardUnsavedDescription={t("common.discardUnsavedDescription")}
      saveDisabled={!questionDraft.text?.trim() || questionDraft.categoryIds.length === 0}
      footerStart={footerStart}
      formId="question-form"
    >
      <form
        id="question-form"
        noValidate
        onSubmit={(e: any) => {
          e.preventDefault();
          if (questionDraft.text?.trim() && questionDraft.categoryIds.length > 0 && !saving) {
            void handleSave();
          }
        }}
        className="space-y-3 pb-6"
      >
        <div className="relative z-raised">
          <QuestionFormClassificationSection
            questionDraft={questionDraft}
            errors={errors}
            updateDraft={updateDraft}
            categories={categories}
            onCreateCategory={handleCreateCategory}
          />
        </div>
        <div className="relative z-sticky">
          <QuestionFormContentSection
            questionDraft={questionDraft}
            errors={errors}
            updateDraft={updateDraft}
          />
        </div>
        <div className="relative z-elevated">
          <QuestionFormSourcesSection
            questionDraft={questionDraft}
            updateDraft={updateDraft}
            sourceBooks={sourceBooks}
            onPersistBook={handlePersistSourceBook}
            onRemoveBook={handleRemoveSourceBook}
          />
        </div>
      </form>
    </FormModal>
  );
}
