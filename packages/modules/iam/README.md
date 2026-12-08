# `@mms/mod-iam`

First audience-separated vertical module: tenant user management, roles and
permissions, organization invites, and platform operator IAM.

## Public API

| Subpath                          | Audience         | Contents                                                                                              |
| -------------------------------- | ---------------- | ----------------------------------------------------------------------------------------------------- |
| `@mms/mod-iam/shared`            | FE + BE          | contracts re-exports, role/permission constants, last-admin/member/impersonation policy, invite state |
| `@mms/mod-iam/backend/tenant`    | API only         | `createIamService` (apex IAM) and the `IamPorts` types; tenant user routes live in `./users`          |
| `@mms/mod-iam/backend/platform`  | API only         | `platformIamRoutes` (cross-tenant search, suspension, audited impersonation)                          |
| `@mms/mod-iam/frontend/tenant`   | tenant console   | `UsersPage`, `AccountProfilePage`, `RoleBadge`, `UserAvatar`                                          |
| `@mms/mod-iam/frontend/platform` | platform console | `GlobalUsersTable`, `TenantImpersonationModal`, global search/impersonation hooks                     |

No root export. Backend subpaths are Node ESM `dist/`; frontend subpaths are
TypeScript source.

## Backend composition

The module owns policy and orchestration; data/cross-domain access is injected
through `IamPorts` implemented by `apps/api/src/modules/iam/adapters.ts`.
The app mounts the route plugins inside its existing auth scopes:

- tenant: `authenticateTenant` + `registerModuleAccess(scope, "users")`
- platform: `authenticatePlatform` + `requirePlatformPermission("admins")`

Tenant user API (ts-rest contract `userCoreContract`, mounted with
`registerModuleAccess(scope, "users")`; `/api/tenant/users` is the canonical alias):

```text
GET    /api/users                         list (users.read; trash needs users.manage)
POST   /api/users                         create (users.manage)
POST   /api/users/invite                  invite (users.manage)
PATCH  /api/users/:id                     update (users.manage, OCC via expectedUpdatedAt)
DELETE /api/users/:id                     soft delete (users.manage)
POST   /api/users/:id/restore             restore (users.manage)
POST   /api/users/:id/verify-email        verify email (users.manage)
POST   /api/users/:id/reset-password      issue temporary password (users.manage)
PUT    /api/users/bulk                    bulk update (users.manage)
POST   /api/users/bulk-delete|bulk-restore
GET    /api/users/count|metrics|activity|field-config|preferences|composed
POST   /api/users/export/csv|import       queue artifact jobs
PUT    /api/users/field-config|preferences  setup write (configuration.view / settings.global.write)
```

Platform IAM (apex console only):

```text
GET    /api/platform/iam/users?q=
GET    /api/platform/iam/organizations?q=
PATCH  /api/platform/iam/users/:tenant/:userId/status
POST   /api/platform/iam/impersonations
```

The former `/api/iam/members|roles` router is retired: it duplicated this surface
with a second, weaker authorization path (role hierarchy + module grant only) and
had no client consumer.

Platform suspension and impersonation require `super_user` + `admins` +
password re-entry and a 10–500 character reason. Cross-tenant reads and
impersonation are wrapped in `bypassTenantScope()`; the DB package emits
started/completed audit events and fails closed if a sink fails. Impersonation
issues a one-time `handoff` artifact (120s) and returns the tenant login URL;
the platform and tenant audit trails both record the action.

`apps/api/src/routes/index.ts` mounts the module with
`mountModuleDescriptor({ moduleKey: "users", restBasePath: "/api/users" })`, which
adds `authenticateTenant` + `registerModuleAccess` and the per-method action map
(`delete`/`export`/`setupWrite` overrides live in `lib/moduleRouteActionRules.ts`).

## Frontend integration

- Shared widgets are presentational and have no API/router imports; every
  user-facing string comes from a `labels` prop (no module-owned copy).
- **Live consumers:** `apps/frontend` imports `RoleBadge` from
  `@mms/mod-iam/frontend/tenant` (`UserBadges`) and the platform operator IAM
  surface (`GlobalUsersTable` + `TenantImpersonationModal`) from
  `@mms/mod-iam/frontend/platform` via `PlatformIamPanel` in the Platform Users
  Work tier. Impersonation is offered only to `super_user`.
- `UsersPage` and `AccountProfilePage` are the canonical tenant views mounted in
  `apps/tenant-web` (legacy `TeamMembersPage` / `InviteMemberModal` /
  `PermissionMatrixView` duplicates were removed).
- Advanced Users tabs stay app-side for this slice (P6 relocation).

## Error mapping

`IamError` (`shared/errors.ts`) carries a `code`; `backend/respond.ts` maps it to
400/401/403/404/409 once for both routers. Authorization failures are never
inferred from message substrings, and unknown errors fall back to 400 instead of
leaking a 500/database message.

## Known limitations

- **Suspension and reactivation share one guard.** `setTenantUserStatus` runs
  `canSuspendTenantUser` for both directions, so reactivating a platform-managed
  user reports "Cannot suspend this tenant user". Behaviour is correct; the copy
  is not.
- **Self password reset is refused at the service.** `resetMemberPassword`
  rejects the actor's own id; self-service changes must use the current-password
  flow. Ownership removal is still allowed when another active admin remains.
- **Workspace user reads are capped.** `listTenantUsersByWorkspace` clamps to
  5000 rows; a larger workspace must use the paginated list endpoint rather than
  the whole-table helpers.

## Verification

```bash
pnpm --filter @mms/mod-iam build typecheck lint test
node --test scripts/ci/module-audience-boundaries.test.mjs   # tenant-web probe
pnpm run check:module-boundaries                             # app/module source ratchet

# Real-Postgres proof of the platform adapter (offset/count/order/tenant scoping):
pnpm --filter mms-api exec vitest run --config vitest.db.config.ts \
  src/__tests__/db-integration/iamPlatformSearch.db.integration.test.ts
```

The probe test proves `apps/tenant-web` cannot import
`@mms/mod-iam/frontend/platform` or `@mms/mod-iam/backend/*` (while `shared` and
`frontend/tenant` stay allowed), that `apps/platform-web` cannot import the
tenant audience, and that no app may import the module root. `apps/frontend` is
the interim hybrid: it may import either frontend audience app-wide, while
`src/tenant/**` keeps the tenant bans.
