import { useQueryClient } from "@tanstack/react-query";
import type { MutateOptions } from "@tanstack/react-query";
import type { WorkspaceUser } from "@mms/contracts";
import { apiContract, tsrClient } from "@mms/fe-core/api/tsRest";
import { invalidateUsersQueries } from "./invalidateUsersQueries";
import { assertContractOk } from "@mms/fe-core/api/contractError";

function stripClientDerivedUserFields(user: Record<string, unknown>): Record<string, unknown> {
  const {
    id: _id,
    createdDate: _createdDate,
    lastLogin: _lastLogin,
    failedLoginAttempts: _failedLoginAttempts,
    activeSessions: _activeSessions,
    avatarInitials: _avatarInitials,
    updatedAt: _updatedAt,
    ...rest
  } = user;
  return rest;
}

/**
 * Reads the row version a write should be based on.
 *
 * `updatedAt` can be lost while a record travels through normalization, and an
 * update without `expectedUpdatedAt` silently degrades to last-write-wins. Callers
 * that are about to save a record without a version look it up here instead.
 */
export async function fetchUserRowVersion(id: string): Promise<string | undefined> {
  const response = await apiContract.users.list({
    query: { ids: id, page: 1, limit: 1 },
  });
  assertContractOk(response, "Failed to read the user version");
  const body = response.body as { users?: Array<{ id?: unknown; updatedAt?: unknown }> } | null;
  const row = (Array.isArray(body) ? body : (body?.users ?? [])).find(
    (candidate) => String(candidate.id) === String(id),
  );
  return typeof row?.updatedAt === "string" && row.updatedAt ? row.updatedAt : undefined;
}

export function useUsersMutations() {
  const queryClient = useQueryClient();
  const invalidate = () => invalidateUsersQueries(queryClient);

  const createUser = tsrClient.users.create.useMutation({ onSuccess: invalidate });
  const updateUser = tsrClient.users.update.useMutation({ onSuccess: invalidate });
  const inviteUser = tsrClient.users.invite.useMutation({ onSuccess: invalidate });
  const replaceUsers = tsrClient.users.bulkUpdate.useMutation({ onSuccess: invalidate });
  const deleteUser = tsrClient.users.delete.useMutation({ onSuccess: invalidate });
  const restoreUser = tsrClient.users.restore.useMutation({ onSuccess: invalidate });
  const bulkDeleteUsers = tsrClient.users.bulkDelete.useMutation({ onSuccess: invalidate });
  const bulkRestoreUsers = tsrClient.users.bulkRestore.useMutation({ onSuccess: invalidate });
  const resetPassword = tsrClient.users.resetPassword.useMutation({ onSuccess: invalidate });

  return {
    createUser: {
      ...createUser,
      mutate: (user: Record<string, unknown>, opts?: MutateOptions) =>
        createUser.mutate({ body: stripClientDerivedUserFields(user) }, opts),
      mutateAsync: async (user: Record<string, unknown>) => {
        const res = await createUser.mutateAsync({ body: stripClientDerivedUserFields(user) });
        assertContractOk(res, "Failed to create user");
        return res.body;
      },
    },
    updateUser: {
      ...updateUser,
      mutate: (input: { id: string; data: Record<string, unknown> }, opts?: MutateOptions) =>
        updateUser.mutate(
          { params: { id: input.id }, body: stripClientDerivedUserFields(input.data) },
          opts,
        ),
      mutateAsync: async (input: { id: string; data: Record<string, unknown> }) => {
        const res = await updateUser.mutateAsync({
          params: { id: input.id },
          body: stripClientDerivedUserFields(input.data),
        });
        assertContractOk(res, "Failed to update user");
        return res.body.user;
      },
    },
    inviteUser: {
      ...inviteUser,
      mutate: (user: Record<string, unknown>, opts?: MutateOptions) =>
        inviteUser.mutate({ body: stripClientDerivedUserFields(user) }, opts),
      mutateAsync: async (user: Record<string, unknown>) => {
        const res = await inviteUser.mutateAsync({ body: stripClientDerivedUserFields(user) });
        assertContractOk(res, "Failed to invite user");
        return res.body;
      },
    },
    replaceUsers: {
      ...replaceUsers,
      mutate: (users: WorkspaceUser[], opts?: MutateOptions) =>
        replaceUsers.mutate({ body: users }, opts),
      mutateAsync: async (users: WorkspaceUser[]) => {
        const res = await replaceUsers.mutateAsync({ body: users });
        assertContractOk(res, "Failed to update users");
        return res.body;
      },
    },
    deleteUser: {
      ...deleteUser,
      mutate: (id: string, opts?: MutateOptions) =>
        deleteUser.mutate({ params: { id }, body: {} }, opts),
      mutateAsync: async (id: string) => {
        const res = await deleteUser.mutateAsync({ params: { id }, body: {} });
        assertContractOk(res, "Failed to delete user");
        return res.body;
      },
    },
    restoreUser: {
      ...restoreUser,
      mutate: (id: string, opts?: MutateOptions) =>
        restoreUser.mutate({ params: { id }, body: {} }, opts),
      mutateAsync: async (id: string) => {
        const res = await restoreUser.mutateAsync({ params: { id }, body: {} });
        assertContractOk(res, "Failed to restore user");
        return res.body;
      },
    },
    bulkDeleteUsers: {
      ...bulkDeleteUsers,
      mutate: (ids: string[], opts?: MutateOptions) =>
        bulkDeleteUsers.mutate({ body: { ids } }, opts),
      mutateAsync: async (ids: string[]) => {
        const res = await bulkDeleteUsers.mutateAsync({ body: { ids } });
        assertContractOk(res, "Failed to delete users");
        return res.body;
      },
    },
    bulkRestoreUsers: {
      ...bulkRestoreUsers,
      mutate: (ids: string[], opts?: MutateOptions) =>
        bulkRestoreUsers.mutate({ body: { ids } }, opts),
      mutateAsync: async (ids: string[]) => {
        const res = await bulkRestoreUsers.mutateAsync({ body: { ids } });
        assertContractOk(res, "Failed to restore users");
        return res.body;
      },
    },
    resetPassword: {
      ...resetPassword,
      mutateAsync: async (input: { userId: string; temporaryPassword: string }) => {
        const response = await resetPassword.mutateAsync({
          params: { id: input.userId },
          body: { temporaryPassword: input.temporaryPassword },
        });
        assertContractOk(response, "");
        return response.body;
      },
    },
  };
}
