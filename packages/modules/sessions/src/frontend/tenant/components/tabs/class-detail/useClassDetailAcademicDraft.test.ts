import { describe, expect, it } from "vitest";
import type { Class } from "../../../lib/sessionsData";
import { createEmptyTimetable } from "./classDetailDraftDefaults";
import { patchFirstScholarship, patchFirstTimetable } from "./useClassDetailAcademicDraft";

/**
 * The class-detail tabs edit the first timetable/scholarship, but the server replaces the whole
 * child collection on save: rebuilding it as a single element deleted every sibling row.
 */
function draftClass(overrides: Partial<Class> = {}): Class {
  return { id: "cls-1", name: "Class A", ...overrides } as Class;
}

describe("class detail academic draft collections", () => {
  it("seeds an empty timetable with the provided workspace day", () => {
    expect(createEmptyTimetable("cls-1", "2026-04-15")).toMatchObject({
      classId: "cls-1",
      date: "2026-04-15",
      periods: [],
    });
  });

  it("keeps the other dated timetables when the first one's periods change", () => {
    const prev = draftClass({
      timetables: [
        { id: "tt-aug", date: "2026-08-01", periods: [{ id: "p1" }] },
        { id: "tt-sep", date: "2026-09-01", periods: [{ id: "p2" }] },
      ],
    } as never);

    const next = patchFirstTimetable(prev, [{ id: "p1" }, { id: "p3" }] as never);

    expect(next?.map((timetable) => timetable.id)).toEqual(["tt-aug", "tt-sep"]);
    expect(next?.[0]?.periods.map((period) => period.id)).toEqual(["p1", "p3"]);
    expect(next?.[1]?.periods.map((period) => period.id)).toEqual(["p2"]);
  });

  it("keeps the other scholarships when the first one is edited", () => {
    const prev = draftClass({
      scholarships: [
        { id: "sch-1", percentage: 10 },
        { id: "sch-2", percentage: 25 },
      ],
    } as never);

    const next = patchFirstScholarship(prev, { percentage: 15 } as never);

    expect(next?.map((scholarship) => scholarship.id)).toEqual(["sch-1", "sch-2"]);
    expect(next?.[0]?.percentage).toBe(15);
    expect(next?.[1]?.percentage).toBe(25);
  });
});
