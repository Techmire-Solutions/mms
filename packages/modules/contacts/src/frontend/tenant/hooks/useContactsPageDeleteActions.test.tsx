import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useContactsPageDeleteActions } from "./useContactsPageDeleteActions.js";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock("@mms/fe-core/i18n", async (importOriginal) => ({
  ...((await importOriginal()) as Record<string, unknown>),
  useTranslation: () => ({ t: (key: string) => key }),
}));

type Actions = ReturnType<typeof useContactsPageDeleteActions>;
type CrudParam = Parameters<typeof useContactsPageDeleteActions>[0]["crud"];

/**
 * Partial bulk outcomes must leave the rows the server did not archive selected —
 * clearing everything forces the operator to find them again before retrying.
 */
describe("useContactsPageDeleteActions selection retention", () => {
  let container: HTMLDivElement;
  let root: Root;
  let actions: Actions;
  let setSelected: ReturnType<typeof vi.fn>;
  let crud: {
    handleError: ReturnType<typeof vi.fn>;
    notifyBulkResult: ReturnType<typeof vi.fn>;
    removeContact: ReturnType<typeof vi.fn>;
    bulkDeleteContactsAction: ReturnType<typeof vi.fn>;
    restoreContactAction: ReturnType<typeof vi.fn>;
    bulkRestoreContactsAction: ReturnType<typeof vi.fn>;
  };
  let client: QueryClient;

  beforeEach(() => {
    setSelected = vi.fn();
    crud = {
      handleError: vi.fn(),
      notifyBulkResult: vi.fn(),
      removeContact: vi.fn(),
      bulkDeleteContactsAction: vi.fn(),
      restoreContactAction: vi.fn(),
      bulkRestoreContactsAction: vi.fn(),
    };
    client = new QueryClient({ defaultOptions: { queries: { retry: false } } });

    function TestComponent() {
      actions = useContactsPageDeleteActions({
        canDelete: true,
        selected: ["c-1", "c-2"],
        setSelected: setSelected as unknown as (ids: Array<string | number>) => void,
        deleteTarget: null,
        setDeleteTarget: vi.fn(),
        setBulkDeleteOpen: vi.fn(),
        setBulkRestoreOpen: vi.fn(),
        findContactById: () => undefined,
        // Behaviour is asserted through the vi.fn() spies; the cast bridges the
        // spy call signatures to the hook's precise parameter types.
        crud: crud as unknown as CrudParam,
      });
      return null;
    }

    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    act(() => {
      root.render(
        <QueryClientProvider client={client}>
          <TestComponent />
        </QueryClientProvider>,
      );
    });
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    client.clear();
  });

  /** Let the floating `.then` on the bulk action settle before asserting. */
  async function flush(): Promise<void> {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
  }

  it("keeps only the blocked rows selected after a partial bulk delete", async () => {
    crud.bulkDeleteContactsAction.mockResolvedValue({
      succeeded: 1,
      failed: 1,
      blocked: [{ id: "c-2", message: "linked to an active student" }],
    });

    act(() => actions.confirmBulkDelete());
    await flush();

    expect(setSelected).toHaveBeenLastCalledWith(["c-2"]);
  });

  it("clears the selection after a fully successful bulk delete", async () => {
    crud.bulkDeleteContactsAction.mockResolvedValue({ succeeded: 2, failed: 0 });

    act(() => actions.confirmBulkDelete());
    await flush();

    expect(setSelected).toHaveBeenLastCalledWith([]);
  });

  it("keeps the whole selection when the bulk delete request itself failed", async () => {
    crud.bulkDeleteContactsAction.mockResolvedValue(undefined);

    act(() => actions.confirmBulkDelete());
    await flush();

    expect(setSelected).toHaveBeenLastCalledWith(["c-1", "c-2"]);
  });

  it("keeps the conflicting rows selected after a partial bulk restore", async () => {
    crud.bulkRestoreContactsAction.mockResolvedValue({
      succeeded: 1,
      failed: 1,
      conflicts: [{ id: "c-1", errors: [{ message: "unique conflict" }] }],
    });

    act(() => actions.confirmBulkRestore());
    await flush();

    expect(setSelected).toHaveBeenLastCalledWith(["c-1"]);
  });
});
