/**
 * App-facing re-export kept for composition modules that bind the route
 * registrar into a module port. The single implementation lives in
 * `@mms/be-core` so every module shares one route contract.
 */
export {
  registerModuleCsvImportRoutes,
  type RegisterModuleCsvImportRoutesOptions,
} from "@mms/be-core/http/routes";
