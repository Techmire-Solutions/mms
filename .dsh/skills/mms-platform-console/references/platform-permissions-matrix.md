# Platform Apex Permissions & Capabilities Matrix

Defines platform apex administrative capabilities, distinct from tenant workspace RBAC.

## 1. Platform Permission Keys

Defined in `@mms/contracts` and configured in `apps/platform-web/src/platform/features/users/lib/platformPermissionConfig.ts`:

| Permission Key | Scope | Typical Admin Action |
|---|---|---|
| `workspaces` | Workspace Management | List, inspect, suspend, or configure tenant workspaces |
| `onboard` | Tenant Provisioning | Provision new workspaces, seed initial schemas, onboard founders |
| `settings` | Apex Platform Settings | Platform email/SMS gateway configuration, billing plans |
| `admins` | Platform Staff & RBAC | Manage platform admin users and assign platform permission sets |
| `system` | Health & System Operations | Node diagnostics, database metrics, audit partitions, worker status |
| `contacts` | Contact Directory Access | Read the platform-wide contact directory |
| `messaging` | Platform Messaging | Send/lookup platform messaging context |

## 2. Frontend Permission Checking

In Platform Console components:
```typescript
import { usePlatformPermissions } from '@/platform/hooks/usePlatformPermissions';

const { platformUser, can } = usePlatformPermissions();

// Check platform capability
if (can('workspaces')) {
  // Render workspace management controls
}
```

## 3. Backend Fastify Route Gating

In platform route modules (`packages/modules/platform/src/backend/platform/routes/`):
```typescript
import { authenticatePlatform, requirePlatformPermission } from "../deps.js";

fastify.post('/api/platform/workspaces', {
  preHandler: [authenticatePlatform, requirePlatformPermission("onboard")],
  handler: async (request, reply) => {
    // Grant + enablement already enforced by the preHandler.
    // Proceed with provisioning.
  },
});
```
