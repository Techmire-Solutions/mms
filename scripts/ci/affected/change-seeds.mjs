/**
 * Turns a diff into the graph nodes whose dependents must be re-tested.
 *
 * Two kinds of shared file change constantly without changing behaviour for most of
 * their importers, so they are seeded by what changed in them instead of as a whole:
 *   - translation dictionaries: only files that mention an edited or removed key;
 *   - pure re-export barrels: only names whose export line was edited or removed.
 * A brand-new key or export cannot break an existing importer.
 */
const DICTIONARY = /^packages\/contracts\/src\/i18n\/appTranslations[A-Za-z]*\.ts$/;
const ENTRY =
  /^\s*["']?([\w.\-]+)["']?:\s*(\n\s*)?("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|`(?:[^`\\]|\\.)*`),?\s*$/gm;

export function isDictionary(file) {
  return DICTIONARY.test(file);
}

/** @returns {{ keys: string[], structural: boolean }} */
export function diffDictionary(before, after) {
  const read = (source) => {
    const entries = new Map([...source.matchAll(ENTRY)].map((m) => [m[1], m[3]]));
    return { entries, shape: source.replace(ENTRY, "").replace(/\s+/g, "") };
  };
  const old = read(before);
  const next = read(after);
  return {
    keys: [...old.entries]
      .filter(([key, value]) => next.entries.get(key) !== value)
      .map(([k]) => k),
    structural: old.shape !== next.shape,
  };
}

/** True when `after` only adds lines to `before` (order kept). */
export function isAdditive(before, after) {
  const lines = after.split(/\r?\n/);
  let at = 0;
  for (const line of before.split(/\r?\n/)) {
    at = lines.indexOf(line, at);
    if (at === -1) return false;
    at += 1;
  }
  return true;
}

/**
 * @param {{ graph: import("./module-graph.mjs").ModuleGraph, changed: string[],
 *   before: (file: string) => string|null }} options
 * @returns {Set<string>} graph nodes
 */
export function seedNodes({ graph, changed, before }) {
  const seeds = new Set();
  const editedKeys = new Set();
  for (const file of changed) {
    if (!graph.files.has(file)) continue; // deleted: every importer had to change too
    const old = before(file);
    if (old !== null && isDictionary(file)) {
      const { keys, structural } = diffDictionary(old, graph.read(file));
      for (const key of keys) editedKeys.add(key);
      if (structural) seeds.add(file);
      continue;
    }
    if (graph.module(file).barrel) {
      if (old !== null && isAdditive(old, graph.read(file))) continue;
      seeds.add(`${file}#shell`);
    }
    seeds.add(file);
  }
  if (editedKeys.size > 0) {
    const quoted = [...editedKeys].map((key) => [`"${key}"`, `'${key}'`]).flat();
    for (const file of graph.files) {
      if (!/\.tsx?$/.test(file) || isDictionary(file)) continue;
      const source = graph.read(file);
      if (quoted.some((key) => source.includes(key))) seeds.add(file);
    }
  }
  return seeds;
}
