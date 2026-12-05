# MMS Student Lifecycle & Academic Workflows

This document specifies the operational lifecycle, entity state machines, attendance marking contracts, and grading workflows across the MMS Academic domain.

---

## 1. Student Lifecycle State Transitions

The student lifecycle manages the student's temporal journey within a tenant workspace:

```
[ Prospect / Applicant ]
          │
          ▼
   ( Admissions ) ─────────► [ Active Student ]
                                  │
          ┌───────────────────────┼──────────────────────┐
          ▼                       ▼                      ▼
    [ Suspended ]           [ On Leave ]          [ Graduated ]
          │                       │                      │
          └───────────────────────┴──────────────────────┘
                                  │
                                  ▼
                            [ Withdrawn ]
```

### State Machine Rules
1. **Admissions (`active`):** Newly admitted students receive a workspace-unique `grNumber` and `studentId`. Unique indexes (`students_workspace_gr_number_active_uidx`, `students_workspace_student_id_active_uidx`) enforce uniqueness across active records.
2. **Suspension (`suspended`):** Suspended students cannot be marked present in daily attendance grids and cannot sit for examinations. `inactive` is the general non-active state; `on_leave` is a faculty status, not a student one.
3. **Completion / Exit (`graduated`, `transferred`):** Graduated or transferred students are soft-deleted via `studentSoftDeleteUseCases.ts` when archived, preserving their historical exam transcripts and financial ledger entries.

---

## 2. Enrollment Lifecycle

Students must have an active enrollment within an academic session to attend classes or register for exams:

- **Session Assignment:** Managed by `packages/modules/enrollments/src/backend/use-cases/enrollmentsUseCases.ts`.
- **Status Enum:** `pending`, `confirmed`, `cancelled`, `completed`, `withdrawn`, `promoted`, `retained`, `graduated`, `left` (`ENROLLMENT_STATUSES`).
- **Cascade Archiving:** Soft-deleting an academic session cascades to soft-delete dependent enrollments with `deleted_with_cascade = true` (`0104_soft_delete_system_complete.sql`). Standalone un-enrollments set `deleted_with_cascade = false` so session restores do not resurrect intentionally dropped enrollments.

---

## 3. Daily Attendance Marking Grid

Attendance is recorded via a high-density, keyboard-accessible grid:
- **Statuses:** `present`, `absent`, `late`, `half_day`, `excused` (`ATTENDANCE_RECORD_STATUSES`).
- **Backend Service:** `packages/modules/attendance/src/backend/use-cases/attendanceUseCases.ts`.
- **Invariants:**
  - Marking attendance requires `attendance.write` permission.
  - Multi-student batch attendance marking executes inside a single `withTenant` transaction (`runInTransaction`).
  - Attendance mutations publish outbox CDC events triggering real-time WebSocket invalidations to connected staff interfaces.

---

## 4. Examinations & Grade Scaling

- **Grading Scale:** Defined in module setup preferences (`percentage`, `letter_grade`, `gpa`).
- **Marks Entry:** Managed in `packages/modules/examinations/src/backend/use-cases/examinationsUseCases.ts`.
- **Formula:**
  $$\text{Final Percentage} = \frac{\sum \text{Obtained Marks}}{\sum \text{Maximum Marks}} \times 100$$
- **Grade Boundary Checks:** Evaluated server-side against tenant grade bands; scores cannot exceed maximum component marks or drop below 0.

---

## 5. Hasanat Cards & Redemptions

- **Card system:** Hasanat is a card/denomination system — `hasanatDistributions` (points snapshot), `hasanatDenominations`, `hasanatBatches`, `hasanatTiers`, and append-only `hasanatRedemptions` (`packages/db/src/schema/hasanat*.ts`).
- **Lifecycle:** create a distribution → redeem a card (positive `points_used`) → reverse with a new row (`voidRedemption`), never by editing history (`packages/modules/hasanat/src/backend/use-cases/hasanatUseCases.ts`).
- **Audit:** distributions and redemptions emit audit + outbox events through the standard write path; there is no merit/demerit point ledger or `student.hasanat.award` event.
