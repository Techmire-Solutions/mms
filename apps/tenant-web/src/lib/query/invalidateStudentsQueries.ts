import type { QueryClient } from "@tanstack/react-query";
import { invalidateStudentsModuleQueries } from "@mms/mod-students/frontend/tenant/hooks/invalidateStudentsQueries";
import { invalidateContactsQueries } from "@/tenant/hooks/collections/contacts";

/**
 * Students invalidation that works on any route.
 *
 * The students module's own invalidator refreshes contact-derived caches through its
 * route-scoped host (`getStudentsHost()`), which is only mounted on `/students`. Cross-route
 * writers — enrollment changes, live push, section moves — used to throw
 * `Students host is not configured` after the write had already succeeded. The Contacts host is
 * mounted globally, so the composition root can always refresh both families here.
 *
 * Student pages keep using the module invalidator directly; this function is for every caller
 * that lives outside a `/students` route.
 */
export function invalidateStudentsQueriesFromAnyRoute(queryClient: QueryClient): void {
  invalidateStudentsModuleQueries(queryClient);
  invalidateContactsQueries(queryClient, { includeStudents: false });
}
