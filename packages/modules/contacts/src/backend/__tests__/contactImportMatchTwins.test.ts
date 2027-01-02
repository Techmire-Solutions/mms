import { describe, expect, it, vi } from "vitest";
import type { Contact } from "@mms/contracts";
import { matchImportRowsToExistingContacts } from "../use-cases/contactImportMatch.js";

const person = (id: string, firstName: string, lastName: string): Contact => ({
  id,
  firstName,
  lastName,
  name: `${firstName} ${lastName}`,
  phones: [],
  emails: [],
});

/** Legacy data: name-only twins where one copy doubled the surname into the full name. */
const saved = [
  person("plain", "Azra", "Batool"),
  person("doubled-1", "Azra Batool", "Batool"),
  person("doubled-2", "Azra Batool", "Batool"),
  person("doubled-3", "Azra Batool", "Batool"),
];

describe("matchImportRowsToExistingContacts with name-only twins", () => {
  it("given an unedited export of twins, should pair every row with a saved record of the same typed name", async () => {
    // Arrange: the repository matches on the exact saved full name.
    const repo = {
      findActiveContactsMatchingUniqueValues: vi.fn(
        async (_tenant: string, values: { names?: string[] }) =>
          saved.filter((contact) => values.names?.includes(contact.name!.toLowerCase())),
      ),
    };
    const rows = [saved[1], saved[0], saved[2], saved[3]].map(({ id: _id, ...row }): Contact => ({
      ...row,
      id: "",
    }));

    // Act
    const matched = await matchImportRowsToExistingContacts("demo", rows, "+92", repo);

    // Assert
    const ids = matched.map((row) => String(row.id));
    expect(ids[1]).toBe("plain");
    expect(new Set([ids[0], ids[2], ids[3]])).toEqual(
      new Set(["doubled-1", "doubled-2", "doubled-3"]),
    );
  });
});
