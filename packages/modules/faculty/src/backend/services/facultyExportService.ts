import {
  FACULTY_MODULE_MANIFEST,
  buildCsvContent,
  buildFacultyExportRows,
  createFacultyCellExtractor,
  facultyTransferSchema,
  filterFacultyExportColumnsForViewer,
  mergeCustomFacultyExportColumns,
  resolveFacultyFieldConfigSnapshot,
  resolveTransferColumns,
  sanitizeFacultyListForViewer,
  type Faculty,
  type FacultyExportColumn,
  type FacultyFieldConfigSnapshot,
  type FacultyListQuery,
  type FacultySettings,
} from "@mms/contracts";
import {
  createModuleExportService,
  type ModuleExportQueryInput,
  type ModuleExportOptions,
  type ModuleExportResult,
} from "@mms/be-core/jobs/exports";
import { normalizeIncludeDeletedFlag } from "@mms/be-core/jobs/exports";
import { loadFacultyFieldConfig } from "../use-cases/facultyConfigService.js";
import { loadFacultyByIds, loadFacultyPage } from "./facultyService.js";

export type FacultyExportQueryInput = ModuleExportQueryInput<FacultyListQuery>;
export type FacultyExportOptions = ModuleExportOptions<FacultyExportColumn>;
export type FacultyExportResult = ModuleExportResult;
type FacultyExportContext = {
  settings: FacultySettings | null;
  viewerRole: string;
  snapshot: FacultyFieldConfigSnapshot | null;
};

async function prepareFacultyExport(
  options: FacultyExportOptions,
): Promise<{ columns: FacultyExportColumn[]; context: FacultyExportContext }> {
  const settings = (await loadFacultyFieldConfig()) as FacultySettings | null;
  const serverCatalog = mergeCustomFacultyExportColumns(
    [...facultyTransferSchema.exportColumns],
    settings,
  );
  const requested = resolveTransferColumns(
    serverCatalog,
    options.columns?.map((column) => column.id).filter((id): id is string => Boolean(id)),
  );
  const columns = filterFacultyExportColumnsForViewer(requested, settings, options.viewerRole);
  return {
    columns,
    context: {
      settings,
      viewerRole: options.viewerRole,
      snapshot: resolveFacultyFieldConfigSnapshot(settings),
    },
  };
}

const facultyCsv = createModuleExportService<
  Faculty,
  FacultyExportQueryInput,
  FacultyExportColumn,
  FacultyExportContext
>({
  manifest: FACULTY_MODULE_MANIFEST,
  normalizeQuery: (query, allowDeleted) => ({
    ...query,
    includeDeleted: normalizeIncludeDeletedFlag(query.includeDeleted, allowDeleted),
  }),
  prepareExport: prepareFacultyExport,
  sanitizeRows: (rows, context) =>
    context.snapshot
      ? sanitizeFacultyListForViewer(rows, context.viewerRole, context.snapshot)
      : rows,
  loadByIds: (ids) => loadFacultyByIds(ids) as Promise<Faculty[]>,
  loadPage: async (query, page, limit, afterId) => {
    const pageResult = await loadFacultyPage({
      ...query,
      page,
      limit,
      afterId: query.sortField ? undefined : afterId,
      skipCount: true,
    } as never);
    const sourceList = (pageResult.faculty ?? []) as Faculty[];
    return {
      rows: sourceList,
      hasMore: pageResult.hasMore,
      nextCursor: (pageResult as { nextCursor?: string }).nextCursor,
    };
  },
  yieldDataChunks: (facultyList, columns, chunkSize, context) => {
    function* gen(): Generator<string, void, undefined> {
      for (let i = 0; i < facultyList.length; i += chunkSize) {
        const chunk = facultyList.slice(i, i + chunkSize);
        const chunkExportRows = buildFacultyExportRows(chunk, columns, context?.settings);
        const dataRows = chunkExportRows.slice(1);
        if (dataRows.length > 0) {
          yield "\n" + buildCsvContent(dataRows);
        }
      }
    }
    return gen();
  },
  extractCell: (faculty, columnId) => createFacultyCellExtractor()(faculty as never, columnId),
});

export const generateFacultyCsvStreamChunks = facultyCsv.generateStreamChunks;
export const buildFacultyCsvExport = facultyCsv.buildExport as (
  query: FacultyExportQueryInput,
  options: FacultyExportOptions,
) => Promise<FacultyExportResult>;
