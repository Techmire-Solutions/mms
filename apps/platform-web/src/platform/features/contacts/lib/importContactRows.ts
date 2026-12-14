import type { PlatformContactCreateInput } from "@mms/contracts";

export interface FailedContactRow {
  /** 1-based row number in the uploaded file. */
  row: number;
  error: string;
  input: PlatformContactCreateInput;
}

export interface ContactImportBatchResult {
  imported: number;
  failures: FailedContactRow[];
  /** Inputs that still need to be imported, in their original order. */
  remaining: PlatformContactCreateInput[];
}

/**
 * Imports platform-contact rows one by one and reports partial success.
 *
 * A failed row must not hide the rows that were already created: the caller
 * removes successful rows from its preview, keeps `remaining` for a retry, and
 * reports the per-row failures instead of re-submitting the whole batch.
 */
export async function importContactRows(
  rows: readonly PlatformContactCreateInput[],
  create: (input: PlatformContactCreateInput) => Promise<unknown>,
): Promise<ContactImportBatchResult> {
  let imported = 0;
  const failures: FailedContactRow[] = [];
  const remaining: PlatformContactCreateInput[] = [];

  for (const [index, row] of rows.entries()) {
    try {
      await create(row);
      imported += 1;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      failures.push({ row: index + 1, error: message, input: row });
      remaining.push(row);
    }
  }

  return { imported, failures, remaining };
}
