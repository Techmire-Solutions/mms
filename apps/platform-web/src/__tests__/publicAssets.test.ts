import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";

/**
 * The platform shell hard-links its PWA/root assets from `index.html`. A file
 * that is missing from `public/` is not a build error — it becomes a 404 on
 * every console page load (`/site.webmanifest` was exactly that). This guard
 * keeps the links and the shipped files in sync.
 */
const appRoot = path.resolve(__dirname, "../..");
const publicDir = path.join(appRoot, "public");

/** Root-relative URLs from the shell, minus Vite's generated output. */
function shellAssetRefs(html: string): string[] {
  const refs = [...html.matchAll(/(?:href|src)\s*=\s*["'](\/[^"'?#]+)/gi)]
    .map((match) => match[1])
    .filter((ref) => !ref.startsWith("/src/") && !ref.startsWith("/assets/"));
  return [...new Set(refs)];
}

function publicFileExists(ref: string): boolean {
  return fs.existsSync(path.join(publicDir, ref));
}

describe("platform shell root assets", () => {
  it("every asset referenced by index.html exists in public/", () => {
    const html = fs.readFileSync(path.join(appRoot, "index.html"), "utf-8");
    expect(shellAssetRefs(html).filter((ref) => !publicFileExists(ref))).toEqual([]);
  });

  it("site.webmanifest is valid JSON and its icons ship with the build", () => {
    const manifestPath = path.join(publicDir, "site.webmanifest");
    const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf-8")) as {
      name?: string;
      icons?: Array<{ src?: string }>;
    };

    expect(typeof manifest.name).toBe("string");
    const icons = (manifest.icons ?? []).map((icon) => icon.src ?? "");
    expect(icons.length).toBeGreaterThan(0);
    expect(icons.filter((src) => !src || !publicFileExists(src))).toEqual([]);
  });
});
