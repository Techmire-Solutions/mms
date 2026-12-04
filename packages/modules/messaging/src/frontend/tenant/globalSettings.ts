import type { GlobalSettings } from "@mms/contracts";
import type { ServerSyncResult } from "@mms/fe-core/storage/dbStorageCore";
import {
  getGlobalSettings as defaultGetGlobalSettings,
  saveGlobalSettingsAsync as defaultSaveGlobalSettingsAsync,
} from "@mms/fe-core/lib/dbObjects";

interface GlobalSettingsImpl {
  getGlobalSettings: () => GlobalSettings;
  saveGlobalSettingsAsync: (settings: GlobalSettings) => Promise<ServerSyncResult>;
}

let impl: GlobalSettingsImpl | null = null;

export function configureMessagingGlobalSettings(next: GlobalSettingsImpl): void {
  impl = next;
}

export function getGlobalSettings(): GlobalSettings {
  return (impl?.getGlobalSettings ?? defaultGetGlobalSettings)();
}

export function saveGlobalSettingsAsync(settings: GlobalSettings): Promise<ServerSyncResult> {
  return (impl?.saveGlobalSettingsAsync ?? defaultSaveGlobalSettingsAsync)(settings);
}
