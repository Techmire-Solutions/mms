/**
 * FK-safe delete planning for a tenant purge.
 *
 * The purge used to hand-order a few important tables and delete the rest alphabetically.
 * That silently relied on every newly added FK not crossing the hard-coded order; a
 * parent deleted before its referencing child rolled the whole workspace deletion back
 * and answered 500. The planner derives the order from the live FK graph instead:
 * children are always deleted before the tables they reference.
 */

export interface TenantPurgeForeignKey {
  childTable: string;
  parentTable: string;
  childColumns: string[];
}

export interface TenantDeletePlan {
  /** Tables in safe deletion order: referencing rows before the rows they reference. */
  orderedTables: string[];
  /** Self-referential columns that must be nulled before the table is deleted. */
  selfReferenceColumns: Map<string, string[]>;
}

/**
 * Given the tables to purge in their preferred (stable) order and the FK graph, return a
 * child-first delete order. Self-references are excluded from the graph and reported so the
 * caller can null those parent links first — RESTRICT self-FKs fire mid-statement otherwise.
 */
export function planTenantTableDeletes(
  tablesInPreferenceOrder: readonly string[],
  foreignKeys: readonly TenantPurgeForeignKey[],
  tenantColumn: string,
): TenantDeletePlan {
  const targetTables = new Set(tablesInPreferenceOrder);
  const preferenceRank = new Map(tablesInPreferenceOrder.map((table, index) => [table, index]));
  const parentsByChild = new Map<string, Set<string>>();
  const referenceCount = new Map<string, number>();
  const selfReferenceColumns = new Map<string, Set<string>>();

  for (const table of tablesInPreferenceOrder) {
    parentsByChild.set(table, new Set());
    referenceCount.set(table, 0);
  }

  for (const foreignKey of foreignKeys) {
    if (!targetTables.has(foreignKey.childTable) || !targetTables.has(foreignKey.parentTable)) {
      continue;
    }

    if (foreignKey.childTable === foreignKey.parentTable) {
      const columns = selfReferenceColumns.get(foreignKey.childTable) ?? new Set<string>();
      for (const column of foreignKey.childColumns) {
        if (column !== tenantColumn) columns.add(column);
      }
      selfReferenceColumns.set(foreignKey.childTable, columns);
      continue;
    }

    const parents = parentsByChild.get(foreignKey.childTable);
    if (!parents || parents.has(foreignKey.parentTable)) continue;
    parents.add(foreignKey.parentTable);
    referenceCount.set(
      foreignKey.parentTable,
      (referenceCount.get(foreignKey.parentTable) ?? 0) + 1,
    );
  }

  // A table becomes ready once no remaining table references it; tables nobody references
  // start ready. Preserve the previous preference order among equally ready tables.
  const ready = tablesInPreferenceOrder.filter((table) => (referenceCount.get(table) ?? 0) === 0);
  const orderedTables: string[] = [];

  while (ready.length > 0) {
    const table = ready.shift() as string;
    orderedTables.push(table);
    for (const parent of parentsByChild.get(table) ?? []) {
      const remaining = (referenceCount.get(parent) ?? 0) - 1;
      referenceCount.set(parent, remaining);
      if (remaining !== 0) continue;

      const parentRank = preferenceRank.get(parent) ?? Number.MAX_SAFE_INTEGER;
      const insertAt = ready.findIndex(
        (candidate) => (preferenceRank.get(candidate) ?? Number.MAX_SAFE_INTEGER) > parentRank,
      );
      if (insertAt === -1) ready.push(parent);
      else ready.splice(insertAt, 0, parent);
    }
  }

  if (orderedTables.length !== tablesInPreferenceOrder.length) {
    const cyclic = tablesInPreferenceOrder.filter((table) => !orderedTables.includes(table));
    throw new Error(
      `Cannot plan tenant purge: foreign-key cycle among ${cyclic.join(", ") || "unknown tables"}`,
    );
  }

  return {
    orderedTables,
    selfReferenceColumns: new Map(
      [...selfReferenceColumns].map(([table, columns]) => [table, [...columns]]),
    ),
  };
}
