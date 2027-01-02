import { normalizeIntlDigits } from "./intlDigits.js";

/** Formats a Pakistani CNIC into grouped display form, accepting Urdu/Arabic digits. */
export function formatCnic(value: string): string {
  const digits = normalizeIntlDigits(value).replace(/\D/g, "").slice(0, 13);
  if (digits.length <= 5) return digits;
  if (digits.length <= 12) {
    return `${digits.slice(0, 5)} ${digits.slice(5)}`;
  }
  return `${digits.slice(0, 5)} ${digits.slice(5, 12)} ${digits.slice(12)}`;
}
