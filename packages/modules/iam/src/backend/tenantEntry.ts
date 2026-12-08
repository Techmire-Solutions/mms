/**
 * Backend entry for the tenant (users) audience.
 *
 * The tenant user API is the ts-rest contract surface mounted by `apps/api` at
 * `/api/users` and `/api/tenant/users` (see `tenant/users.router.ts`). The
 * hand-rolled `/api/iam/members` router is retired: it duplicated that surface
 * with a second, weaker authorization path and had no client consumer. This
 * entry therefore only re-exports the apex IAM service the platform console uses.
 */
export { createIamService } from "./iam.service.js";
export type { IamAuditPort, IamPorts, PlatformIamPort } from "./ports.js";
