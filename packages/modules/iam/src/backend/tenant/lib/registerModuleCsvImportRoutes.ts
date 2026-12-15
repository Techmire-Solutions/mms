/**
 * The single CSV import route implementation lives in `@mms/be-core`.
 * Kept as a re-export so module route files stay configuration-only.
 */
export {
  registerModuleCsvImportRoutes,
  type RegisterModuleCsvImportRoutesOptions,
} from "@mms/be-core/http/routes";
