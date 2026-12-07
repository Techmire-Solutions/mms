import { initContract } from "@ts-rest/core";
import { z } from "zod";
import { dashboardPreferencesPutBodySchema } from "../dashboard/dashboardPreferencesTypes.js";
import {
  dashboardWidgetsPutBodySchema,
  customWidgetSchema,
  DASHBOARD_WIDGETS_MAX,
} from "../dashboard/dashboardWidgetSchema.js";

const c = initContract();

const errorResponse = z.unknown();

const dashboardSuccessResponseSchema = z.object({ success: z.literal(true) });

/** Normalized dashboard chart/layout preferences (`DashboardPreferences`). */
const dashboardPreferencesResponseSchema = z.object({
  disabledCardIds: z.array(z.string()),
  gridMode: z.enum(["comfortable", "compact"]),
  lowAttendanceThreshold: z.number(),
  urgentAttendanceThreshold: z.number(),
  enrollmentChartType: z.enum(["area", "bar", "line"]),
  enrollmentChartColor: z.string(),
  enrollmentChartPeriod: z.number(),
  revenueChartType: z.string(),
  revenueChartColor: z.string(),
  attendanceChartType: z.string(),
  attendanceChartColor: z.string(),
  hasanatChartType: z.string(),
  hasanatChartColor: z.string(),
});

export const dashboardContract = c.router({
  getPreferences: {
    method: "GET",
    path: "/api/dashboard/preferences",
    responses: {
      200: z.object({
        preferences: dashboardPreferencesResponseSchema,
        updatedAt: z.string().nullable(),
      }),
      403: errorResponse,
      500: errorResponse,
    },
    summary: "Get dashboard preferences",
  },
  putPreferences: {
    method: "PUT",
    path: "/api/dashboard/preferences",
    body: dashboardPreferencesPutBodySchema,
    responses: {
      200: z.object({
        success: z.literal(true),
        preferences: dashboardPreferencesResponseSchema,
        updatedAt: z.string(),
      }),
      400: errorResponse,
      403: errorResponse,
      409: errorResponse,
      500: errorResponse,
    },
    summary: "Update dashboard preferences",
  },
  getWidgets: {
    method: "GET",
    path: "/api/dashboard/widgets",
    responses: {
      200: z.object({ widgets: z.array(customWidgetSchema) }),
      403: errorResponse,
      500: errorResponse,
    },
    summary: "Get dashboard widgets",
  },
  putWidgets: {
    method: "PUT",
    path: "/api/dashboard/widgets",
    body: dashboardWidgetsPutBodySchema,
    responses: {
      200: z.object({ success: z.literal(true), widgets: z.array(customWidgetSchema) }),
      400: errorResponse,
      403: errorResponse,
      500: errorResponse,
    },
    summary: "Update dashboard widgets",
  },
  deleteWidget: {
    method: "DELETE",
    path: "/api/dashboard/widgets/:id",
    pathParams: z.object({ id: z.string() }),
    body: z.any().optional(),
    responses: {
      200: dashboardSuccessResponseSchema,
      400: errorResponse,
      403: errorResponse,
      404: errorResponse,
      500: errorResponse,
    },
    summary: "Delete a dashboard widget",
  },
  reorderWidgets: {
    method: "PUT",
    path: "/api/dashboard/widgets/reorder",
    body: z.object({
      // Bounded like the PUT DTO: one UPDATE with N CASE arms + an IN list can
      // otherwise exceed Postgres' bind-parameter ceiling and surface as a 500.
      order: z
        .array(
          z.object({
            id: z.string().min(1),
            // Must fit the `integer` column and cannot be fractional — an
            // out-of-range value would be a 500 (22003) instead of a 400.
            sortOrder: z.number().int().min(0).max(1_000_000),
          }),
        )
        .max(DASHBOARD_WIDGETS_MAX, "Too many widgets in one reorder request"),
    }),
    responses: {
      200: dashboardSuccessResponseSchema,
      400: errorResponse,
      403: errorResponse,
      500: errorResponse,
    },
    summary: "Reorder dashboard widgets",
  },
  getSummary: {
    method: "GET",
    path: "/api/dashboard/summary",
    query: z
      .object({
        /** Calendar date for attendance/date-scoped metrics; also keys the 30s Redis cache. */
        date: z.iso.date().optional(),
        /** Presentation-only hint kept for the FE client; the server filters sections by permission. */
        role: z.string().optional(),
        /**
         * Optional comma-separated subset of summary sections (e.g. the shell
         * notification badge only needs `students,finance,attendance`). The
         * server still intersects it with the caller's readable sections, so a
         * client can never widen its access; it only skips aggregates it will
         * not consume.
         */
        sections: z.string().optional(),
      })
      .optional(),
    responses: {
      200: z.object({ summary: z.record(z.string(), z.unknown()) }),
      403: errorResponse,
      500: errorResponse,
    },
    summary: "Get composite tenant dashboard summary metrics",
  },
});
