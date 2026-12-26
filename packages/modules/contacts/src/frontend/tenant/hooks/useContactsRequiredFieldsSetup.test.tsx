import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  buildContactRequiredFieldsBase,
  contactFieldConfigPutBodySchema,
  listContactRequirableFields,
  type FieldConfig,
} from "@mms/contracts";
import { useContactsRequiredFieldsSetup } from "./useContactsRequiredFieldsSetup";

const mocks = vi.hoisted(() => ({
  mutate: vi.fn(),
  query: {
    data: { status: 200, body: { config: null as unknown } } as unknown,
    isSuccess: true,
    isError: false,
  },
}));

vi.mock("@mms/fe-core/i18n", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
vi.mock("@mms/fe-core/notify", () => ({
  notify: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() },
}));
vi.mock("./useContactsQueries.js", () => ({
  useContactsContractFieldConfig: () => mocks.query,
  useContactsContractUpdateFieldConfig: () => ({ mutateAsync: mocks.mutate }),
}));

const { notify } = await import("@mms/fe-core/notify");

const requiredIds = (config: FieldConfig): string[] =>
  listContactRequirableFields(config)
    .filter((row) => row.required)
    .map((row) => row.id);

const respondWith = (config: unknown) => ({
  data: { status: 200, body: { config } },
  isSuccess: true,
  isError: false,
});

describe("useContactsRequiredFieldsSetup", () => {
  let container: HTMLDivElement;
  let root: Root;
  let state: ReturnType<typeof useContactsRequiredFieldsSetup>;

  function renderHook(): void {
    function TestComponent() {
      state = useContactsRequiredFieldsSetup();
      return null;
    }
    act(() => root.render(<TestComponent />));
  }

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.query = respondWith(null);
    mocks.mutate.mockResolvedValue({ status: 200 });
    container = document.createElement("div");
    root = createRoot(container);
  });

  afterEach(() => act(() => root.unmount()));

  it("starts from today's rules when the workspace never saved any", () => {
    renderHook();
    expect(state.rows.filter((row) => row.required).map((row) => row.id)).toEqual([
      "basic:firstName",
      "basic:gender",
    ]);
    expect(state.isDirty).toBe(false);
  });

  it("saves a full configuration the server accepts", async () => {
    renderHook();
    act(() => state.setRequired("basic:cnic", true));
    act(() => state.setRequired("phones", true));
    expect(state.isDirty).toBe(true);
    await act(() => state.save());

    const { body } = mocks.mutate.mock.calls[0]?.[0] as { body: FieldConfig };
    expect(contactFieldConfigPutBodySchema.safeParse(body).success).toBe(true);
    expect(requiredIds(body)).toEqual(["basic:firstName", "basic:gender", "basic:cnic", "phones"]);
    expect(notify.success).toHaveBeenCalledWith("contacts.setup.requiredFieldsSaved");
    expect(state.isDirty).toBe(false);
  });

  it("is not dirty after switching a field on and off again", () => {
    renderHook();
    act(() => state.setRequired("basic:dob", true));
    act(() => state.setRequired("basic:dob", false));
    expect(state.isDirty).toBe(false);
  });

  it("sends one request for a double click", async () => {
    renderHook();
    act(() => state.setRequired("basic:dob", true));
    await act(async () => {
      await Promise.all([state.save(), state.save()]);
    });
    expect(mocks.mutate).toHaveBeenCalledTimes(1);
  });

  it("keeps the edits and reports an error when the save fails", async () => {
    mocks.mutate.mockRejectedValue(new Error("offline"));
    renderHook();
    act(() => state.setRequired("basic:dob", true));
    await act(() => state.save());
    expect(notify.error).toHaveBeenCalledWith("contacts.saveFailed");
    expect(state.isDirty).toBe(true);
  });

  it("does not let anyone edit before the saved rules have loaded", async () => {
    mocks.query = { data: undefined, isSuccess: false, isError: false };
    renderHook();
    act(() => state.setRequired("basic:dob", true));
    await act(() => state.save());
    expect(state.isDirty).toBe(false);
    expect(mocks.mutate).not.toHaveBeenCalled();
  });

  it("shows the saved rules and keeps the saved version", async () => {
    const saved = { ...buildContactRequiredFieldsBase(null), version: 4, requiredTabs: ["emails"] };
    mocks.query = respondWith(saved);
    renderHook();
    expect(state.rows.find((row) => row.id === "emails")?.required).toBe(true);
    act(() => state.setRequired("emails", false));
    await act(() => state.save());
    expect(mocks.mutate.mock.calls[0]?.[0].body).toMatchObject({ version: 4, requiredTabs: [] });
  });
});
