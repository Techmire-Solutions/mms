import type { PhoneNumber as ContactPhone } from "./contactTypes.js";
import {
  extractSubscriberDigits,
  normalizeCountryDialCode,
  validatePhoneNumberByCountry,
} from "../core/phoneCountryRules.js";
import { normalizeToE164, parsePhoneNumber } from "../core/phoneUtils.js";

function collapseRepeatedDigits(digits: string): { digits: string; wasRepeated: boolean } {
  if (digits.length >= 14 && digits.length % 2 === 0) {
    const half = digits.length / 2;
    if (digits.slice(0, half) === digits.slice(half)) {
      return { digits: digits.slice(0, half), wasRepeated: true };
    }
  }
  return { digits, wasRepeated: false };
}

function scorePhoneCandidate(
  phone: ContactPhone,
  code: string,
  subscriberDigits: string,
  preferredCode: string,
): number {
  let score = 0;
  if (preferredCode && code === preferredCode) score += 8;
  // 10-digit mobile numbers starting with `3` (e.g. `300…`, `333…`) are Pakistani (+92);
  // Indian (+91) mobile numbers start with 6–9, and `+91` appeared on legacy unconfigured imports.
  if (/^3\d{9}$/.test(subscriberDigits)) {
    if (code === "+92") score += 4;
    else if (code === "+91") score -= 2;
  }
  if (validatePhoneNumberByCountry(phone.number, code || phone.countryCode).isValid) {
    score += 2;
  }
  if (phone.whatsappStatus === "REGISTERED") score += 1;
  return score;
}

/**
 * Deduplicates contact phone rows across formatting variants (`0300…`, `+92 300…`,
 * accidental cross-prefix `+91 3333934543` vs `+92 3333934543`, and doubled strings
 * like `33339345433333934543`), preserving `isPrimary` and verified `whatsappStatus`.
 */
export function dedupeContactPhones(
  phones: ReadonlyArray<ContactPhone | undefined> | undefined,
  preferredCountryCode = "",
): ContactPhone[] {
  if (!phones || phones.length === 0) return [];
  const preferredCode = normalizeCountryDialCode(preferredCountryCode);
  const byKey = new Map<string, { entry: ContactPhone; score: number; index: number }>();

  let index = 0;
  for (const phone of phones) {
    if (!phone?.number) continue;
    const rawNumber = String(phone.number).trim();
    if (!rawNumber) continue;

    const hadIntlPrefix = rawNumber.startsWith("+") || rawNumber.startsWith("00");
    const parsed = parsePhoneNumber(rawNumber, phone.countryCode || preferredCode);
    const resolvedCode = normalizeCountryDialCode(parsed.countryCode || phone.countryCode);
    const extracted = extractSubscriberDigits(
      hadIntlPrefix ? parsed.number || rawNumber : rawNumber,
      resolvedCode,
    );
    const collapsed = collapseRepeatedDigits(extracted.subscriberDigits.replace(/^0+/, ""));
    const subDigits = collapsed.digits;

    const e164Digits = hadIntlPrefix
      ? rawNumber.replace(/\D/g, "")
      : normalizeToE164(resolvedCode, rawNumber).replace(/\D/g, "");
    const dedupeKey = subDigits.length >= 7 ? `sub:${subDigits}` : `e164:${e164Digits}`;
    if (!subDigits && !e164Digits) continue;

    const hasCountryCode = Boolean(phone.countryCode);
    const normalizedEntry: ContactPhone = {
      ...phone,
      ...(resolvedCode && (hasCountryCode || collapsed.wasRepeated)
        ? { countryCode: resolvedCode }
        : {}),
      number: collapsed.wasRepeated
        ? subDigits
        : hasCountryCode && hadIntlPrefix && parsed.number
          ? parsed.number
          : rawNumber,
    };

    const candidateScore = scorePhoneCandidate(
      normalizedEntry,
      resolvedCode,
      subDigits,
      preferredCode,
    );
    const existing = byKey.get(dedupeKey);
    if (!existing) {
      byKey.set(dedupeKey, { entry: normalizedEntry, score: candidateScore, index });
      index += 1;
      continue;
    }

    const mergedPrimary = Boolean(existing.entry.isPrimary || normalizedEntry.isPrimary);
    const mergedWhatsapp =
      existing.entry.whatsappStatus === "REGISTERED" ||
      normalizedEntry.whatsappStatus === "REGISTERED"
        ? ("REGISTERED" as const)
        : (existing.entry.whatsappStatus ?? normalizedEntry.whatsappStatus);

    const winner = candidateScore > existing.score ? normalizedEntry : existing.entry;
    byKey.set(dedupeKey, {
      entry: {
        ...winner,
        ...(mergedPrimary || winner.isPrimary !== undefined ? { isPrimary: mergedPrimary } : {}),
        ...(mergedWhatsapp ? { whatsappStatus: mergedWhatsapp } : {}),
      },
      score: Math.max(existing.score, candidateScore),
      index: existing.index,
    });
  }

  return [...byKey.values()].sort((a, b) => a.index - b.index).map((item) => item.entry);
}
