# shadcn/ui migration — visual pass (2026-11-30)

Viewport screenshots of every tenant module and platform console page after PRs 1–8 of the shadcn/ui migration (#481, #485, #488, #489, #490, #491, #492, #493), at 375 / 768 / 1440 px in light and dark.

Captured on a fresh workspace (empty directories) by `e2e/tests/visual/shadcn-visual-pass.spec.ts`:

```bash
MMS_VISUAL_PASS=1 pnpm --filter e2e-tests exec playwright test tests/visual/shadcn-visual-pass.spec.ts --project=chromium --trace off
```

Images are WebP, viewport-only, device scale 1.

## Tenant workspace

| Page | 375 light | 768 light | 1440 light | 375 dark | 768 dark | 1440 dark |
| --- | --- | --- | --- | --- | --- | --- |
| dashboard | [img](./tenant/dashboard-375-light.webp) | [img](./tenant/dashboard-768-light.webp) | [img](./tenant/dashboard-1440-light.webp) | [img](./tenant/dashboard-375-dark.webp) | [img](./tenant/dashboard-768-dark.webp) | [img](./tenant/dashboard-1440-dark.webp) |
| contacts | [img](./tenant/contacts-375-light.webp) | [img](./tenant/contacts-768-light.webp) | [img](./tenant/contacts-1440-light.webp) | [img](./tenant/contacts-375-dark.webp) | [img](./tenant/contacts-768-dark.webp) | [img](./tenant/contacts-1440-dark.webp) |
| students | [img](./tenant/students-375-light.webp) | [img](./tenant/students-768-light.webp) | [img](./tenant/students-1440-light.webp) | [img](./tenant/students-375-dark.webp) | [img](./tenant/students-768-dark.webp) | [img](./tenant/students-1440-dark.webp) |
| faculty | [img](./tenant/faculty-375-light.webp) | [img](./tenant/faculty-768-light.webp) | [img](./tenant/faculty-1440-light.webp) | [img](./tenant/faculty-375-dark.webp) | [img](./tenant/faculty-768-dark.webp) | [img](./tenant/faculty-1440-dark.webp) |
| enrollments | [img](./tenant/enrollments-375-light.webp) | [img](./tenant/enrollments-768-light.webp) | [img](./tenant/enrollments-1440-light.webp) | [img](./tenant/enrollments-375-dark.webp) | [img](./tenant/enrollments-768-dark.webp) | [img](./tenant/enrollments-1440-dark.webp) |
| sessions | [img](./tenant/sessions-375-light.webp) | [img](./tenant/sessions-768-light.webp) | [img](./tenant/sessions-1440-light.webp) | [img](./tenant/sessions-375-dark.webp) | [img](./tenant/sessions-768-dark.webp) | [img](./tenant/sessions-1440-dark.webp) |
| attendance | [img](./tenant/attendance-375-light.webp) | [img](./tenant/attendance-768-light.webp) | [img](./tenant/attendance-1440-light.webp) | [img](./tenant/attendance-375-dark.webp) | [img](./tenant/attendance-768-dark.webp) | [img](./tenant/attendance-1440-dark.webp) |
| examinations | [img](./tenant/examinations-375-light.webp) | [img](./tenant/examinations-768-light.webp) | [img](./tenant/examinations-1440-light.webp) | [img](./tenant/examinations-375-dark.webp) | [img](./tenant/examinations-768-dark.webp) | [img](./tenant/examinations-1440-dark.webp) |
| question-bank | [img](./tenant/question-bank-375-light.webp) | [img](./tenant/question-bank-768-light.webp) | [img](./tenant/question-bank-1440-light.webp) | [img](./tenant/question-bank-375-dark.webp) | [img](./tenant/question-bank-768-dark.webp) | [img](./tenant/question-bank-1440-dark.webp) |
| finance | [img](./tenant/finance-375-light.webp) | [img](./tenant/finance-768-light.webp) | [img](./tenant/finance-1440-light.webp) | [img](./tenant/finance-375-dark.webp) | [img](./tenant/finance-768-dark.webp) | [img](./tenant/finance-1440-dark.webp) |
| hasanat-cards | [img](./tenant/hasanat-cards-375-light.webp) | [img](./tenant/hasanat-cards-768-light.webp) | [img](./tenant/hasanat-cards-1440-light.webp) | [img](./tenant/hasanat-cards-375-dark.webp) | [img](./tenant/hasanat-cards-768-dark.webp) | [img](./tenant/hasanat-cards-1440-dark.webp) |
| accounting | [img](./tenant/accounting-375-light.webp) | [img](./tenant/accounting-768-light.webp) | [img](./tenant/accounting-1440-light.webp) | [img](./tenant/accounting-375-dark.webp) | [img](./tenant/accounting-768-dark.webp) | [img](./tenant/accounting-1440-dark.webp) |
| obligations | [img](./tenant/obligations-375-light.webp) | [img](./tenant/obligations-768-light.webp) | [img](./tenant/obligations-1440-light.webp) | [img](./tenant/obligations-375-dark.webp) | [img](./tenant/obligations-768-dark.webp) | [img](./tenant/obligations-1440-dark.webp) |
| tasks | [img](./tenant/tasks-375-light.webp) | [img](./tenant/tasks-768-light.webp) | [img](./tenant/tasks-1440-light.webp) | [img](./tenant/tasks-375-dark.webp) | [img](./tenant/tasks-768-dark.webp) | [img](./tenant/tasks-1440-dark.webp) |
| messaging | [img](./tenant/messaging-375-light.webp) | [img](./tenant/messaging-768-light.webp) | [img](./tenant/messaging-1440-light.webp) | [img](./tenant/messaging-375-dark.webp) | [img](./tenant/messaging-768-dark.webp) | [img](./tenant/messaging-1440-dark.webp) |
| workshops | [img](./tenant/workshops-375-light.webp) | [img](./tenant/workshops-768-light.webp) | [img](./tenant/workshops-1440-light.webp) | [img](./tenant/workshops-375-dark.webp) | [img](./tenant/workshops-768-dark.webp) | [img](./tenant/workshops-1440-dark.webp) |
| users | [img](./tenant/users-375-light.webp) | [img](./tenant/users-768-light.webp) | [img](./tenant/users-1440-light.webp) | [img](./tenant/users-375-dark.webp) | [img](./tenant/users-768-dark.webp) | [img](./tenant/users-1440-dark.webp) |
| settings | [img](./tenant/settings-375-light.webp) | [img](./tenant/settings-768-light.webp) | [img](./tenant/settings-1440-light.webp) | [img](./tenant/settings-375-dark.webp) | [img](./tenant/settings-768-dark.webp) | [img](./tenant/settings-1440-dark.webp) |
| profile | [img](./tenant/profile-375-light.webp) | [img](./tenant/profile-768-light.webp) | [img](./tenant/profile-1440-light.webp) | [img](./tenant/profile-375-dark.webp) | [img](./tenant/profile-768-dark.webp) | [img](./tenant/profile-1440-dark.webp) |
| notifications | [img](./tenant/notifications-375-light.webp) | [img](./tenant/notifications-768-light.webp) | [img](./tenant/notifications-1440-light.webp) | [img](./tenant/notifications-375-dark.webp) | [img](./tenant/notifications-768-dark.webp) | [img](./tenant/notifications-1440-dark.webp) |

## Platform console

| Page | 375 light | 768 light | 1440 light | 375 dark | 768 dark | 1440 dark |
| --- | --- | --- | --- | --- | --- | --- |
| dashboard | [img](./platform/dashboard-375-light.webp) | [img](./platform/dashboard-768-light.webp) | [img](./platform/dashboard-1440-light.webp) | [img](./platform/dashboard-375-dark.webp) | [img](./platform/dashboard-768-dark.webp) | [img](./platform/dashboard-1440-dark.webp) |
| workspaces | [img](./platform/workspaces-375-light.webp) | [img](./platform/workspaces-768-light.webp) | [img](./platform/workspaces-1440-light.webp) | [img](./platform/workspaces-375-dark.webp) | [img](./platform/workspaces-768-dark.webp) | [img](./platform/workspaces-1440-dark.webp) |
| reports | [img](./platform/reports-375-light.webp) | [img](./platform/reports-768-light.webp) | [img](./platform/reports-1440-light.webp) | [img](./platform/reports-375-dark.webp) | [img](./platform/reports-768-dark.webp) | [img](./platform/reports-1440-dark.webp) |
| consolidation | [img](./platform/consolidation-375-light.webp) | [img](./platform/consolidation-768-light.webp) | [img](./platform/consolidation-1440-light.webp) | [img](./platform/consolidation-375-dark.webp) | [img](./platform/consolidation-768-dark.webp) | [img](./platform/consolidation-1440-dark.webp) |
| users | [img](./platform/users-375-light.webp) | [img](./platform/users-768-light.webp) | [img](./platform/users-1440-light.webp) | [img](./platform/users-375-dark.webp) | [img](./platform/users-768-dark.webp) | [img](./platform/users-1440-dark.webp) |
| settings | [img](./platform/settings-375-light.webp) | [img](./platform/settings-768-light.webp) | [img](./platform/settings-1440-light.webp) | [img](./platform/settings-375-dark.webp) | [img](./platform/settings-768-dark.webp) | [img](./platform/settings-1440-dark.webp) |
| activity-logs | [img](./platform/activity-logs-375-light.webp) | [img](./platform/activity-logs-768-light.webp) | [img](./platform/activity-logs-1440-light.webp) | [img](./platform/activity-logs-375-dark.webp) | [img](./platform/activity-logs-768-dark.webp) | [img](./platform/activity-logs-1440-dark.webp) |
| system | [img](./platform/system-375-light.webp) | [img](./platform/system-768-light.webp) | [img](./platform/system-1440-light.webp) | [img](./platform/system-375-dark.webp) | [img](./platform/system-768-dark.webp) | [img](./platform/system-1440-dark.webp) |
| design-system | [img](./platform/design-system-375-light.webp) | [img](./platform/design-system-768-light.webp) | [img](./platform/design-system-1440-light.webp) | [img](./platform/design-system-375-dark.webp) | [img](./platform/design-system-768-dark.webp) | [img](./platform/design-system-1440-dark.webp) |
