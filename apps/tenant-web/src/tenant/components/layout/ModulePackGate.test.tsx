import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mockReady = vi.fn<(pathname: string, enabled: boolean) => boolean>();

vi.mock("@/hooks/useModulePackReady", () => ({
  useModulePackReady: (pathname: string, enabled: boolean) => mockReady(pathname, enabled),
}));

vi.mock("@mms/ui", () => ({
  AppPageShellSkeleton: () => <div data-testid="page-skeleton" />,
}));

import { ModulePackGate } from "./ModulePackGate";

describe("ModulePackGate", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    mockReady.mockReset();
    container = document.createElement("div");
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
  });

  const renderAt = (path: string): void => {
    act(() =>
      root.render(
        <MemoryRouter initialEntries={[path]}>
          <ModulePackGate>
            <div data-testid="page">page</div>
          </ModulePackGate>
        </MemoryRouter>,
      ),
    );
  };

  it("shows the page skeleton while the route's pack loads", () => {
    mockReady.mockReturnValue(false);
    renderAt("/faculty");
    expect(mockReady).toHaveBeenCalledWith("/faculty", true);
    expect(container.querySelector('[data-testid="page-skeleton"]')).not.toBeNull();
    expect(container.querySelector('[data-testid="page"]')).toBeNull();
  });

  it("renders the page once the pack is ready", () => {
    mockReady.mockReturnValue(true);
    renderAt("/faculty");
    expect(container.querySelector('[data-testid="page"]')).not.toBeNull();
    expect(container.querySelector('[data-testid="page-skeleton"]')).toBeNull();
  });
});
