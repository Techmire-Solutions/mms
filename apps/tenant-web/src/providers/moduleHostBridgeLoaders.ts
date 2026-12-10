import type { ComponentType, ReactNode } from "react";
import type { TenantPathId } from "@/lib/routing/moduleRegistry";

/** Lazy loader for the host bridge that wires one route's module context. */
export type ModuleHostBridgeLoader = () => Promise<{
  default: ComponentType<{ children: ReactNode }>;
}>;

/**
 * Route id → module host bridge.
 *
 * A host bridge is a context provider that injects the app's query hooks,
 * permission hooks and shared widgets into a vertical module, keeping the module
 * packages free of `@/` imports. Each one statically imports its module's hooks,
 * tables and modals, so mounting all of them pulled every module's graph into
 * the shell's first render; `ModuleHostScope` mounts only the active route's.
 *
 * Keyed by `TENANT_APP_ENTRIES[].id` and kept next to the bridges rather than on
 * the route table: `lib/routing/moduleRegistry.ts` sits at the 300-line ceiling,
 * and the routing table should not enumerate provider wiring anyway.
 * `ModuleHostScope.test.tsx` fails if a module-owned route loses its loader.
 */
export const MODULE_HOST_BRIDGE_LOADERS: Partial<Record<TenantPathId, ModuleHostBridgeLoader>> = {
  contacts: () =>
    import("@/providers/ContactsHostProvider").then((m) => ({ default: m.ContactsHostBridge })),
  faculty: () =>
    import("@/providers/FacultyHostProvider").then((m) => ({ default: m.FacultyHostBridge })),
  messaging: () =>
    import("@/providers/MessagingHostProvider").then((m) => ({ default: m.MessagingHostBridge })),
  tasks: () =>
    import("@/providers/TasksHostProvider").then((m) => ({ default: m.TasksHostBridge })),
  students: () =>
    import("@/providers/StudentsHostProvider").then((m) => ({ default: m.StudentsHostBridge })),
  sessions: () =>
    import("@/providers/SessionsHostProvider").then((m) => ({ default: m.SessionsHostBridge })),
  enrollments: () =>
    import("@/providers/EnrollmentsHostProvider").then((m) => ({
      default: m.EnrollmentsHostBridge,
    })),
  attendance: () =>
    import("@/providers/AttendanceHostProvider").then((m) => ({ default: m.AttendanceHostBridge })),
  hasanatCards: () =>
    import("@/providers/HasanatHostProvider").then((m) => ({ default: m.HasanatHostBridge })),
  examinations: () =>
    import("@/providers/ExaminationsHostProvider").then((m) => ({
      default: m.ExaminationsHostBridge,
    })),
  questionBank: () =>
    import("@/providers/QuestionBankHostProvider").then((m) => ({
      default: m.QuestionBankHostBridge,
    })),
  workshops: () =>
    import("@/providers/WorkshopsHostProvider").then((m) => ({ default: m.WorkshopsHostBridge })),
  finance: () =>
    import("@/providers/FinanceHostProvider").then((m) => ({ default: m.FinanceHostBridge })),
  accounting: () =>
    import("@/providers/AccountingHostProvider").then((m) => ({ default: m.AccountingHostBridge })),
  obligations: () =>
    import("@/providers/ObligationsHostProvider").then((m) => ({
      default: m.ObligationsHostBridge,
    })),
  users: () => import("@/providers/IamHostProvider").then((m) => ({ default: m.IamHostBridge })),
  profile: () => import("@/providers/IamHostProvider").then((m) => ({ default: m.IamHostBridge })),
  notifications: () =>
    import("@/providers/NotificationsHostProvider").then((m) => ({
      default: m.NotificationsHostBridge,
    })),
};
