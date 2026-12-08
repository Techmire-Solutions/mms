import { describe, expect, it } from "vitest";
import type { Contact } from "@mms/contracts";
import { toContactImportRow } from "./contactsCsvImportRow";

describe("toContactImportRow", () => {
  it("derives first/last name from the full name", () => {
    const row = toContactImportRow({ name: "Zayd ibn Ali" } as Contact);
    expect(row).toMatchObject({ name: "Zayd ibn Ali", firstName: "Zayd", lastName: "ibn Ali" });
  });

  it("keeps single phone/email cells as scalars", () => {
    const row = toContactImportRow({
      name: "A",
      phone: "'03001234567",
      email: "a@x.com",
    } as Contact);
    expect(row.phone).toBe("03001234567");
    expect(row.email).toBe("a@x.com");
    expect(row.phones).toBeUndefined();
  });

  it("expands '; '-joined export cells into item arrays", () => {
    const row = toContactImportRow({
      name: "A",
      phone: "03001234567; 03211234567",
      email: "a@x.com; b@x.com",
      line1: "House 1; House 2",
      city: "Karachi; Lahore",
    } as Contact);
    expect(row.phone).toBeUndefined();
    expect(row.phones?.map((p) => p.number)).toEqual(["03001234567", "03211234567"]);
    expect(row.phones?.[0]?.isPrimary).toBe(true);
    expect(row.email).toBeUndefined();
    expect(row.emails?.map((e) => e.address)).toEqual(["a@x.com", "b@x.com"]);
    expect(row.line1).toBeUndefined();
    expect(row.addresses?.map((a) => a.city)).toEqual(["Karachi", "Lahore"]);
  });
});
