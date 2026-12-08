import { getLanguageDirection, getLanguageFontStacks, normalizeAppLanguage } from "@mms/contracts";

let currentAppLanguage = "en";

/**
 * Applies `lang`, `dir`, and language-specific font CSS variables on `<html>`.
 * Browser-only counterpart to the pure language helpers in `@mms/contracts`.
 */
export function applyDocumentLanguage(code: string): void {
  const normalized = normalizeAppLanguage(code);
  // Non-React callers (static descriptors, formatters) read this instead of a hook.
  currentAppLanguage = normalized;
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  const fonts = getLanguageFontStacks(normalized);
  root.setAttribute("lang", normalized);
  root.setAttribute("dir", getLanguageDirection(normalized));
  root.style.setProperty("--font-sans", fonts.sans);
  root.style.setProperty("--font-display", fonts.display);
}

/**
 * Remembers the active UI language for non-React call sites (static descriptors,
 * formatters) that cannot call `useTranslation()`.
 */
export function setCurrentAppLanguage(language: string): void {
  currentAppLanguage = language || "en";
}

export function getCurrentAppLanguage(): string {
  return currentAppLanguage;
}
