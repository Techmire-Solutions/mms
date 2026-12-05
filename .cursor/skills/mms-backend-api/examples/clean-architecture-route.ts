// Generic template for the shared CRUD route factory.
//
// Contacts itself uses a ts-rest contract router
// (`packages/modules/contacts/src/backend/routes/tenant/contactCrudRoutes.ts`).
// This sample shows the `registerStandardTenantRoutes` option contract for
// modules that use the standard route stack; copy the real module's router
// when adding a contract-backed module.
import type { FastifyPluginAsync } from "fastify";
import { z } from "zod";
import type { User } from "@mms/contracts";
import { authenticateTenant } from "@mms/be-core/auth";
import { canDeleteCollection } from "@mms/be-core/rbac";
import { registerStandardTenantRoutes } from "@mms/be-core/http/crud";

const widgetWriteSchema = z.object({ id: z.string(), name: z.string() });
const widgetListQuerySchema = z.object({
  page: z.coerce.number().optional(),
  limit: z.coerce.number().optional(),
  includeDeleted: z.enum(["true", "false"]).optional(),
});

type Widget = z.infer<typeof widgetWriteSchema>;
type WidgetQuery = z.infer<typeof widgetListQuerySchema>;

export const widgetRoutes: FastifyPluginAsync = async (app) => {
  app.addHook("preHandler", authenticateTenant);

  registerStandardTenantRoutes<WidgetQuery, Widget>(app, {
    prefix: "/api/widgets",
    collection: "widgets",
    nameSingular: "widget",
    namePlural: "widgets",
    errorMessagePrefix: "Widget",
    schema: widgetWriteSchema,
    listQuerySchema: widgetListQuerySchema,
    loadPageFn: async () => ({ rows: [], total: 0 }),
    loadCountFn: async () => 0,
    loadByIdFn: async (id) => ({ id, name: "" }),
    createFn: async (data) => data,
    updateFn: async (id, data) => ({ ...data, id }),
    deleteFn: async (id) => ({ id }),
    restoreFn: async (id) => ({ id }),
    canDelete: (user: User) => canDeleteCollection(user, "widgets"),
  });
};
