import { initContract } from "@ts-rest/core";
import { z } from "zod";
import {
  obligationContactCommissionListSchema,
  obligationContactCommissionRecordSchema,
} from "../obligations/obligationsCommission.js";

const c = initContract();
const ok = z.unknown();

/** Contact-wise commission rates for obligation receipts (Obligations → Setup → Commission). */
export const obligationCommissionsContract = c.router({
  listCommissions: {
    method: "GET",
    path: "/api/obligations/commissions",
    responses: {
      200: z.object({ commissions: z.array(obligationContactCommissionRecordSchema) }),
      403: ok,
      500: ok,
    },
    summary: "List contact commission rates",
  },
  saveCommissions: {
    method: "PUT",
    path: "/api/obligations/commissions/bulk",
    // Upserts the given rows by id; rows absent from the payload are left untouched.
    body: obligationContactCommissionListSchema,
    responses: {
      200: z.object({ commissions: z.array(obligationContactCommissionRecordSchema) }),
      400: ok,
      403: ok,
      409: ok,
      500: ok,
    },
    summary: "Create or update contact commission rates",
  },
  deleteCommission: {
    method: "DELETE",
    path: "/api/obligations/commissions/:id",
    pathParams: z.object({ id: z.string().trim().min(1).max(64) }),
    body: z.object({}).optional(),
    responses: { 200: z.object({ success: z.literal(true) }), 403: ok, 404: ok, 500: ok },
    summary: "Remove a contact commission rate",
  },
});
