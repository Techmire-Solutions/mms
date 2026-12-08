import { USER_STATUS_REGISTRY, type SystemUser } from "@mms/contracts";
import { SEMANTIC_BADGE } from "@mms/fe-core/ui/semanticTone";
import type {
  EntityDescriptor,
  FieldBadgeConfig,
} from "@mms/fe-core/components/entityRegistryTypes";
import { createEntityDescriptor } from "@mms/fe-core/components/entityDescriptorFactory";

/**
 * Badge configs derived from the shared USER_STATUS_REGISTRY — never re-declared
 * per surface.
 *
 * `labelKey` is resolved by the renderer through `t()`. The previous literals
 * ("On"/"Off"/"Active") were English text baked into a static descriptor, so any
 * descriptor-driven surface would have shown them in ar/ur/fa.
 */
const userStatusBadgeMap: Record<string, FieldBadgeConfig> = Object.fromEntries(
  USER_STATUS_REGISTRY.map((status) => [
    status.id,
    {
      labelKey: `users.status.${status.id}`,
      tone: status.badgeVariant,
      className: SEMANTIC_BADGE[status.badgeVariant],
    },
  ]),
);

const twoFactorBadgeMap: Record<string, FieldBadgeConfig> = {
  true: { labelKey: "users.twoFactorOn", tone: "success", className: SEMANTIC_BADGE.success },
  false: { labelKey: "users.twoFactorOff", tone: "muted", className: SEMANTIC_BADGE.muted },
};

/**
 * Users module SSOT descriptor.
 *
 * Card metadata consumes this via columns-from-descriptor mode in
 * `UserCardMetadata` — values are rendered by `renderUserWorkColumnValue`
 * because role/status/2FA badge labels require runtime translation and
 * workspace roles, which the static descriptor render path cannot localize.
 */
export const usersEntityDescriptor: EntityDescriptor<SystemUser> =
  createEntityDescriptor<SystemUser>({
    entityType: "users",
    singularLabel: "User",
    pluralLabel: "Users",
    idField: "id",
    titleField: "name",
    fields: [
      {
        key: "name",
        label: "User",
        labelKey: "users.colUser",
        type: "text",
        sortable: true,
        defaultVisibleInTable: true,
        tableOrder: 10,
        fixed: true,
        cardSlot: "hidden",
        drawerSection: "basic",
        drawerOrder: 10,
      },
      {
        key: "email",
        label: "Email",
        labelKey: "users.fieldContactEmail",
        type: "text",
        sortable: false,
        defaultVisibleInTable: false,
        tableOrder: 15,
        // The card header already renders the email as its subtitle; adding it to
        // the card grid too would duplicate it.
        showInCardGrid: false,
        cardSlot: "hidden",
        drawerSection: "basic",
        drawerOrder: 15,
        accessor: (user) => user.loginEmail || user.email || "",
      },
      {
        key: "role",
        label: "Role",
        labelKey: "users.colRole",
        type: "badge",
        sortable: true,
        defaultVisibleInTable: true,
        tableOrder: 20,
        cardSlot: "meta",
        drawerSection: "role",
        drawerOrder: 20,
        accessor: (user) => user.role,
      },
      {
        key: "status",
        label: "Status",
        labelKey: "users.colStatus",
        type: "status",
        sortable: true,
        defaultVisibleInTable: true,
        tableOrder: 30,
        cardSlot: "meta",
        drawerSection: "basic",
        drawerOrder: 30,
        badgeVariantMap: userStatusBadgeMap,
      },
      {
        key: "lastLogin",
        label: "Last Login",
        labelKey: "users.colLastLogin",
        type: "date",
        sortable: true,
        defaultVisibleInTable: true,
        tableOrder: 40,
        cardSlot: "meta",
        drawerSection: "basic",
        drawerOrder: 40,
        accessor: (user) => user.lastLogin,
      },
      {
        key: "created",
        label: "Created",
        labelKey: "users.colCreated",
        type: "text",
        sortable: true,
        defaultVisibleInTable: true,
        tableOrder: 50,
        cardSlot: "meta",
        drawerSection: "basic",
        drawerOrder: 50,
        accessor: (user) => user.createdDate,
      },
      {
        key: "twoFactor",
        label: "Two-Factor",
        labelKey: "users.col2fa",
        type: "badge",
        sortable: false,
        defaultVisibleInTable: true,
        tableOrder: 60,
        cardSlot: "meta",
        drawerSection: "security",
        drawerOrder: 60,
        accessor: (user) => user.twoFactorEnabled,
        badgeVariantMap: twoFactorBadgeMap,
      },
    ],
  });
