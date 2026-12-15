import type { ExportColumn } from "../core/exportTypes.js";

/**
 * Resolves a client's requested export column ids against the server's column
 * catalog. Labels always come from the catalog; a client-supplied label is
 * never used as a CSV header.
 */
export function resolveTransferColumns(
  catalog: readonly ExportColumn[],
  requestedIds?: readonly string[],
): ExportColumn[] {
  if (!requestedIds || requestedIds.length === 0) return [...catalog];

  const byId = new Map(catalog.map((column) => [column.id, column]));
  const seen = new Set<string>();
  const resolved: ExportColumn[] = [];
  for (const id of requestedIds) {
    if (seen.has(id)) continue;
    const column = byId.get(id);
    if (!column) continue;
    seen.add(id);
    resolved.push(column);
  }
  return resolved;
}
