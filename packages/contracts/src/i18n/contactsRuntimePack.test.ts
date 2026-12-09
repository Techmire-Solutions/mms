import { describe, expect, it } from "vitest";
import { APP_TRANSLATIONS_EN } from "./appTranslationsEn.js";
import { APP_TRANSLATIONS_EN_CONTACTS_MODULES } from "./appTranslationsEnContactsModules.js";

/**
 * The English UI is not served from the canonical `APP_TRANSLATIONS_EN`: the app
 * boots a core pack and merges split route packs (`en-contacts-modules` here).
 * A key present only in the canonical file therefore renders as its raw key.
 *
 * 2026-12-09 contacts review: `contacts.detail.uploadTerms` shipped as literal
 * `contacts.detail.uploadTerms` text on the Contact form's Files tab (and
 * `viewFile` / `fileTooLarge` / `unsupportedFileType` would have done the same on
 * the detail Files tab). The canonical-to-pack split has no generator committed,
 * so this ratchet keeps the two in sync.
 */
describe("contacts runtime English pack", () => {
  it("covers every canonical contacts.* key", () => {
    const missing = Object.keys(APP_TRANSLATIONS_EN).filter(
      (key) => key.startsWith("contacts.") && !(key in APP_TRANSLATIONS_EN_CONTACTS_MODULES),
    );

    expect(missing).toEqual([]);
  });
});
