import { normalizeToE164 } from "../core/phoneUtils.js";

/**
 * Students export phone cell: the hydrated contact number with its dial code, so the column
 * matches its documented format (+923001234567) and foreign numbers survive a re-import.
 */
export function studentExportPhone(student: { phone?: string; phoneCountryCode?: string }): string {
  const phone = student.phone?.trim() ?? "";
  const code = student.phoneCountryCode?.trim() ?? "";
  if (!phone || !code || phone.startsWith("+")) return phone;
  return normalizeToE164(code, phone);
}
