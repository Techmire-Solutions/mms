import * as XLSX from "xlsx";
import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import type { BackgroundJobRecord } from "@mms/contracts";
import { createModuleTransferSchema, ensureAppLanguagePack } from "@mms/contracts";
import { TranslationProvider, type TranslationContextValue } from "@mms/fe-core/i18n";
import { useModuleCsvImportActions } from "./useModuleCsvImportActions";

import { BackgroundJobCancelledError, BackgroundJobTimeoutError } from "./pollBackgroundJob";

const { mockApiJson } = vi.hoisted(() => ({ mockApiJson: vi.fn() }));

vi.mock("@mms/fe-core/api/client", () => ({
  apiJson: mockApiJson,
}));

vi.mock("@mms/fe-core/api/download", () => ({
  triggerFileDownload: vi.fn(),
}));

vi.mock("@mms/fe-core/notify", () => ({
  notify: {
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
  },
}));

vi.mock("./startServerModuleCsvImport", () => ({
  startServerModuleCsvImport: vi.fn().mockResolvedValue({
    id: "job-import-1",
    label: "Imported 2 students",
    status: "completed",
    progress: { current: 2, total: 2 },
  }),
}));

const duplicateAwareSchema = createModuleTransferSchema<{ name?: string; age?: string }>({
  moduleId: "duplicate-policy-test",
  entityNounPlural: "rows",
  defaultFilename: "rows.csv",
  duplicateKey: (row) => row.name?.trim().toLowerCase() || null,
  fields: [
    { key: "name", label: "Name", required: true },
    {
      key: "age",
      label: "Age",
      parse: (raw) => {
        if (raw === "bad") throw new Error("Age must be numeric");
        return raw;
      },
    },
  ],
});

describe("useModuleCsvImportActions", () => {
  let container: HTMLDivElement;
  let root: Root;
  let hookResult: ReturnType<typeof useModuleCsvImportActions>;

  const options = {
    apiPath: "/api/test/import",
    moduleId: "test-module",
    mappings: [
      { key: "name", header: "Name", required: true },
      { key: "age", header: "Age" },
    ],
    templateColumns: [
      { header: "Name", sample: "Ali" },
      { header: "Age", sample: "20" },
    ],
  };

  beforeEach(() => {
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    vi.clearAllMocks();
    mockApiJson.mockReset().mockResolvedValue({ errors: [] });
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    container.remove();
  });

  function HookTester() {
    hookResult = useModuleCsvImportActions(options);
    return null;
  }

  it("handles template generation and download trigger", async () => {
    const { triggerFileDownload } = await import("@mms/fe-core/api/download");

    act(() => {
      root.render(<HookTester />);
    });

    act(() => {
      hookResult.handleDownloadTemplate("csv");
    });

    expect(triggerFileDownload).toHaveBeenCalledWith(
      expect.any(Blob),
      "test-module_import_template.csv",
    );
  });

  it("parses valid CSV file and tracks rows", async () => {
    act(() => {
      root.render(<HookTester />);
    });

    const file = new File(['Name,Age\n"Sara",22\n"Zayd",24'], "test.csv", { type: "text/csv" });

    await act(async () => {
      await hookResult.handleFileSelect(file);
    });

    expect(hookResult.fileName).toBe("test.csv");
    expect(hookResult.parsedRows).toHaveLength(2);
    expect(hookResult.missingHeaders).toHaveLength(0);
    expect(hookResult.rowErrors).toHaveLength(0);
  });

  it("detects missing required headers", async () => {
    act(() => {
      root.render(<HookTester />);
    });

    const file = new File(['WrongHeader,Age\n"Val",22'], "test.csv", { type: "text/csv" });

    await act(async () => {
      await hookResult.handleFileSelect(file);
    });

    expect(hookResult.missingHeaders).toContain("Name");
    expect(hookResult.parsedRows).toHaveLength(0);
  });

  it("supports passing ModuleTransferSchema directly", async () => {
    const { contactsTransferSchema } = await import("@mms/contracts");
    const { triggerFileDownload } = await import("@mms/fe-core/api/download");

    let schemaHookResult: ReturnType<typeof useModuleCsvImportActions> =
      undefined as unknown as ReturnType<typeof useModuleCsvImportActions>;

    function SchemaHookTester() {
      schemaHookResult = useModuleCsvImportActions({
        apiPath: "/api/contacts/import",
        schema: contactsTransferSchema,
      });
      return null;
    }

    act(() => {
      root.render(<SchemaHookTester />);
    });

    act(() => {
      schemaHookResult.handleDownloadTemplate("csv");
    });

    expect(triggerFileDownload).toHaveBeenCalledWith(
      expect.any(Blob),
      "contacts_import_template.csv",
    );

    const contactCsv = new File(
      ['Full Name,Phone Number,Is Syed\n"Ammar Yasir",+923001234567,Yes'],
      "contacts.csv",
      { type: "text/csv" },
    );

    await act(async () => {
      await schemaHookResult.handleFileSelect(contactCsv);
    });

    expect(schemaHookResult.parsedRows).toHaveLength(1);
    expect(schemaHookResult.parsedRows[0]).toMatchObject({
      name: "Ammar Yasir",
      phone: "+923001234567",
      isSyed: true,
    });
  });

  it("submits parsed rows through a custom submitRows and forwards progress", async () => {
    const { startServerModuleCsvImport } = await import("./startServerModuleCsvImport");
    const { notify } = await import("@mms/fe-core/notify");

    const submitRows = vi.fn(
      async (
        rows: Record<string, unknown>[],
        onProgress: (progress: { current: number; total: number }) => void,
      ): Promise<BackgroundJobRecord> => {
        onProgress({ current: 1, total: rows.length });
        return {
          id: "job-custom-1",
          moduleId: "test-module",
          kind: "import",
          status: "completed",
          label: "Imported 2 of 2 rows",
          progress: { current: 2, total: 2 },
          createdAt: "2026-11-02T00:00:00.000Z",
        };
      },
    );

    function SubmitRowsHookTester() {
      hookResult = useModuleCsvImportActions<Record<string, unknown>>({
        ...options,
        submitRows,
      });
      return <div>{hookResult.completedJob?.label}</div>;
    }

    act(() => {
      root.render(<SubmitRowsHookTester />);
    });

    const file = new File(['Name,Age\n"Sara",22\n"Zayd",24'], "custom.csv", { type: "text/csv" });

    await act(async () => {
      await hookResult.handleFileSelect(file);
    });

    await act(async () => {
      await hookResult.handleStartImport();
    });

    expect(submitRows).toHaveBeenCalledTimes(1);
    expect(submitRows).toHaveBeenCalledWith(
      [
        { name: "Sara", age: "22" },
        { name: "Zayd", age: "24" },
      ],
      expect.any(Function),
      {
        idempotencyKey: expect.any(String),
        sourceRowOffset: 1,
        sourceRowNumbers: [2, 3],
      },
    );
    expect(hookResult.completedJob).toMatchObject({ id: "job-custom-1" });
    expect(hookResult.progress).toEqual({ current: 1, total: 2 });
    expect(container.textContent).toContain("Imported 2 of 2 rows");
    expect(startServerModuleCsvImport).not.toHaveBeenCalled();
    // The completed panel is now the single outcome surface (S-01): no duplicate toast.
    expect(notify.success).not.toHaveBeenCalled();
  });

  it("posts through the module starter when submitRows is not supplied", async () => {
    const { startServerModuleCsvImport } = await import("./startServerModuleCsvImport");

    act(() => {
      root.render(<HookTester />);
    });

    const file = new File(['Name,Age\n"Sara",22\n"Zayd",24'], "default.csv", {
      type: "text/csv",
    });

    await act(async () => {
      await hookResult.handleFileSelect(file);
    });

    await act(async () => {
      await hookResult.handleStartImport();
    });

    expect(startServerModuleCsvImport).toHaveBeenCalledWith({
      path: "/api/test/import",
      body: {
        rows: [
          { name: "Sara", age: "22" },
          { name: "Zayd", age: "24" },
        ],
        label: "Importing test-module",
        idempotencyKey: expect.any(String),
        sourceRowOffset: 1,
      },
      onProgress: expect.any(Function),
    });
    expect(hookResult.completedJob).toMatchObject({ id: "job-import-1" });
  });

  it("ignores a stale file read when a newer file was selected while the first was parsing", async () => {
    act(() => {
      root.render(<HookTester />);
    });

    let resolveSlow!: (text: string) => void;
    const slowText = new Promise<string>((resolve) => {
      resolveSlow = resolve;
    });
    let resolveFast!: (text: string) => void;
    const fastText = new Promise<string>((resolve) => {
      resolveFast = resolve;
    });

    const slowFile = { name: "slow.csv", size: 100, text: () => slowText } as File;
    const fastFile = { name: "fast.csv", size: 100, text: () => fastText } as File;

    let slowSelect!: Promise<void>;
    let fastSelect!: Promise<void>;
    act(() => {
      slowSelect = hookResult.handleFileSelect(slowFile);
    });
    act(() => {
      fastSelect = hookResult.handleFileSelect(fastFile);
    });

    // The newer selection resolves first and wins the grid.
    await act(async () => {
      resolveFast('Name,Age\n"Zayd",24');
      await fastSelect;
    });
    expect(hookResult.fileName).toBe("fast.csv");
    expect(hookResult.parsedRows).toHaveLength(1);

    // The stale read resolving later must not overwrite the newer selection.
    await act(async () => {
      resolveSlow('Name,Age\n"Sara",22\n"Bilal",30');
      await slowSelect;
    });
    expect(hookResult.fileName).toBe("fast.csv");
    expect(hookResult.parsedRows).toHaveLength(1);
  });

  it("sends the source offset to preflight and waits for its per-row errors", async () => {
    mockApiJson.mockResolvedValueOnce({
      errors: [{ row: 2, reason: "A student with this GR number already exists." }],
    });

    function PreflightHookTester() {
      hookResult = useModuleCsvImportActions({
        ...options,
        preflightPath: "/api/test/import/preflight",
      });
      return null;
    }

    act(() => {
      root.render(<PreflightHookTester />);
    });

    const file = new File(['Name,Age\n"Sara",22'], "preflight.csv", { type: "text/csv" });
    await act(async () => {
      await hookResult.handleFileSelect(file);
    });

    expect(mockApiJson).toHaveBeenCalledWith(
      "/api/test/import/preflight",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({
          rows: [{ name: "Sara", age: "22" }],
          sourceRowOffset: 1,
        }),
      }),
    );
    expect(hookResult.preflightErrors).toEqual([
      { row: 2, reason: "A student with this GR number already exists." },
    ]);
  });

  it("given a failed preflight, should block the import until a retry succeeds", async () => {
    const { startServerModuleCsvImport } = await import("./startServerModuleCsvImport");
    mockApiJson.mockRejectedValueOnce(new Error("timeout")).mockResolvedValueOnce({
      errors: [],
      existingMatches: [{ row: 2, existingId: "c1", existingLabel: "Sara", matchedOn: "Name" }],
    });
    function PreflightHookTester() {
      hookResult = useModuleCsvImportActions({
        ...options,
        preflightPath: "/api/test/import/preflight",
      });
      return null;
    }
    act(() => {
      root.render(<PreflightHookTester />);
    });
    const file = new File(['Name,Age\n"Sara",22'], "preflight.csv", { type: "text/csv" });
    await act(async () => {
      await hookResult.handleFileSelect(file);
    });

    expect(hookResult.preflightUnavailable).toBeTruthy();
    await act(async () => {
      await hookResult.handleStartImport();
    });
    expect(startServerModuleCsvImport).not.toHaveBeenCalled();

    await act(async () => {
      hookResult.retryPreflight();
      await Promise.resolve();
    });
    expect(hookResult.preflightUnavailable).toBeNull();
    expect(hookResult.existingMatches).toEqual([
      expect.objectContaining({ row: 2, existingId: "c1" }),
    ]);
    expect(hookResult.parsedRows).toHaveLength(1);
  });

  it("surfaces duplicate and unexpected header diagnostics", async () => {
    act(() => {
      root.render(<HookTester />);
    });

    const file = new File(['Name,Name,Legacy Code\n"Sara",22,"LEG-1"'], "headers.csv", {
      type: "text/csv",
    });
    await act(async () => {
      await hookResult.handleFileSelect(file);
    });

    expect(hookResult.parsedRows).toHaveLength(0);
    expect(hookResult.headerErrors?.length).toBeGreaterThan(0);
    expect(hookResult.unexpectedHeaders).toContain("Legacy Code");
  });

  it("downloads failed rows using the manifest headers and source row numbers", async () => {
    const { startServerModuleCsvImport } = await import("./startServerModuleCsvImport");
    const { triggerFileDownload } = await import("@mms/fe-core/api/download");
    vi.mocked(startServerModuleCsvImport).mockResolvedValueOnce({
      id: "job-partial",
      moduleId: "test-module",
      kind: "import",
      status: "completed",
      label: "Imported 1 of 2",
      progress: { current: 1, total: 2 },
      errors: [{ row: 3, reason: "A student with this GR number already exists." }],
      createdAt: "2026-11-02T00:00:00.000Z",
    });

    act(() => {
      root.render(<HookTester />);
    });

    const file = new File(['Name,Age\n"Sara",22\n"Zayd",24'], "failed.csv", {
      type: "text/csv",
    });
    await act(async () => {
      await hookResult.handleFileSelect(file);
    });
    await act(async () => {
      await hookResult.handleStartImport();
    });
    await act(async () => {
      hookResult.handleDownloadFailedRows();
    });

    expect(triggerFileDownload).toHaveBeenCalledTimes(1);
    const [blob, filename] = vi.mocked(triggerFileDownload).mock.calls[0]!;
    expect(filename).toBe("test-module_failed_rows.csv");
    const text = await (blob as Blob).text();
    expect(text).toContain('"Name","Age"');
    expect(text).toContain('"Zayd","24"');
    expect(text).not.toContain("Sara");
  });

  it("keeps the same idempotency key after an ambiguous timeout", async () => {
    const { startServerModuleCsvImport } = await import("./startServerModuleCsvImport");
    vi.mocked(startServerModuleCsvImport).mockRejectedValueOnce(new BackgroundJobTimeoutError());

    act(() => {
      root.render(<HookTester />);
    });

    const file = new File(['Name,Age\n"Sara",22'], "retry.csv", { type: "text/csv" });
    await act(async () => {
      await hookResult.handleFileSelect(file);
    });
    await act(async () => {
      await hookResult.handleStartImport();
    });
    await act(async () => {
      await hookResult.handleStartImport();
    });

    const calls = vi.mocked(startServerModuleCsvImport).mock.calls;
    expect(calls.length).toBe(2);
    const firstBody = calls[0]?.[0]?.body as { idempotencyKey?: string };
    const secondBody = calls[1]?.[0]?.body as { idempotencyKey?: string };
    expect(firstBody.idempotencyKey).toBeTruthy();
    expect(secondBody.idempotencyKey).toBe(firstBody.idempotencyKey);
  });

  it("reports cancellation as an info state instead of a failed import", async () => {
    const { startServerModuleCsvImport } = await import("./startServerModuleCsvImport");
    const { notify } = await import("@mms/fe-core/notify");
    vi.mocked(startServerModuleCsvImport).mockRejectedValueOnce(new BackgroundJobCancelledError());

    act(() => {
      root.render(<HookTester />);
    });

    const file = new File(['Name,Age\n"Sara",22'], "cancelled.csv", { type: "text/csv" });
    await act(async () => {
      await hookResult.handleFileSelect(file);
    });
    await act(async () => {
      await hookResult.handleStartImport();
    });

    expect(notify.info).toHaveBeenCalledWith("backgroundJobs.cancelled");
    expect(notify.error).not.toHaveBeenCalled();
  });

  it("normalizes XLSX date cells and warns about ignored extra sheets", async () => {
    const workbook = XLSX.utils.book_new();
    const data = XLSX.utils.aoa_to_sheet([
      ["Name", "Date"],
      ["Ali", new Date(Date.UTC(2024, 0, 2))],
    ]);
    XLSX.utils.book_append_sheet(workbook, data, "Data");
    XLSX.utils.book_append_sheet(
      workbook,
      XLSX.utils.aoa_to_sheet([["Other"], ["Sheet"]]),
      "Notes",
    );
    const buffer = XLSX.write(workbook, { bookType: "xlsx", type: "array" }) as ArrayBuffer;
    const file = new File([buffer], "dates.xlsx", {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    });

    function XlsxHookTester() {
      hookResult = useModuleCsvImportActions({
        apiPath: "/api/test/import",
        moduleId: "xlsx-test",
        mappings: [
          { key: "name", header: "Name" },
          { key: "date", header: "Date" },
        ],
      });
      return null;
    }

    act(() => {
      root.render(<XlsxHookTester />);
    });
    await act(async () => {
      await hookResult.handleFileSelect(file);
    });

    expect(hookResult.parsedRows).toHaveLength(1);
    expect(hookResult.parsedRows[0]).toMatchObject({ name: "Ali", date: "2024-01-02" });
    expect(hookResult.fileWarnings).toHaveLength(1);
  });

  it("maps server errors back to file rows when mapping errors skipped earlier rows", async () => {
    const { startServerModuleCsvImport } = await import("./startServerModuleCsvImport");
    vi.mocked(startServerModuleCsvImport).mockResolvedValueOnce({
      id: "job-mapped",
      moduleId: "test-module",
      kind: "import",
      status: "completed",
      label: "Imported 1 of 2",
      progress: { current: 1, total: 2 },
      errors: [{ row: 3, reason: "The second submitted row failed on the server" }],
      createdAt: "2026-11-02T00:00:00.000Z",
    });

    function MappingHookTester() {
      hookResult = useModuleCsvImportActions({
        apiPath: "/api/test/import",
        moduleId: "mapping-test",
        mappings: [
          { key: "name", header: "Name", required: true },
          {
            key: "age",
            header: "Age",
            transform: (raw) => {
              if (raw === "bad") throw new Error("Age must be numeric");
              return raw;
            },
          },
        ],
      });
      return null;
    }

    act(() => {
      root.render(<MappingHookTester />);
    });

    const file = new File(['Name,Age\n"Sara",22\n"Bad",bad\n"Zayd",24'], "mapping-errors.csv", {
      type: "text/csv",
    });
    await act(async () => {
      await hookResult.handleFileSelect(file);
    });
    expect(hookResult.parsedRows).toHaveLength(2);
    expect(hookResult.rowErrors).toHaveLength(1);
    expect(hookResult.rowErrors[0]?.row).toBe(3);

    await act(async () => {
      await hookResult.handleStartImport();
    });

    // The server only received the two valid rows; its second submitted row is file row 4.
    expect(hookResult.completedJob?.errors).toEqual([
      { row: 4, reason: "The second submitted row failed on the server" },
    ]);
  });

  it("downloads and parses templates with localized headers", async () => {
    await ensureAppLanguagePack("ar");
    const { triggerFileDownload } = await import("@mms/fe-core/api/download");
    let localizedHook: ReturnType<typeof useModuleCsvImportActions> =
      undefined as unknown as ReturnType<typeof useModuleCsvImportActions>;

    function LocalizedHookTester() {
      localizedHook = useModuleCsvImportActions({
        apiPath: "/api/test/import",
        moduleId: "localized-test",
        mappings: [
          { key: "name", header: "Full Name", required: true },
          { key: "email", header: "Email Address" },
        ],
        templateColumns: [
          { header: "Full Name", sample: "Ali" },
          { header: "Email Address", sample: "ali@example.com" },
        ],
      });
      return null;
    }

    const providerValue: TranslationContextValue = {
      language: "ar",
      t: ((key: string) => key) as TranslationContextValue["t"],
      isLoading: false,
      dir: "rtl",
      isRtl: true,
    };

    act(() => {
      root.render(
        <TranslationProvider value={providerValue}>
          <LocalizedHookTester />
        </TranslationProvider>,
      );
    });

    act(() => {
      localizedHook.handleDownloadTemplate("csv");
    });

    const [blob] = vi.mocked(triggerFileDownload).mock.calls[0] as [Blob, string];
    const templateText = await blob.text();
    expect(templateText).toContain("الاسم الكامل");
    expect(templateText).toContain("عنوان البريد الإلكتروني");
    expect(templateText).not.toContain("Full Name");

    const file = new File(
      ['الاسم الكامل,عنوان البريد الإلكتروني\n"Ali",ali@example.com'],
      "localized.csv",
      { type: "text/csv" },
    );
    await act(async () => {
      await localizedHook.handleFileSelect(file);
    });

    expect(localizedHook.missingHeaders).toEqual([]);
    expect(localizedHook.rowErrors).toEqual([]);
    expect(localizedHook.parsedRows).toEqual([{ name: "Ali", email: "ali@example.com" }]);
  });

  it("sends exact row numbers and the selected duplicate policy for schema-backed imports", async () => {
    const { startServerModuleCsvImport } = await import("./startServerModuleCsvImport");
    vi.mocked(startServerModuleCsvImport).mockResolvedValueOnce({
      id: "job-policy",
      moduleId: "duplicate-policy-test",
      kind: "import",
      status: "completed",
      label: "Imported 2 of 3",
      progress: { current: 2, total: 3 },
      errors: [{ row: 3, reason: "server already remapped this" }],
      createdAt: "2026-12-15T00:00:00.000Z",
    });

    function PolicyHookTester() {
      hookResult = useModuleCsvImportActions<{ name?: string; age?: string }>({
        apiPath: "/api/duplicate-policy/import",
        schema: duplicateAwareSchema,
      });
      return null;
    }

    act(() => {
      root.render(<PolicyHookTester />);
    });
    const file = new File(['Name,Age\n"Sara",22\n"Bad",bad\n"Zayd",24'], "rows.csv", {
      type: "text/csv",
    });
    await act(async () => {
      await hookResult.handleFileSelect(file);
    });
    expect(hookResult.duplicatePolicy).toBe("allow");
    expect(hookResult.hasDuplicateRows).toBe(false);
    const repeated = new File(['Name,Age\n"Sara",22\n"sara ",23'], "rows.csv", {
      type: "text/csv",
    });
    await act(async () => {
      await hookResult.handleFileSelect(repeated);
    });
    expect(hookResult.hasDuplicateRows).toBe(true);
    await act(async () => {
      await hookResult.handleFileSelect(file);
    });
    act(() => {
      hookResult.setDuplicatePolicy?.("skip");
    });

    await act(async () => {
      await hookResult.handleStartImport();
    });

    expect(startServerModuleCsvImport).toHaveBeenCalledWith({
      path: "/api/duplicate-policy/import",
      body: expect.objectContaining({
        rows: [
          { name: "Sara", age: "22" },
          { name: "Zayd", age: "24" },
        ],
        rowNumbers: [2, 4],
        duplicatePolicy: "skip",
        sourceRowOffset: 1,
      }),
      onProgress: expect.any(Function),
    });
    // The server received the source rows and already remapped worker errors; no second map.
    expect(hookResult.completedJob?.errors).toEqual([
      { row: 3, reason: "server already remapped this" },
    ]);
  });
});
