/**
 * Source-level import graph of the workspace, used to answer "which tests can this
 * change reach?" without installing dependencies (the CI `changes` job has none).
 *
 * `vitest --changed` cannot answer it: tests load `@mms/contracts`, `@mms/db`,
 * `@mms/be-core` and module backends through built `dist/`, so an edit under `src/`
 * matches nothing. Here a package export is mapped back to its `src/` file, and a
 * named import through a pure re-export barrel is followed to the file that defines
 * the name. Without that step one edit in `@mms/contracts` would reach every test.
 */
import fs from "node:fs";
import path from "node:path";

const CODE = /\.(ts|tsx|js|jsx|mjs|cjs)$/;
const EXTENSIONS = [".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs"];
const STATIC_IMPORT = /^(import|export)\s+([^;"'`]*?)\s+from\s+["']([^"']+)["'];?/gm;
const SIDE_EFFECT_IMPORT = /^import\s+["']([^"']+)["'];?/gm;
/** `const { a } = await import("x")` names what it needs, exactly like a static import. */
const AWAITED_IMPORT =
  /\{([^{}]*)\}\s*=\s*await\s+import\(\s*(?:\/\*[^*]*\*\/\s*)?["']([^"']+)["']\s*\)/g;
/** Skips `typeof import("x")` and the type-only form `import("x").SomeType`. */
const DYNAMIC_IMPORT =
  /(?<!typeof\s)\bimport\(\s*(?:\/\*[^*]*\*\/\s*)?["']([^"']+)["']\s*,?\s*\)(?!\s*\.(?!then\b|catch\b|finally\b))/g;
const MOCKED_MODULE =
  /\b(?:mock|doMock|unmock|doUnmock|importActual|importMock|require|requireActual)(?:<[^;]*?>)?\(\s*["']([^"']+)["']/g;

/** `{ a, type B, c as d }` → runtime bindings only. */
function parseNames(block) {
  return block
    .split(",")
    .map((part) => part.trim())
    .filter((part) => part && !part.startsWith("type "))
    .map((part) => {
      const [name, alias] = part.split(/\s+as\s+/);
      return { name, alias: alias ?? name };
    });
}

function parseClause(clause) {
  if (clause.startsWith("type ") || clause.startsWith("type{")) return null;
  const braces = clause.match(/\{([\s\S]*)\}/);
  const names = braces ? parseNames(braces[1]) : [];
  const head = clause.replace(/\{[\s\S]*\}/, "").trim();
  const star = head.includes("*");
  const starAlias = head.match(/\*\s+as\s+(\w+)/)?.[1];
  const defaultName = star ? "" : head.replace(/,/g, "").trim();
  if (defaultName) names.push({ name: "default", alias: defaultName });
  return { names, star, starAlias };
}

/** @returns {{ statics: object[], full: string[], mocked: string[], barrel: boolean }} */
export function parseModule(source) {
  const statics = [];
  for (const [, kind, clause, spec] of source.matchAll(STATIC_IMPORT)) {
    const parsed = parseClause(clause);
    if (parsed) statics.push({ kind, spec, ...parsed });
  }
  for (const [, names, spec] of source.matchAll(AWAITED_IMPORT)) {
    const list = names.replace(/:/g, " as ").replace(/\s+/g, " ");
    statics.push({ kind: "import", spec, names: parseNames(list), star: false });
  }
  const dynamic = source.replace(AWAITED_IMPORT, "");
  const rest = source
    .replace(STATIC_IMPORT, (match, kind) => (kind === "export" ? "" : match))
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/^\s*\/\/.*$/gm, "")
    .trim();
  return {
    statics,
    full: [...source.matchAll(SIDE_EFFECT_IMPORT), ...dynamic.matchAll(DYNAMIC_IMPORT)].map(
      (m) => m[1],
    ),
    mocked: [...source.matchAll(MOCKED_MODULE)].map((m) => m[1]),
    barrel: rest === "" && statics.length > 0,
  };
}

/** Names a file defines itself (types included: an extra edge is harmless, a missing one is not). */
function localExports(source) {
  const own = source.replace(STATIC_IMPORT, "");
  const names = [
    ...own.matchAll(
      /\bexport\s+(?:declare\s+|async\s+|abstract\s+)*(?:const|let|var|function\*?|class|enum|type|interface)\s+([\w$]+)/g,
    ),
  ].map((match) => match[1]);
  for (const [, block] of own.matchAll(/\bexport\s+(?:type\s*|const\s*)?[{[]([^}\]]*)[}\]]/g)) {
    for (const part of block.split(","))
      names.push(
        part
          .trim()
          .split(/\s+as\s+|\s*:\s*/)
          .at(-1),
      );
  }
  if (/\bexport\s+default\b/.test(own)) names.push("default");
  return names.filter(Boolean);
}

/** Every file an `exports` value can point at (string, condition object or fallback array). */
function exportTargets(value) {
  if (typeof value === "string") return [value];
  if (Array.isArray(value)) return value.flatMap(exportTargets);
  if (!value || typeof value !== "object") return [];
  return exportTargets(value.import ?? value.default ?? null);
}

/** `dist/x.js` is compiled from `src/x.ts(x)`. */
const toSource = (target) => target.replace(/^\.\/dist\//, "./src/");

export class ModuleGraph {
  /** @param {{ root: string, files: string[] }} options repo-relative tracked files */
  constructor({ root, files }) {
    this.root = root;
    this.files = new Set(files);
    this.modules = new Map();
    this.edges = new Map();
    this.exported = new Map();
    this.unresolved = new Map();
    this.packages = files
      .filter((file) => /^(apps|packages)\/.*package\.json$/.test(file))
      .map((file) => {
        const manifest = JSON.parse(this.read(file));
        return { dir: path.posix.dirname(file), name: manifest.name, exports: manifest.exports };
      });
  }

  read(file) {
    return fs.readFileSync(path.join(this.root, file), "utf8");
  }

  module(file) {
    if (!this.modules.has(file)) {
      this.modules.set(
        file,
        CODE.test(file)
          ? parseModule(this.read(file))
          : { statics: [], full: [], mocked: [], barrel: false },
      );
    }
    return this.modules.get(file);
  }

  /** Nearest workspace package directory that owns `file`. */
  owner(file) {
    return this.packages
      .filter((pkg) => file.startsWith(`${pkg.dir}/`))
      .toSorted((a, b) => b.dir.length - a.dir.length)[0];
  }

  locate(base) {
    const clean = path.posix.normalize(base);
    const stem = clean.replace(/\.(js|jsx|mjs|cjs)$/, "");
    const candidates = [
      clean,
      ...EXTENSIONS.flatMap((ext) => [`${stem}${ext}`, `${clean}${ext}`, `${clean}/index${ext}`]),
    ];
    return candidates.find((candidate) => this.files.has(candidate)) ?? null;
  }

  /** @returns {string|null|undefined} file, null for third-party, undefined when unresolvable */
  resolve(from, rawSpec) {
    const spec = rawSpec.replace(/\?.*$/, "");
    if (spec.startsWith(".")) {
      return this.locate(path.posix.join(path.posix.dirname(from), spec)) ?? undefined;
    }
    if (spec.startsWith("@/")) {
      const own = this.owner(from);
      const base = own?.dir.startsWith("apps/") ? own.dir : "apps/api";
      return this.locate(`${base}/src/${spec.slice(2)}`) ?? undefined;
    }
    const pkg = this.packages.find(({ name }) => spec === name || spec.startsWith(`${name}/`));
    if (!pkg) return null;
    const subpath = `.${spec.slice(pkg.name.length)}`;
    const entries = Object.entries(pkg.exports ?? {});
    const exact = entries.find(([key]) => key === subpath);
    const candidates = exact ? exportTargets(exact[1]) : [];
    for (const [key, value] of exact ? [] : entries) {
      const [prefix, suffix] = key.split("*");
      if (suffix === undefined || !subpath.startsWith(prefix) || !subpath.endsWith(suffix))
        continue;
      const wild = subpath.slice(prefix.length, subpath.length - suffix.length);
      candidates.push(...exportTargets(value).map((target) => target.replace("*", wild)));
    }
    for (const candidate of candidates) {
      const found = this.locate(`${pkg.dir}/${toSource(candidate)}`);
      if (found) return found;
    }
    return undefined;
  }

  /**
   * Every name `file` exports → the files behind it: each re-exporting file crossed plus the
   * definer. A name missing from the map makes the importer depend on the whole file.
   * @returns {Map<string, string[]>}
   */
  exportsOf(file) {
    const known = this.exported.get(file);
    if (known) return known;
    const names = new Map();
    this.exported.set(file, names); // set first: a re-export cycle sees what is known so far
    const mod = this.module(file);
    const crossed = mod.barrel ? `${file}#shell` : file;
    const add = (name, files) => names.has(name) || names.set(name, files);
    for (const name of mod.barrel ? [] : localExports(this.read(file))) add(name, [file]);
    for (const entry of mod.statics) {
      const target = entry.kind === "export" ? this.resolve(file, entry.spec) : null;
      if (!target) continue;
      if (entry.starAlias) add(entry.starAlias, [crossed, target]);
      for (const { name, alias } of entry.names) {
        add(alias, [crossed, ...(this.exportsOf(target).get(name) ?? [target])]);
      }
      if (!entry.star || entry.starAlias) continue;
      for (const [name, files] of this.exportsOf(target)) {
        if (name !== "default") add(name, [crossed, ...files]);
      }
    }
    return names;
  }

  /** Outgoing edges. `<barrel>#shell` nodes stand for "crossed, but not fully loaded". */
  dependencies(node) {
    if (node.endsWith("#shell")) return [];
    if (this.edges.has(node)) return this.edges.get(node);
    const mod = this.module(node);
    const out = new Set();
    const target = (spec) => {
      const resolved = this.resolve(node, spec);
      if (resolved === undefined) {
        this.unresolved.set(node, [...(this.unresolved.get(node) ?? []), spec]);
      }
      return resolved;
    };
    for (const entry of mod.statics) {
      const file = target(entry.spec);
      if (!file) continue;
      if (entry.star || !this.module(file).barrel) {
        out.add(file);
        continue;
      }
      for (const { name } of entry.names) {
        for (const hop of this.exportsOf(file).get(name) ?? [file]) out.add(hop);
      }
    }
    for (const spec of mod.full) {
      const file = target(spec);
      if (file) out.add(file);
    }
    for (const spec of mod.mocked) {
      const file = target(spec);
      if (file) out.add(this.module(file).barrel ? `${file}#shell` : file);
    }
    const list = [...out];
    this.edges.set(node, list);
    return list;
  }

  /**
   * Every node that can reach one of `targets`, starting from `entries`.
   * @returns {Set<string>}
   */
  dependentsOf(targets, entries) {
    const reverse = new Map();
    const queue = [...entries];
    const visited = new Set(queue);
    while (queue.length > 0) {
      const node = queue.pop();
      for (const next of this.dependencies(node)) {
        if (!reverse.has(next)) reverse.set(next, []);
        reverse.get(next).push(node);
        if (!visited.has(next)) {
          visited.add(next);
          queue.push(next);
        }
      }
    }
    const reached = new Set(targets);
    const pending = [...targets];
    while (pending.length > 0) {
      for (const parent of reverse.get(pending.pop()) ?? []) {
        if (reached.has(parent)) continue;
        reached.add(parent);
        pending.push(parent);
      }
    }
    return reached;
  }
}
