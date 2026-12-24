import { describe, expect, it } from "vitest";
import type { Contact } from "@mms/contracts";
import {
  applyImportClearedFields,
  labelEmptiedChanges,
  takeImportClearedFields,
} from "../use-cases/contactImportClearedFields.js";

const row: Contact = { id: "c-1", name: "Syed Ali", firstName: "Syed Ali" };

describe("contact import cleared fields", () => {
  it("given a row carrying blank columns, should remove the list from the row and return it", () => {
    // Arrange
    const record: Record<string, unknown> = { ...row, _clearedFields: ["cnic", 7, "dob"] };

    // Act
    const keys = takeImportClearedFields(record);

    // Assert
    expect(keys).toEqual(["cnic", "dob"]);
    expect(record).not.toHaveProperty("_clearedFields");
  });

  it("given a blank CNIC and phone column, should empty those fields and name them", () => {
    // Act
    const result = applyImportClearedFields(row, ["cnic", "phone"]);

    // Assert
    expect(result.row).toMatchObject({ cnic: "", phone: "", phones: [] });
    expect([...result.labels]).toEqual(["CNIC / National ID", "Phone Number"]);
  });

  it("given only some of a collection's columns blank, should leave that collection alone", () => {
    // Act
    const result = applyImportClearedFields(row, ["education_institution"]);

    // Assert
    expect(result.row).toBe(row);
    expect(result.labels.size).toBe(0);
  });

  it("given a blank column the row still sets, should not empty it", () => {
    // Arrange
    const withPhones: Contact = { ...row, phones: [{ label: "Mobile", number: "3001234567" }] };

    // Act
    const result = applyImportClearedFields(withPhones, ["phone"]);

    // Assert
    expect(result.row.phones).toHaveLength(1);
  });

  it("given blank required name columns, should never empty them", () => {
    // Act
    const result = applyImportClearedFields(row, ["name", "firstName", "gender"]);

    // Assert
    expect(result.row).toBe(row);
  });

  it("given changed labels, should mark only the emptied ones", () => {
    // Act + Assert
    expect(
      labelEmptiedChanges(["Gender", "CNIC / National ID"], new Set(["CNIC / National ID"])),
    ).toEqual(["Gender", "CNIC / National ID (emptied)"]);
  });
});
