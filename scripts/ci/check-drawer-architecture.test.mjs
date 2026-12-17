import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { findDrawerViolations } from "../check-drawer-architecture.mjs";

/**
 * Builds a throwaway repo root. Every scan root must exist with at least one
 * source file, otherwise `assertScanDirs` is not involved here (it runs in the
 * CLI path only) but the walk would silently find nothing.
 */
function fixture(files) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "mms-drawer-"));
  const seeded = {
    "packages/fe-core/src/components/DetailDrawerShell.tsx":
      "export const DetailDrawerShell = 1;\n",
    ...files,
  };
  for (const [relative, source] of Object.entries(seeded)) {
    const target = path.join(root, relative);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, source);
  }
  return root;
}

function withFixture(files, run) {
  const root = fixture(files);
  try {
    return run(root);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
}

const MODULE = "packages/modules/example/src/frontend/tenant/components/Detail.tsx";

test("flags a module that imports raw sheet/drawer primitives from @mms/ui", () => {
  withFixture(
    { [MODULE]: 'import { SheetContent } from "@mms/ui";\nexport const x = SheetContent;\n' },
    (root) => {
      const violations = findDrawerViolations(root);
      const raw = violations.filter((v) => v.rule === "raw-drawer-primitive");
      assert.equal(raw.length, 1);
      assert.equal(raw[0].file, MODULE);
      assert.equal(raw[0].line, 1);
    },
  );
});

test("allows the shell and the ui primitives to use raw parts", () => {
  withFixture(
    {
      "packages/ui/src/drawer/Drawer.tsx":
        'import { Drawer } from "vaul";\nexport const x = Drawer;\n',
      "packages/fe-core/src/components/DetailDrawerShell.tsx":
        'import { SheetContent } from "@mms/ui";\nexport const x = SheetContent;\n',
    },
    (root) => {
      assert.deepEqual(findDrawerViolations(root), []);
    },
  );
});

test("does not flag unrelated @mms/ui imports", () => {
  withFixture(
    { [MODULE]: 'import { Button, Card } from "@mms/ui";\nexport const x = Button;\n' },
    (root) => {
      assert.deepEqual(findDrawerViolations(root), []);
    },
  );
});

test("flags a hand-rebuilt archive banner next to isArchived", () => {
  withFixture(
    {
      [MODULE]:
        "const isArchived = Boolean(record.deletedAt);\nconst n = <DetailDrawerArchivedBanner deletedAt={record.deletedAt} />;\nexport { n };\n",
    },
    (root) => {
      const violations = findDrawerViolations(root).filter(
        (v) => v.rule === "inline-archive-banner",
      );
      assert.equal(violations.length, 1);
      assert.equal(violations[0].file, MODULE);
    },
  );
});

test("does not flag a banner without an isArchived local", () => {
  withFixture(
    {
      [MODULE]:
        "const n = <DetailDrawerArchivedBanner deletedAt={record.deletedAt} />;\nexport { n };\n",
    },
    (root) => {
      assert.deepEqual(findDrawerViolations(root), []);
    },
  );
});

test("flags a bespoke restore/edit affordance", () => {
  withFixture(
    { [MODULE]: "const a = <DetailDrawerRestoreOrEditAction isArchived />;\nexport { a };\n" },
    (root) => {
      const violations = findDrawerViolations(root).filter(
        (v) => v.rule === "bespoke-restore-edit",
      );
      assert.equal(violations.length, 1);
      assert.equal(violations[0].file, MODULE);
    },
  );
});

test("flags an ad-hoc Suspense + drawer skeleton instead of DetailDrawerOverlay", () => {
  withFixture(
    {
      [MODULE]:
        "const n = <Suspense fallback={<ModuleDrawerLoadingSkeleton />}><X /></Suspense>;\nexport { n };\n",
    },
    (root) => {
      const violations = findDrawerViolations(root).filter(
        (v) => v.rule === "adhoc-drawer-suspense",
      );
      assert.equal(violations.length, 1);
      assert.equal(violations[0].file, MODULE);
    },
  );
});

test("allows the shared overlay boundary to own the one ad-hoc Suspense", () => {
  withFixture(
    {
      "packages/fe-core/src/components/DetailDrawerOverlay.tsx":
        "export const n = <Suspense fallback={<ModuleDrawerLoadingSkeleton />}><X /></Suspense>;\n",
    },
    (root) => {
      assert.deepEqual(findDrawerViolations(root), []);
    },
  );
});

test("ignores test files and generated output", () => {
  withFixture(
    {
      [MODULE.replace("Detail.tsx", "Detail.test.tsx")]:
        'import { SheetContent } from "@mms/ui";\nexport const x = SheetContent;\n',
      "packages/modules/example/dist/Detail.tsx":
        'import { SheetContent } from "@mms/ui";\nexport const x = SheetContent;\n',
    },
    (root) => {
      assert.deepEqual(findDrawerViolations(root), []);
    },
  );
});

test("reports every violation kind in one pass", () => {
  withFixture(
    {
      [MODULE]: [
        'import { SheetContent } from "@mms/ui";',
        "const isArchived = true;",
        "const a = <DetailDrawerArchivedBanner deletedAt={x} />;",
        "const b = <DetailDrawerRestoreOrEditAction isArchived={isArchived} />;",
        "const c = <Suspense fallback={<ModuleDrawerLoadingSkeleton />}><X /></Suspense>;",
        "export { a, b, c, SheetContent };",
        "",
      ].join("\n"),
    },
    (root) => {
      const rules = findDrawerViolations(root)
        .map((v) => v.rule)
        .sort();
      assert.deepEqual(rules, [
        "adhoc-drawer-suspense",
        "bespoke-restore-edit",
        "inline-archive-banner",
        "raw-drawer-primitive",
      ]);
    },
  );
});

test("flags module-local drawer resize logic", () => {
  withFixture(
    {
      [MODULE]:
        'const KEY = "mms.detailDrawer.width.md";\n<div role="separator" data-slot="drawer-resize-handle" />;\n',
    },
    (root) => {
      const violations = findDrawerViolations(root).filter((v) => v.rule === "module-local-resize");
      assert.equal(violations.length, 1);
      assert.equal(violations[0].file, MODULE);
    },
  );
});

test("allows resize logic only in the shared shell implementation", () => {
  withFixture(
    {
      "packages/fe-core/src/components/useDetailDrawerResize.ts":
        'export const key = "mms.detailDrawer.width.md";\n',
      "packages/fe-core/src/components/detailDrawerResize.ts":
        'export const key = "mms.detailDrawer.height.bottom";\n',
      "packages/fe-core/src/components/DetailDrawerShell.tsx":
        'import { useDetailDrawerResize } from "./useDetailDrawerResize";\n<div data-slot="drawer-resize-handle" />;\n',
    },
    (root) => {
      assert.deepEqual(findDrawerViolations(root), []);
    },
  );
});
