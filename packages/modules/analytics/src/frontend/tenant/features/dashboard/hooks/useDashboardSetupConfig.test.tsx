import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { DEFAULT_DASHBOARD_PREFERENCES, type DashboardPreferences } from "@mms/contracts";

const api = vi.hoisted(() => ({
  prefsQuery: {} as Record<string, unknown>,
  widgetsQuery: {} as Record<string, unknown>,
  mutatePreferences: vi.fn(),
  preferencesMutationOptions: undefined as
    | {
        onMutate?: (variables: { body: unknown }) => Promise<unknown>;
        onSuccess?: (res: { status: number; body?: { preferences?: unknown } }) => void;
      }
    | undefined,
  widgetsMutationOptions: undefined as
    | {
        onSuccess?: (res: { status: number; body?: { widgets?: unknown } }) => void;
      }
    | undefined,
  deleteMutationOptions: undefined as
    | {
        onSuccess?: (_data: unknown, variables: { params?: { id?: string } }) => void;
      }
    | undefined,
  reorderOptions: undefined as
    | {
        onMutate?: (variables: {
          body: { order: Array<{ id: string; sortOrder: number }> };
        }) => Promise<unknown>;
        onError?: (err: unknown, variables: unknown, context: unknown) => void;
      }
    | undefined,
  seed: vi.fn(),
}));

vi.mock("@mms/fe-core/api/tsRest", () => ({
  tsrClient: {
    dashboard: {
      getPreferences: { useQuery: () => api.prefsQuery },
      getWidgets: { useQuery: () => api.widgetsQuery },
      putPreferences: {
        useMutation: (options: typeof api.preferencesMutationOptions) => {
          api.preferencesMutationOptions = options;
          return { mutate: api.mutatePreferences };
        },
      },
      putWidgets: {
        useMutation: (options: typeof api.widgetsMutationOptions) => {
          api.widgetsMutationOptions = options;
          return { mutate: vi.fn(), mutateAsync: vi.fn() };
        },
      },
      deleteWidget: {
        useMutation: (options: typeof api.deleteMutationOptions) => {
          api.deleteMutationOptions = options;
          return { mutate: vi.fn() };
        },
      },
      reorderWidgets: {
        useMutation: (options: typeof api.reorderOptions) => {
          api.reorderOptions = options;
          return { mutate: vi.fn(), mutateAsync: vi.fn() };
        },
      },
    },
  },
  apiContract: { dashboard: { putWidgets: api.seed } },
}));

vi.mock("@mms/fe-core/auth/AuthContext", () => ({
  useAuth: () => ({ isAuthenticated: true, user: { id: "u-admin" } }),
}));

vi.mock("@mms/fe-core/i18n", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

vi.mock("@mms/fe-core/notify", () => ({
  notify: { error: vi.fn(), success: vi.fn(), info: vi.fn() },
}));

vi.mock("@mms/mod-analytics/frontend/tenant/lib/widgetDefaults", () => ({
  buildDefaultCustomWidgets: () => [],
  getOrInitializeCustomWidgets: () => [],
  peekSeedWidgets: () => [],
  hasSeededDashboardWidgets: () => false,
  markDashboardWidgetsSeeded: vi.fn(),
  clearLegacyDashboardWidgets: vi.fn(),
}));

import {
  DASHBOARD_PREFERENCES_QUERY_KEY,
  DASHBOARD_WIDGETS_QUERY_KEY,
  DASHBOARD_SUMMARY_QUERY_KEY_ROOT,
  invalidateDashboardConfigQueries,
  seedDashboardWidgets,
  useDashboardPreferencesQuery,
  useDashboardPreferencesMutation,
  useDashboardWidgetsQuery,
  useDashboardWidgetsMutation,
  useDashboardWidgetDeleteMutation,
  useDashboardWidgetsReorderMutation,
} from "./useDashboardSetupConfig";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

type PrefsHook = ReturnType<typeof useDashboardPreferencesQuery>;
type WidgetsHook = ReturnType<typeof useDashboardWidgetsQuery>;
let latestPrefs: PrefsHook | undefined;
let latestWidgets: WidgetsHook | undefined;

function Probe(): null {
  latestPrefs = useDashboardPreferencesQuery();
  latestWidgets = useDashboardWidgetsQuery();
  useDashboardPreferencesMutation();
  useDashboardWidgetsMutation();
  useDashboardWidgetDeleteMutation();
  useDashboardWidgetsReorderMutation();
  return null;
}

const fullPreferences: DashboardPreferences = {
  ...DEFAULT_DASHBOARD_PREFERENCES,
  gridMode: "compact",
  lowAttendanceThreshold: 80,
  urgentAttendanceThreshold: 55,
};

describe("useDashboardSetupConfig", () => {
  let container: HTMLDivElement;
  let root: Root;
  let queryClient: QueryClient;

  const render = () =>
    act(() => {
      root.render(
        <QueryClientProvider client={queryClient}>
          <Probe />
        </QueryClientProvider>,
      );
    });

  beforeEach(() => {
    latestPrefs = undefined;
    latestWidgets = undefined;
    api.mutatePreferences.mockReset();
    api.seed.mockReset();
    api.preferencesMutationOptions = undefined;
    api.widgetsMutationOptions = undefined;
    api.deleteMutationOptions = undefined;
    api.reorderOptions = undefined;
    api.prefsQuery = { data: undefined, isSuccess: false };
    api.widgetsQuery = { data: undefined, isSuccess: false };
    queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
    queryClient.clear();
  });

  it("normalizes a partial stored document against the typed defaults", () => {
    api.prefsQuery = {
      isSuccess: true,
      data: { body: { preferences: { gridMode: "compact" } } },
    };
    render();

    expect(latestPrefs?.data.gridMode).toBe("compact");
    expect(latestPrefs?.data.lowAttendanceThreshold).toBe(
      DEFAULT_DASHBOARD_PREFERENCES.lowAttendanceThreshold,
    );
    expect(latestPrefs?.hasLoadedPreferences).toBe(true);
  });

  it("reports preferences as not loaded when the body is missing", () => {
    api.prefsQuery = { isSuccess: true, data: { status: 200 } };
    render();

    expect(latestPrefs?.hasLoadedPreferences).toBe(false);
    expect(latestPrefs?.data).toEqual(DEFAULT_DASHBOARD_PREFERENCES);
  });

  it("distinguishes an authoritative empty widget list from an unloaded one", () => {
    render();
    expect(latestWidgets?.hasServerData).toBe(false);

    api.widgetsQuery = { isSuccess: true, data: { body: { widgets: [] } } };
    render();
    expect(latestWidgets?.hasServerData).toBe(true);
    expect(latestWidgets?.data).toEqual([]);
  });

  it("invalidates only the configuration documents, never the metrics summary", () => {
    const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");

    invalidateDashboardConfigQueries(queryClient);

    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: DASHBOARD_PREFERENCES_QUERY_KEY });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: DASHBOARD_WIDGETS_QUERY_KEY });
    expect(invalidateSpy).toHaveBeenCalledTimes(2);
    expect(invalidateSpy).not.toHaveBeenCalledWith({ queryKey: DASHBOARD_SUMMARY_QUERY_KEY_ROOT });
  });

  it("merges a partial optimistic body over the cached document", async () => {
    render();
    queryClient.setQueryData(DASHBOARD_PREFERENCES_QUERY_KEY, {
      status: 200,
      body: { success: true, preferences: fullPreferences },
    });

    await api.preferencesMutationOptions?.onMutate?.({ body: { gridMode: "comfortable" } });

    const cached = queryClient.getQueryData(DASHBOARD_PREFERENCES_QUERY_KEY) as {
      body?: { preferences?: DashboardPreferences };
    };
    expect(cached.body?.preferences).toMatchObject({
      gridMode: "comfortable",
      lowAttendanceThreshold: 80,
      urgentAttendanceThreshold: 55,
    });
  });

  it("seeds widgets through the contract client and reports the outcome", async () => {
    api.seed.mockResolvedValueOnce({ status: 200, body: { success: true, widgets: [] } });
    await expect(seedDashboardWidgets([])).resolves.toBe(true);

    api.seed.mockResolvedValueOnce({ status: 500, body: { message: "boom" } });
    await expect(seedDashboardWidgets([])).resolves.toBe(false);
  });

  it("invalidates only the preferences document after a preferences save", () => {
    render();
    const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");

    api.preferencesMutationOptions?.onSuccess?.({
      status: 200,
      body: { preferences: { gridMode: "compact" } },
    });

    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: DASHBOARD_PREFERENCES_QUERY_KEY });
    expect(invalidateSpy).toHaveBeenCalledTimes(1);
    expect(invalidateSpy).not.toHaveBeenCalledWith({ queryKey: DASHBOARD_WIDGETS_QUERY_KEY });
  });

  it("invalidates only the widgets document after a widget upsert", () => {
    render();
    const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");

    api.widgetsMutationOptions?.onSuccess?.({ status: 200, body: { widgets: [] } });

    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: DASHBOARD_WIDGETS_QUERY_KEY });
    expect(invalidateSpy).toHaveBeenCalledTimes(1);
    expect(invalidateSpy).not.toHaveBeenCalledWith({ queryKey: DASHBOARD_PREFERENCES_QUERY_KEY });
  });

  it("invalidates only the widgets document after a widget delete", () => {
    render();
    const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");

    api.deleteMutationOptions?.onSuccess?.(undefined, { params: { id: "w-9" } });

    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: DASHBOARD_WIDGETS_QUERY_KEY });
    expect(invalidateSpy).toHaveBeenCalledTimes(1);
    expect(invalidateSpy).not.toHaveBeenCalledWith({ queryKey: DASHBOARD_PREFERENCES_QUERY_KEY });
  });

  it("optimistically reorders widgets and rolls back on error", async () => {
    render();
    queryClient.setQueryData(DASHBOARD_WIDGETS_QUERY_KEY, {
      status: 200,
      body: {
        widgets: [
          { id: "a", sortOrder: 0 },
          { id: "b", sortOrder: 1 },
        ],
      },
    });

    const context = await api.reorderOptions?.onMutate?.({
      body: {
        order: [
          { id: "b", sortOrder: 0 },
          { id: "a", sortOrder: 1 },
        ],
      },
    });

    const reordered = queryClient.getQueryData(DASHBOARD_WIDGETS_QUERY_KEY) as {
      body?: { widgets?: Array<{ id: string; sortOrder: number }> };
    };
    expect(reordered.body?.widgets?.map((w) => w.id)).toEqual(["b", "a"]);

    api.reorderOptions?.onError?.(new Error("boom"), {}, context);
    const rolledBack = queryClient.getQueryData(DASHBOARD_WIDGETS_QUERY_KEY) as {
      body?: { widgets?: Array<{ id: string; sortOrder: number }> };
    };
    expect(rolledBack.body?.widgets?.map((w) => w.id)).toEqual(["a", "b"]);
  });
});
