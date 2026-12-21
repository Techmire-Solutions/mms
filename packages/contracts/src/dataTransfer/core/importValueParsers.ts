/**
 * @file importValueParsers.ts
 * @description Shared cell parsers/validators for spreadsheet imports (dates, choices, email,
 * percentages). Parsers normalize the common ways people type a value; validators then reject
 * anything still malformed with a message that names the accepted format.
 */
import { z } from "zod";
import { isValidIsoDate } from "../../core/isoDateSchema.js";

/** Template/instructions text for date columns. */
export const IMPORT_DATE_FORMAT_HINT = "YYYY-MM-DD (DD/MM/YYYY also accepted)";

const DAY_FIRST = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/;
const YEAR_FIRST = /^(\d{4})[/.-](\d{1,2})[/.-](\d{1,2})(?:[T\s].*)?$/;

const pad = (value: string): string => value.padStart(2, "0");

/**
 * Normalizes a typed date to `YYYY-MM-DD`. Accepts `YYYY-MM-DD`, `YYYY/MM/DD`, an ISO date-time,
 * and day-first `DD/MM/YYYY`, `DD-MM-YYYY` or `DD.MM.YYYY`. Anything else is returned trimmed so
 * the validator can report it.
 */
export function parseImportDate(raw: string): string {
  const value = raw.trim();
  const yearFirst = YEAR_FIRST.exec(value);
  if (yearFirst) return `${yearFirst[1]}-${pad(yearFirst[2]!)}-${pad(yearFirst[3]!)}`;
  const dayFirst = DAY_FIRST.exec(value);
  if (dayFirst) return `${dayFirst[3]}-${pad(dayFirst[2]!)}-${pad(dayFirst[1]!)}`;
  return value;
}

/** Validator for a parsed import date column. */
export const importDateSchema = z
  .string()
  .refine(isValidIsoDate, `Use a real date in ${IMPORT_DATE_FORMAT_HINT} format`);

/** Lower-cases a choice cell so `Male`, `MALE` and `male` all import. */
export function parseImportChoice(raw: string): string {
  return raw.trim().toLowerCase();
}

/** Validator for a fixed list of lower-case choices; the message lists what is allowed. */
export function importChoiceSchema(values: readonly string[]) {
  const allowed = new Set(values);
  return z.string().refine((value) => allowed.has(value), `Must be one of: ${values.join(", ")}`);
}

/** Validator for an email cell. */
export const importEmailSchema = z
  .string()
  .max(255)
  .refine(
    (value) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value),
    "Enter a valid email address (name@example.com)",
  );

/** Parses a percentage cell (`10`, `10%`, `10.5`); non-numbers become NaN for the validator. */
export function parseImportPercent(raw: string): number {
  return Number(raw.trim().replace(/%$/, "").trim());
}

/** Validator for a 0–100 percentage. */
export const importPercentSchema = z
  .number({ error: "Enter a number between 0 and 100" })
  .refine((value) => Number.isFinite(value), "Enter a number between 0 and 100")
  .refine((value) => value >= 0 && value <= 100, "Enter a number between 0 and 100");
