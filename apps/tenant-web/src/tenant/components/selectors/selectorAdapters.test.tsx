import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { RegistryPersonSelect } from "./RegistryPersonSelect";
import { UserActorSelect } from "./UserActorSelect";
import { SELECT_SEARCH_DEBOUNCE_MS } from "./selectSearch";

const queries = vi.hoisted(() => ({ students: vi.fn(), faculty: vi.fn(), users: vi.fn() }));
vi.mock("@/tenant/hooks/collections/students", () => ({
  useStudentsContractList: queries.students,
}));
vi.mock("@/tenant/hooks/collections/faculty", () => ({ useFacultyContractList: queries.faculty }));
vi.mock("@/tenant/hooks/collections/users", () => ({ useUsersPaginated: queries.users }));
vi.mock("@mms/fe-core/auth/AuthContext", () => ({
  useAuth: () => ({ user: { id: "me", name: "Current user" } }),
}));
vi.mock("@mms/fe-core/i18n", () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

describe("tenant select adapters", () => {
  let container: HTMLDivElement;
  let root: Root;
  beforeEach(() => {
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    queries.students.mockReturnValue({
      data: {
        body: {
          students: [
            { id: "b", name: "Zain" },
            { id: "a", name: "Ali" },
          ],
          hasMore: true,
        },
      },
      isFetching: false,
      isError: false,
      refetch: vi.fn(),
    });
    queries.faculty.mockReturnValue({
      data: { body: { faculty: [{ id: "f", name: "Teacher" }] } },
      isFetching: false,
      isError: false,
      refetch: vi.fn(),
    });
    queries.users.mockReturnValue({
      data: { users: [{ id: "u", name: "Other user" }] },
      isFetching: false,
      isError: false,
      refetch: vi.fn(),
    });
  });
  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    vi.clearAllMocks();
  });

  it("uses only the selected registry query and retains a selection outside its page", () => {
    act(() =>
      root.render(
        <RegistryPersonSelect
          kind="student"
          value="saved"
          label="Student"
          excludeIds={["b"]}
          onChange={vi.fn()}
        />,
      ),
    );
    expect(queries.students).toHaveBeenLastCalledWith({ page: 1, limit: 50, search: "" }, true);
    expect(queries.faculty).toHaveBeenLastCalledWith({ page: 1, limit: 50, search: "" }, false);
    expect([...container.querySelectorAll("option")].map((option) => option.value)).toEqual([
      "",
      "saved",
      "a",
    ]);
    expect(container.querySelector("select")?.value).toBe("saved");
    expect(container.textContent).toContain("registryPerson.refineSearch");
  });

  it("connects an external registry error to the select for assistive tech", () => {
    act(() =>
      root.render(
        <RegistryPersonSelect
          id="person-select"
          kind="student"
          value=""
          label="Student"
          error="Cannot load person"
          onChange={vi.fn()}
        />,
      ),
    );
    const select = container.querySelector("select")!;
    expect(select.getAttribute("aria-invalid")).toBe("true");
    expect(select.getAttribute("aria-describedby")).toBe("person-select-feedback");
    expect(container.querySelector("#person-select-feedback")?.textContent).toBe(
      "Cannot load person",
    );
  });

  it("connects an external user-actor error to the select for assistive tech", () => {
    act(() =>
      root.render(
        <UserActorSelect
          id="actor-select"
          value=""
          label="Actor"
          error="Cannot load user"
          onChange={vi.fn()}
        />,
      ),
    );
    const select = container.querySelector("select")!;
    expect(select.getAttribute("aria-invalid")).toBe("true");
    expect(select.getAttribute("aria-describedby")).toBe("actor-select-feedback");
    expect(container.querySelector("#actor-select-feedback")?.textContent).toBe("Cannot load user");
  });

  it("keeps the authenticated-user fallback and supplies selected user names", () => {
    const onChange = vi.fn();
    act(() => root.render(<UserActorSelect value="" label="Actor" onChange={onChange} />));
    const select = container.querySelector("select")!;
    expect(select.value).toBe("me");
    expect(select.selectedOptions[0].textContent).toBe("Current user");
    act(() => {
      select.value = "u";
      select.dispatchEvent(new Event("change", { bubbles: true }));
    });
    expect(onChange).toHaveBeenCalledWith("u", "Other user");
  });

  it("routes the dropdown's built-in search into the registry query after the debounce", () => {
    vi.useFakeTimers();
    try {
      act(() =>
        root.render(
          <RegistryPersonSelect kind="student" value="" label="Student" onChange={vi.fn()} />,
        ),
      );
      expect(container.querySelector("input")).toBeNull();
      act(() =>
        container
          .querySelector("select")!
          .dispatchEvent(new KeyboardEvent("keydown", { key: "z", bubbles: true })),
      );
      // The popover updates immediately; the registry lookup waits for the debounce.
      expect(document.querySelector('input[role="combobox"]')).not.toBeNull();
      expect(queries.students).toHaveBeenLastCalledWith({ page: 1, limit: 50, search: "" }, true);
      act(() => {
        vi.advanceTimersByTime(SELECT_SEARCH_DEBOUNCE_MS);
      });
      expect(queries.students).toHaveBeenLastCalledWith({ page: 1, limit: 50, search: "z" }, true);
      expect(queries.faculty).toHaveBeenLastCalledWith({ page: 1, limit: 50, search: "z" }, false);
    } finally {
      vi.useRealTimers();
    }
  });

  it("routes the user dropdown's built-in search into the users query after the debounce", () => {
    vi.useFakeTimers();
    try {
      act(() => root.render(<UserActorSelect value="" label="Actor" onChange={vi.fn()} />));
      act(() =>
        container
          .querySelector("select")!
          .dispatchEvent(new KeyboardEvent("keydown", { key: "o", bubbles: true })),
      );
      expect(document.querySelector('input[role="combobox"]')).not.toBeNull();
      expect(queries.users).toHaveBeenLastCalledWith({
        page: 1,
        limit: 50,
        search: "",
        enabled: true,
      });
      act(() => {
        vi.advanceTimersByTime(SELECT_SEARCH_DEBOUNCE_MS);
      });
      expect(queries.users).toHaveBeenLastCalledWith({
        page: 1,
        limit: 50,
        search: "o",
        enabled: true,
      });
    } finally {
      vi.useRealTimers();
    }
  });

  it("disables user query when disabled and preserves empty selection when allowEmpty is set", () => {
    act(() =>
      root.render(
        <UserActorSelect value="" label="Actor" allowEmpty disabled onChange={vi.fn()} />,
      ),
    );
    expect(queries.users).toHaveBeenLastCalledWith({
      page: 1,
      limit: 50,
      search: "",
      enabled: false,
    });
    const select = container.querySelector("select") as HTMLSelectElement;
    expect(select.value).toBe("");
  });

  it("keeps the picked person label after the built-in search resets the page", () => {
    const onChange = vi.fn();
    act(() =>
      root.render(
        <RegistryPersonSelect kind="student" value="" label="Student" onChange={onChange} />,
      ),
    );
    const select = container.querySelector("select")!;
    act(() => {
      select.value = "a";
      select.dispatchEvent(new Event("change", { bubbles: true }));
    });
    expect(onChange).toHaveBeenCalledWith("a", "Ali");

    queries.students.mockReturnValue({
      data: { body: { students: [{ id: "b", name: "Zain" }], hasMore: false } },
      isFetching: false,
      isError: false,
      refetch: vi.fn(),
    });
    act(() =>
      root.render(
        <RegistryPersonSelect kind="student" value="a" label="Student" onChange={onChange} />,
      ),
    );
    const labels = [...container.querySelectorAll("option")].map((option) => option.textContent);
    expect(labels).toContain("Ali");
  });

  it("keeps the picked user label after the built-in search resets the page", () => {
    const onChange = vi.fn();
    act(() => root.render(<UserActorSelect value="" label="Actor" onChange={onChange} />));
    const select = container.querySelector("select")!;
    act(() => {
      select.value = "u";
      select.dispatchEvent(new Event("change", { bubbles: true }));
    });
    expect(onChange).toHaveBeenCalledWith("u", "Other user");

    queries.users.mockReturnValue({
      data: { users: [{ id: "x", name: "Someone else" }] },
      isFetching: false,
      isError: false,
      refetch: vi.fn(),
    });
    act(() => root.render(<UserActorSelect value="u" label="Actor" onChange={onChange} />));
    const labels = [...container.querySelectorAll("option")].map((option) => option.textContent);
    expect(labels).toContain("Other user");
  });
});
