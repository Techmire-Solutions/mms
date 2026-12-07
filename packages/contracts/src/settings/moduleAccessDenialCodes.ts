export const MODULE_ACCESS_DENIAL_CODES = [
  "MODULE_NOT_GRANTED",
  "MODULE_DISABLED",
  "PERMISSION_DENIED",
  "MODULE_ACCESS_UNAVAILABLE",
] as const;

export type ModuleAccessDenialCode = (typeof MODULE_ACCESS_DENIAL_CODES)[number];

export function isModuleAccessDenialCode(value: unknown): value is ModuleAccessDenialCode {
  return (
    typeof value === "string" && (MODULE_ACCESS_DENIAL_CODES as readonly string[]).includes(value)
  );
}
