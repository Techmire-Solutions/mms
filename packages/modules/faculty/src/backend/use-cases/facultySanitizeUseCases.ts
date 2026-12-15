import {
  resolveFacultyFieldConfigSnapshot,
  sanitizeFacultyForViewer as sanitizeFacultyRecord,
  sanitizeFacultyListForViewer as sanitizeFacultyRecords,
  type Faculty,
} from "@mms/contracts";
import { loadFacultyFieldConfig } from "./facultyConfigService.js";

/** Strips faculty properties the viewer role cannot read (field-config + viewer role). */
export async function sanitizeFacultyForViewer(
  member: Faculty,
  viewerRole: string,
): Promise<Faculty> {
  const config = resolveFacultyFieldConfigSnapshot(await loadFacultyFieldConfig());
  if (!config) return member;
  return sanitizeFacultyRecord(member, viewerRole, config);
}

export async function sanitizeFacultyListForViewer(
  members: Faculty[],
  viewerRole: string,
): Promise<Faculty[]> {
  const config = resolveFacultyFieldConfigSnapshot(await loadFacultyFieldConfig());
  if (!config) return members;
  return sanitizeFacultyRecords(members, viewerRole, config);
}
