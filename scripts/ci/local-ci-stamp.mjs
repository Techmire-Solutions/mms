#!/usr/bin/env node
/**
 * Local CI tree-state stamp: avoids re-running `pnpm ci:local` in `.githooks/pre-push`
 * when the exact working tree (relative to merge-base) already passed local CI.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

/**
 * Compute a deterministic SHA-256 over the merge-base, CI scope/buckets, and
 * every changed/untracked file's path and current on-disk bytes.
 * Because the same diff relative to `base` hashes identically before and after
 * `git commit`, a pass right before committing satisfies `pre-push` automatically.
 *
 * @param {{
 *   root: string,
 *   base: string,
 *   files: string[],
 *   scope: string,
 *   buckets: string,
 * }} input
 * @returns {string}
 */
export function computeTreeStamp({ root, base, files, scope, buckets }) {
  const hash = crypto.createHash("sha256");
  hash.update(`base=${base}\nscope=${scope}\nbuckets=${buckets}\n`);

  const sorted = [...new Set(files.map((f) => f.trim()).filter(Boolean))].sort();
  for (const rel of sorted) {
    hash.update(`path=${rel}\0`);
    const abs = path.resolve(root, rel);
    try {
      const stat = fs.lstatSync(abs);
      if (stat.isSymbolicLink()) {
        hash.update(`SYMLINK:${fs.readlinkSync(abs)}\0`);
      } else if (stat.isDirectory()) {
        hash.update("DIR\0");
      } else {
        hash.update(`FILE:${stat.size}:`);
        hash.update(fs.readFileSync(abs));
        hash.update("\0");
      }
    } catch {
      hash.update("MISSING\0");
    }
  }
  return hash.digest("hex");
}

/**
 * Determine whether an existing stamp satisfies the requested local CI run.
 * @param {Record<string, unknown> | null} stamp
 * @param {{
 *   treeKey: string,
 *   parity: boolean,
 *   withDb: boolean,
 *   withE2e: boolean,
 *   withLh: boolean,
 *   needAudit: boolean,
 * }} required
 */
export function isStampSatisfied(stamp, required) {
  if (!stamp || stamp.treeKey !== required.treeKey) return false;
  if (required.parity && !stamp.parity) return false;
  if (required.withDb && !stamp.withDb) return false;
  if (required.withE2e && !stamp.withE2e) return false;
  if (required.withLh && !stamp.withLh) return false;
  if (required.needAudit && !stamp.audited) return false;
  return true;
}

function parseArgs(argv) {
  const action = argv[0];
  const opts = {
    action,
    stamp: "",
    root: process.cwd(),
    base: "",
    scope: "",
    buckets: "",
    parity: false,
    withDb: false,
    withE2e: false,
    withLh: false,
    needAudit: false,
    audited: false,
  };
  for (let i = 1; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--stamp") opts.stamp = argv[++i] ?? "";
    else if (arg === "--root") opts.root = argv[++i] ?? opts.root;
    else if (arg === "--base") opts.base = argv[++i] ?? "";
    else if (arg === "--scope") opts.scope = argv[++i] ?? "";
    else if (arg === "--buckets") opts.buckets = argv[++i] ?? "";
    else if (arg === "--parity") opts.parity = argv[++i] === "1";
    else if (arg === "--with-db") opts.withDb = argv[++i] === "1";
    else if (arg === "--with-e2e") opts.withE2e = argv[++i] === "1";
    else if (arg === "--with-lh") opts.withLh = argv[++i] === "1";
    else if (arg === "--need-audit") opts.needAudit = argv[++i] === "1";
    else if (arg === "--audited") opts.audited = argv[++i] === "1";
    else throw new Error(`Unknown flag: ${arg}`);
  }
  return opts;
}

function readStampFile(stampPath) {
  try {
    return JSON.parse(fs.readFileSync(stampPath, "utf8"));
  } catch {
    return null;
  }
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  const files = fs.readFileSync(0, "utf8").split(/\r?\n/);
  const treeKey = computeTreeStamp({
    root: opts.root,
    base: opts.base,
    files,
    scope: opts.scope,
    buckets: opts.buckets,
  });

  if (opts.action === "check") {
    const existing = readStampFile(opts.stamp);
    process.exitCode = isStampSatisfied(existing, {
      treeKey,
      parity: opts.parity,
      withDb: opts.withDb,
      withE2e: opts.withE2e,
      withLh: opts.withLh,
      needAudit: opts.needAudit,
    })
      ? 0
      : 1;
    return;
  }

  if (opts.action === "write") {
    fs.mkdirSync(path.dirname(opts.stamp), { recursive: true });
    fs.writeFileSync(
      opts.stamp,
      `${JSON.stringify(
        {
          treeKey,
          parity: opts.parity,
          withDb: opts.withDb,
          withE2e: opts.withE2e,
          withLh: opts.withLh,
          audited: opts.audited,
          writtenAt: new Date().toISOString(),
        },
        null,
        2,
      )}\n`,
    );
    return;
  }

  throw new Error(`Unknown action: ${opts.action}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}
