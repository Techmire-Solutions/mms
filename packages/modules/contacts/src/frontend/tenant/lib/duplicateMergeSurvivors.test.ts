import { describe, expect, it } from "vitest";
import { recordDuplicateMergeSurvivor } from "./duplicateMergeSurvivors";

describe("recordDuplicateMergeSurvivor", () => {
  it("counts one survivor for a person listed three times", () => {
    let survivors: ReadonlySet<string> = new Set();
    survivors = recordDuplicateMergeSurvivor(survivors, "a", "b");
    survivors = recordDuplicateMergeSurvivor(survivors, "a", 3);
    expect([...survivors]).toEqual(["a"]);
  });

  it("drops a former survivor that is merged into another contact", () => {
    let survivors: ReadonlySet<string> = new Set();
    survivors = recordDuplicateMergeSurvivor(survivors, "a", "b");
    survivors = recordDuplicateMergeSurvivor(survivors, "c", "a");
    survivors = recordDuplicateMergeSurvivor(survivors, "x", "y");
    expect([...survivors].toSorted()).toEqual(["c", "x"]);
  });
});
