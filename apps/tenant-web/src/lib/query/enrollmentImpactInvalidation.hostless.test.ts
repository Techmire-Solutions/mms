import { beforeEach, describe, expect, it, vi } from "vitest";
import type { QueryClient } from "@tanstack/react-query";

const mockInvalidateContacts = vi.fn();

vi.mock("@/tenant/hooks/collections/contacts", () => ({
  invalidateContactsQueries: (...args: unknown[]) => mockInvalidateContacts(...args),
}));

import { invalidateEnrollmentImpacts } from "@/lib/query/enrollmentImpactInvalidation";

describe("invalidateEnrollmentImpacts without route-scoped module hosts", () => {
  beforeEach(() => {
    mockInvalidateContacts.mockClear();
  });

  it("refreshes students and contacts through the global contacts bridge", () => {
    const invalidateQueries = vi.fn();
    const queryClient = { invalidateQueries } as unknown as QueryClient;

    // The composition-root implementation must not resolve the students/sessions hosts: an
    // /enrollments page can be the first route opened, so neither bridge is guaranteed mounted.
    expect(() => invalidateEnrollmentImpacts(queryClient)).not.toThrow();

    const keys = invalidateQueries.mock.calls.map(
      (call) => (call[0] as { queryKey: readonly unknown[] }).queryKey,
    );
    expect(keys).toEqual(
      expect.arrayContaining([
        ["enrollments", "list"],
        ["sessions", "list"],
        ["students", "list"],
        ["dashboard", "summary"],
      ]),
    );
    expect(mockInvalidateContacts).toHaveBeenCalledWith(queryClient, {
      includeStudents: false,
    });
  });
});
