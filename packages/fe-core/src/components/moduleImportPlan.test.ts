import { describe, expect, it } from "vitest";
import { translateAppParams, type ImportExistingMatch } from "@mms/contracts";
import type { TranslationFunction } from "../i18n/index.js";
import {
  describeModuleImportPlan,
  moduleImportPlanWrites,
  planModuleImport,
} from "./moduleImportPlan.js";

const t = ((
  key: Parameters<typeof translateAppParams>[0],
  ...args: [Record<string, string | number>?]
) => translateAppParams(key, "en", ...args)) as TranslationFunction;

const match = (row: number): ImportExistingMatch => ({
  row,
  existingId: `rec-${row}`,
  existingLabel: `Record ${row}`,
  matchedOn: "GR Number",
});

describe("planModuleImport", () => {
  it("writes nothing when the only row is a saved record that will be skipped", () => {
    const plan = planModuleImport({
      rowCount: 1,
      preflightErrors: [],
      existingMatches: [match(2)],
      existingPolicy: "skip",
    });
    expect(plan).toEqual({
      newCount: 0,
      existingCount: 1,
      errorCount: 0,
      updateCount: 0,
      skipCount: 1,
    });
    expect(moduleImportPlanWrites(plan)).toBe(false);
    expect(describeModuleImportPlan(plan, t)).toBe("Nothing new to import");
  });

  it("counts new rows and skipped matches", () => {
    const plan = planModuleImport({
      rowCount: 3,
      preflightErrors: [],
      existingMatches: [match(2)],
      existingPolicy: "skip",
    });
    expect(moduleImportPlanWrites(plan)).toBe(true);
    expect(describeModuleImportPlan(plan, t)).toBe("Import 2 new, skip 1 already saved");
  });

  it("describes updates with and without new rows", () => {
    const onlyUpdate = planModuleImport({
      rowCount: 1,
      preflightErrors: [],
      existingMatches: [match(2)],
      existingPolicy: "update",
    });
    expect(moduleImportPlanWrites(onlyUpdate)).toBe(true);
    expect(describeModuleImportPlan(onlyUpdate, t)).toBe("Update 1 saved record(s)");
    const mixed = planModuleImport({
      rowCount: 3,
      preflightErrors: [],
      existingMatches: [match(2)],
      existingPolicy: "update",
    });
    expect(describeModuleImportPlan(mixed, t)).toBe("Import 2 new, update 1 saved");
  });

  it("treats a missing policy as the route's legacy update", () => {
    const plan = planModuleImport({
      rowCount: 1,
      preflightErrors: [],
      existingMatches: [match(2)],
    });
    expect(plan.updateCount).toBe(1);
    expect(plan.skipCount).toBe(0);
  });

  it("leaves rejected rows out of the new and saved counts", () => {
    const plan = planModuleImport({
      rowCount: 3,
      preflightErrors: [{ row: 2 }, { row: 2 }, { row: 3 }],
      existingMatches: [match(3)],
      existingPolicy: "skip",
      fileRejectedCount: 1,
    });
    expect(plan).toEqual({
      newCount: 1,
      existingCount: 0,
      errorCount: 3,
      updateCount: 0,
      skipCount: 0,
    });
    expect(describeModuleImportPlan(plan, t)).toBe("Import 1 record(s)");
  });

  it("writes nothing when every row fails", () => {
    const plan = planModuleImport({
      rowCount: 2,
      preflightErrors: [{ row: 2 }, { row: 3 }],
      existingMatches: [],
    });
    expect(moduleImportPlanWrites(plan)).toBe(false);
  });
});
