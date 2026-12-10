import React, { Suspense, act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { describe, expect, it, vi, afterEach } from "vitest";
import { MemoryRouter } from "react-router-dom";
import { ModuleHostScope } from "./ModuleHostScope";

vi.mock("@/providers/FacultyHostProvider", () => ({
  FacultyHostBridge: ({ children }: { children: React.ReactNode }) => (
    <div>
      <span>bridge-faculty</span>
      {children}
    </div>
  ),
}));

vi.mock("@/providers/StudentsHostProvider", () => ({
  StudentsHostBridge: ({ children }: { children: React.ReactNode }) => (
    <div>
      <span>bridge-students</span>
      {children}
    </div>
  ),
}));

describe("ModuleHostScope route selection", () => {
  let root: Root | null = null;
  let container: HTMLDivElement | null = null;

  afterEach(() => {
    if (root) act(() => root!.unmount());
    container?.remove();
    root = null;
    container = null;
  });

  async function renderAt(pathname: string): Promise<string> {
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    await act(async () => {
      root!.render(
        <MemoryRouter initialEntries={[pathname]}>
          <Suspense fallback={<span>bridge-loading</span>}>
            <ModuleHostScope>
              <span>page-body</span>
            </ModuleHostScope>
          </Suspense>
        </MemoryRouter>,
      );
    });
    return container.textContent ?? "";
  }

  it("mounts the owning module's bridge for a module route", async () => {
    const text = await renderAt("/students");
    expect(text).toContain("bridge-students");
    expect(text).toContain("page-body");
    expect(text).not.toContain("bridge-faculty");
  });

  it("mounts only the owning bridge on a nested module path", async () => {
    const text = await renderAt("/students/admissions/42");
    expect(text).toContain("bridge-students");
    expect(text).not.toContain("bridge-faculty");
  });

  it("mounts the faculty bridge on the faculty route, which is no longer global", async () => {
    const text = await renderAt("/faculty/teacher/42");
    expect(text).toContain("bridge-faculty");
    expect(text).not.toContain("bridge-students");
  });

  it("mounts no bridge on Home, Settings, or a globally-scoped route", async () => {
    for (const pathname of ["/", "/settings", "/contacts", "/messaging"]) {
      const text = await renderAt(pathname);
      expect(text, pathname).toContain("page-body");
      expect(text, pathname).not.toContain("bridge-faculty");
      expect(text, pathname).not.toContain("bridge-students");
      if (root) act(() => root!.unmount());
      container?.remove();
      root = null;
      container = null;
    }
  });
});
