import { act } from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  applyStudentsWorkDrillDown,
  consumeStudentsWorkDrillDown,
} from "@mms/mod-students/frontend/tenant/hooks/studentsWorkDrillDown";
import { useStudentsDirectoryFilters } from "@mms/mod-students/frontend/tenant/hooks/useStudentsDirectoryFilters";

describe("useStudentsDirectoryFilters drill-down", () => {
  beforeEach(() => sessionStorage.clear());

  it("replaces leftover filters, opens Work and leaves nothing pending", () => {
    const setActiveTab = vi.fn();
    const result = {} as { current: ReturnType<typeof useStudentsDirectoryFilters> };
    function Probe() {
      result.current = useStudentsDirectoryFilters({ setActiveTab });
      return null;
    }
    const root = createRoot(document.createElement("div"));
    act(() =>
      root.render(
        <MemoryRouter initialEntries={["/students?view=trash"]}>
          <Probe />
        </MemoryRouter>,
      ),
    );
    act(() => {
      result.current.setStudentSearch("ali");
      result.current.setStudentFilterGender("female");
    });
    expect(result.current.viewingDeleted).toBe(true);

    act(() => applyStudentsWorkDrillDown({ status: "active" }));

    expect(result.current.studentFilterStatus).toEqual(["active"]);
    expect(result.current.studentSearch).toBe("");
    expect(result.current.studentFilterGender).toBe("");
    expect(result.current.viewingDeleted).toBe(false);
    expect(setActiveTab).toHaveBeenCalledWith("work");
    expect(consumeStudentsWorkDrillDown()).toBeNull();
    act(() => root.unmount());
  });
});
