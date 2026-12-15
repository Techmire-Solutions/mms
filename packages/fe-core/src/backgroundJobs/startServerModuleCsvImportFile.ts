import type { BackgroundJobRecord, ImportDuplicatePolicy } from "@mms/contracts";
import { apiJson } from "@mms/fe-core/api/client";
import { getCurrentAppLanguage } from "../i18n/documentLanguage.js";
import { pollBackgroundJobUntilDone } from "./pollBackgroundJob";
import { upsertLocalBackgroundJob } from "./store";

export interface ModuleImportFileDiagnostics {
  rowErrors?: Array<{ row: number; error: string }>;
  duplicateRows?: Array<{ row: number; firstRow: number; reason: string }>;
  unexpectedHeaders?: string[];
  warnings?: string[];
}

export interface ModuleImportFileEnqueueResponse {
  job: BackgroundJobRecord;
  diagnostics?: ModuleImportFileDiagnostics;
}

/**
 * Upload a CSV/XLSX file for server-side parsing and queue the resulting import job.
 * The caller receives mapping/header diagnostics together with the job; fatal file errors reject
 * through the API error envelope before enqueueing.
 */
export async function startServerModuleCsvImportFile(options: {
  path: string;
  file: File;
  label?: string;
  idempotencyKey?: string;
  language?: string;
  duplicatePolicy?: ImportDuplicatePolicy;
  onProgress?: (job: BackgroundJobRecord) => void;
}): Promise<ModuleImportFileEnqueueResponse> {
  const form = new FormData();
  form.append("file", options.file, options.file.name);
  if (options.label) form.append("label", options.label);
  if (options.idempotencyKey) form.append("idempotencyKey", options.idempotencyKey);
  if (options.duplicatePolicy) form.append("duplicatePolicy", options.duplicatePolicy);
  form.append("language", options.language ?? getCurrentAppLanguage());

  const response = await apiJson<ModuleImportFileEnqueueResponse>(options.path, {
    method: "POST",
    body: form,
  });
  upsertLocalBackgroundJob(response.job);

  let job = response.job;
  if (job.status === "running" || job.status === "pending") {
    job = await pollBackgroundJobUntilDone(job.id, { onUpdate: options.onProgress });
  }
  return { job, diagnostics: response.diagnostics };
}
