import { ensureAppLanguagePack, hasTranslationKey, mergeLanguagePack } from "@mms/contracts";
import { APP_TRANSLATIONS_EN_CONTACTS_MODULES } from "@mms/contracts/translations/en-contacts-modules";

/**
 * Loads the text the contact validators use. The server starts with the core English dictionary
 * only, so without this an API error or import row reads "contacts.validation.required" instead
 * of "CNIC is required".
 */
export async function ensureContactValidationMessages(language: string): Promise<void> {
  if (!hasTranslationKey("contacts.validation.required")) {
    mergeLanguagePack("en", APP_TRANSLATIONS_EN_CONTACTS_MODULES);
  }
  await ensureAppLanguagePack(language);
}
