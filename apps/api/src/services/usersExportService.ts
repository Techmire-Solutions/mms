import {
  USERS_MODULE_MANIFEST,
  buildCsvContent,
  resolveTransferColumns,
  usersTransferSchema,
  type UserExportColumn,
  type UsersListQuery,
  type UserTransferEntity,
  type WorkspaceUser,
} from "@mms/contracts";
import {
  createModuleExportService,
  type ModuleExportQueryInput,
  type ModuleExportOptions,
  type ModuleExportResult,
} from "../lib/createModuleExportService.js";
import { normalizeIncludeDeletedFlag } from "../lib/csvExportStreamFactory.js";
import { loadUsersByIds, loadUsersPage } from "./usersService.js";

export type UsersExportQueryInput = ModuleExportQueryInput<UsersListQuery>;
export type UsersExportOptions = ModuleExportOptions<UserExportColumn>;
export type UsersExportResult = ModuleExportResult;
export type UsersCsvExportOptions = UsersExportOptions;
export type UsersCsvExportResult = UsersExportResult;

function userToTransferEntity(user: WorkspaceUser): UserTransferEntity {
  return {
    name: user.name ?? "",
    email: user.email ?? "",
    role: user.role ?? "",
    status: user.status,
    phone: user.phone,
    twoFactorEnabled: user.twoFactorEnabled,
    notes: typeof user.notes === "string" ? user.notes : undefined,
    loginEmail: user.loginEmail,
    roleSource: user.roleSource,
    mustChangePassword: user.mustChangePassword,
    lastLogin: user.lastLogin,
    failedLoginAttempts: user.failedLoginAttempts,
    emailVerifiedAt: user.emailVerifiedAt ?? null,
  };
}

async function prepareUsersExport(
  options: UsersExportOptions,
): Promise<{ columns: UserExportColumn[]; context: undefined }> {
  const columns = resolveTransferColumns(
    usersTransferSchema.exportColumns,
    options.columns?.map((column) => column.id).filter((id): id is string => Boolean(id)),
  );
  return { columns, context: undefined };
}

const usersCsv = createModuleExportService<WorkspaceUser, UsersExportQueryInput, UserExportColumn>({
  manifest: USERS_MODULE_MANIFEST,
  normalizeQuery: (query, allowDeleted) => ({
    ...query,
    includeDeleted: normalizeIncludeDeletedFlag(query.includeDeleted, allowDeleted),
  }),
  prepareExport: prepareUsersExport,
  loadByIds: (ids) => loadUsersByIds(ids, false),
  loadByIdsWithQuery: (ids, query) => loadUsersByIds(ids, Boolean(query?.includeDeleted)),
  loadPage: async (query, page, limit, afterId) => {
    const pageResult = await loadUsersPage({
      ...query,
      page,
      limit,
      afterId,
      skipCount: true,
    } as never);
    return {
      rows: pageResult.users,
      hasMore: pageResult.hasMore,
      nextCursor: (pageResult as { nextCursor?: string }).nextCursor,
    };
  },
  yieldDataChunks: (users, columns, chunkSize) => {
    function* gen(): Generator<string, void, undefined> {
      for (let i = 0; i < users.length; i += chunkSize) {
        const chunk = users.slice(i, i + chunkSize);
        const dataRows = usersTransferSchema
          .buildGrid(chunk.map(userToTransferEntity), columns)
          .slice(1);
        if (dataRows.length > 0) {
          yield "\n" + buildCsvContent(dataRows);
        }
      }
    }
    return gen();
  },
  extractCell: (user, columnId) =>
    usersTransferSchema.extractCell(userToTransferEntity(user), columnId),
});

export const generateUsersCsvStreamChunks = usersCsv.generateStreamChunks;
export const buildUsersCsvExport = usersCsv.buildExport as (
  query: UsersExportQueryInput,
  options: UsersExportOptions,
) => Promise<UsersExportResult>;
