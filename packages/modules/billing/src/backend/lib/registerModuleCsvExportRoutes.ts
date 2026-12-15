/**
 * The single CSV export route implementation lives in `@mms/be-core`.
 * Kept as a re-export so module route files stay configuration-only.
 */
export {
  registerModuleCsvExportRoutes,
  type RegisterModuleCsvExportRoutesOptions,
} from "@mms/be-core/http/routes";
