import { describe, expect, it } from "vitest";
import {
  CONTACT_SORT_FIELDS,
  DEFAULT_COLUMN_REGISTRY,
  resolveContactColumnSortField,
} from "../index.js";

describe("Contacts sort field SSOT", () => {
  it("every column marked sortable resolves to a server-supported sort key", () => {
    const unsupported = DEFAULT_COLUMN_REGISTRY.filter((entry) => entry.sortable)
      .filter((entry) => !resolveContactColumnSortField(entry.key))
      .map((entry) => entry.key);
    expect(unsupported).toEqual([]);
  });

  it("maps primary columns including phone, whatsapp, and email to server sort keys", () => {
    expect(resolveContactColumnSortField("lunarDob")).toBeUndefined();
    expect(resolveContactColumnSortField("dob")).toBe("dob");
    expect(resolveContactColumnSortField("name")).toBe("name");
    expect(resolveContactColumnSortField("city")).toBe("city");
    expect(resolveContactColumnSortField("phone")).toBe("phone");
    expect(resolveContactColumnSortField("whatsapp")).toBe("whatsapp");
    expect(resolveContactColumnSortField("email")).toBe("email");
  });

  it("returns undefined for non-sortable, custom, and unknown columns", () => {
    expect(resolveContactColumnSortField("socials_platform")).toBeUndefined();
    expect(resolveContactColumnSortField("custom_favouriteColour")).toBeUndefined();
    expect(resolveContactColumnSortField("")).toBeUndefined();
  });

  it("only exposes keys the server sort allowlist knows", () => {
    for (const entry of DEFAULT_COLUMN_REGISTRY) {
      const field = resolveContactColumnSortField(entry.key);
      if (field) expect(CONTACT_SORT_FIELDS.has(field)).toBe(true);
    }
  });
});
