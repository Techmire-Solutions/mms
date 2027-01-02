import { ensureAppLanguagePack, hasTranslationKey, mergeLanguagePack } from "@mms/contracts";
import { APP_TRANSLATIONS_EN_STUDENTS_MODULES } from "@mms/contracts/translations/en-students-modules";

/**
 * Loads the text the student validators use. The server starts with the core English dictionary
 * only, so without this an API error reads "students.form.relationshipsRequired" instead of a
 * sentence.
 */
export async function ensureStudentValidationMessages(language: string): Promise<void> {
  if (!hasTranslationKey("students.form.relationshipsRequired")) {
    mergeLanguagePack("en", APP_TRANSLATIONS_EN_STUDENTS_MODULES);
  }
  await ensureAppLanguagePack(language);
}
