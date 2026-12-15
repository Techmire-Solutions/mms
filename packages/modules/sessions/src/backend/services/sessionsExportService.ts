import {
  SESSIONS_MODULE_MANIFEST,
  buildCsvContent,
  filterSessionExportColumnsForViewer,
  mergeCustomSessionExportColumns,
  resolveTransferColumns,
  sessionsTransferSchema,
  type Session,
  type SessionExportColumn,
  type SessionsListQuery,
  type SessionsSettings,
  type SessionTransferEntity,
} from "@mms/contracts";
import {
  createModuleExportService,
  type ModuleExportQueryInput,
  type ModuleExportOptions,
  type ModuleExportResult,
} from "@mms/be-core/jobs/exports";
import { normalizeIncludeDeletedFlag } from "@mms/be-core/jobs/exports";
import { loadSessionsSettingsCombined } from "./sessionConfigService.js";
import { loadSessionsByIds, loadSessionsPage } from "./sessionService.js";

export type SessionsExportQueryInput = ModuleExportQueryInput<SessionsListQuery>;
export type SessionsExportOptions = ModuleExportOptions<SessionExportColumn>;
export type SessionsExportResult = ModuleExportResult;
export type SessionsCsvExportOptions = SessionsExportOptions;
export type SessionsCsvExportResult = SessionsExportResult;

async function loadSessionsFieldSettings(): Promise<SessionsSettings | null> {
  try {
    return await loadSessionsSettingsCombined();
  } catch {
    return null;
  }
}

function sessionToTransferEntity(session: Session): SessionTransferEntity {
  return {
    name: session.name,
    type: session.type,
    status: session.status,
    startDate: session.startDate,
    endDate: session.endDate,
    baseFee: session.baseFee,
    currency: session.currency,
    description: session.description,
    classes: (session.classes ?? []).map((cls) => ({
      name: cls.name,
      maxStudents: cls.maxStudents,
      enrolled: cls.enrolled,
    })),
    faculty: (session.faculty ?? []).map((member) => ({
      facultyId: member.facultyId,
      facultyName: member.facultyName,
    })),
  };
}

async function prepareSessionsExport(
  options: SessionsExportOptions,
): Promise<{ columns: SessionExportColumn[]; context: undefined }> {
  const settings = await loadSessionsFieldSettings();
  const serverCatalog = mergeCustomSessionExportColumns(
    [...sessionsTransferSchema.exportColumns],
    settings,
  );
  const requested = resolveTransferColumns(
    serverCatalog,
    options.columns?.map((column) => column.id).filter((id): id is string => Boolean(id)),
  );
  const columns = filterSessionExportColumnsForViewer(requested, settings);
  return { columns, context: undefined };
}

const sessionsCsv = createModuleExportService<
  Session,
  SessionsExportQueryInput,
  SessionExportColumn
>({
  manifest: SESSIONS_MODULE_MANIFEST,
  normalizeQuery: (query, allowDeleted) => ({
    ...query,
    includeDeleted: normalizeIncludeDeletedFlag(query.includeDeleted, allowDeleted),
  }),
  prepareExport: prepareSessionsExport,
  loadByIds: loadSessionsByIds,
  loadPage: async (query, page, limit, afterId) => {
    const pageResult = await loadSessionsPage({
      ...query,
      page,
      limit,
      afterId,
      skipCount: true,
    } as never);
    return {
      rows: pageResult.sessions as Session[],
      hasMore: pageResult.hasMore,
      nextCursor: (pageResult as { nextCursor?: string }).nextCursor,
    };
  },
  yieldDataChunks: (sessionRows, columns, chunkSize) => {
    function* gen(): Generator<string, void, undefined> {
      for (let i = 0; i < sessionRows.length; i += chunkSize) {
        const chunk = sessionRows.slice(i, i + chunkSize);
        const dataRows = sessionsTransferSchema
          .buildGrid(chunk.map(sessionToTransferEntity), columns)
          .slice(1);
        if (dataRows.length > 0) {
          yield "\n" + buildCsvContent(dataRows);
        }
      }
    }
    return gen();
  },
  extractCell: (session, columnId) =>
    sessionsTransferSchema.extractCell(sessionToTransferEntity(session), columnId),
});

export const generateSessionsCsvStreamChunks = sessionsCsv.generateStreamChunks;
export const streamSessionsCsvExport = sessionsCsv.streamExport;
export const buildSessionsCsvExport = sessionsCsv.buildExport as (
  query: SessionsExportQueryInput,
  options: SessionsExportOptions,
) => Promise<SessionsExportResult>;
