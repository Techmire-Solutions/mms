import { test } from "node:test";
import assert from "node:assert/strict";

import { staticClosure, summarizeClosure } from "../report-boot-closure.mjs";

/**
 * A tiny manifest shaped like Vite's: `imports` are static (downloaded before
 * the chunk runs), `dynamicImports` are separate routes fetched on demand.
 */
function manifest() {
  return {
    "index.html": { file: "assets/index.js", imports: ["_shared.js"] },
    "_shared.js": { file: "assets/shared.js", imports: [] },
    "src/Home.tsx": {
      file: "assets/Home.js",
      imports: ["_shared.js", "_page.js"],
      dynamicImports: ["src/Reports.tsx"],
    },
    "_page.js": { file: "assets/page.js", imports: ["_vendor.js"] },
    "_vendor.js": { file: "assets/vendor.js", imports: [] },
    "src/Reports.tsx": { file: "assets/Reports.js", imports: ["_grid.js"] },
    "_grid.js": { file: "assets/grid.js", imports: [] },
  };
}

test("static closure follows static imports transitively", () => {
  assert.deepEqual(
    [...staticClosure(manifest(), ["src/Home.tsx"])].sort(),
    ["_page.js", "_shared.js", "_vendor.js", "src/Home.tsx"].sort(),
  );
});

test("static closure never follows a lazy route's dynamic import", () => {
  const closure = staticClosure(manifest(), ["src/Home.tsx"]);

  // Reports is only fetched when the Reports route renders; counting its grid
  // against the Home boot would hide exactly the regression this measures.
  assert.equal(closure.has("src/Reports.tsx"), false);
  assert.equal(closure.has("_grid.js"), false);
});

test("static closure is deduplicated across shared imports", () => {
  const closure = staticClosure(manifest(), ["index.html", "src/Home.tsx"]);

  assert.equal(closure.has("_shared.js"), true);
  assert.deepEqual(
    [...closure].sort(),
    ["_page.js", "_shared.js", "_vendor.js", "index.html", "src/Home.tsx"].sort(),
  );
});

test("summarizeClosure counts each emitted file once and sums its bytes", () => {
  const sizes = {
    "assets/index.js": 100,
    "assets/shared.js": 200,
    "assets/Home.js": 300,
    "assets/page.js": 400,
    "assets/vendor.js": 500,
  };

  const summary = summarizeClosure(
    manifest(),
    ["index.html", "src/Home.tsx"],
    (file) => sizes[file],
  );

  assert.equal(summary.chunks, 5);
  assert.equal(summary.bytes, 1500);
});

test("summarizeClosure ignores roots the build never emitted", () => {
  const summary = summarizeClosure(manifest(), ["src/NotBuilt.tsx"], () => 1);

  assert.deepEqual(summary, { chunks: 0, bytes: 0, files: [] });
});
