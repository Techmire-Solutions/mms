import { isValidEmail } from "../auth/platformSetupValidation.js";
import { isValidIsoDate } from "../core/isoDateSchema.js";

function nonEmptyString(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

/**
 * Format problems the contact record schema accepts but the save cannot: a birth date that is not
 * a real calendar day (the database rejects it with a generic constraint error) and an email
 * address that is not an address. Returned as readable reasons naming the column and the value.
 */
export function contactImportFormatIssues(record: Record<string, unknown>): string[] {
  const issues: string[] = [];
  const dob = nonEmptyString(record.dob);
  if (dob && !isValidIsoDate(dob)) {
    issues.push(`Date of Birth "${dob}" is not a real date (use YYYY-MM-DD)`);
  }
  const emails = [
    nonEmptyString(record.email),
    ...(Array.isArray(record.emails)
      ? record.emails.map((item: unknown) =>
          item && typeof item === "object" && !Array.isArray(item)
            ? nonEmptyString((item as { address?: unknown }).address)
            : "",
        )
      : []),
  ];
  const invalid = [...new Set(emails.filter((email) => email && !isValidEmail(email)))];
  for (const email of invalid) {
    issues.push(`Email Address "${email}" is not a valid email address`);
  }
  return issues;
}
