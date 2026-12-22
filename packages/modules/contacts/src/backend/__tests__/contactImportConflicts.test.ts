import { describe, expect, it, vi } from "vitest";
import type { Contact } from "@mms/contracts";

vi.mock("../use-cases/contactValidationUseCases.js", () => ({
  prepareContactRecord: vi.fn(async (contact: Contact) => ({ ...contact, id: "temp-1" })),
}));

const mockAssertUnique = vi.fn();
vi.mock("../use-cases/contactUniqueValidation.js", () => {
  class ContactUniqueFieldError extends Error {
    constructor(errors: Array<{ message: string }>) {
      super(errors.map((error) => error.message).join("; "));
    }
  }
  return {
    ContactUniqueFieldError,
    assertContactUniqueFields: (...args: unknown[]) => mockAssertUnique(...args),
  };
});

import { findContactImportConflicts } from "../use-cases/contactImportConflicts.js";
import { ContactUniqueFieldError } from "../use-cases/contactUniqueValidation.js";
import { prepareContactRecord } from "../use-cases/contactValidationUseCases.js";
import type { ContactWriteContext } from "../use-cases/contactWriteContextTypes.js";
import type { ContactsRepository } from "../repository/contactsRepository.js";

const row = (name: string, phone: string, email?: string): Contact =>
  ({
    name,
    firstName: name,
    phones: [{ number: phone }],
    ...(email ? { emails: [{ address: email }] } : {}),
  }) as Contact;

const zayd = row("Zayd Ibn Ali", "+923001234567", "zayd@example.com");

function repo(saved: Contact[] = [zayd]): ContactsRepository {
  return {
    findActiveContactsMatchingUniqueValues: vi.fn(
      async (_tenant: string, values: { phoneDigits: string[]; emails: string[] }) =>
        saved.filter(
          (contact) =>
            contact.phones?.some((p) =>
              values.phoneDigits.includes(p.number!.replace(/\D/g, "")),
            ) || contact.emails?.some((e) => values.emails.includes(e.address!.toLowerCase())),
        ),
    ),
  } as unknown as ContactsRepository;
}

const run = (rows: Contact[], saved?: Contact[], matched?: boolean[]) =>
  findContactImportConflicts(
    "demo",
    rows,
    matched ?? rows.map(() => false),
    {} as ContactWriteContext,
    repo(saved),
  );

describe("findContactImportConflicts", () => {
  it("flags a new row whose phone or email belongs to a differently named saved contact", async () => {
    mockAssertUnique.mockResolvedValue(undefined);
    const reasons = await run([
      row("Kamran", "+923001234567"),
      row("Nadia", "+923062223333", "ZAYD@example.com"),
      row("Omar", "+923073334444"),
    ]);
    expect(reasons).toEqual([
      "Kamran: Phone number +923001234567 already belongs to Zayd Ibn Ali",
      "Nadia: Email address zayd@example.com already belongs to Zayd Ibn Ali",
      null,
    ]);
  });

  it("names the shared phone as the row typed it", async () => {
    mockAssertUnique.mockResolvedValue(undefined);
    const typedRow = {
      name: "Kamran",
      firstName: "Kamran",
      phones: [{ number: "0300-1234567", countryCode: "+92" }],
    } as Contact;
    // The real prepare step stores the national number with its dial code.
    vi.mocked(prepareContactRecord).mockResolvedValueOnce({
      ...typedRow,
      phones: [{ number: "3001234567", countryCode: "+92" }],
    } as Contact);
    const reasons = await run([typedRow]);
    expect(reasons).toEqual(["Kamran: Phone number 0300-1234567 already belongs to Zayd Ibn Ali"]);
  });

  it("flags a later row reusing another person's phone, not a repeat of the same person", async () => {
    mockAssertUnique.mockResolvedValue(undefined);
    const reasons = await run(
      [
        row("Kamran One", "+923051112222"),
        row("Kamran Two", "+923051112222"),
        row("kamran  one", "+923051112222"),
      ],
      [],
    );
    expect(reasons).toEqual([
      null,
      "Kamran Two: Phone number +923051112222 already belongs to Kamran One (earlier in this file)",
      null,
    ]);
  });

  it("reports Setup-unique conflicts (e.g. National ID) and skips rows matched to a saved contact", async () => {
    mockAssertUnique.mockRejectedValueOnce(
      new ContactUniqueFieldError([
        {
          fieldId: "cnic",
          tabId: "basic",
          message: "National ID already belongs to another contact",
        },
      ]),
    );
    const reasons = await run(
      [row("Zayd Ibn Ali", "+923001234567"), row("Bilal", "+923119998888")],
      [zayd],
      [true, false],
    );
    expect(reasons).toEqual([null, "Bilal: National ID already belongs to another contact"]);
  });
});
