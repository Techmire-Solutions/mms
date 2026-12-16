import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@mms/fe-core/api/errors";
import { SessionForm } from "./SessionForm";

const permissions = vi.hoisted(() => ({
  canRead: true,
  canWrite: true,
  canDelete: false,
  canEditSetup: false,
  canOverrideLock: false,
}));

const tMock = vi.hoisted(() => vi.fn((key: string) => key));
const termsMock = vi.hoisted(() => ({
  session: { singular: "Session", plural: "Sessions" },
}));

vi.mock("../host/useAcademicCatalog", () => ({
  useAcademicCatalogItems: () => ({ data: [] }),
  useExaminationSubjects: () => ({ data: [] }),
  useAcademicCatalogActions: () => ({
    save: vi.fn(),
    remove: vi.fn(),
    restore: vi.fn(),
    isPending: false,
  }),
}));

vi.mock("../host/usePermissions", () => ({
  useModulePermissions: () => permissions,
}));

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean | undefined;
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

vi.mock("@mms/fe-core/i18n", () => ({
  useTranslation: () => ({
    t: tMock,
    isRtl: false,
  }),
}));

vi.mock("../host/useAcademicTerms", () => ({
  useAcademicTerms: () => termsMock,
}));

vi.mock("../host/useSessionConfig", () => ({
  useSessionConfig: () => ({
    settings: { defaultSessionType: "Hifz", defaultDuration: "12" },
    types: ["Hifz", "Alimiyyah"],
    statuses: ["active", "archived", "completed"],
  }),
}));

vi.mock("../host/useWorkspaceToday", () => ({
  useWorkspaceToday: () => "2026-01-01",
}));

vi.mock("../host/useCurrency", () => ({
  useFinanceCurrency: () => ({
    activeCurrency: { code: "USD", symbol: "$" },
  }),
}));

vi.mock("@mms/fe-core/components/DatePicker", () => ({
  DatePicker: ({
    id,
    name,
    value,
    onChange,
    disabled,
  }: {
    id?: string;
    name?: string;
    value?: string;
    onChange: (value: string) => void;
    disabled?: boolean;
  }) => (
    <input
      id={id}
      name={name}
      data-testid="datepicker"
      value={value || ""}
      disabled={disabled}
      onChange={(event) => onChange(event.target.value)}
    />
  ),
}));

vi.mock("@mms/fe-core/components/FormModal", () => ({
  FormModal: ({
    title,
    error,
    onSave,
    tabs,
    activeTab: _activeTab,
    onTabChange,
    headerExtra,
    children,
  }: {
    title: React.ReactNode;
    error?: string | readonly (string | { message: string; onSelect?: () => void })[];
    onSave?: () => void;
    tabs?: readonly { key: string; label: string; badge?: number | string }[];
    activeTab?: string;
    onTabChange?: (key: string) => void;
    headerExtra?: React.ReactNode;
    children: React.ReactNode;
  }) => {
    const messages = error ? (Array.isArray(error) ? [...error] : [error]) : [];
    return (
      <div>
        <h2>{title}</h2>
        {headerExtra}
        {tabs?.map((tab) => (
          <button
            key={tab.key}
            type="button"
            data-testid={`session-tab-${tab.key}`}
            onClick={() => onTabChange?.(tab.key)}
          >
            {tab.label}
            {tab.badge ? (
              <span data-testid={`session-tab-${tab.key}-badge`}>{tab.badge}</span>
            ) : null}
          </button>
        ))}
        {messages.length > 0 ? (
          <div role="alert">
            {messages.map((message, index) => {
              const item = typeof message === "string" ? { message } : message;
              return item.onSelect ? (
                <button
                  key={`${item.message}-${index}`}
                  type="button"
                  data-testid={`session-error-${index}`}
                  onClick={item.onSelect}
                >
                  {item.message}
                </button>
              ) : (
                <p key={`${item.message}-${index}`} data-testid={`session-error-text-${index}`}>
                  {item.message}
                </p>
              );
            })}
          </div>
        ) : null}
        {children}
        <button data-testid="save-session-btn" type="button" onClick={onSave}>
          Save Session
        </button>
      </div>
    );
  },
}));

function setInputValue(input: HTMLInputElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
  setter?.call(input, value);
  input.dispatchEvent(new Event("input", { bubbles: true }));
}

describe("SessionForm Component", () => {
  let container: HTMLDivElement;
  let root: Root;

  const renderForm = async (
    props: Partial<React.ComponentProps<typeof SessionForm>> = {},
  ): Promise<void> => {
    await act(async () => {
      root.render(<SessionForm open={true} onClose={vi.fn()} onSave={vi.fn()} {...props} />);
    });
  };

  const openSection = async (id: "fee" | "days" | "completion" | "program"): Promise<void> => {
    const details = container.querySelector<HTMLDetailsElement>(`#session-section-${id}`);
    expect(details).not.toBeNull();
    if (details && !details.open) {
      await act(async () => {
        details.open = true;
        details.dispatchEvent(new Event("toggle"));
      });
    }
  };

  const feeInput = (): HTMLInputElement =>
    container.querySelector("input[placeholder='0.00']") as HTMLInputElement;
  const datePickers = (): NodeListOf<HTMLInputElement> =>
    container.querySelectorAll("[data-testid='datepicker']");
  const nameInput = (): HTMLInputElement =>
    container.querySelector("input[class*='ps-10']") as HTMLInputElement;

  beforeEach(() => {
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    vi.clearAllMocks();
    permissions.canOverrideLock = false;
    termsMock.session.singular = "Session";
  });

  afterEach(async () => {
    await act(async () => {
      root.unmount();
    });
    container.remove();
  });

  it("renders form inputs with inputMode=decimal on baseFee and live section summaries", async () => {
    await renderForm();
    expect(container.querySelector("#session-section-fee")?.textContent).toContain(
      "sessions.form.summaryNoFee",
    );
    await openSection("fee");

    const fee = feeInput();
    expect(fee).not.toBeNull();
    expect(fee.getAttribute("inputmode")).toBe("decimal");
    await act(async () => {
      setInputValue(fee, "250");
    });
    expect(container.querySelector("#session-section-fee")?.textContent).toContain(
      "sessions.form.perMonth",
    );
  });

  it("does not show the archived-status hint for a new draft form", async () => {
    await renderForm();

    expect(container.textContent).not.toContain("sessions.form.statusHint");
  });

  it("fails validation if required fields are missing", async () => {
    const onSave = vi.fn();
    await renderForm({ onSave });

    const saveBtn = container.querySelector(
      "[data-testid='save-session-btn']",
    ) as HTMLButtonElement;
    await act(async () => {
      saveBtn.click();
    });

    expect(onSave).not.toHaveBeenCalled();
    expect(container.textContent).toContain("sessions.form.nameRequired");
  });

  it("submits valid session payload to onSave", async () => {
    const onSave = vi.fn();
    await renderForm({ onSave });

    const dates = datePickers();
    await act(async () => {
      setInputValue(nameInput(), "Academic Year 2026");
      setInputValue(dates[0] as HTMLInputElement, "2026-09-01");
      setInputValue(dates[1] as HTMLInputElement, "2027-06-30");
    });
    await openSection("fee");
    await act(async () => {
      setInputValue(feeInput(), "350.50");
    });

    const saveBtn = container.querySelector(
      "[data-testid='save-session-btn']",
    ) as HTMLButtonElement;
    await act(async () => {
      saveBtn.click();
    });

    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({
        name: "Academic Year 2026",
        startDate: "2026-09-01",
        endDate: "2027-06-30",
        baseFee: 350.5,
        // Category/program are catalog ids; the server fills defaults and the `type` snapshot.
        categoryId: "",
        programId: "",
      }),
    );
  });

  it("shows the server's overlap conflict message instead of a generic invalid-value string", async () => {
    // Reproduces the production symptom: POST /api/sessions 409 (no-overlap guard) and
    // the form replaced the actionable server copy with "Enter a valid value", so the
    // user retried the same save.
    const overlapMessage =
      'This record overlaps "Hifz 2026" (2026-01-01 – 2026-06-30). Close or archive that record first, or enable the overlap setting in Setup → Preferences.';
    const onSave = vi.fn().mockRejectedValue(new ApiError(409, overlapMessage, "conflict"));
    await renderForm({ onSave });

    const dates = datePickers();
    await act(async () => {
      setInputValue(nameInput(), "Academic Year 2027");
      setInputValue(dates[0] as HTMLInputElement, "2027-09-01");
      setInputValue(dates[1] as HTMLInputElement, "2028-06-30");
    });

    const saveBtn = container.querySelector(
      "[data-testid='save-session-btn']",
    ) as HTMLButtonElement;
    await act(async () => {
      saveBtn.click();
    });

    expect(onSave).toHaveBeenCalled();
    const alert = container.querySelector("[role='alert']");
    expect(alert?.textContent ?? "").toContain("overlaps");
    expect(alert?.textContent ?? "").not.toBe("validation.invalid");
    expect(container.querySelector("[data-testid='session-error-0']")).toBeNull();
    expect(container.querySelector("[data-testid='session-error-text-0']")?.textContent).toContain(
      "overlaps",
    );
  });

  it("preserves updatedAt in the edit payload for optimistic concurrency", async () => {
    const onSave = vi.fn();
    const existing = {
      id: "sess-1",
      name: "Existing Session",
      type: "Hifz",
      status: "draft",
      startDate: "2026-01-01",
      endDate: "2026-06-30",
      baseFee: 100,
      currency: "USD",
      classes: [],
      faculty: [],
      updatedAt: "2026-01-01T00:00:00.000Z",
    };

    await renderForm({ session: existing as never, onSave });

    await act(async () => {
      setInputValue(nameInput(), "Renamed Session");
    });
    const saveBtn = container.querySelector(
      "[data-testid='save-session-btn']",
    ) as HTMLButtonElement;
    await act(async () => {
      saveBtn.click();
    });

    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({
        id: "sess-1",
        name: "Renamed Session",
        updatedAt: "2026-01-01T00:00:00.000Z",
      }),
    );
  });

  it("fails validation when endDate is before startDate", async () => {
    const onSave = vi.fn();
    await renderForm({ onSave });

    const dates = datePickers();
    await act(async () => {
      setInputValue(nameInput(), "Summer Session");
      setInputValue(dates[0] as HTMLInputElement, "2026-09-01");
      setInputValue(dates[1] as HTMLInputElement, "2026-06-01");
    });

    const saveBtn = container.querySelector(
      "[data-testid='save-session-btn']",
    ) as HTMLButtonElement;
    await act(async () => {
      saveBtn.click();
    });

    expect(onSave).not.toHaveBeenCalled();
    expect(container.textContent).toContain("sessions.form.endDateAfterStartDate");
  });

  it("preserves a dirty draft when the same session is refetched with a new object", async () => {
    const existing = {
      id: "sess-1",
      name: "Original Session",
      type: "Hifz",
      status: "draft",
      startDate: "2026-01-01",
      endDate: "2026-06-30",
      baseFee: 100,
      currency: "USD",
      classes: [],
      faculty: [],
      updatedAt: "2026-01-01T00:00:00.000Z",
    };
    await renderForm({ session: existing as never });
    await act(async () => setInputValue(nameInput(), "User edit in progress"));

    // A detail refetch/live push creates a fresh object with the same id.
    await renderForm({ session: { ...existing, name: "Server refetch" } as never });
    expect(nameInput().value).toBe("User edit in progress");

    // Switching to a different session id is an explicit new form and does reset.
    await renderForm({
      session: { ...existing, id: "sess-2", name: "Second session" } as never,
    });
    expect(nameInput().value).toBe("Second session");
  });

  it("renders compact horizontal weekday labels with full accessible names", async () => {
    await renderForm();
    await openSection("days");

    const schedule = container.querySelector("fieldset");
    expect(schedule?.textContent).toContain("Sun");
    expect(schedule?.textContent).toContain("Sat");
    expect(schedule?.textContent).not.toContain("Sunday");
    expect(schedule?.innerHTML).toContain('aria-label="Sunday"');
    expect(schedule?.innerHTML).toContain("lg:grid-cols-7");
  });

  it("seeds new sessions from the workspace day and default duration", async () => {
    await renderForm();

    const dates = datePickers();
    expect((dates[0] as HTMLInputElement).value).toBe("2026-01-01");
    expect((dates[1] as HTMLInputElement).value).toBe("2027-01-01");
  });

  it("moves the suggested end date with the start date until the user edits it", async () => {
    await renderForm();

    await act(async () => {
      setInputValue(datePickers()[0] as HTMLInputElement, "2026-09-01");
    });
    expect((datePickers()[1] as HTMLInputElement).value).toBe("2027-09-01");

    await act(async () => {
      setInputValue(datePickers()[1] as HTMLInputElement, "2027-06-30");
    });
    await act(async () => {
      setInputValue(datePickers()[0] as HTMLInputElement, "2026-10-01");
    });
    expect((datePickers()[1] as HTMLInputElement).value).toBe("2027-06-30");
  });

  it("clears a field error as soon as the user corrects that field", async () => {
    const onSave = vi.fn();
    await renderForm({ onSave });

    const dates = datePickers();
    await act(async () => {
      setInputValue(nameInput(), "Summer Session");
      setInputValue(dates[0] as HTMLInputElement, "2026-09-01");
      setInputValue(dates[1] as HTMLInputElement, "2026-12-31");
    });
    await openSection("fee");
    await act(async () => {
      setInputValue(feeInput(), "not-a-number");
    });

    const saveBtn = container.querySelector(
      "[data-testid='save-session-btn']",
    ) as HTMLButtonElement;
    await act(async () => {
      saveBtn.click();
    });
    expect(onSave).not.toHaveBeenCalled();
    expect(container.querySelector("[role='alert']")).not.toBeNull();

    await act(async () => {
      setInputValue(feeInput(), "10");
    });
    expect(container.querySelector("[role='alert']")).toBeNull();
  });

  it("disables server-locked fields for started sessions without override rights", async () => {
    const existing = {
      id: "sess-locked",
      name: "Started Session",
      type: "Hifz",
      status: "in_progress",
      startDate: "2026-01-01",
      endDate: "2026-06-30",
      baseFee: 100,
      currency: "USD",
      classes: [],
      faculty: [],
      updatedAt: "2026-01-01T00:00:00.000Z",
    };
    permissions.canOverrideLock = false;
    await renderForm({ session: existing as never });

    expect(container.textContent).toContain("sessions.lock.title");
    expect(container.textContent).toContain("sessions.lock.hint");
    expect(container.textContent).toContain("sessions.lock.fieldLockedHint");
    expect(container.textContent).toContain("sessions.lock.endDateExtendOnly");
    expect(container.querySelectorAll("ul li").length).toBeGreaterThan(0);
    expect((container.querySelector("#session-start-date") as HTMLInputElement).disabled).toBe(
      true,
    );

    await openSection("fee");
    expect(feeInput().disabled).toBe(true);
  });

  it("lets override-capable users edit locked fields with the audited-reason notice", async () => {
    const existing = {
      id: "sess-locked",
      name: "Started Session",
      type: "Hifz",
      status: "in_progress",
      startDate: "2026-01-01",
      endDate: "2026-06-30",
      baseFee: 100,
      currency: "USD",
      classes: [],
      faculty: [],
      updatedAt: "2026-01-01T00:00:00.000Z",
    };
    permissions.canOverrideLock = true;
    await renderForm({ session: existing as never });

    expect(container.textContent).toContain("sessions.lock.overrideDescription");
    expect((container.querySelector("#session-start-date") as HTMLInputElement).disabled).toBe(
      false,
    );

    await openSection("fee");
    expect(feeInput().disabled).toBe(false);
  });

  it("auto-opens a collapsed section on error and jumps to the offending field", async () => {
    const onSave = vi.fn();
    await renderForm({ onSave });

    const dates = datePickers();
    await act(async () => {
      setInputValue(nameInput(), "Summer Session");
      setInputValue(dates[0] as HTMLInputElement, "2026-09-01");
      setInputValue(dates[1] as HTMLInputElement, "2026-12-31");
    });
    await openSection("fee");
    await act(async () => {
      setInputValue(feeInput(), "not-a-number");
    });
    const feeSection = container.querySelector<HTMLDetailsElement>("#session-section-fee");
    await act(async () => {
      if (feeSection) {
        feeSection.open = false;
        feeSection.dispatchEvent(new Event("toggle"));
      }
    });

    const saveBtn = container.querySelector(
      "[data-testid='save-session-btn']",
    ) as HTMLButtonElement;
    await act(async () => {
      saveBtn.click();
    });

    expect(feeSection?.getAttribute("data-error")).toBe("true");
    expect(feeSection?.open).toBe(true);
    expect(container.textContent).toContain("sessions.form.baseFeeNonNegative");

    const errorButton = container.querySelector(
      "[data-testid='session-error-0']",
    ) as HTMLButtonElement;
    await act(async () => {
      errorButton.click();
    });
    expect(feeSection?.open).toBe(true);
    expect(feeInput()).not.toBeNull();
  });

  it("uses the tenant's Session terminology in the form title and name label", async () => {
    termsMock.session.singular = "Academic Year";

    await renderForm();

    expect(tMock).toHaveBeenCalledWith("sessions.form.addTitle", { term: "Academic Year" });
    expect(tMock).toHaveBeenCalledWith("sessions.form.name", { term: "Academic Year" });
    expect(tMock).toHaveBeenCalledWith("sessions.action.create", { term: "Academic Year" });
  });

  it("falls back to the generic Session term when terminology is unavailable", async () => {
    termsMock.session.singular = "";

    await renderForm();

    expect(tMock).toHaveBeenCalledWith("sessions.form.session");
  });
});
