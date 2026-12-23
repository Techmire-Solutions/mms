# BullMQ & Redis Operations Cheatsheet

Quick operational reference for diagnosing queues, active jobs, and worker health in MMS.

## 1. Queue Identifiers

Declared in `apps/api/src/worker/queues/index.ts`:

| Queue Constant | Redis Key Prefix | Typical Payload | Idempotent Replay? |
|---|---|---|---|
| `QUEUE_PDF_RENDERING` | `bull:mmsv2:pdf-rendering` | Invoice PDF, Report Card PDF | Yes (replaces artifact) |
| `QUEUE_BULK_EXPORT` | `bull:mmsv2:bulk-export` | CSV/Excel full-collection export | Yes (replaces artifact) |
| `QUEUE_MESSAGING_BROADCAST` | `bull:mmsv2:messaging-broadcast` | SMS / WhatsApp campaign batches | **Caution** (check message logs) |
| `QUEUE_SESSIONS_ROLLOVER` | `bull:mmsv2:sessions-rollover` | Session rollover jobs | Check tenant lock |
| `QUEUE_HASANAT_AWARDS` | `bull:mmsv2:hasanat-awards` | Hasanat point awards | Check tenant lock |
| `QUEUE_EXAMINATIONS` | `bull:mmsv2:examinations` | Marks imports, broadsheet exports | Check tenant lock |
| `QUEUE_QUESTION_BANK` | `bull:mmsv2:question-bank` | QB imports/exports, item analysis | Check tenant lock |
| `QUEUE_WORKSHOPS` | `bull:mmsv2:workshops` | Workshop participant imports/notifications | Check tenant lock |

`QUEUE_SETTINGS` in `queueConfig.ts` is the concurrency/priority map, not a queue.

Every key sits under `getQueuePrefix()` = `<QUEUE_PREFIX or bull>:mmsv2` (`packages/be-core/src/redis/bullmq.ts`), so another process on the same Redis that uses the bare `bull` prefix cannot take MMS jobs. A finished job records the commit that ran it as `workerBuild` (returned by `GET /api/background-jobs/:id`); a finished job **without** `workerBuild` was completed by an older or foreign process.

## 2. Redis Triage Commands

Connect using `redis-cli`:
```bash
redis-cli -u "$REDIS_URL"
```

### Checking Queue Depths
```bash
# Count waiting jobs
LLEN "bull:mmsv2:bulk-export:wait"

# Count active jobs currently claimed by a worker
LLEN "bull:mmsv2:bulk-export:active"

# Count failed jobs
ZCARD "bull:mmsv2:bulk-export:failed"

# Count completed jobs retained
ZCARD "bull:mmsv2:bulk-export:completed"
```

### Inspecting a Failed Job
```bash
# Get the 5 most recent failed job IDs
ZREVRANGE "bull:mmsv2:bulk-export:failed" 0 4

# View full job payload and failedReason
HGETALL "bull:mmsv2:bulk-export:<job-id>"
```

## 3. Worker Health & Heartbeat

- **Stalled Job Detection:** BullMQ workers renew job locks periodically. If a worker process exits or is killed during a job, BullMQ detects the expired lock (`stalledInterval: 30000`) and moves the job back to `wait` up to `maxStalledCount` times.
- **Worker Crash Loop Diagnostics:**
  ```bash
  pm2 status mmsv2-worker
  pm2 logs mmsv2-worker --lines 200 --err
  ```
- **Restarting Worker:**
  ```bash
  pm2 restart mmsv2-worker
  ```
