import {
  PLATFORM_CONTACT_KINDS,
  platformContactsTransferSchema,
  type PlatformContactCreateInput,
  type PlatformContactDto,
} from "@mms/contracts";

export interface ContactCsvParseResult {
  rows: PlatformContactCreateInput[];
  errors: Array<{ row: number; error: string }>;
  skipped: number;
}

/**
 * Parses a platform-contacts CSV through the shared transfer schema. The
 * template, parser, and export all read the same field catalog.
 */
export function parseContactsCsv(csvText: string): ContactCsvParseResult {
  const parsed = platformContactsTransferSchema.fromImportCsv(csvText);
  if (parsed.missingHeaders.length > 0 || parsed.headerErrors.length > 0) {
    const missing = parsed.missingHeaders[0];
    return {
      rows: [],
      errors: [
        {
          row: 1,
          error: missing
            ? `Missing required '${missing.toLowerCase()}' header`
            : (parsed.headerErrors[0] ?? "Invalid CSV header"),
        },
      ],
      skipped: 0,
    };
  }

  const rows: PlatformContactCreateInput[] = [];
  const errors: Array<{ row: number; error: string }> = [...parsed.rowErrors];

  parsed.rows.forEach((row, index) => {
    const rowNumber = parsed.rowNumbers[index] ?? index + 2;
    const kind = (row.kind ?? "external").trim().toLowerCase() || "external";
    if (!PLATFORM_CONTACT_KINDS.includes(kind as PlatformContactDto["kind"])) {
      errors.push({ row: rowNumber, error: `Unknown kind '${kind}'` });
      return;
    }
    const name = (row.name ?? "").trim();
    const email = (row.email ?? "").trim();
    const phone = (row.phone ?? "").trim();
    const workspaceId = (row.workspaceId ?? "").trim();
    const notes = (row.notes ?? "").trim();
    const validated = platformContactsTransferSchema.importRowSchema.safeParse({
      name,
      ...(email ? { email } : {}),
      ...(phone ? { phone } : {}),
      kind,
      ...(workspaceId ? { workspaceId } : {}),
      ...(notes ? { notes } : {}),
    });
    if (!validated.success) {
      for (const issue of validated.error.issues) {
        errors.push({ row: rowNumber, error: issue.message });
      }
      return;
    }
    rows.push({
      name: validated.data.name ?? name,
      email: validated.data.email ?? null,
      phone: validated.data.phone ?? null,
      kind: validated.data.kind ?? "external",
      tags: [],
      workspaceId: validated.data.workspaceId ?? null,
      notes: validated.data.notes ?? null,
    });
  });

  errors.sort((left, right) => left.row - right.row);
  return { rows, errors, skipped: 0 };
}
