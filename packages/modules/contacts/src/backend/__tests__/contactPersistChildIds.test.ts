import { describe, expect, it, vi } from "vitest";
import type { Contact } from "@mms/contracts";
import {
  syncContactProfessionalChildrenTx,
  syncContactEngagementChildrenTx,
} from "../repository/index.js";
import { assignUniqueChildIds } from "../repository/contactChildIds.js";

type InsertedRow = { id: string; contactId: string; institution?: string; bankName?: string };

function fakeTx(): {
  tx: Parameters<typeof syncContactProfessionalChildrenTx>[0];
  inserted: InsertedRow[][];
} {
  const inserted: InsertedRow[][] = [];
  const tx = {
    delete: vi.fn().mockReturnValue({ where: vi.fn().mockResolvedValue(undefined) }),
    insert: vi.fn().mockReturnValue({
      values: vi.fn().mockImplementation((rows: InsertedRow[]) => {
        inserted.push(rows);
        return Promise.resolve();
      }),
    }),
  } as unknown as Parameters<typeof syncContactProfessionalChildrenTx>[0];
  return { tx, inserted };
}

describe("assignUniqueChildIds", () => {
  it("given repeated or blank ids, should keep the first occurrence and give the rest fresh ids", () => {
    // Arrange
    const items = [{ id: "edu-1" }, { id: "edu-1" }, { id: "" }, { id: "edu-2" }];

    // Act
    const ids = assignUniqueChildIds(items, (idx) => `edu-${idx + 1}`);

    // Assert
    expect(ids[0]).toBe("edu-1");
    expect(new Set(ids).size).toBe(4);
    expect(ids[3]).toBe("edu-2");
  });
});

describe("child collection persistence after a merge", () => {
  it("given two education rows that both carry id edu-1, should insert them with distinct ids", async () => {
    // Arrange
    const { tx, inserted } = fakeTx();
    const merged = {
      id: "keep",
      name: "Merged",
      education: [
        { id: "edu-1", institution: "Keep Uni" },
        { id: "edu-1", institution: "Other Uni" },
      ],
      experience: [
        { id: "exp-1", title: "A", organization: "X" },
        { id: "exp-1", title: "B", organization: "Y" },
      ],
      skills: [
        { id: "skl-1", name: "Hifz" },
        { id: "skl-1", name: "Tajweed" },
      ],
    } as unknown as Contact;

    // Act
    await syncContactProfessionalChildrenTx(tx, "demo", "keep", merged);

    // Assert
    expect(inserted).toHaveLength(3);
    for (const rows of inserted) {
      expect(new Set(rows.map((row) => row.id)).size).toBe(rows.length);
    }
  });

  it("given two bank rows that both carry id bnk-1, should insert them with distinct ids", async () => {
    // Arrange
    const { tx, inserted } = fakeTx();
    const merged = {
      id: "keep",
      name: "Merged",
      bankDetails: [
        { id: "bnk-1", bankName: "HBL", accountNumber: "1" },
        { id: "bnk-1", bankName: "MCB", accountNumber: "2" },
      ],
    } as unknown as Contact;

    // Act
    await syncContactEngagementChildrenTx(tx, "demo", "keep", merged);

    // Assert
    const bankRows = inserted.find((rows) => rows[0]?.bankName !== undefined) ?? [];
    expect(bankRows.map((row) => row.id)).toEqual(["bnk-1", expect.not.stringMatching(/^bnk-1$/)]);
  });
});
