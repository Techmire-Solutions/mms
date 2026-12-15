import type { BackgroundJobRecord } from "@mms/contracts";
import { startServerBackgroundJob } from "../backgroundJobs/index.js";
import { getCurrentAppLanguage } from "../i18n/documentLanguage.js";

/**
 * Queue a server-side module CSV export and poll until the job finishes.
 */
export async function startServerModuleCsvExport(options: {
  path: string;
  body: Record<string, unknown>;
}): Promise<BackgroundJobRecord> {
  return startServerBackgroundJob({
    ...options,
    body: {
      ...options.body,
      language: options.body.language ?? getCurrentAppLanguage(),
    },
  });
}
