---
name: mms-realtime-events
description: WebSocket /api/ws event distribution, multiplexing, client cache invalidation. Use when live updates/subscriptions. Do NOT use for REST polling (use mms-query-factories), workers (use mms-background-jobs), or messaging (use mms-messaging).
license: Proprietary
metadata:
  owner: mms-platform
  last-verified: 2026-10-16
---

# MMS Real-Time Events & WebSocket Architecture

**Rules (norms SSOT):** `mms-api-interface.mdc` (route contracts) · `mms-data-layer.mdc` §4 (TanStack Query cache authority) · `mms-performance.mdc` §3, §5 (caching & push batching).

## When to use

- Dispatching live push events after backend data mutations or state changes
- Maintaining `/api/ws` Fastify WebSocket connection lifecycle, authentication, or multiplexing
- Subscribing to database updates in React client hooks via `useTenantDatabaseUpdates`
- Broadcasting BullMQ background job completion, export readiness, or outbox CDC events

## 1. WebSocket Protocol & Authentication

MMS uses a singular cookie-authenticated WebSocket endpoint (`/api/ws`):
- **Handshake & Auth**: Authenticated via the `mms_access` cookie during the HTTP upgrade. The connection is automatically bound to the tenant workspace (`subdomain`).
- **Connection Isolation**: Sockets are tracked per tenant workspace in `apps/api/src/lib/livePush.ts`. Clients never receive events or payload broadcasts across tenant boundaries.
- **Heartbeat & Reconnect**: The frontend client `tenantWebSocket.ts` implements exponential backoff reconnection and ping/pong heartbeats to keep the connection alive through reverse proxies.

## 2. Event Types & Cache Invalidation

Instead of pushing heavy entity payloads over WebSocket, MMS sends lightweight event descriptors that trigger targeted TanStack Query key invalidations:

| Event Type | Payload Shape | Client Handler Action |
|---|---|---|
| `database-update` (`type: "collection"`) | `{ event: "database-update", type: "collection", key: string }` | Invalidates matching collection query keys in `useTenantDatabaseUpdates.ts` |
| `database-update` (`type: "object"`) | `{ event: "database-update", type: "object", key: string }` | Invalidates the matching object detail key |
| `job-progress` / `job-completed` / `job-failed` | `{ event: "job-progress" \| "job-completed" \| "job-failed", jobId: string, progress?: { current: number, total: number, percent: number } }` | Updates background job tray state |

### Dispatching Events from Backend Services
Derived writes broadcast the **owning collection** after commit. A faculty/student role change that mutates contact tags must also broadcast `contacts`, not only `faculty`/`students`; otherwise open contact drawers keep stale locked chips.

```typescript
import { broadcastTenantUpdate } from '@mms/be-core/realtime';

// After a successful database transaction
await broadcastTenantUpdate(tenantSubdomain, 'collection', 'students');
```

## 3. Implementation Map

| Layer | Path |
|---|---|
| Backend WS Route | `apps/api/src/routes/common/websocket.ts` |
| Backend Live Push Dispatcher | `apps/api/src/lib/livePush.ts` |
| Frontend WS Client | `apps/tenant-web/src/lib/tenantWebSocket.ts` |
| Query Invalidation Hook | `apps/tenant-web/src/hooks/useTenantDatabaseUpdates.ts` |
| Integration Suite | `apps/api/src/__tests__/websocketRoute.test.ts` |

## 4. Verification

```bash
pnpm --filter mms-api test src/__tests__/websocketRoute.test.ts
pnpm --filter mms-tenant-web test src/lib/tenantWebSocket.test.ts
```

## References

- WebSocket Real-Time Pipeline Architecture: `references/websocket-pipeline.md`

## Related skills

`mms-query-factories`, `mms-backend-api`, `mms-background-jobs`, `mms-frontend`.
