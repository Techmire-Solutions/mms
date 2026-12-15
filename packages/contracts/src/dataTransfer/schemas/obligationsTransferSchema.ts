/**
 * @file obligationsTransferSchema.ts
 * @description Transfer (CSV) field map for the Obligations module.
 *
 * The field list mirrors the persisted receipt: `obligation_collections` has no title, no status,
 * no due date and no notes. The schema used to advertise all four (with `status` defaulting to
 * `"pending"` and `dueDate` always empty), which made the exported template describe a pledge with
 * a lifecycle the module does not have — the vocabulary came from Finance invoices, not from here.
 *
 * Name resolution for the donor/type/representative columns belongs to the export/import job
 * runners (deferred: the module registers none yet), so the cells carry ids for now.
 */
import { z } from "zod";
import { isoDateSchema } from "../../core/isoDateSchema.js";
import { nonNegativeMoneyDecimalAmountSchema } from "../../money/moneySchemas.js";
import {
  createModuleTransferSchema,
  registerModuleTransferSchema,
  type ModuleTransferSchema,
} from "../index.js";

const obligationText = (max: number) => z.string().trim().max(max);

export interface ObligationTransferEntity {
  receiptNo: string;
  receivedDate: string;
  donorName?: string;
  representative: string;
  obligationType?: string;
  amount: string | number;
  currency?: string;
  paymentMode?: string;
  reference?: string;
}

export const obligationsTransferSchema: ModuleTransferSchema<ObligationTransferEntity> =
  createModuleTransferSchema<ObligationTransferEntity>({
    moduleId: "obligations",
    entityNounPlural: "obligations",
    defaultFilename: "obligations.csv",
    duplicateKey: (row) => row.receiptNo?.trim().toLowerCase() || null,
    strictImport: true,
    fields: [
      {
        key: "receiptNo",
        label: "Receipt No",
        aliases: ["receipt", "receipt_number", "voucher"],
        required: true,
        sample: "OB-2026-0001",
        extract: (o) => o.receiptNo || "",
        validate: z.string().trim().min(1).max(100),
        importRequired: true,
      },
      {
        key: "receivedDate",
        label: "Received Date",
        aliases: ["received_date", "date", "paid_date"],
        required: true,
        sample: "2026-10-24",
        extract: (o) => o.receivedDate || "",
        validate: isoDateSchema,
        importRequired: true,
      },
      {
        key: "donorName",
        label: "Donor",
        aliases: ["donor", "sender", "payer"],
        required: true,
        sample: "Haji Ghulam",
        extract: (o) => o.donorName || "",
        validate: z.string().trim().min(1).max(200),
        importRequired: true,
      },
      {
        key: "representative",
        label: "Representative",
        aliases: ["rep", "wakala", "agent"],
        required: true,
        sample: "Sayyid Ja'far",
        extract: (o) => o.representative || "",
        validate: z.string().trim().min(1).max(200),
        importRequired: true,
      },
      {
        key: "obligationType",
        label: "Obligation Type",
        aliases: ["type", "obligation_type", "category"],
        required: true,
        sample: "Zakat",
        extract: (o) => o.obligationType || "",
        validate: obligationText(200),
        importRequired: true,
      },
      {
        key: "amount",
        label: "Amount Received",
        aliases: ["amount", "total", "received"],
        required: true,
        sample: "50000.00",
        extract: (o) => (o.amount != null ? String(o.amount) : "0.00"),
        validate: z.preprocess(
          (value) => (typeof value === "number" ? String(value) : value),
          nonNegativeMoneyDecimalAmountSchema.refine(
            (value) => /^-?\d{1,12}(\.\d{1,2})?$/.test(value),
            { message: "obligations.import.amountScale" },
          ),
        ),
        importRequired: true,
      },
      {
        key: "currency",
        label: "Currency",
        aliases: ["curr"],
        sample: "PKR",
        extract: (o) => o.currency || "PKR",
        validate: z.string().trim().min(3).max(10),
      },
      {
        key: "paymentMode",
        label: "Payment Mode",
        aliases: ["mode", "method"],
        sample: "Cash",
        extract: (o) => o.paymentMode || "Cash",
        validate: z.enum(["Cash", "Online"]),
      },
      {
        key: "reference",
        label: "Reference",
        aliases: ["ref", "reference_id"],
        sample: "Bank slip 88213",
        extract: (o) => o.reference || "",
        validate: obligationText(200),
      },
    ],
  });

registerModuleTransferSchema(obligationsTransferSchema);
