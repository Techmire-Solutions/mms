import { describe, expect, it } from "vitest";
import { getUsersSubTabs } from "./usersPageTabConfig";

const t = (key: string): string => key;

describe("getUsersSubTabs", () => {
  it("hides the activity feed without audit.view", () => {
    const tabs = getUsersSubTabs(t, { canViewAudit: false });
    expect(tabs.map((tab) => tab.id)).toEqual(["users"]);
  });

  it("shows the activity feed with audit.view", () => {
    const tabs = getUsersSubTabs(t, { canViewAudit: true });
    expect(tabs.map((tab) => tab.id)).toEqual(["users", "activity"]);
    expect(tabs[1]?.label).toBe("users.activity");
  });
});
