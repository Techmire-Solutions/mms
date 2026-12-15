import { describe, expect, it } from "vitest";
import type { Contact } from "./contactTypes.js";
import { dedupeContactCollections, mergeContacts, socialLinkKey } from "./contactMergeUtils.js";

const contact = (overrides: Partial<Contact>): Contact =>
  ({
    id: "cnt-1",
    firstName: "Ali",
    lastName: "Khan",
    name: "Ali Khan",
    ...overrides,
  }) as Contact;

describe("mergeContacts — notes", () => {
  it("keeps the removed duplicate's note when the survivor has none", () => {
    const keep = contact({ id: "keep", notes: "" });
    const other = contact({ id: "other", notes: "Met at the intake interview." });

    expect(mergeContacts(keep, other).notes).toBe("Met at the intake interview.");
  });

  it("concatenates distinct notes instead of discarding either one", () => {
    const keep = contact({ id: "keep", notes: "Guardian of student 12." });
    const other = contact({ id: "other", notes: "Prefers Urdu." });

    expect(mergeContacts(keep, other).notes).toBe("Guardian of student 12.\n\nPrefers Urdu.");
  });

  it("does not duplicate an identical note", () => {
    const keep = contact({ id: "keep", notes: "Prefers Urdu." });
    const other = contact({ id: "other", notes: "Prefers Urdu." });

    expect(mergeContacts(keep, other).notes).toBe("Prefers Urdu.");
  });

  it("leaves notes undefined when neither record has one", () => {
    const merged = mergeContacts(contact({ id: "keep" }), contact({ id: "other" }));

    expect(merged.notes).toBeUndefined();
  });
});

describe("mergeContacts — existing collection behaviour stays intact", () => {
  it("unions phones, emails and tags without dropping either record", () => {
    const keep = contact({
      id: "keep",
      phones: [{ number: "+923001234567", label: "mobile" }],
      tags: ["VIP"],
    });
    const other = contact({
      id: "other",
      phones: [
        { number: "+923001234567", label: "mobile" },
        { number: "+923009876543", label: "home" },
      ],
      emails: [{ address: "ali@example.com", label: "personal" }],
      tags: ["Donor"],
    });

    const merged = mergeContacts(keep, other);

    expect(merged.phones?.map((phone) => phone.number)).toEqual(["+923001234567", "+923009876543"]);
    expect(merged.emails?.map((email) => email.address)).toEqual(["ali@example.com"]);
    expect(merged.tags).toEqual(["VIP", "Donor"]);
  });

  it("collapses the same number across country-code formats into one phone", () => {
    const keep = contact({
      id: "keep",
      phones: [{ number: "03001234567", countryCode: "+92", label: "mobile" }],
    });
    const other = contact({
      id: "other",
      phones: [{ number: "+923001234567", label: "home" }],
    });

    const merged = mergeContacts(keep, other);

    expect(merged.phones).toHaveLength(1);
    expect(merged.phones?.[0]?.number).toBe("03001234567");
  });

  it("does not duplicate last name when merging two contacts named Muhammad Kashan", () => {
    const keep = contact({
      id: "keep",
      firstName: "Muhammad Kashan",
      lastName: "",
      name: "Muhammad Kashan",
    });
    const other = contact({
      id: "other",
      firstName: "Muhammad",
      lastName: "Kashan",
      name: "Muhammad Kashan",
    });

    const merged = mergeContacts(keep, other);
    expect(merged.name).toBe("Muhammad Kashan");
  });

  it("sanitizes null optional fields and placeholder dashes for write validation", async () => {
    const { sanitizeMergedContactForWrite } = await import("./contactMergeSanitizer.js");
    const { buildContactMergeBodySchema, buildContactWriteSchema } =
      await import("../schemas/contacts.dto.js");

    const rawMerged = {
      id: "keep",
      firstName: "Muhammad Kashan",
      lastName: null,
      name: "Muhammad Kashan",
      phone: "—",
      email: null,
      cnic: "—",
      dob: null,
      gender: null,
      address: "—",
      notes: null,
      phones: [{ number: "—" }, { number: "+923001234567", label: null }],
      emails: [{ address: "—" }],
    };

    const sanitized = sanitizeMergedContactForWrite(rawMerged as Record<string, unknown>);
    const writeResult = buildContactWriteSchema().safeParse(sanitized);
    expect(writeResult.success).toBe(true);

    const mergeBodyResult = buildContactMergeBodySchema().safeParse({
      keepId: "keep",
      deleteId: "other",
      merged: rawMerged,
    });
    expect(mergeBodyResult.success).toBe(true);
  });

  it("strips read-only metadata, systemTags, null nested fields, and derives firstName from name", async () => {
    const { sanitizeMergedContactForWrite } = await import("./contactMergeSanitizer.js");
    const { buildContactMergeBodySchema } = await import("../schemas/contacts.dto.js");

    const fullHydratedContact = {
      id: "c-1",
      firstName: "",
      name: "Syed Arham Raza Zaidi",
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-02T00:00:00.000Z",
      createdBy: "u-admin",
      updatedBy: "u-admin",
      deletedWithCascade: false,
      tenantId: "demo",
      workspaceSubdomain: "demo",
      systemTags: [{ name: "Student", source: "student", systemKey: "", archived: false }],
      dob: "not-a-date",
      cnic: "—",
      email: "—",
      phone: "—",
      phones: [{ number: "—" }],
      emails: [{ address: "—" }],
      relationshipContacts: [{ name: "Father", phone: null, email: null, contactId: "c-parent" }],
      education: [{ institution: "Madrasa", degree: null, year: "—" }],
    };

    const sanitized = sanitizeMergedContactForWrite(fullHydratedContact as Record<string, unknown>);
    expect(sanitized.firstName).toBe("Syed Arham Raza Zaidi");
    expect("createdAt" in sanitized).toBe(false);
    expect("updatedAt" in sanitized).toBe(false);
    expect("deletedWithCascade" in sanitized).toBe(false);
    expect("systemTags" in sanitized).toBe(false);
    expect("tenantId" in sanitized).toBe(false);
    expect("dob" in sanitized).toBe(false);

    const parsed = buildContactMergeBodySchema().safeParse({
      keepId: "c-1",
      deleteId: "c-2",
      merged: fullHydratedContact,
    });
    expect(parsed.success).toBe(true);
  });

  it("drops corrupted concatenated legacy phone when valid phone exists and tolerates legacy phones during merge", async () => {
    const { sanitizeMergedContactForWrite } = await import("./contactMergeSanitizer.js");
    const { buildContactMergeBodySchema, buildContactMergeWriteSchema } =
      await import("../schemas/contacts.dto.js");

    const keep = contact({
      id: "c-a",
      firstName: "Syeda Urooj Fatima",
      lastName: "Zaidi",
      name: "Syeda Urooj Fatima Zaidi",
      phones: [{ label: "Mobile", countryCode: "+92", number: "3158013082", isPrimary: true }],
    });
    const other = contact({
      id: "c-b",
      firstName: "Syeda Urooj Fatima",
      lastName: "Zaidi",
      name: "Syeda Urooj Fatima Zaidi",
      phones: [
        { label: "Mobile", countryCode: "+92", number: "31580130823122392870", isPrimary: true },
      ],
    });

    const merged = mergeContacts(keep, other);
    const sanitized = sanitizeMergedContactForWrite(merged as Record<string, unknown>);
    expect(sanitized.phones).toHaveLength(1);
    expect((sanitized.phones as Array<{ number: string }>)[0]?.number).toBe("3158013082");
    expect(buildContactMergeWriteSchema().safeParse(sanitized).success).toBe(true);

    // Even when ONLY a legacy malformed phone exists on a contact, merge validation still succeeds.
    const legacyOnly = buildContactMergeBodySchema().safeParse({
      keepId: "c-a",
      deleteId: "c-b",
      merged: {
        firstName: "Syeda Urooj Fatima",
        name: "Syeda Urooj Fatima Zaidi",
        phones: [{ label: "Mobile", countryCode: "+92", number: "31580130823122392870" }],
      },
    });
    expect(legacyOnly.success).toBe(true);
  });

  it("omits empty optional child arrays when neither contact carries them and drops self/merged-pair relationship links", () => {
    const keep = contact({
      id: "c-keep",
      education: [],
      experience: [],
      skills: [],
      bankDetails: [],
      relationshipContacts: [
        { name: "SelfDup", relationship: "Brother", contactId: "c-other" },
        { name: "Parent", relationship: "Father", contactId: "c-father" },
      ],
    });
    const other = contact({
      id: "c-other",
      education: [],
      experience: [],
      skills: [],
      bankDetails: [],
      relationshipContacts: [{ name: "KeepDup", relationship: "Brother", contactId: "c-keep" }],
    });

    const merged = mergeContacts(keep, other);

    expect(merged.education).toBeUndefined();
    expect(merged.experience).toBeUndefined();
    expect(merged.skills).toBeUndefined();
    expect(merged.bankDetails).toBeUndefined();
    expect(merged.relationshipContacts).toEqual([
      { name: "Parent", relationship: "Father", contactId: "c-father" },
    ]);
  });

  it("collapses +91 and +92 duplicate subscriber numbers (including embedded dial prefixes and doubled strings) to one +92 row", () => {
    const keep = contact({
      id: "c-keep",
      phones: [{ label: "Mobile", countryCode: "+91", number: "+91 3333934543", isPrimary: true }],
    });
    const other = contact({
      id: "c-other",
      phones: [
        { label: "Mobile", countryCode: "+92", number: "+92 3333934543" },
        { label: "Mobile", countryCode: "+91", number: "33339345433333934543" },
      ],
    });

    const merged = mergeContacts(keep, other);

    expect(merged.phones).toHaveLength(1);
    expect(merged.phones?.[0]).toMatchObject({
      countryCode: "+92",
      number: "3333934543",
      isPrimary: true,
    });
  });
});

describe("dedupeContactCollections", () => {
  it("keeps one copy of a repeated social link, email, address and phone", () => {
    const deduped = dedupeContactCollections(
      contact({
        socials: [
          { platform: "Facebook", url: "https://www.facebook.com/duquran" },
          { platform: "Facebook", url: "https://www.facebook.com/duquran" },
          { platform: "Facebook", url: "facebook.com/duquran/" },
          { platform: "YouTube", url: "https://youtube.com/@duquran" },
        ],
        emails: [
          { label: "Personal", address: "A@x.com", isPrimary: true },
          { label: "Work", address: "a@x.com " },
        ],
        addresses: [
          { label: "Home", line1: "R5 Block 20", city: "Karachi", state: "", country: "" },
          { label: "Home", line1: "r5 block 20", city: "karachi", state: "", country: "" },
          { label: "Home", line1: "House 120", city: "Karachi", state: "", country: "" },
        ],
        phones: [
          { label: "Mobile", number: "3001234567", countryCode: "+92" },
          { label: "Mobile", number: "3001234567", countryCode: "+92", isPrimary: true },
        ],
      }),
    );

    expect(deduped.socials?.map((social) => social.url)).toEqual([
      "https://www.facebook.com/duquran",
      "https://youtube.com/@duquran",
    ]);
    expect(deduped.emails).toHaveLength(1);
    expect(deduped.addresses).toHaveLength(2);
    expect(deduped.phones).toEqual([
      { label: "Mobile", number: "3001234567", countryCode: "+92", isPrimary: true },
    ]);
  });

  it("does not add collections a partial patch omitted", () => {
    const deduped = dedupeContactCollections(contact({}));
    expect(deduped).not.toHaveProperty("socials");
    expect(deduped).not.toHaveProperty("phones");
  });

  it("treats scheme, www and trailing slash as the same social link", () => {
    expect(socialLinkKey("HTTPS://www.Facebook.com/x/")).toBe(socialLinkKey("facebook.com/x"));
    expect(socialLinkKey("  ")).toBeNull();
  });

  it("merging two contacts never repeats a link that differs only in format", () => {
    const merged = mergeContacts(
      contact({ socials: [{ platform: "Facebook", url: "https://facebook.com/duquran" }] }),
      contact({
        id: "cnt-2",
        socials: [{ platform: "Facebook", url: "https://www.facebook.com/duquran/" }],
      }),
    );
    expect(merged.socials).toHaveLength(1);
  });
});
