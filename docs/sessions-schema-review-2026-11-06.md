# Sessions Module — Database Schema & Persistence Review (2026-11-06)

| Field | Value |
| --- | --- |
| Tree | `77efb2b00` (`main`, clean working tree) |
| Runtime | Node 24 · Fastify 5 · PostgreSQL 16 · Drizzle ORM (React client contract inspected, not run) |
| Method | Drizzle schema + relations → migration DDL `0054`–`0204` → meta snapshot `0204` → repositories / use-cases / routes → shared DTOs → ratchets |
| Gates | `check:db-projections` **pass** (0) · `check:migration-indexes` **pass** (174 baseline) · `check:migration-hygiene` **pass** · soft-delete verifier **FAIL (exit 1)** |
| Not run | Live PostgreSQL introspection; `test:db` (this pass makes no runtime change) |
| Change set | Documentation only — no schema, migration, runtime or test change |

**Scope note:** every "the DB has X" statement is sourced from the migration that created X. The Drizzle snapshot chain restarts at `0197` (27 snapshots for 205 migrations — known debt in `docs/open-items.md`), so the snapshot is **not** authoritative for anything between `0134` and `0196`. No `drizzle-kit` command was executed.

## 1. Verdict

**At risk.** The Sessions schema is tenant-isolated, mostly FK-indexed and soft-delete-aware on its root table, but the persistence layer is **not production-clean**: **9 High, 16 Medium** defects.

The High findings are behavioural, not cosmetic:

1. Archiving a session cascades **only enrollments** — attendance, registration links/applications, calendar events, fee structures, exams, hasanat and placements stay active against it, with no 409 pre-validation for the restrict-bearing ones (**SES-01**).
2. Removing a class switches `app.allow_hard_purge` on for the **entire transaction** (never reset) and then cascade-deletes the soft-delete-guarded `section_staff_assignments` / `section_student_roles` history the code comment claims is protected (**SES-02**).
3. OCC is **opt-in**, millisecond-precision, and its pre-read does not exclude archived rows — a bulk import or db-sync can silently rewrite a trashed session (**SES-03**).
4. `sessions.status` is declared as free-form `varchar` while the DB enforces a six-value CHECK; the list wraps it in `lower()` (defeating its index) and the bulk SQL still defaults to a value the CHECK rejects (**SES-04**).
5. The promotion tables' FKs/CHECKs exist in the DB but **not in Drizzle**; the class map has no class FKs at all (**SES-05**), and `session_class_timetable_period_staff` has no period FK (**SES-06**).
6. Section-role FKs / Category-C indexes exist in the DB but not in Drizzle (**SES-07**).
7. Session search derives `type` through a per-row correlated subquery, has no trigram index, and the report still reads a legacy, undeclared `session_timetable` table with a server-timezone "today" (**SES-08**).
8. The soft-delete verifier this ruleset relies on **fails at HEAD**, so session soft-delete drift is unenforced (**SES-09**).

## 2. Compliance matrix for the requested checks

### 2.1 Primary, foreign-key and compound filter indexes

| Requirement | Verdict | Notes |
| --- | --- | --- |
| Composite tenant PK on every session table | ✅ | `(workspace_subdomain, …)` on every session-domain table (22 across `sessionCoreTables`, `sessionClassSubTables`, `sessionSetupTables`, `sessionSections`, `sessionPromotion` and `academicCalendar`); `session_classes`/`session_faculty`/sub-tables include the parent id. |
| Every FK backed by an index | ✅ (except SES-06) | All session FKs have a leftmost-matching index. `session_class_timetable_period_staff.period_id` has no FK at all (SES-06). |
| Tenant column prefixes compound indexes | ✅ | Confirmed for every declared index. |
| Search indexes | ❌ | `ilike(name)`, `ilike(description)` and `ilike(<program-name subquery>)` have no trigram/GIN index although `pg_trgm` is installed (`0197_backend_review_hardening.sql:67`) and the contact/student pattern exists (`apps/backend/scripts/sql/0197_search_indexes_concurrent.sql`). |
| Filter/sort indexes match the list query | ❌ | Status is filtered as `lower(status)`, type is filtered/sorted on a subquery; default `start_date`/`updated_at` sorts have no partial composite index. The one good partial index (`sessions_workspace_start_date_active_idx`, `0090_performance_audit_indexes.sql:26`) is **not declared in Drizzle**. |
| Soft-delete 3-tier indexes | ⚠️ | `sessions` has A `(ws, deleted_at)`, B `(ws) WHERE deleted_at IS NULL`, C `(ws, deleted_at) WHERE deleted_at IS NOT NULL`. Section tables declare A + B but their Category-C indexes exist **DB-only** (`0167_class_sections.sql:106,173`). |
| No redundant indexes | ❌ | PK-prefix duplicates on nine child tables, C duplicating A on `sessions`, a tenant-only partial index, and a duplicate lookups index (§6). |

### 2.2 Soft-delete pattern, OCC and trigger safety

| Requirement | Verdict | Notes |
| --- | --- | --- |
| Sextuple on `sessions` | ✅ | `softDeleteColumns` (`sessionCoreTables.ts:47`), all six columns, `deletedWithCascade` nullable (SES-14). |
| `forbid_hard_delete()` trigger | ✅ present / ❌ scoped | Attached at `0108_soft_delete_schema_rls_and_triggers.sql:166-169`; `hardDeleteSession` sets the bypass correctly. But class removal leaves the bypass on transaction-wide (SES-02) and wipe-restore depends on an ambient flag (SES-22). |
| Cascade semantics (§6.8) | ❌ | Enrollments only; no 409 pre-validation and no `deletedWithCascade` on the other dependent tables (SES-01). The public registration view/submit *does* re-check `session.deletedAt`, so this is a retention/lifecycle gap rather than an open registration hole. |
| Restore taxonomy (§6.10) | ❌ | No uniqueness pre-validation / `23505 → 409` mapping / restorative sanitisation (SES-24 prerequisite). |
| Restore provenance on any resurrection (§6.12) | ⚠️ | Restore handler stamps `restored_at/restored_by`; an upsert never clears `deleted_at`, but it **does** rewrite trashed rows with no stamp (SES-03). |
| OCC on every mutation | ❌ | Update/postpone only, header-optional, ms precision; bulk status, delete/restore, section ops and promotion patches have no token (SES-03, SES-20). |
| `updated_at` maintained by the DB | ❌ | No `BEFORE UPDATE` trigger on `sessions` (only `session_promotion_runs` and section tables have one). |
| Admin/tenant gate for trash reads | ✅ | `includeDeleted` requires delete permission in the contract route (`sessionContractRouter.ts:38-44,100-105`). |
| RLS | ✅ | `ENABLE` + `FORCE ROW LEVEL SECURITY` and a tenant policy on **every** session table, including `session_promotion_*`, `session_working_days` and `session_registration_links`. |

### 2.3 N+1, cascade rules and nullability

| Requirement | Verdict | Notes |
| --- | --- | --- |
| Zero N+1 reads | ✅ reads / ❌ writes | List hydration is batched/aggregated (250-row slices, `json_agg`); write paths loop per record/class/section (§8). |
| Bounded reads | ❌ | `listSessionsByWorkspace` is unbounded when `limit` is omitted; several `inArray` lists are unchunked (SES-17). |
| No wildcard projections | ✅ | `check:db-projections` = 0; session repositories project explicit columns. |
| Cascade rules on related tables | ❌ | `session_class_timetable_period_staff` and the promotion class map lack FKs; `enrollment_placements`/staff history are not guarded (SES-06, SES-21). |
| Nullability correctness | ⚠️ | Intentional nullables are fine, but `deleted_with_cascade` is nullable, `status` accepts states the domain forbids at DB level only, and empty-string sentinels (`enrollment_deadline = ''`, `room = ''`) mix NULL/`''` (SES-04, SES-14, SES-15). |
| Typing (§1.3, §8) | ❌ | Two date/time fields are `varchar`; four JSONB blobs carry domain/config payloads; session PKs are `sess-<uuidv4>` text, not UUIDv7 (SES-14). |

## 3. High findings

### SES-01 — Soft-delete cascades only `enrollments`; dependants are left active with no restrict guard

**Where**

- `db/repositories/sessionRepositoryCascade.ts:56-88` (single) and `sessionRepositoryCascadeBulk.ts:36-66` (bulk) — the cascade `UPDATE` touches `enrollments` only.
- Surface 1: `db/repositories/attendanceRepositoryList.ts:82-90` — the attendance list `LEFT JOIN`s `sessions` with no session-archived predicate. Archived-session attendance is still listed; because the RLS soft-delete policy hides the archived session row from the join, the session name comes back empty rather than the row disappearing.
- Surface 2: `db/repositories/registrationLinkRepository.ts:120-133` and `:146-160` — link discovery/listing filters only `session_registration_links.deleted_at`, never the session, so an operator sees active links on an archived session. (The public *use cases* do re-check: `enrollments/use-cases/registrationPublicUseCases.ts:52,65,93` returns 404 for an archived session, so this is not an open registration hole.)
- No cascade and no probe for `finance_fee_structures`, `exam_classes`, `hasanat_distributions`, `tests`, `academic_calendar_events`, `enrollment_placements`, `registration_applications`, `session_promotion_runs`.
- Guard contrast: attendance writes already reject archived classes (`attendance/use-cases/attendanceForeignKeyValidation.ts:41-51,70-84`), which shows the intended pattern — soft-delete should guard its dependants the same way.

**Evidence.** None of the tables above is cascaded or pre-validated; restore symmetrically un-deletes only `deletedWithCascade = true` enrollments. Soft-deleting a session that already owns fee structures, exams or attendance succeeds silently instead of returning the 409 that `mms-data-layer.md` §6.8 requires for active dependent children.

**Impact.** The session trash becomes a partial state: dependants stay active and unattributed, the outbox/audit trail records no ownership, and a later purge/cleanup has nothing to fan out from. Fee structures and exams continue to reference an archived session.

**Suggested fix**

1. Before the cascade, probe restrict-bearing dependants (`finance_fee_structures`, `attendance`, `exam_classes`, `hasanat_distributions`, `tests`) and return **409** with the specific entity, instead of archiving the parent silently.
2. Cascade **archive** the remaining dependants in the same transaction (one statement per table, under the existing session `FOR UPDATE`):

```sql
UPDATE attendance a
   SET deleted_at = $now, deleted_by = $actor, deleted_with_cascade = true,
       deletion_reason = 'Cascade: parent session deleted', updated_at = $now
 WHERE a.workspace_subdomain = $ws
   AND a.deleted_at IS NULL
   AND a.class_id IN (SELECT c.id FROM session_classes c
                       WHERE c.workspace_subdomain = $ws AND c.session_id = $sid);
```

3. Archive `session_registration_links` + `registration_applications` (and restore them symmetrically, `deleted_with_cascade`-scoped).
4. Add `sessions.deleted_at IS NULL` to dependent read joins (`attendanceRepositoryList.ts`, report/export queries, calendar).
5. Extend `recordCascadeEvents` to include the newly cascaded entity types in the outbox batch.

### SES-02 — Class removal leaves the hard-delete guard off transaction-wide and destroys guarded history

**Where**

- `db/repositories/sessionRepositoryPersistClasses.ts:84-90` — `SELECT set_config('app.allow_hard_purge', 'true', true)` then `DELETE FROM session_classes`; the flag is transaction-scoped and never reset.
- Cascade target: `session_class_sections` → `section_staff_assignments` / `section_student_roles`, whose `forbid_hard_delete` triggers are attached at `0167_class_sections.sql:127-129,194-196`.
- Guard gap: `db/repositories/sessionClassReferenceGuard.ts:28-44` checks attendance, fee structures, hasanat, tests, enrollments and exam classes — **not** section staff, section roles or placements. The inline comment at `sessionRepositoryPersistClasses.ts:85` ("cascade to their sections' staff history, which is soft-delete guarded") is contradicted by the flag it sets.

**Impact.** Removing a class that has only staff/role history silently hard-deletes that history; because `SET LOCAL` persists to the end of the transaction, every later guarded `DELETE` in the same save (now or after a future edit) runs unguarded — a latent data-loss switch.

**Suggested fix**

1. Extend the guard to `EXISTS` on `section_staff_assignments`, `section_student_roles` and `enrollment_placements` for the removed classes' sections (the `withArchivedVisible` helper already exists for this).
2. Archive rather than delete history: `UPDATE section_staff_assignments SET deleted_at = …, deleted_with_cascade = true WHERE section_id IN (…)`, likewise roles; only delete a section when its history is empty.
3. Reset the bypass immediately after the delete — `SELECT set_config('app.allow_hard_purge', 'false', true)` — or perform the delete through a single-statement helper that sets and restores it.
4. Add a regression test that removes a class with staff history and asserts retention + a 409 for the history case.

### SES-03 — OCC is opt-in, millisecond-precise, and archived rows can be rewritten

**Where**

- `db/repositories/sessionRepositoryPersist.ts:57-99`: `expectedUpdatedAt` is compared only when supplied; both sides are JS `Date#toISOString()` (ms); the pre-read at `:78-82` has **no** `isNull(sessions.deletedAt)`.
- `db/repositories/sessionRepositoryPersist.ts:159-181`: `bulkSaveSessions` and `replaceSessionsForWorkspace` call `persistSessionTx` per record (which upserts and may rewrite an archived row), and `replaceSessionsForWorkspace` hard-deletes every session row (`tx.delete(sessions)`).
- `sessions/use-cases/sessionsUseCases.ts:126-147`: the update merges the client body over its own pre-read and replaces the whole aggregate; a caller that omits `x-expected-updated-at` silently drops concurrent class/fee edits.
- `routes/tenant/sessions/sessionContractRouter.ts:142-145`: the header is optional.
- No `BEFORE UPDATE` trigger maintains `updated_at` on `sessions` (contrast `0177_session_promotion.sql:78-80` and `0167_class_sections.sql:60-62`).
- No token at all on `bulkUpdateSessionsStatusSql` (`sessionRepositoryList.ts:253-283`), delete/restore/bulk, or section operations.

**Suggested fix**

1. Add `version bigint NOT NULL DEFAULT 0` (or compare `updated_at` at **microsecond** precision via `to_char(updated_at, 'YYYY-MM-DD"T"HH24:MI:SS.USOF')`).
2. Return the version on read and require it on every aggregate write, delete, restore and bulk status; `409` on mismatch, and add `RETURNING updated_at` so the token returned to the client is the value the DB actually wrote.
3. Add `CREATE TRIGGER update_sessions_updated_at BEFORE UPDATE ON "sessions" FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();` and stop hand-setting `updatedAt` in SQL paths that would then double-bump.
4. Filter the OCC pre-read with `isNull(sessions.deletedAt)`; when a write clears `deleted_at`, stamp `restored_at/restored_by` in the same statement (§6.12).
5. Make the header mandatory for `PUT` (after a client release window), or document the lost-update window in `mms-api-interface.md` §6 and gate full-aggregate saves behind it.

### SES-04 — `status` schema/DB drift, index-defeating filter, invalid bulk default

**Where**

- `db/schema/sessionCoreTables.ts:38` — `varchar(50) NOT NULL DEFAULT 'draft'`, no `check()`; the DB has `sessions_status_lifecycle_check` (six lowercase states) from `0169_session_lifecycle.sql:32-37`.
- `db/repositories/sessionRepositoryList.ts:101` — `inArray(sql\`lower(${sessions.status})\`, statuses)` makes `sessions_workspace_status_idx` unusable; `:107` does the same to the type subquery.
- `db/repositories/sessionRepositoryList.ts:262` — `status.trim().toLowerCase() || "active"`; `active` is not a lifecycle state and the DB CHECK rejects it.
- `db/repositories/sessionRepositoryList.ts:195-198` — the aggregate mixes `s.status = 'in_progress'` (raw) with `lower(s.status)` for other buckets.

**Suggested fix**

1. Declare the existing constraint with `check()` (already used at 39 sites across the schema) and, in a later expand/contract migration, convert `status` to `pgEnum` per `mms-data-layer.md` §1.3.
2. Since `0169` remapped all rows and the CHECK enforces lowercase, filter on the raw column: `inArray(sessions.status, statuses)`.
3. Replace the `"active"` fallback with `normalizeSessionStatus(status)`.
4. Make the command-centre aggregate consistent (`status IN (…)` on the raw column).

### SES-05 — Promotion tables: Drizzle declares none of the DB's FKs/CHECKs; the class map has no class FKs

**Where**

- `db/schema/sessionPromotion.ts:5-35` — no `foreignKey`, no `check`; `db/schema/sessionPromotion.ts:38-51` — PK only.
- DB: `0177_session_promotion.sql:34-37` (`source → sessions ON DELETE CASCADE`, `target → sessions ON DELETE SET NULL`), `:30-31` mode/status CHECKs, `:73-74` (`class_map.run → session_promotion_runs ON DELETE CASCADE`).
- No FK from `source_class_id`/`next_class_id` to `session_classes`, and no index on `next_class_id`.

**Impact.** The ORM sees an unconstrained table; readers trust stale class ids; the snapshot (`meta/0204_..._snapshot.json`) confirms the drift (`session_promotion_runs` carries only its workspace FK). Violates the §1.7 deliverable trinity.

**Suggested fix.** Declare the three existing FKs (source, target, run) and the two CHECKs in `sessionPromotion.ts`, add `relations()`, and add the two class FKs in a migration:

```sql
ALTER TABLE session_promotion_class_map
  ADD CONSTRAINT session_promotion_class_map_source_class_fk
    FOREIGN KEY (workspace_subdomain, source_class_id)
    REFERENCES session_classes (workspace_subdomain, id) ON DELETE RESTRICT,
  ADD CONSTRAINT session_promotion_class_map_next_class_fk
    FOREIGN KEY (workspace_subdomain, next_class_id)
    REFERENCES session_classes (workspace_subdomain, id) ON DELETE SET NULL (next_class_id);
```

(Choose RESTRICT vs CASCADE deliberately: a rollover history row should not vanish with a class.)

### SES-06 — `session_class_timetable_period_staff.period_id` has no FK

**Where.** `db/schema/sessionSections.ts:153-187` and `0167_class_sections.sql:213-224` — period staff rows reference `period_id` with an index but **no** constraint in either schema or DB.

**Impact.** Any period delete outside `deleteClassChildrenTx` (which hand-deletes staff first, `sessionRepositoryClassChildren.ts:189-205`) leaves orphan "assistant teacher" rows pointing at a missing period.

**Suggested fix.** The referenced columns need a unique key first: `session_class_timetable_periods` has PK `(ws, timetable_id, id)` but **no** unique `(ws, id)`, so a period FK cannot be created until that index exists. Add both in the same migration (the write order already inserts periods before staff and deletes staff before periods, so an immediate FK is safe):

```sql
-- prerequisite: a unique key on the referenced columns
CREATE UNIQUE INDEX IF NOT EXISTS session_class_timetable_periods_ws_id_uidx
  ON session_class_timetable_periods (workspace_subdomain, id);

ALTER TABLE session_class_timetable_period_staff
  ADD CONSTRAINT session_class_timetable_period_staff_period_fk
    FOREIGN KEY (workspace_subdomain, period_id)
    REFERENCES session_class_timetable_periods (workspace_subdomain, id) ON DELETE CASCADE;
```

### SES-07 — Section-role FK and Category-C indexes are DB-only (schema/snapshot drift)

**Where.** `db/schema/sessionSections.ts:117-150` omits `section_student_roles.enrollment_id → enrollments ON DELETE CASCADE` (created at `0167_class_sections.sql:163`) and both Category-C indexes (`0167_class_sections.sql:106,173`). Snapshot `0204` confirms: `section_student_roles` has only workspace + section FKs and no `*_deleted_records_idx`.

**Impact.** The ORM cannot model the cascade (a restored/erroneous delete path is invisible to Drizzle), and the rule-mandated Category-C index is undeclared despite existing in production.

**Suggested fix.** Declare the FK and both indexes in `sessionSections.ts` (`index(...).where(sql\`... is not null\`)`) and carry them through the **idempotent reconciliation migration** (M-2) rather than a bare `generate`, which would re-emit `ADD CONSTRAINT` for objects the DB already has and fail; verify the resulting snapshot records them, then add a cascade integration test.

### SES-08 — Derived `type` in WHERE/ORDER, no trigram search, legacy table in the report, server-TZ "today"

**Where**

- `db/repositories/academicCatalogNameSql.ts:10-11` — `sessionTypeSql` is a correlated subquery over `programs`; consumed in WHERE/SELECT/ORDER at `sessionRepositoryList.ts:45-47,71-73,104-108` and `sessionRepositoryWidgets.ts:15-16`.
- Search has no trigram index: `sessionRepositoryList.ts:40-49` uses `ilike` on `name`/`description`/type; `pg_trgm` is installed (`0197_backend_review_hardening.sql:67`) but only contacts/students have trgm indexes.
- `db/repositories/sessionRepositoryReport.ts:16` — `new Date().getDay()` (server local) selects the weekday.
- `db/repositories/sessionRepositoryReport.ts:105-113` — reads `session_timetable` (`day`, `location`, `start_time`, `end_time`), a table created in `0054_sessions_3nf_normalization.sql:33`, absent from every Drizzle module, and never dropped.

**Impact.** Type filter/sort degrades to a per-row subquery scan; name search is a per-tenant scan; "today's sessions" is wrong for tenants outside the server timezone (§8.3/§8.5) and reads a legacy table that the 3NF wave replaced with `session_class_timetables` + periods.

**Suggested fix.** `LEFT JOIN programs p ON p.workspace_subdomain = s.workspace_subdomain AND p.id = s.program_id` and filter/sort `p.name` (index `programs(workspace_subdomain, lower(btrim(name)))` already exists via the partial unique). Add out-of-band `gin (lower(name) gin_trgm_ops)` / description indexes through `index:concurrent`. Rewrite the report against `session_class_timetables` + `session_class_timetable_periods`, and derive the weekday from the workspace timezone (`workspaceToday()`/`loadWorkspaceRow`). Then drop `session_timetable` in the same migration chain that retires the report query.

### SES-09 — The soft-delete schema gate fails at HEAD

**Where.** `.agent/skills/mms-soft-delete/scripts/verify-soft-delete-schema.sh:24-30` inspects `sessions.ts` and `contacts.ts`, which are barrels (`schema/sessions.ts:10-13`, `schema/contacts.ts`); the columns live in `sessionCoreTables.ts` / `contact*Tables.ts`. Running it now:

```text
✗ Table schema contacts.ts is missing soft-delete columns (deletedAt/softDeleteColumns)
✗ Table schema sessions.ts is missing soft-delete columns (deletedAt/softDeleteColumns)
EXIT=1
```

**Impact.** Every soft-delete norm in this review is advisory in practice: the script is referenced only from the skill body (not wired into CI or the pre-commit hook) **and** it fails when run, because it reads the wrong files. Contradicts the `mms-agent-universal` enforcement rule.

**Suggested fix.** Resolve the table modules (walk re-exports or point at `sessionCoreTables.ts`/`contactCoreTables.ts`), assert each of the six columns plus A/B/C indexes, and wire the script into CI next to `check:db-projections`.

## 4. Medium findings

### SES-10 — Redundant indexes (write amplification)

- PK-prefix duplicates: `session_faculty_workspace_session_idx` (`sessionCoreTables.ts:105`); `session_class_{fees,schedules,budgets,discounts,timetables,refreshments,scholarships}_workspace_class_idx` (`sessionClassSubTables.ts:37-40,67-70,97-100,133-136,161-164,243-246`); `session_class_timetable_periods_workspace_timetable_idx` (`:207-210`); `scholarship_eligibilities_workspace_idx` (`sessionSetupTables.ts:42`) and `session_lookups_workspace_kind_idx` (`:99`, covered by the unique `:94-98`).
- Category-C duplicate of Category-A on `sessions` (`sessionCoreTables.ts:68` vs `:72-74`).
- `sessions_workspace_active_idx` indexes only `(workspace_subdomain)` — the planner rarely prefers it over the PK prefix.
- `session_class_timetable_period_staff_period_idx` (`sessionSections.ts:173-176`) is the prefix of its own unique index (`:181-185`).

**Fix:** drop the proven-redundant ones in one maintenance migration (drop is fast but takes an `ACCESS EXCLUSIVE` lock — schedule via the deploy window), after `pg_stat_user_indexes.idx_scan = 0` for a full retention window.

### SES-11 — Missing hot-path indexes

| Query | Current support | Proposed |
| --- | --- | --- |
| Work list: `ws + deleted_at IS NULL + status + ORDER BY start_date` | `(ws, status)` non-partial; `lower()` filter defeats it | `(ws, status, start_date) WHERE deleted_at IS NULL` |
| Work list default/`startDate` sort | DB-only `sessions_workspace_start_date_active_idx` (`0090:26`), undeclared | declare it in Drizzle |
| `updatedAt` sort (`sessionRepositoryList.ts:60-64`) | none | `(ws, updated_at) WHERE deleted_at IS NULL` |
| Name/description search | none | `gin (lower(name) gin_trgm_ops)`, `gin (description gin_trgm_ops)` (out of band) |
| Promotion queue `status IN ('queued','running')` | `(ws, source_session_id, created_at)` only | `(ws, status)` |
| Class-map joins by `next_class_id` | none | `(ws, next_class_id)` |

New indexes on `sessions` must go through `pnpm --filter mms-backend index:concurrent` (sessions is counted as a large table by `check:migration-indexes`).

### SES-12 — Dead denormalized column `session_classes.enrolled`

`sessionCoreTables.ts:127` declares it; `sessionRepositoryPersistClasses.ts:114-117` writes `0` on every save; every read recomputes from `enrollments` (`sessionRepositoryHydrateBatched.ts:61`, `sessionRepositoryHydrate.ts:110`). No code reads the stored value. **Fix:** drop the column in a forward migration after confirming no reporting surface (`grep` across backend, e2e, shared) reads it; do not start maintaining it.

### SES-13 — Legacy session tables never dropped

`session_timetable`, `session_discounts`, `session_events`, `session_budget_incomes`, `session_budget_expenses`, `session_tabarruk` were created by `0054_sessions_3nf_normalization.sql` and superseded by the `0110` model-6 tables. They are absent from Drizzle, still FK-cascade from `sessions`, and one (`session_timetable`) is still queried by SES-08. **Fix:** retire the report query first, then `DROP TABLE` in a forward migration (confirm with the backup/restore mapping that none is snapshotted).

### SES-14 — Typing and nullability

- `session_classes.enrollment_deadline varchar(35) NOT NULL DEFAULT ''` (`sessionCoreTables.ts:128`) — a date stored as free text; `session_classes.room`/`facultyName` mix NULL and `''` (`:131-132`).
- `session_class_timetable_periods.start_time/end_time varchar(20)` (`sessionClassSubTables.ts:185-186`) — should be `time`/`timestamptz` per §8.
- JSONB domain blobs: `session_class_discounts.eligibility_criteria` (`sessionClassSubTables.ts:124-127`, domain data), `session_lookups.meta` (`sessionSetupTables.ts:88`), `session_field_configs.config` and `session_module_preferences.preferences` (`:109,121` — configuration, arguably acceptable).
- `deleted_with_cascade boolean DEFAULT false` is nullable (`softDeleteSchema.ts:39-41`).
- Session ids are `text` `sess-<uuidv4>` (`services/genericRelationalService.ts:61`) — UUIDv7 is the §1.3 standard and would restore index locality.

**Fix:** expand/contract each column (`enrollment_deadline` → `date` with a validated backfill; `start_time`/`end_time` → `time`; `deleted_with_cascade` → `NOT NULL DEFAULT false`), move `eligibility_criteria` to typed columns or a child table, and adopt `uuidv7()` for new ids while keeping existing rows.

### SES-15 — Missing domain CHECKs

The DB has only two constraints on `sessions` (`status`, `min_attendance_pct`). Nothing prevents `end_date < start_date`, a completed session without dates, `percentage > 100` on class discounts (`sessionClassSubTables.ts:121`), negative fee/budget amounts, `quantity <= 0` on refreshments (`:236`), or negative `family_members` (`sessionSetupTables.ts:33`).

**Fix:** add `CHECK` predicates (declared with `check()` and created idempotently in the next migration): date ordering, `discount 0..100`, non-negative money, `quantity >= 1`, `family_members >= 0`, and a lifecycle-aware date requirement (`status = 'draft' OR start_date IS NOT NULL`).

### SES-16 — Setup singletons: no OCC, cross-tenant read path

`db/repositories/moduleSetupRepoSingletonJson.ts:99-118` blindly upserts the whole JSON document (last writer wins); `:80-96` reads via `getRootDb()` with no tenant transaction (scoped by the caller's subdomain list, but outside RLS). **Fix:** add an `updated_at` (or version) compare on the upsert and return 409; route the multi-tenant read through `withGlobalTenant`/`withTenant` so the RLS posture is explicit.

### SES-17 — N+1 write loops and unbounded reads

- `sessionRepositoryPersist.ts:159-168` — `bulkSaveSessions` runs `persistSessionTx` per record (each: upsert + faculty delete/insert + class rewrite + audit).
- `sessionRepositoryPersist.ts:170-181` — `replaceSessionsForWorkspace` loops and hard-deletes the world first (see SES-22).
- `sessionRepositoryPersistClasses.ts:93-128`, `sessionRepositorySections.ts:140-158`, `sessionRepositoryClassChildren.ts:228-249` — per-row inserts/upserts.
- `sessionRepositoryWidgets.ts:82-174` — `Promise.all(queries.map(...))` issues 2–3 aggregate queries per widget in parallel.
- Unbounded reads: `sessionRepositoryQueries.ts:48-67` (`listSessionsByWorkspace` without `limit`), `:104-172` (unchunked `inArray`), `sessionSectionsHydrate.ts:57-60,92-95` (unbounded IN lists built from every class/period of the page), `sessionPromotionRepository.ts:136-158`.
- Minor consistency: `listSessionsPage` counts/pages in `withTenantRead` and hydrates in a second `withTenantRead` transaction (`sessionRepositoryList.ts:129-171`), so a concurrent delete can produce a page with missing rows.

**Fix:** batch the write paths (multi-row `VALUES`, `ON CONFLICT DO UPDATE`, one faculty replace), chunk every `inArray` at `BATCH_SIZE = 250`, bound `listSessionsByWorkspace` (or make the parameter required), and add a `WHERE id IN (…)` filter to hydration so the returned set always matches the page.

### SES-18 — Cascaded enrollments are not audited

`sessionCascadeEvents.ts:42-54` writes one audit row per session (correct for the hash chain) but only outbox rows for the cascaded enrollments. A cascaded enrollment delete/restore therefore has no audit trail row (§5.1 "What"). **Fix:** append one `recordModernAuditEvent` per cascaded enrollment inside the same transaction (keep the batched outbox emission per §5.10).

### SES-19 — Session-level faculty are not validated as active

`sessionsUseCases.ts:61-84` validates only `record.classes[].facultyId`. `persistSessionTx` inserts `sessionFaculty` rows (`sessionRepositoryPersist.ts:113-125`) without the same archived-faculty check, so an archived teacher can remain/be added on a session. **Fix:** collect `record.faculty[].facultyId` into the same validation and reject archived ids with a 400 field error.

### SES-20 — Sections have no OCC

`session_class_sections.updatedAt` exists and is trigger-maintained (`0167_class_sections.sql:60-62`) but is never compared. `sectionOperationsUseCases.ts` (merge/split/close) moves enrollments without a version token, so two concurrent merges can double-move a roster. **Fix:** add the same version predicate to section operations (or a `FOR UPDATE` on the section row plus a roster precondition), and return 409 on stale templates.

### SES-21 — Removal guards incomplete; deferrable-FK contract invisible to Drizzle

- `sessionClassReferenceGuard.ts:28-59` and `sessionRepositorySections.ts:23-61` never check `enrollment_placements`, so a transfer/placement history trips a raw FK violation surfaced as a generic 409 (`lib/contractError.ts:54`) instead of the specific conflict.
- **Deferrability drift:** every session-class child FK is `DEFERRABLE INITIALLY DEFERRED` in the DB — the seven class children and periods at `0171_session_class_integrity.sql:34-77`, and `enrollments_session_class_fk` at `0085_repair_enrollment_session_classes.sql:236-241` — while Drizzle declares the cascading ones `.onDelete("cascade")` (the enrollments one with no action) and neither the schema nor the snapshot records deferrability. Drizzle cannot express `DEFERRABLE`, so either document it as a reviewed exception with a migration test, or prove no write path needs the deferral and drop it — silent drift is not an option.

**Fix:** add the placements probe to both guards; add a schema comment + a migration test asserting the deferrable contract, or prove no path needs the deferral and drop it.

### SES-22 — Hard purge: dead helper, ambient bypass, no worker coverage

`hardDeleteSession` (`sessionRepositoryCascade.ts:169-178`) is exported from `sessionRepositoryPersist.ts:19` but has **no caller**, and no purge-worker candidate list includes sessions (`worker/purgeArchivedRecordsJob.ts`). Meanwhile `replaceSessionsForWorkspace` only survives its own `tx.delete(sessions)` because `services/dbSyncRestoreService.ts:126` switches the purge flag on for the whole restore transaction — an ambient coupling with no local guard or audit.

**Fix:** decide the retention policy (open question 2), then either wire sessions into the purge worker with the standard 500-row `SKIP LOCKED` loop and audit, or delete `hardDeleteSession`. Make the wipe-restore path assert the bypass explicitly and record an audit row for the destructive replace.

### SES-23 — Missing server-owned attribution columns

`sessions` has no `created_by`/`updated_by` (contrast `session_promotion_runs.created_by` at `0177:26` and the catalog tables at `0166:32-33`), so attribution relies entirely on the audit chain. **Fix:** add the two nullable columns and stamp them at the write choke point (`persistSessionTx`) per §5.9.

### SES-24 — No natural-key uniqueness (product decision)

- No partial unique `sessions(workspace_subdomain, lower(btrim(name))) WHERE deleted_at IS NULL`; duplicate "Academic Year 2026" rows are accepted. The catalog tables already use this pattern (`academicCatalogs.ts:53-55`).
- `session_faculty` has no unique `(workspace_subdomain, session_id, faculty_id)`; the whole-aggregate replace hides duplicates, but an import/upsert can create them.
- `session_lookups` enforces uniqueness on the mutable `sort_order` (`sessionSetupTables.ts:94-98`) rather than identity, forcing delete-and-reinsert on every reorder (`moduleSetupRepoLookups.ts:113-139`).

**Fix:** confirm with product; if duplicates are invalid, add the partial unique index + a restore-time `23505 → 409` trap (`mapRestoreError`) before shipping the index. Add the faculty pair unique and dedupe in the same migration.

### SES-25 — No gate compares applied DDL with the Drizzle declarations

`scripts/check-migration-hygiene.mjs` only enforces snapshot presence; nothing compares the migration DDL against `schema.ts`/the snapshot. That is how SES-05/06/07 and the drift table below accumulated. **Fix:** add a migration-hygiene check that parses `CONSTRAINT`/`CHECK`/`CREATE INDEX` names from applied SQL and asserts each appears in the latest snapshot (allowlist for `NOT VALID`/deferrable), starting from the session tables.

## 5. Drift inventory (DB object → declared where)

| Object | Created in | In Drizzle schema | In snapshot 0204 |
| --- | --- | --- | --- |
| `sessions_status_lifecycle_check` | `0169:32-37` | ❌ | ❌ |
| `sessions_min_attendance_pct_check` | `0178:19-23` | ❌ | ❌ |
| `session_class_sections_{status,capacity,name_not_blank}_check` | `0167:29-32` | ❌ | ❌ |
| `section_staff_assignments_{role,period}_check` | `0167:86-88` | ❌ | ❌ |
| `section_student_roles_{role,period}_check` | `0167:157-158` | ❌ | ❌ |
| `session_class_timetable_period_staff_role_check` | `0167:213` | ❌ | ❌ |
| `session_promotion_runs_{mode,status}_check` | `0177:30-31` | ❌ | ❌ |
| `session_categories_{status,name_not_blank}_check` | `0166:35-36` | ❌ | ❌ |
| `session_promotion_runs_source_fk` / `_target_fk` | `0177:34-37` | ❌ | ❌ (workspace only) |
| `session_promotion_class_map_run_fk` | `0177:73-74` | ❌ | ❌ (workspace only) |
| `section_student_roles_enrollment_fk` | `0167:163` | ❌ | ❌ |
| `section_staff_assignments_deleted_records_idx` | `0167:106` | ❌ | ❌ |
| `section_student_roles_deleted_records_idx` | `0167:173` | ❌ | ❌ |
| `sessions_workspace_start_date_active_idx` | `0090:26` | ❌ | ❌ |
| Session-class child FKs + `enrollments_session_class_fk`: `DEFERRABLE INITIALLY DEFERRED` | `0171:34-77`, `0085:236-241` | ⚠️ non-deferrable | ⚠️ non-deferrable |
| `session_class_timetable_period_staff.period_id` FK | — | ❌ | ❌ (object does not exist) |

Snapshot `meta/0204_contact_attachments_legacy_columns_snapshot.json` was checked directly: `sessions`, `session_class_sections`, `section_staff_assignments` and `session_promotion_runs` all carry `checkConstraints: {}`, and `session_promotion_runs` carries only its workspace foreign key.

## 6. Index inventory (session tables)

| Table | Declared | DB-only | Redundant / removable | Missing |
| --- | --- | --- | --- | --- |
| `sessions` | PK, category, program, name, status, start_date, A/B/C (no unique) | `sessions_workspace_start_date_active_idx` | C duplicates A; tenant-only B | `(ws, status, start_date) WHERE deleted_at IS NULL`, `(ws, updated_at)`, name/description trgm |
| `session_classes` | PK, unique `(ws,id)`, session, faculty, program, functional unique name | — | session index duplicates PK prefix | — |
| `session_faculty` | PK, session, faculty | — | session index duplicates PK prefix | unique `(ws, session, faculty)` |
| `session_class_{fees,schedules,budgets,discounts,timetables,refreshments,scholarships}` | PK, class index, class FK | — | class index duplicates PK prefix | — (children are hard-deleted) |
| `session_class_timetable_periods` | PK, subject, faculty, timetable | — | timetable index duplicates PK prefix | unique `(ws, id)` so `period_staff` can carry its FK (SES-06) |
| `session_class_sections` | PK, class, session, functional unique name | — | — | `(ws, class_id, status)` optional |
| `section_staff_assignments` | PK, section-active, faculty-active, subject, A | C | — | — |
| `section_student_roles` | PK, section-active, enrollment, A | C, enrollment FK | — | — |
| `session_class_timetable_period_staff` | PK, period, faculty, unique period+faculty | — | period index duplicates unique prefix | FK (SES-06) |
| `session_working_days` | PK | — | — | — |
| `session_promotion_runs` | PK, source, target | source/target FKs, checks | — | `(ws, status)` |
| `session_promotion_class_map` | PK | run FK | — | class FKs, `(ws, next_class_id)` |
| `session_lookups` | PK, unique `(ws,kind,sort)`, `(ws,kind)` | — | `(ws,kind)` duplicate | — |
| `session_field_configs` / `session_module_preferences` | PK `(ws)` | — | — | — |
| `scholarship_eligibilities` | PK, `(ws)` | — | `(ws)` duplicates PK prefix | — |

## 7. N+1 and query-pattern inventory

| Location | Pattern | Rule | Recommended |
| --- | --- | --- | --- |
| `sessionRepositoryPersist.ts:159-181` | Per-record persist inside one transaction | §2.4/§6.9 (no per-row loops) | Batched upserts + one faculty rewrite |
| `sessionRepositoryPersistClasses.ts:93-128` | Per-class insert + section persist | §2.4 | Multi-row insert |
| `sessionRepositoryClassChildren.ts:228-249` | Per-row inserts for child rows | §2.4 | Multi-row `VALUES` |
| `sessionRepositoryWidgets.ts:82-174` | `Promise.all` fan-out of aggregates | §1 (`Promise.all` N+1 ban) | Single `GROUP BY` + filtered aggregates |
| `sessionRepositoryQueries.ts:48-67` | Unbounded tenant dump when `limit` absent | §1 bounded pagination | Require `limit` or cap at 100 |
| `sessionRepositoryQueries.ts:104-172`, `sessionSectionsHydrate.ts:57-60,92-95`, `sessionPromotionRepository.ts:136-158` | Unbounded `IN (…)` | `BATCH_SIZE = 250` | Chunk |
| `sessionRepositoryList.ts:129-171` | Page + hydrate in two read transactions | §2.3 read-your-writes | Hydrate in the same transaction or filter by page ids |
| `sessionCascadeEvents.ts:42-54` | Per-session audit loop | §5.10 (required per record) | Keep — correct for the hash chain |
| `sessionRepositoryHydrate*.ts` | Batched/aggregated child hydration, 250-row slices | Compliant | Keep |

## 8. Proposed remediation backlog (recorded, **not applied**)

Numbering is provisional; renumber to the next free migration tag at implementation time. Nothing here has been executed.

### M-1 — Schema declarations (no DDL)

- `sessionCoreTables.ts`: `check()` for the status lifecycle, `min_attendance_pct`, date ordering; declare `sessions_workspace_start_date_active_idx`; make `deleted_with_cascade` `notNull().default(false)`.
- `sessionPromotion.ts`: source/target/run FKs, mode/status checks, `relations()`.
- `sessionSections.ts`: enrollment FK, Category-C indexes, period FK (with M-2).
- `enrollments.ts` / `sessionClassSubTables.ts`: document the DB-only `DEFERRABLE INITIALLY DEFERRED` contract on the session-class child FKs (comment + migration test) or drop the deferral once `persistSessionClassesTx` ordering is proven.
- `sessionSetupTables.ts` / `sessionClassSubTables.ts`: check() for money/percentage/quantity/date-order.

### M-2 — Forward-only migration (proposed `0205_sessions_schema_hardening.sql`)

`SET LOCAL lock_timeout = '2s';` first; idempotent `DO $$ … EXCEPTION WHEN duplicate_object` blocks for every constraint (required for SES-07 objects that already exist in the DB) and `CREATE INDEX IF NOT EXISTS` only on child tables (never plain on `sessions`); commit SQL + `_journal.json` + meta snapshot in the same change per `mms-schema-migrate`. Contents: SES-05/06/07 FKs, all missing CHECKs, the periods `(ws, id)` unique prerequisite, `session_classes.enrolled` drop (after code removal), legacy table drops (after SES-08), `sessions.version` + update trigger, `created_by/updated_by`.

### M-3 — Concurrent index script

New `apps/backend/src/scripts/sessions_search_concurrent_indexes.sql` (pattern: `session_promotion_concurrent_indexes.sql`): trgm on `sessions.name`/`description`, `(ws, status, start_date) WHERE deleted_at IS NULL`, `(ws, updated_at) WHERE deleted_at IS NULL`, promotion `(ws, status)`, class-map `(ws, next_class_id)`. Run via `pnpm --filter mms-backend index:concurrent --file …` as a deploy step.

### M-4 — Persistence patches

| File | Change |
| --- | --- |
| `sessionRepositoryCascade.ts` / `…Bulk.ts` | Full cascade scope + restrict pre-validation + enrollment audit rows (SES-01, SES-18) |
| `sessionRepositoryPersist.ts` | Version/OCC on every write, archived-row guard, batched bulk save, explicit bypass for the wipe-restore replace (SES-03, SES-17, SES-22) |
| `sessionRepositoryPersistClasses.ts` | Archive staff/roles instead of cascade delete, guard placements, reset the purge flag (SES-02) |
| `sessionClassReferenceGuard.ts` | Placements + staff/role probes (SES-02, SES-21) |
| `sessionRepositoryList.ts` / `academicCatalogNameSql.ts` | Join programs; raw status filter; no stub defaults (SES-04, SES-08) |
| `sessionRepositoryReport.ts` | Workspace timezone + `session_class_timetables` (SES-08) |
| `registrationLinkRepository.ts` / `attendanceRepositoryList.ts` | Session-archived predicates (SES-01) |
| `moduleSetupRepoSingletonJson.ts` | OCC + tenant-scoped read (SES-16) |

### M-5 — Tests and gates

| Test (new) | Proves |
| --- | --- |
| `db-integration/sessionSchemaConstraintsDb.integration.test.ts` | status/min-attendance CHECKs, promotion FK cascades, period-staff cascade, section-role enrollment cascade |
| `db-integration/sessionSoftDeleteCascadeDb.integration.test.ts` | archive cascades/409s for the dependent tables; restore is symmetric and idle links are unreachable |
| `db-integration/sessionOCCVersionDb.integration.test.ts` | stale version → 409; microsecond ordering; archived-row upsert rejected/stamped |
| `db-integration/sessionHardDeleteGuardDb.integration.test.ts` | `forbid_hard_delete` on sessions; purge-flag scoping; wipe-restore bypass explicit |
| `db-integration/sessionClassRemovalHistoryDb.integration.test.ts` | staff/role history retained or 409; placements guarded |
| `__tests__/sessionSearchSql.test.ts` | list SQL joins programs, filters raw `status`, no `lower(column)` predicate |
| `__tests__/sessionsSoftDelete.integration.test.ts` (extend) | restore 23505 → 409 once uniqueness lands |

Gate additions: run the fixed `verify-soft-delete-schema.sh` in CI; add the DDL↔Drizzle drift check (SES-25). Verification commands for the remediation change set:

```bash
pnpm --filter mms-backend typecheck
pnpm --filter mms-backend test
pnpm --filter mms-backend test:db
node scripts/check-migration-hygiene.mjs
node scripts/check-migration-indexes.mjs
node scripts/check-db-projections.mjs
bash .agent/skills/mms-soft-delete/scripts/verify-soft-delete-schema.sh
bash .agent/skills/mms-schema-migrate/scripts/check-migrations.sh
MMS_RLS_STRICT=1 bash .agent/skills/mms-schema-migrate/scripts/check-migrations.sh
```

### Suggested sequencing

1. M-5 gate fix (SES-09) + drift gate (SES-25) — makes the rest enforced.
2. M-1 declarations + M-2 constraints (no behaviour change; additive, `NOT VALID` → `VALIDATE`).
3. M-4 cascade/OCC/purge-flag patches with their DB tests.
4. M-3 indexes (deploy-window, out of band).
5. Destructive steps last: drop `enrolled`, drop legacy tables, add uniqueness (with the restore 409 trap).

## 9. Open questions (product decisions)

1. **Session-name uniqueness:** enforce one active session per normalized name (recommended, matches the catalog pattern) or allow duplicates?
2. **Purge retention:** do archived sessions ever hard-purge (wire the worker) or are they retained indefinitely (delete `hardDeleteSession`)?
3. **Legacy tables:** is the `0054` session-scoped set confirmed dead (backup mapping, historical exports) before dropping?
4. **`pgEnum` timing:** adopt the lifecycle enum now (expand/contract, two releases) or keep `varchar` + CHECK?
5. **Class removal with history:** block (409) or archive the class itself rather than deleting it?
6. **Restrict-bearing dependants:** should an archived session with fee structures/exams be deletable at all, or must those be resolved first?

## Appendix A — gate output at `77efb2b00` (abridged)

```text
$ node scripts/check-db-projections.mjs
Wildcard DB projections (bare .select())  count: 0 (baseline 0)
✓ No new wildcard DB projections.

$ node scripts/check-migration-indexes.mjs
Large-table index build safety
  plain CREATE INDEX on large tables: 174 (baseline 174)
      … (per-table breakdown) …
✓ No new write-blocking index builds on large tables.

$ node scripts/check-migration-hygiene.mjs
✓ New migrations without SET LOCAL lock_timeout: 0 (baseline 0)
✓ Timezone-naive `timestamp` columns (prefer timestamptz): 311 (baseline 311)
✓ Migrations without a Drizzle meta snapshot: 0 (baseline 0)
✅ Migration hygiene ratchets held.

$ bash .agent/skills/mms-soft-delete/scripts/verify-soft-delete-schema.sh
✗ Table schema contacts.ts is missing soft-delete columns (deletedAt/softDeleteColumns)
✗ Table schema sessions.ts is missing soft-delete columns (deletedAt/softDeleteColumns)
EXIT=1
```

## Appendix B — files inspected

Schema: `sessionCoreTables.ts`, `sessionClassSubTables.ts`, `sessionSetupTables.ts`, `sessionSections.ts`, `sessionPromotion.ts`, `sessionSchemaTypes.ts`, `sessions.ts`, `softDeleteSchema.ts`, `academicCatalogs.ts`, `academicCalendar.ts`, `enrollments.ts`, `attendance.ts`, `registration.ts`, `enrollmentPlacements.ts`, `relations/academicRelations.ts`.

Migrations: `0054`, `0068`, `0076`, `0090`, `0104`, `0108`, `0110`, `0120`, `0145`, `0166`, `0167`, `0169`, `0171`, `0172`, `0174`, `0175`, `0177`, `0178`, `0181`, `0182`, plus `meta/0204_contact_attachments_legacy_columns_snapshot.json` and `_journal.json`.

Persistence: all `sessionRepository*.ts`, `sessionSectionsHydrate.ts`, `sessionClassReferenceGuard.ts`, `sessionCascadeEvents.ts`, `sessionPromotionRepository.ts`, `registrationLinkRepository.ts`, `attendanceRepositoryList.ts`, `moduleSetupRepoSingletonJson.ts`, `moduleSetupRepoLookups.ts`, `listPageHelper.ts`, `academicCatalogNameSql.ts`.

Application: `sessions/use-cases/sessionsUseCases.ts`, `sessionReadUseCases.ts`, `sectionOperationsUseCases.ts`, `routes/tenant/sessions/sessionContractRouter.ts`, `sessionSectionsRouter.ts`, `services/genericRelationalService.ts`, `services/dbSyncRestoreService.ts`, `lib/contractError.ts`, `lib/pgErrors.ts`, `worker/purgeArchivedRecordsJob.ts`.

Shared contracts: `sessions/sessionLifecycle.ts`, `sessions/sessionsListQuery.ts`, `schemas/sessions.dto.ts`, `sessions/sessionTypes.ts`.

Tooling: `scripts/check-db-projections.mjs`, `scripts/check-migration-indexes.mjs`, `scripts/check-migration-hygiene.mjs`, `.agent/skills/mms-soft-delete/scripts/verify-soft-delete-schema.sh`, `apps/backend/src/scripts/create-index-concurrently.ts`, `apps/backend/scripts/sql/0197_search_indexes_concurrent.sql`.
