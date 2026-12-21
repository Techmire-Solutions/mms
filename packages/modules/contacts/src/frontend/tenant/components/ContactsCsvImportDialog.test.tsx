import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import type { BackgroundJobRecord, Contact } from "@mms/contracts";
import { ContactsCsvImportDialog } from "./ContactsCsvImportDialog.js";

vi.mock("@mms/fe-core/api/download", async (importOriginal) => ({
  ...((await importOriginal()) as Record<string, unknown>),
  triggerFileDownload: vi.fn(),
}));

vi.mock("@mms/fe-core/notify", async (importOriginal) => ({
  ...((await importOriginal()) as Record<string, unknown>),
  notify: {
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
  },
}));

vi.mock("@mms/fe-core/i18n", async () => {
  const { useTranslationEnMock } = await import("../test/useTranslationEnMock");
  return { useTranslation: useTranslationEnMock() };
});
vi.mock("@mms/fe-core/i18n", async () => {
  const { useTranslationEnMock } = await import("../test/useTranslationEnMock");
  return { useTranslation: useTranslationEnMock() };
});

const mockStartServerImport = vi.fn();

vi.mock(
  "@mms/mod-contacts/frontend/tenant/lib/startServerContactsImport",
  async (importOriginal) => ({
    ...((await importOriginal()) as Record<string, unknown>),
    startServerContactsImport: (...args: unknown[]) => mockStartServerImport(...args),
  }),
);

const mockInvalidateContacts = vi.hoisted(() => vi.fn());

vi.mock("../hooks/useContactMutations", () => ({
  useInvalidateContactsQueries: () => mockInvalidateContacts,
}));

interface ContactsImportRequest {
  contacts: Contact[];
  label: string;
  existingPolicy?: "skip" | "update";
  onProgress?: (job: BackgroundJobRecord) => void;
}

const twoRowCsv = [
  '"Full Name","Phone Number","Email Address","City"',
  '"Syed Ali","+923001234567","ali@example.com","Karachi"',
  '"Zayd ibn Ali","+923009876543","zayd@example.com","Lahore"',
].join("\n");

vi.mock("@mms/fe-core/api/client", () => ({
  apiJson: vi.fn().mockResolvedValue({ errors: [] }),
}));

describe("ContactsCsvImportDialog", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    vi.clearAllMocks();
    mockStartServerImport.mockImplementation(
      async (options: ContactsImportRequest): Promise<BackgroundJobRecord> => {
        const job: BackgroundJobRecord = {
          id: `job-contacts-${options.contacts.length}`,
          moduleId: "contacts",
          kind: "import",
          status: "completed",
          label: `Imported ${options.contacts.length} contacts`,
          progress: { current: options.contacts.length, total: options.contacts.length },
          createdAt: "2026-11-02T00:00:00.000Z",
        };
        options.onProgress?.(job);
        return job;
      },
    );
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    container.remove();
    document.body.innerHTML = "";
  });

  function findButton(label: string): HTMLButtonElement | undefined {
    return Array.from(document.body.querySelectorAll("button")).find((btn) =>
      btn.textContent?.includes(label),
    );
  }

  async function selectCsv(content: string, fileName = "contacts.csv"): Promise<void> {
    const fileInput = document.body.querySelector('input[type="file"]') as HTMLInputElement;
    expect(fileInput).not.toBeNull();
    const file = new File([content], fileName, { type: "text/csv" });

    await act(async () => {
      Object.defineProperty(fileInput, "files", {
        value: [file],
        writable: true,
      });
      fileInput.dispatchEvent(new Event("change", { bubbles: true }));
    });
  }

  async function clickImport(label: string): Promise<void> {
    const importBtn = findButton(label);
    expect(importBtn).not.toBeNull();

    await act(async () => {
      importBtn?.click();
      // Let the batched submit promise chain settle before rendering assertions.
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
  }

  it("renders nothing when closed or without write permission", () => {
    act(() => {
      root.render(<ContactsCsvImportDialog open={false} onClose={vi.fn()} canWrite={true} />);
    });
    expect(document.body.textContent).toBe("");

    act(() => {
      root.render(<ContactsCsvImportDialog open={true} onClose={vi.fn()} canWrite={false} />);
    });
    expect(document.body.textContent).toBe("");
  });

  it("renders contact import modal and triggers template download from SSOT schema", async () => {
    const { triggerFileDownload } = await import("@mms/fe-core/api/download");

    act(() => {
      root.render(<ContactsCsvImportDialog open={true} onClose={vi.fn()} canWrite={true} />);
    });

    expect(document.body.textContent).toContain("Import");
    expect(document.body.textContent).toContain("CSV template");

    const templateBtn = findButton("CSV template");
    expect(templateBtn).not.toBeNull();

    act(() => {
      templateBtn?.click();
    });

    expect(triggerFileDownload).toHaveBeenCalledWith(
      expect.any(Blob),
      "contacts_import_template.csv",
    );
  });

  it("submits a 2-row file as one contacts batch and never posts {rows}", async () => {
    act(() => {
      root.render(<ContactsCsvImportDialog open={true} onClose={vi.fn()} canWrite={true} />);
    });

    await selectCsv(twoRowCsv, "two_contacts.csv");

    expect(document.body.textContent).toContain("2 row(s) read from the file");
    await clickImport("Import 2 record(s)");

    expect(mockStartServerImport).toHaveBeenCalledTimes(1);
    const request = mockStartServerImport.mock.calls[0]?.[0] as ContactsImportRequest;
    expect(request.contacts).toHaveLength(2);
    expect(request.contacts[0]).toMatchObject({
      name: "Syed Ali",
      firstName: "Syed",
      lastName: "Ali",
      phone: "+923001234567",
      email: "ali@example.com",
      city: "Karachi",
    });
    expect(request.contacts[1]).toMatchObject({
      name: "Zayd ibn Ali",
      firstName: "Zayd",
      lastName: "ibn Ali",
    });
    expect(request).not.toHaveProperty("rows");
    expect(request).not.toHaveProperty("body");
    expect(document.body.textContent).toContain("Imported 2 of 2 contacts");
    expect(mockInvalidateContacts).toHaveBeenCalledTimes(1);
  });

  it("previews rows matching saved contacts and skips them by default", async () => {
    const { apiJson } = await import("@mms/fe-core/api/client");
    vi.mocked(apiJson).mockResolvedValueOnce({
      total: 2,
      valid: 2,
      invalid: 0,
      errors: [],
      existingMatches: [
        { row: 3, existingId: "c-7", existingLabel: "Zayd ibn Ali", matchedOn: "Contact ID" },
      ],
    });
    act(() => {
      root.render(<ContactsCsvImportDialog open={true} onClose={vi.fn()} canWrite={true} />);
    });

    await selectCsv(twoRowCsv, "two_contacts.csv");

    expect(vi.mocked(apiJson).mock.calls[0]?.[0]).toBe("/api/contacts/import/preflight");
    expect(document.body.textContent).toContain("Zayd ibn Ali");
    expect(document.body.textContent).toContain("Already saved");
    await clickImport("Import 1 new, skip 1 already saved");

    const request = mockStartServerImport.mock.calls[0]?.[0] as ContactsImportRequest;
    expect(request.existingPolicy).toBe("skip");
  });

  it("chunks a 501-row file into 500 + 1 contacts batches", async () => {
    act(() => {
      root.render(<ContactsCsvImportDialog open={true} onClose={vi.fn()} canWrite={true} />);
    });

    const rows = Array.from(
      { length: 501 },
      (_, index) =>
        `"Contact ${index + 1}","+92300${String(index).padStart(7, "0")}","contact${index + 1}@example.com"`,
    );
    const csv = ['"Full Name","Phone Number","Email Address"', ...rows].join("\n");

    await selectCsv(csv, "large_contacts.csv");

    expect(document.body.textContent).toContain("501 row(s) read from the file");
    await clickImport("Import 501 record(s)");

    expect(mockStartServerImport).toHaveBeenCalledTimes(2);
    const first = mockStartServerImport.mock.calls[0]?.[0] as ContactsImportRequest;
    const second = mockStartServerImport.mock.calls[1]?.[0] as ContactsImportRequest;
    expect(first.contacts).toHaveLength(500);
    expect(second.contacts).toHaveLength(1);
    expect(document.body.textContent).toContain("Imported 501 of 501 contacts");
  });

  it("given batches that update existing contacts, should show added and updated totals across batches", async () => {
    // Arrange
    mockStartServerImport.mockImplementation(
      async (options: ContactsImportRequest): Promise<BackgroundJobRecord> => ({
        id: `job-contacts-${options.contacts.length}`,
        moduleId: "contacts",
        kind: "import",
        status: "completed",
        label: `Imported ${options.contacts.length} contacts`,
        progress: { current: options.contacts.length, total: options.contacts.length },
        // The 500-row batch was a re-import; the last row is new.
        addedCount: options.contacts.length === 500 ? 0 : 1,
        updatedCount: options.contacts.length === 500 ? 500 : 0,
        createdAt: "2026-11-02T00:00:00.000Z",
      }),
    );
    act(() => {
      root.render(<ContactsCsvImportDialog open={true} onClose={vi.fn()} canWrite={true} />);
    });
    const rows = Array.from(
      { length: 501 },
      (_, index) =>
        `"Contact ${index + 1}","+92300${String(index).padStart(7, "0")}","contact${index + 1}@example.com"`,
    );
    await selectCsv(['"Full Name","Phone Number","Email Address"', ...rows].join("\n"));

    // Act
    await clickImport("Import 501 record(s)");

    // Assert
    expect(document.body.textContent).toContain("1 added · 500 updated (already existed)");
  });

  it("given a batch that does not report added and updated counts, should not show a partial split", async () => {
    // Arrange: the first (500-row) batch does not report counts; the last one does.
    mockStartServerImport.mockImplementation(
      async (options: ContactsImportRequest): Promise<BackgroundJobRecord> => ({
        id: `job-contacts-${options.contacts.length}`,
        moduleId: "contacts",
        kind: "import",
        status: "completed",
        label: `Imported ${options.contacts.length} contacts`,
        progress: { current: options.contacts.length, total: options.contacts.length },
        ...(options.contacts.length === 1 ? { addedCount: 1, updatedCount: 0 } : {}),
        createdAt: "2026-11-02T00:00:00.000Z",
      }),
    );
    act(() => {
      root.render(<ContactsCsvImportDialog open={true} onClose={vi.fn()} canWrite={true} />);
    });
    const rows = Array.from(
      { length: 501 },
      (_, index) =>
        `"Contact ${index + 1}","+92300${String(index).padStart(7, "0")}","contact${index + 1}@example.com"`,
    );
    await selectCsv(['"Full Name","Phone Number","Email Address"', ...rows].join("\n"));

    // Act
    await clickImport("Import 501 record(s)");

    // Assert
    expect(document.body.textContent).toContain("Imported 501 of 501 contacts");
    expect(document.body.textContent).not.toContain("updated (already existed)");
  });

  it("surfaces a failed import and keeps the dialog open when the starter rejects", async () => {
    const { notify } = await import("@mms/fe-core/notify");
    const onClose = vi.fn();

    act(() => {
      root.render(<ContactsCsvImportDialog open={true} onClose={onClose} canWrite={true} />);
    });

    await selectCsv(twoRowCsv, "two_contacts.csv");
    mockStartServerImport.mockRejectedValueOnce(new Error("network down"));

    await clickImport("Import 2 record(s)");

    expect(notify.error).toHaveBeenCalledWith("Import failed", { description: "network down" });
    expect(notify.success).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
    expect(document.body.textContent).toContain("two_contacts.csv");
    expect(findButton("Import 2 record(s)")).not.toBeNull();
    expect(document.body.textContent).not.toContain("Imported 2 of 2 contacts");
  });

  it("opens file picker on dropzone click, processes selected CSV file, and allows re-selection", async () => {
    act(() => {
      root.render(<ContactsCsvImportDialog open={true} onClose={vi.fn()} canWrite={true} />);
    });

    const fileInput = document.body.querySelector('input[type="file"]') as HTMLInputElement;
    expect(fileInput).not.toBeNull();
    expect(fileInput.getAttribute("accept")).toContain(".csv");
    expect(fileInput.getAttribute("accept")).toContain(".xlsx");

    const clickSpy = vi.spyOn(fileInput, "click");

    const dropzoneButton = Array.from(document.body.querySelectorAll("button")).find((btn) =>
      btn.textContent?.includes("or click to browse from your device"),
    );
    expect(dropzoneButton).not.toBeNull();
    expect(dropzoneButton?.className).toContain("cursor-pointer");

    act(() => {
      dropzoneButton?.click();
    });
    expect(clickSpy).toHaveBeenCalledTimes(1);

    const file = new File([twoRowCsv], "browse_selected_contacts.csv", { type: "text/csv" });
    await act(async () => {
      Object.defineProperty(fileInput, "files", {
        value: [file],
        writable: true,
      });
      fileInput.dispatchEvent(new Event("change", { bubbles: true }));
    });

    expect(fileInput.value).toBe("");
    expect(document.body.textContent).toContain("browse_selected_contacts.csv");
    expect(document.body.textContent).toContain("2 row(s) read from the file");

    await clickImport("Import 2 record(s)");

    expect(mockStartServerImport).toHaveBeenCalledTimes(1);
    expect(document.body.textContent).toContain("Imported 2 of 2 contacts");
  });
});
