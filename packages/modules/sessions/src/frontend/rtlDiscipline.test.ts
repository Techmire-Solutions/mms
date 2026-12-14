import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Static RTL guard for the sessions frontend: layout must use logical direction
 * utilities (ms/me/ps/pe/start/end) rather than physical left/right classes.
 */
const PHYSICAL_DIRECTION =
  /\b(?:ml|mr|pl|pr|left|right|rounded-l|rounded-r|border-l|border-r|text-left|text-right)-/;
const INLINE_SIDE_STYLE = /\b(?:marginLeft|marginRight|paddingLeft|paddingRight)\b/;

function walk(dir: string, files: string[] = []): string[] {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) walk(full, files);
    else if (/\.(?:tsx?|jsx?)$/.test(entry.name) && !/\.test\./.test(entry.name)) files.push(full);
  }
  return files;
}

describe("sessions frontend RTL discipline", () => {
  it("does not use physical direction utilities or inline side margins", () => {
    const root = join(process.cwd(), "src/frontend");
    const offenders: string[] = [];

    for (const file of walk(root)) {
      const source = readFileSync(file, "utf8");
      source.split("\n").forEach((line, index) => {
        if (PHYSICAL_DIRECTION.test(line) || INLINE_SIDE_STYLE.test(line)) {
          offenders.push(`${relative(root, file)}:${index + 1}: ${line.trim()}`);
        }
      });
    }

    expect(offenders).toEqual([]);
  });
});
