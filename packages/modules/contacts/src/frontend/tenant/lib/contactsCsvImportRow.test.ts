import { describe, expect, it } from "vitest";
import type { Contact } from "@mms/contracts";
import { toContactImportRow } from "./contactsCsvImportRow";

describe("toContactImportRow", () => {
  it("derives first/last name from the full name", () => {
    const row = toContactImportRow({ name: "Zayd ibn Ali" } as Contact);
    expect(row).toMatchObject({ name: "Zayd ibn Ali", firstName: "Zayd", lastName: "ibn Ali" });
  });

  it("given a First Name and a blank Last Name, should not guess a surname", () => {
    // An export of a record saved with the whole name in First Name.
    const row = toContactImportRow({ name: "Saeed Mehdi", firstName: "Saeed Mehdi" } as Contact);
    expect(row.firstName).toBe("Saeed Mehdi");
    expect(row.lastName).toBeUndefined();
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

  it("applies the export's phone, email and address types and country codes", () => {
    const row = toContactImportRow({
      id: "",
      name: "A",
      firstName: "",
      phone: "'+923001234567; 4155552671",
      phoneLabel: "Work; Mobile",
      phoneCountryCode: "'+92; '+1",
      email: "a@x.com",
      emailLabel: "Work",
      line1: "House 1",
      city: "Karachi",
      addressLabel: "Office",
    });
    expect(row.phones).toEqual([
      { label: "Work", number: "+923001234567", countryCode: "+92", isPrimary: true },
      { label: "Mobile", number: "4155552671", countryCode: "+1", isPrimary: false },
    ]);
    expect(row.emails).toEqual([{ label: "Work", address: "a@x.com", isPrimary: true }]);
    expect(row.email).toBeUndefined();
    expect(row.addresses).toEqual([
      {
        label: "Office",
        line1: "House 1",
        city: "Karachi",
        state: "",
        country: "",
        isPrimary: true,
      },
    ]);
    expect(row.line1).toBeUndefined();
  });

  it("rebuilds social links and never sends the detail columns as fields", () => {
    const row = toContactImportRow({
      id: "",
      name: "A",
      firstName: "",
      socialPlatform: "Facebook; ",
      socialUrl: "https://fb.com/a; https://example.com",
      phoneLabel: "",
    });
    expect(row.socials).toEqual([
      { platform: "Facebook", url: "https://fb.com/a" },
      { platform: "Website", url: "https://example.com" },
    ]);
    for (const key of [
      "phoneLabel",
      "phoneCountryCode",
      "emailLabel",
      "addressLabel",
      "socialPlatform",
      "socialUrl",
    ]) {
      expect(row).not.toHaveProperty(key);
    }
  });
});

describe("toContactImportRow with the full Contacts export", () => {
  it("rebuilds nested lists and drops the raw export columns", () => {
    // An export cell can hold any text, including a status the Contact type does not know.
    const exported: Record<string, unknown> = {
      id: "",
      name: "Ali Raza",
      firstName: "",
      phone: "03001234567; 03111234567",
      phone_isPrimary: "No; Yes",
      phone_whatsappStatus: "Registered; unknown",
      email: "ali@example.com",
      email_isVerified: "Yes",
      education_degree: "BA",
      education_institution: "Jamia",
      whatsappStatus: "bogus",
    };
    const row = toContactImportRow(exported as Contact);
    expect(row.education).toEqual([
      expect.objectContaining({ degree: "BA", institution: "Jamia" }),
    ]);
    expect(row).not.toHaveProperty("education_degree");
    expect(row).not.toHaveProperty("phone_isPrimary");
    expect(row).not.toHaveProperty("whatsappStatus");
    expect(row.phones).toEqual([
      expect.objectContaining({
        number: "03001234567",
        isPrimary: false,
        whatsappStatus: "REGISTERED",
      }),
      expect.objectContaining({ number: "03111234567", isPrimary: true }),
    ]);
    expect(row.phones?.[1]).not.toHaveProperty("whatsappStatus");
    expect(row.emails).toEqual([
      expect.objectContaining({ address: "ali@example.com", isPrimary: true, isVerified: true }),
    ]);
  });
});
