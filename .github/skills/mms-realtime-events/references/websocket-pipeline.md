# MMS WebSocket Real-Time Pipeline Architecture

This document details the real-time event distribution pipeline over `/api/ws`, cookie authentication mechanics, frame structures, and TanStack Query cache invalidation flows.

---

## 1. Connection Lifecycle & Authentication

The WebSocket pipeline provides low-latency, bidirectional event distribution between Fastify backend services and connected React client shells.

```
React Client                          Fastify Backend
     │                                      │
     │── GET /api/ws (Upgrade: websocket) ─►│
     │   Cookie: mms_access                │  (authenticateTenant middleware)
     │                                      │  Verify session & extract tenantId
     │◄── 101 Switching Protocols ──────────│
     │                                      │
     │                                      │  Register socket in TenantSocketMap
     │                                      │
```

- **Endpoint:** `apps/api/src/routes/common/websocket.ts`
- **Authentication:** Authenticated via the `mms_access` session cookie. Bearer tokens in URL query strings are strictly prohibited to prevent credential leaks in access logs.
- **Tenant Isolation:** Sockets are indexed by `tenantId`. Broadcasts are scoped to the originating workspace unless explicitly addressed to a system-wide platform operator.

---

## 2. Message Frame Specification

All frames exchanged over `/api/ws` use standard JSON serialization:

### Event Distribution Frame
```json
{
  "event": "database-update",
  "type": "collection",
  "key": "students"
}
```

### Background Job Progress Frame
```json
{
  "event": "job-progress",
  "jobId": "job_export_991",
  "progress": {
    "current": 3,
    "total": 4,
    "percent": 75
  }
}
```

---

## 3. Frontend Client Integration

Frontend subscription is managed via `apps/tenant-web/src/lib/tenantWebSocket.ts`:

- **Singleton Connection:** `connectTenantDatabaseSocket(handlers)` (`apps/tenant-web/src/lib/tenantWebSocket.ts`) owns the single active WebSocket connection per authenticated tenant session; callers receive a disconnect function.
- **Heartbeat & Reconnect:** Exponential backoff with jitter on disconnect (initial delay 500ms, cap 30s).
- **TanStack Query Invalidation Mapping:**
  ```typescript
  import { queryClient } from '@mms/fe-core/query';

  function handleDatabaseUpdate(event: DatabaseUpdateEvent) {
    const { entity, id } = event.payload;
    // Invalidate list queries for the entity
    queryClient.invalidateQueries({ queryKey: [entity, 'list'] });
    // Invalidate specific entity detail query if targeted
    if (id) {
      queryClient.invalidateQueries({ queryKey: [entity, 'detail', id] });
    }
  }
  ```

---

## 4. Verification

```bash
# Test Fastify WebSocket route injection
pnpm --filter mms-api test src/__tests__/websocketRoute.test.ts

# Test Frontend WebSocket client manager
pnpm --filter mms-tenant-web test src/lib/tenantWebSocket.test.ts
```
