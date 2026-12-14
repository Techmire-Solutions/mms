import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const sessionsState = vi.hoisted(() => ({
  query: { isLoading: false, isError: false } as { isLoading: boolean; isError: boolean },
}));

vi.mock("@mms/fe-core/i18n", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

vi.mock("../host/sessionsCollection", () => ({
  useSessionsCollection: () => [],
  useSessionsQuery: () => sessionsState.query,
}));

vi.mock("../hooks/useFinanceInvoiceGeneration", () => ({
  useFinanceInvoiceGeneration: () => ({
    mutateAsync: vi.fn(),
    isPending: false,
  }),
}));

vi.mock("@mms/fe-core/components/FormModal", () => ({
  FormModal: ({
    children,
    error,
    saveDisabled,
  }: {
    children: React.ReactNode;
    error?: string;
    saveDisabled?: boolean;
  }) => (
    <div>
      <span data-testid="save-disabled">{String(Boolean(saveDisabled))}</span>
      {error ? <div role="alert">{error}</div> : null}
      {children}
    </div>
  ),
}));

import { FinanceGenerateInvoicesDialog } from "./FinanceGenerateInvoicesDialog";

describe("FinanceGenerateInvoicesDialog", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    sessionsState.query = { isLoading: false, isError: false };
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
    document.body.innerHTML = "";
  });

  it("disables save and shows a loading hint while sessions load", async () => {
    sessionsState.query = { isLoading: true, isError: false };

    await act(async () => {
      root.render(<FinanceGenerateInvoicesDialog open onClose={vi.fn()} />);
    });

    expect(container.querySelector('[data-testid="save-disabled"]')?.textContent).toBe("true");
    expect(container.textContent).toContain("common.loading");
  });

  it("shows a load-failure hint without blocking period-only generation", async () => {
    sessionsState.query = { isLoading: false, isError: true };

    await act(async () => {
      root.render(<FinanceGenerateInvoicesDialog open onClose={vi.fn()} />);
    });

    expect(container.textContent).toContain("finance.loadFailed");
    expect(container.querySelector('[data-testid="save-disabled"]')?.textContent).toBe("false");
  });
});
