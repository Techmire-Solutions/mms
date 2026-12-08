import { describe, expect, it } from "vitest";
import { buildUserCustomFieldPayload } from "./userCustomFieldPayload";

const department = { id: "department", label: "Department", type: "text" } as const;
const hafiz = { id: "hafiz", label: "Hafiz", type: "boolean" } as const;
const juzCount = { id: "juzCount", label: "Juz", type: "number" } as const;
const hidden = { id: "hiddenField", label: "Hidden", type: "text", showInForm: false } as const;

const fields = [department, hafiz, juzCount, hidden];

function build(
  values: Record<string, unknown>,
  stored: Record<string, unknown> = {},
  dirtyFields: Record<string, unknown> = {},
) {
  return buildUserCustomFieldPayload({
    customFields: fields as never,
    values,
    stored: { id: "u-1", ...stored } as never,
    dirtyFields,
  });
}

describe("buildUserCustomFieldPayload", () => {
  it("omits untouched fields that were never stored (no invented defaults)", () => {
    expect(build({ department: "General" }, {}, {})).toEqual({});
  });

  it("preserves stored values the admin did not touch", () => {
    expect(build({ department: "Sciences" }, { department: "Sciences" }, {})).toEqual({
      department: "Sciences",
    });
  });

  it("clears a field to null when the admin empties it", () => {
    expect(build({ department: "" }, { department: "Sciences" }, { department: true })).toEqual({
      department: null,
    });
  });

  it("keeps booleans and numbers typed", () => {
    expect(
      build({ hafiz: false, juzCount: 0 }, { hafiz: true }, { hafiz: true, juzCount: true }),
    ).toEqual({ hafiz: false, juzCount: 0 });
  });

  it("never submits a field the registry switched off", () => {
    const payload = build({ hiddenField: "kept" }, { hiddenField: "kept" }, { hiddenField: true });
    expect(payload).not.toHaveProperty("hiddenField");
  });

  it("stores the typed input as text when touched", () => {
    expect(build({ department: "   " }, {}, { department: true })).toEqual({ department: null });
    expect(build({ department: "Arts" }, {}, { department: true })).toEqual({ department: "Arts" });
  });
});
