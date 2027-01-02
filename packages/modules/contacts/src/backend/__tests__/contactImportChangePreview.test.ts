import { describe, expect, it } from "vitest";
import type { Contact } from "@mms/contracts";
import { previewContactImportChanges } from "../use-cases/contactImportChangePreview.js";
import type { ContactWriteContext } from "../use-cases/contactWriteContextTypes.js";

const context: ContactWriteContext = {
  runtimeDefaults: {
    defaultPhoneCountryCode: "+92",
    phoneLabel: "Mobile",
    emailLabel: "Personal",
    countryCodes: [],
    relationshipPairs: [],
  },
  countryCodes: [],
  fieldConfig: null,
  relationshipPairs: [],
};

describe("previewContactImportChanges", () => {
  it("given an unedited export row of a legacy record, should report no change", async () => {
    // Arrange: a hand-typed reserved tag and a full name kept in First Name (older data).
    const saved: Contact = {
      id: "c-1",
      name: "Saeed Mehdi",
      firstName: "Saeed Mehdi",
      tags: ["Student"],
      tag: "Student",
      phones: [],
      emails: [],
    };
    const row: Contact = {
      id: "c-1",
      name: "Saeed Mehdi",
      firstName: "Saeed Mehdi",
      lastName: "",
      tag: "Student",
    };

    // Act
    const changes = await previewContactImportChanges(saved, row, context, "admin");

    // Assert
    expect(changes).toEqual([]);
  });
});
