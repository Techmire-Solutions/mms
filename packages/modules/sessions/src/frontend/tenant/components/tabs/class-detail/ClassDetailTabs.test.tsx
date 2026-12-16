import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ClassDetailBasicsTab } from "./ClassDetailBasicsTab";
import { ClassDetailFeesTab } from "./ClassDetailFeesTab";
import { ClassDetailScheduleTab } from "./ClassDetailScheduleTab";
import { ClassDetailBudgetTab } from "./ClassDetailBudgetTab";
import { ClassDetailScholarshipTab } from "./ClassDetailScholarshipTab";
import { EMPTY_CLASS } from "./useClassDetailDraft";

vi.mock("../../../host/useAcademicCatalog", () => ({
  useAcademicCatalogItems: () => ({ data: [] }),
  useExaminationSubjects: () => ({ data: [] }),
  useAcademicCatalogActions: () => ({
    save: vi.fn(),
    remove: vi.fn(),
    restore: vi.fn(),
    isPending: false,
  }),
}));

vi.mock("../../../host/usePermissions", () => ({
  useModulePermissions: () => ({
    canRead: true,
    canWrite: true,
    canDelete: false,
    canEditSetup: false,
  }),
}));

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean | undefined;
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

vi.mock("@mms/fe-core/i18n", () => {
  const labels: Record<string, string> = {
    "sessions.classes.detail.fees.add": "Fee Item",
    "sessions.discounts.add": "Discount",
    "sessions.classes.detail.schedule.add": "Schedule Block",
    "sessions.classes.detail.timetable.add": "Period",
    "sessions.classes.detail.budget.add": "Budget Item",
    "sessions.classes.detail.refreshments.add": "Refreshment",
  };
  return {
    useTranslation: () => ({
      t: (key: string) => labels[key] ?? key,
    }),
  };
});

describe("ClassDetail Sub-Tabs & Helpers", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    vi.clearAllMocks();
  });

  afterEach(async () => {
    await act(async () => {
      root.unmount();
    });
    container.remove();
  });

  describe("ClassDetailBasicsTab", () => {
    it("renders basics inputs, blank zero limits, sections total hint, and calls updateDraft", async () => {
      const updateDraft = vi.fn();
      await act(async () => {
        root.render(
          <ClassDetailBasicsTab
            classDraft={{
              ...EMPTY_CLASS,
              sections: [
                { id: "s1", classId: "c1", name: "A", capacity: 30, room: "", status: "active" },
              ],
            }}
            admissionOpen
            updateDraft={updateDraft}
            errors={{}}
          />,
        );
      });

      const nameInput = container.querySelector("#class-name") as HTMLInputElement;
      expect(nameInput).not.toBeNull();
      expect(nameInput.value).toBe("");
      expect((container.querySelector("#class-min-age") as HTMLInputElement).value).toBe("");
      expect((container.querySelector("#class-capacity") as HTMLInputElement).value).toBe("");
      expect(container.textContent).toContain("sessions.classes.form.sectionsTotalHint");

      await act(async () => {
        const nativeSetter = Object.getOwnPropertyDescriptor(
          window.HTMLInputElement.prototype,
          "value",
        )?.set;
        nativeSetter?.call(nameInput, "Tajweed Class");
        nameInput.dispatchEvent(new Event("input", { bubbles: true }));
      });
      expect(updateDraft).toHaveBeenCalledWith("name", "Tajweed Class");
    });
  });

  describe("ClassDetailFeesTab", () => {
    it("triggers onAddFee and onAddDiscount callbacks", async () => {
      const onAddFee = vi.fn();
      const onAddDiscount = vi.fn();
      await act(async () => {
        root.render(
          <ClassDetailFeesTab
            fees={[]}
            discounts={[]}
            currencySymbol="$"
            onAddFee={onAddFee}
            onRemoveFee={vi.fn()}
            onUpdateFee={vi.fn()}
            onAddDiscount={onAddDiscount}
            onRemoveDiscount={vi.fn()}
            onUpdateDiscount={vi.fn()}
          />,
        );
      });

      const buttons = container.querySelectorAll("button");
      for (const btn of buttons) {
        if (btn.textContent?.includes("Fee Item")) {
          await act(async () => {
            btn.click();
          });
        }
        if (btn.textContent?.includes("Discount")) {
          await act(async () => {
            btn.click();
          });
        }
      }
      expect(onAddFee).toHaveBeenCalledTimes(1);
      expect(onAddDiscount).toHaveBeenCalledTimes(1);
    });
  });

  describe("ClassDetailScheduleTab", () => {
    it("triggers onAddSchedule and onAddPeriod callbacks", async () => {
      const onAddSchedule = vi.fn();
      const onAddPeriod = vi.fn();
      await act(async () => {
        root.render(
          <ClassDetailScheduleTab
            schedules={[]}
            periods={[]}
            allFaculty={[]}
            onAddSchedule={onAddSchedule}
            onRemoveSchedule={vi.fn()}
            onUpdateSchedule={vi.fn()}
            onAddPeriod={onAddPeriod}
            onRemovePeriod={vi.fn()}
            onUpdatePeriod={vi.fn()}
          />,
        );
      });

      const buttons = container.querySelectorAll("button");
      for (const btn of buttons) {
        if (btn.textContent?.includes("Schedule Block")) {
          await act(async () => {
            btn.click();
          });
        }
        if (btn.textContent?.includes("Period")) {
          await act(async () => {
            btn.click();
          });
        }
      }
      expect(onAddSchedule).toHaveBeenCalledTimes(1);
      expect(onAddPeriod).toHaveBeenCalledTimes(1);
    });
  });

  describe("ClassDetailBudgetTab", () => {
    it("triggers onAddBudget and onAddRefreshment callbacks", async () => {
      const onAddBudget = vi.fn();
      const onAddRefreshment = vi.fn();
      await act(async () => {
        root.render(
          <ClassDetailBudgetTab
            budgets={[]}
            refreshments={[]}
            currencySymbol="$"
            onAddBudget={onAddBudget}
            onRemoveBudget={vi.fn()}
            onUpdateBudget={vi.fn()}
            onAddRefreshment={onAddRefreshment}
            onRemoveRefreshment={vi.fn()}
            onUpdateRefreshment={vi.fn()}
          />,
        );
      });

      const buttons = container.querySelectorAll("button");
      for (const btn of buttons) {
        if (btn.textContent?.includes("Budget Item")) {
          await act(async () => {
            btn.click();
          });
        }
        if (btn.textContent?.includes("Refreshment")) {
          await act(async () => {
            btn.click();
          });
        }
      }
      expect(onAddBudget).toHaveBeenCalledTimes(1);
      expect(onAddRefreshment).toHaveBeenCalledTimes(1);
    });
  });

  describe("ClassDetailScholarshipTab", () => {
    it("triggers onUpdateScholarship and onUpdateEligibility on changes", async () => {
      const onUpdateScholarship = vi.fn();
      const onUpdateEligibility = vi.fn();
      await act(async () => {
        root.render(
          <ClassDetailScholarshipTab
            scholarship={{
              id: "s1",
              classId: "c1",
              percentage: 50,
              expiryDate: "2026-12-31",
              eligibility: {
                id: "e1",
                orphan: false,
                job: false,
                business: false,
                property: false,
                familyMembers: 5,
                onJobMembers: 1,
                schoolGoingSiblings: 2,
                residence: "rental",
              },
            }}
            onUpdateScholarship={onUpdateScholarship}
            onUpdateEligibility={onUpdateEligibility}
          />,
        );
      });

      const pctInput = container.querySelector("#sch-pct") as HTMLInputElement;
      expect(pctInput).not.toBeNull();
      expect(pctInput.value).toBe("50");

      const orphanCheckbox = (container.querySelector('button[role="checkbox"]') ||
        container.querySelector('input[type="checkbox"]')) as HTMLElement;
      expect(orphanCheckbox).not.toBeNull();
      await act(async () => {
        orphanCheckbox.click();
      });
      expect(onUpdateEligibility).toHaveBeenCalledWith({ orphan: true });
    });

    it("renders inline validation error for scholarshipPercentage", async () => {
      await act(async () => {
        root.render(
          <ClassDetailScholarshipTab
            scholarship={{ id: "s1", classId: "c1", percentage: 150, expiryDate: "" }}
            errors={{ scholarshipPercentage: "Scholarship percentage must be between 0 and 100" }}
            onUpdateScholarship={vi.fn()}
            onUpdateEligibility={vi.fn()}
          />,
        );
      });
      expect(container.textContent).toContain("Scholarship percentage must be between 0 and 100");
    });
  });

  describe("Inline errors and ID-based faculty on Fees, Budget, Schedule", () => {
    it("renders inline fee and discount errors on ClassDetailFeesTab", async () => {
      await act(async () => {
        root.render(
          <ClassDetailFeesTab
            fees={[{ id: "f1", classId: "c1", feeType: "Tuition", amount: 0 }]}
            discounts={[
              {
                id: "d1",
                classId: "c1",
                discountType: "Sibling",
                percentage: 120,
                status: "active",
                startDate: "",
                endDate: "",
                eligibilityCriteria: {},
              },
            ]}
            errors={{
              "fee.f1.amount": "Fee amount must be greater than 0",
              "discount.d1.percentage": "Discount percentage must be between 0 and 100",
            }}
            currencySymbol="$"
            onAddFee={vi.fn()}
            onRemoveFee={vi.fn()}
            onUpdateFee={vi.fn()}
            onAddDiscount={vi.fn()}
            onRemoveDiscount={vi.fn()}
            onUpdateDiscount={vi.fn()}
          />,
        );
      });
      expect(container.textContent).toContain("Fee amount must be greater than 0");
      expect(container.textContent).toContain("Discount percentage must be between 0 and 100");
    });

    it("renders inline budget and refreshment errors on ClassDetailBudgetTab", async () => {
      await act(async () => {
        root.render(
          <ClassDetailBudgetTab
            budgets={[
              { id: "b1", classId: "c1", budgetType: "expense", detail: "Books", amount: 0 },
            ]}
            refreshments={[
              {
                id: "r1",
                classId: "c1",
                date: "2026-01-01",
                item: "Tea",
                quantity: -1,
                pricePerUnit: 10,
                paidAmount: 0,
              },
            ]}
            errors={{
              "budget.b1.amount": "Budget amount must be greater than 0",
              "refreshment.r1.amount": "Quantity and unit price must be 0 or more",
            }}
            currencySymbol="$"
            onAddBudget={vi.fn()}
            onRemoveBudget={vi.fn()}
            onUpdateBudget={vi.fn()}
            onAddRefreshment={vi.fn()}
            onRemoveRefreshment={vi.fn()}
            onUpdateRefreshment={vi.fn()}
          />,
        );
      });
      expect(container.textContent).toContain("Budget amount must be greater than 0");
      expect(container.textContent).toContain("Quantity and unit price must be 0 or more");
    });

    it("renders schedule/period errors and selects timetable faculty by ID even with duplicate names", async () => {
      const onUpdatePeriod = vi.fn();
      await act(async () => {
        root.render(
          <ClassDetailScheduleTab
            schedules={[
              {
                id: "s1",
                classId: "c1",
                scheduleType: "daily",
                startDate: "2026-05-01",
                endDate: "2026-04-01",
              },
            ]}
            periods={[
              {
                id: "p1",
                timetableId: "tt1",
                startTime: "10:00",
                endTime: "09:00",
                subject: "Fiqh",
                facultyId: "f2",
                facultyName: "Ustadh Ali",
              },
            ]}
            allFaculty={[
              { id: "f1", contactId: "c1", name: "Ustadh Ali", status: "active" },
              { id: "f2", contactId: "c2", name: "Ustadh Ali", status: "active" },
            ]}
            errors={{
              "schedule.s1.endDate": "End date must be on or after start date",
              "period.p1.time": "Enter a subject and ensure end time is after start time",
            }}
            onAddSchedule={vi.fn()}
            onRemoveSchedule={vi.fn()}
            onUpdateSchedule={vi.fn()}
            onAddPeriod={vi.fn()}
            onRemovePeriod={vi.fn()}
            onUpdatePeriod={onUpdatePeriod}
          />,
        );
      });
      expect(container.textContent).toContain("End date must be on or after start date");
      expect(container.textContent).toContain(
        "Enter a subject and ensure end time is after start time",
      );
      expect(container.querySelector("#schedule-end-s1")).not.toBeNull();

      const select = container.querySelector<HTMLSelectElement>("#period-faculty-p1");
      expect(select).not.toBeNull();
      expect(select?.value).toBe("f2");
      await act(async () => {
        if (select) {
          select.value = "f1";
          select.dispatchEvent(new Event("change", { bubbles: true }));
        }
      });
      expect(onUpdatePeriod).toHaveBeenCalledWith("p1", {
        facultyId: "f1",
        facultyName: "Ustadh Ali",
      });
    });

    it("preserves trailing decimal point when typing decimal amounts on Fees", async () => {
      const onUpdateFee = vi.fn();
      function FeeHarness() {
        const [amount, setAmount] = React.useState(0);
        return (
          <ClassDetailFeesTab
            fees={[{ id: "f1", classId: "c1", feeType: "", amount }]}
            discounts={[]}
            currencySymbol="$"
            onAddFee={vi.fn()}
            onRemoveFee={vi.fn()}
            onUpdateFee={(id, patch) => {
              onUpdateFee(id, patch);
              if (patch.amount !== undefined) setAmount(patch.amount);
            }}
            onAddDiscount={vi.fn()}
            onRemoveDiscount={vi.fn()}
            onUpdateDiscount={vi.fn()}
          />
        );
      }
      await act(async () => {
        root.render(<FeeHarness />);
      });
      const input = container.querySelector<HTMLInputElement>("#fee-amount-f1");
      expect(input).not.toBeNull();
      await act(async () => {
        if (input) {
          const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
          setter?.call(input, "10.");
          input.dispatchEvent(new Event("input", { bubbles: true }));
        }
      });
      expect(input?.value).toBe("10.");
      await act(async () => {
        if (input) {
          const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
          setter?.call(input, "10.50");
          input.dispatchEvent(new Event("input", { bubbles: true }));
        }
      });
      expect(input?.value).toBe("10.50");
      expect(onUpdateFee).toHaveBeenLastCalledWith("f1", { amount: 10.5 });
    });

    it("disambiguates duplicate faculty names in timetable assistants so only the chosen ID is saved", async () => {
      const onUpdatePeriod = vi.fn();
      await act(async () => {
        root.render(
          <ClassDetailScheduleTab
            schedules={[]}
            periods={[
              {
                id: "p1",
                timetableId: "tt1",
                startTime: "08:00",
                endTime: "09:00",
                subject: "Fiqh",
                facultyId: "f0",
                facultyName: "Ustadh Omar",
                assistantFacultyIds: [],
              },
            ]}
            allFaculty={[
              { id: "f0", contactId: "c0", name: "Ustadh Omar", status: "active" },
              { id: "f1", contactId: "c1", name: "Ustadh Ali", status: "active" },
              { id: "f2", contactId: "c2", name: "Ustadh Ali", status: "active" },
            ]}
            onAddSchedule={vi.fn()}
            onRemoveSchedule={vi.fn()}
            onUpdateSchedule={vi.fn()}
            onAddPeriod={vi.fn()}
            onRemovePeriod={vi.fn()}
            onUpdatePeriod={onUpdatePeriod}
          />,
        );
      });
      const trigger = container.querySelector<HTMLButtonElement>("#period-assistants-p1");
      expect(trigger).not.toBeNull();
      await act(async () => trigger?.click());
      const secondAli = Array.from(document.querySelectorAll<HTMLElement>("[role='option']")).find(
        (el) => el.textContent?.includes("Ustadh Ali (#2)"),
      );
      expect(secondAli).toBeDefined();
      await act(async () => secondAli?.click());
      expect(onUpdatePeriod).toHaveBeenCalledWith("p1", { assistantFacultyIds: ["f2"] });
    });
  });
});
