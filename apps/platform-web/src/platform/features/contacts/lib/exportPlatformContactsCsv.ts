import { platformContactsTransferSchema, type PlatformContactDto } from "@mms/contracts";
import { triggerFileDownload } from "@/lib/download";

/** Client-side CSV export for the platform contact directory (matches the platform export pattern). */
export function exportPlatformContactsCsv(contacts: PlatformContactDto[]): void {
  if (contacts.length === 0) return;
  const csvContent = platformContactsTransferSchema.toExportCsv(contacts);
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  triggerFileDownload(blob, `platform-contacts-${new Date().toISOString().slice(0, 10)}.csv`);
}
