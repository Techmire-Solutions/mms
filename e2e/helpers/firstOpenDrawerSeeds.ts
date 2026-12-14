import type { Page } from "@playwright/test";

type HttpMethod = "GET" | "POST" | "PUT";
type SeedRecord = Record<string, unknown> & { id: string };

/** Fixed date keeps the seeded drawer content deterministic across runs. */
const SEED_DATE = "2026-12-14";

/** Deterministic ids written by `seed-20-contacts.ts` / `seed-20-students.ts`. */
const SEED_CONTACT_ID = "c-seed-dummy-1";
const SEED_STUDENT_ID = "s-seed-dummy-1";
const SEED_STUDENT_NAME = "Muhammad Ali Khan";

const ACCOUNT_ID = "acct-first-open-cash";
const INCOME_ACCOUNT_ID = "acct-first-open-income";

export const FIRST_OPEN_FIXTURES = {
  taskTitle: "First-open task",
  workshopTitle: "First-open workshop",
  questionText: "Which option is the first-open answer?",
  questionAnswer: "First-open answer",
  obligationReceiptNo: "FO-0001",
  hasanatRecipientName: SEED_STUDENT_NAME,
  hasanatReason: "First-open reason",
  examTitle: "E2E Midterm",
} as const;

async function apiRequest<T = unknown>(
  page: Page,
  method: HttpMethod,
  endpoint: string,
  body?: unknown,
): Promise<T> {
  const result = await page.evaluate(
    async ({ method: requestMethod, endpoint: target, payload }) => {
      const csrf = document.cookie.match(/(?:^|;\s*)csrf_token=([^;]*)/)?.[1];
      const response = await fetch(target, {
        method: requestMethod,
        credentials: "include",
        headers: {
          ...(payload === undefined ? {} : { "Content-Type": "application/json" }),
          ...(csrf ? { "X-CSRF-Token": decodeURIComponent(csrf) } : {}),
        },
        body: payload === undefined ? undefined : JSON.stringify(payload),
      });
      return { ok: response.ok, status: response.status, text: await response.text() };
    },
    { method, endpoint, payload: body },
  );

  if (!result.ok) {
    throw new Error(`${method} ${endpoint} failed: HTTP ${result.status} ${result.text}`);
  }
  if (!result.text) return undefined as T;
  try {
    return JSON.parse(result.text) as T;
  } catch {
    return result.text as T;
  }
}

function listFromEnvelope(value: unknown, property: string, label: string): SeedRecord[] {
  const envelope = value as Record<string, unknown> | null;
  const records = envelope?.[property];
  if (!Array.isArray(records)) {
    throw new Error(`${label}: expected a ${property} array in the response`);
  }
  if (envelope?.hasMore === true) {
    throw new Error(`${label}: refusing to replace a truncated list`);
  }
  return records as SeedRecord[];
}

function listFromArray(value: unknown, label: string): SeedRecord[] {
  if (!Array.isArray(value)) {
    throw new Error(`${label}: expected an array response`);
  }
  return value as SeedRecord[];
}

/** Replace-semantics bulk writes append to the current list instead of wiping it. */
async function replaceList(
  page: Page,
  specification: {
    label: string;
    readPath: string;
    read: (value: unknown) => SeedRecord[];
    writePath: string;
    seeds: SeedRecord[];
  },
): Promise<void> {
  const existing = specification.read(await apiRequest(page, "GET", specification.readPath));
  const byId = new Map(existing.map((record) => [record.id, record]));
  for (const seed of specification.seeds) byId.set(seed.id, seed);
  await apiRequest(page, "PUT", specification.writePath, [...byId.values()]);
}

async function currentUser(page: Page): Promise<{ id: string; name: string }> {
  const response = await apiRequest<{ user?: { id?: string; name?: string } }>(
    page,
    "GET",
    "/api/auth/me",
  );
  const id = response?.user?.id;
  if (!id) throw new Error("/api/auth/me did not return an authenticated user id");
  return { id, name: response.user?.name || "E2E Admin" };
}

/**
 * Seeds the records the first-open drawer sweep needs for tasks, workshops, question bank,
 * obligations, hasanat and the accounting accounts the obligations receipt references.
 * Examinations use `seedExamForE2e` in the spec; every other record is written through the
 * authenticated production routes so the same actor/context path is exercised live.
 *
 * Runs after `seedContacts` + `seedStudents` so deterministic ids exist. Replace-semantics
 * bulk endpoints start from the fetched list and append, never from an empty or partial list.
 */
export async function seedFirstOpenDrawers(page: Page): Promise<void> {
  const user = await currentUser(page);

  await apiRequest(page, "POST", "/api/tasks", {
    title: FIRST_OPEN_FIXTURES.taskTitle,
  });
  await apiRequest(page, "POST", "/api/workshops", {
    title: FIRST_OPEN_FIXTURES.workshopTitle,
  });

  await apiRequest(page, "PUT", "/api/question-bank/questions/bulk", [
    {
      id: "q-first-open",
      categoryIds: ["cat-first-open"],
      type: "mcq",
      difficulty: "easy",
      questionLanguage: "en",
      text: FIRST_OPEN_FIXTURES.questionText,
      options: [FIRST_OPEN_FIXTURES.questionAnswer, "Second option"],
      answer: FIRST_OPEN_FIXTURES.questionAnswer,
      marks: 1,
      tags: ["first-open"],
    },
  ]);

  // Obligations: receipt references an account, type, mujtahid representative and sender.
  await apiRequest(page, "PUT", "/api/accounting/accounts/bulk", [
    {
      id: ACCOUNT_ID,
      code: "1100",
      name: "First-open Cash",
      type: "Asset",
      subtype: "Cash",
      description: "Seed account for the obligations drawer",
      isActive: true,
    },
    {
      id: INCOME_ACCOUNT_ID,
      code: "4100",
      name: "First-open Income",
      type: "Revenue",
      subtype: "Income",
      description: "Seed account for the obligations wakala split",
      isActive: true,
    },
  ]);
  await replaceList(page, {
    label: "obligation types",
    readPath: "/api/obligations/types",
    read: (value) => listFromArray(value, "obligation types"),
    writePath: "/api/obligations/types/bulk",
    seeds: [
      {
        id: "otype-first-open",
        name: "First-open obligation",
        quantity_based: false,
        designated_for: "Both",
      },
    ],
  });
  await replaceList(page, {
    label: "mujtahids",
    readPath: "/api/obligations/mujtahids",
    read: (value) => listFromArray(value, "mujtahids"),
    writePath: "/api/obligations/mujtahids/bulk",
    seeds: [{ id: "mujtahid-first-open", name: "First-open Mujtahid" }],
  });
  await replaceList(page, {
    label: "mujtahid representatives",
    readPath: "/api/obligations/reps",
    read: (value) => listFromEnvelope(value, "reps", "mujtahid representatives"),
    writePath: "/api/obligations/reps/bulk",
    seeds: [
      {
        id: "rep-first-open",
        name: "First-open Representative",
        mujtahid_id: "mujtahid-first-open",
      },
    ],
  });
  const existingWakala = listFromEnvelope(
    await apiRequest(page, "GET", "/api/obligations/wakala"),
    "wakalaTypes",
    "wakala types",
  );
  const existingDistributions = listFromArray(
    await apiRequest(page, "GET", "/api/obligations/distributions"),
    "obligation distributions",
  );
  const wakalaTypes = new Map(existingWakala.map((record) => [record.id, record]));
  wakalaTypes.set("wakala-first-open", {
    id: "wakala-first-open",
    mujtahid_representative_id: "rep-first-open",
    obligation_type_id: "otype-first-open",
  });
  const distributions = new Map(existingDistributions.map((record) => [record.id, record]));
  distributions.set("dist-first-open", {
    id: "dist-first-open",
    name: "First-open income share",
    percentage: 100,
    wakala_type_id: "wakala-first-open",
    type: "Income",
    account_id: INCOME_ACCOUNT_ID,
  });
  await apiRequest(page, "PUT", "/api/obligations/wakala-aggregate/bulk", {
    wakalaTypes: [...wakalaTypes.values()],
    distributions: [...distributions.values()],
  });
  await apiRequest(page, "PUT", "/api/obligations/collections/bulk", [
    {
      id: "collection-first-open",
      receipt_no: FIRST_OPEN_FIXTURES.obligationReceiptNo,
      received_date: SEED_DATE,
      sender_id: SEED_CONTACT_ID,
      amount: 100,
      currency_id: "PKR",
      payment_mode: "Cash",
      obligation_type_id: "otype-first-open",
      mujtahid_representative_id: "rep-first-open",
      debit_account_id: ACCOUNT_ID,
      received_by: user.id,
    },
  ]);

  // Hasanat: a denomination and stocked batch first, then one card for a seeded student.
  await replaceList(page, {
    label: "hasanat denominations",
    readPath: "/api/hasanat/denoms?limit=1000",
    read: (value) => listFromEnvelope(value, "denoms", "hasanat denominations"),
    writePath: "/api/hasanat/denoms/bulk",
    seeds: [
      {
        id: "denom-first-open",
        name: "First-open points",
        points: 10,
        color: "emerald",
        description: "",
        icon: "Star",
        active: true,
      },
    ],
  });
  await replaceList(page, {
    label: "hasanat batches",
    readPath: "/api/hasanat/batches?limit=1000",
    read: (value) => listFromEnvelope(value, "batches", "hasanat batches"),
    writePath: "/api/hasanat/batches/bulk",
    seeds: [
      {
        id: "batch-first-open",
        denominationId: "denom-first-open",
        denominationName: "First-open points",
        quantity: 10,
        remaining: 10,
        addedDate: SEED_DATE,
        addedByUserId: user.id,
        addedBy: user.name,
        note: "First-open seed",
      },
    ],
  });
  await apiRequest(page, "POST", "/api/hasanat/distributions", {
    batchId: "batch-first-open",
    denominationId: "denom-first-open",
    denominationName: "First-open points",
    recipientType: "student",
    recipientStudentId: SEED_STUDENT_ID,
    recipientName: FIRST_OPEN_FIXTURES.hasanatRecipientName,
    quantity: 1,
    reason: FIRST_OPEN_FIXTURES.hasanatReason,
    issuedDate: SEED_DATE,
    issuedByUserId: user.id,
    issuedBy: user.name,
  });
}
