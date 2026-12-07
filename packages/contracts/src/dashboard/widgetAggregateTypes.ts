import type { z } from "zod";
import type { widgetQuerySchema } from "../schemas/common.dto.js";

export type WidgetQuery = z.infer<typeof widgetQuerySchema>;
export type WidgetFilter = NonNullable<WidgetQuery["filters"]>[number];
export type { WidgetAggregateResult } from "../schemas/common.dto.js";

/**
 * Groups widget queries that are identical apart from their `id`.
 *
 * A dashboard can pin the same card/chart configuration more than once; running
 * the same grouped aggregate for each copy doubles the Work-tab statements. The
 * repository computes one result per group and fans it back out to every id.
 */
export function groupIdenticalWidgetQueries<T extends { id: string }>(
  queries: readonly T[],
): T[][] {
  const groups = new Map<string, T[]>();
  for (const query of queries) {
    const { id: _id, ...rest } = query as T & { id: string };
    const key = stableSerialize(rest);
    const existing = groups.get(key);
    if (existing) existing.push(query);
    else groups.set(key, [query]);
  }
  return [...groups.values()];
}

/** Key-order-insensitive serialization for query identity. */
function stableSerialize(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value) ?? "undefined";
  if (Array.isArray(value)) return `[${value.map(stableSerialize).join(",")}]`;
  const record = value as Record<string, unknown>;
  return `{${Object.keys(record)
    .sort()
    .map((key) => `${JSON.stringify(key)}:${stableSerialize(record[key])}`)
    .join(",")}}`;
}
