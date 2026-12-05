import { baseApi } from "../../store/baseApi";

export const rbacApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    // =========================
    // ROLES (/rbac)
    // =========================

    createRole: builder.mutation({
      query: (body) => ({
        url: "/rbac",
        method: "POST",
        body,
      }),
      invalidatesTags: ["Roles"],
    }),

    getRoles: builder.query({
      query: () => "/rbac",
      providesTags: ["Roles"],
    }),

    getRoleById: builder.query({
      query: (id) => `/rbac/${id}`,
      providesTags: ["Roles"],
    }),

    getRoleWithAccess: builder.query({
      query: (id) => `/rbac/${id}/access`,
      providesTags: (_res, _err, id) => [
        { type: "Roles", id },
        "RoleApps",
        "RolePermissions",
      ],
    }),

    updateRole: builder.mutation({
      query: ({ id, ...body }) => ({
        url: `/rbac/${id}`,
        method: "PATCH",
        body,
      }),
      invalidatesTags: (_result, error) => error ? [] : ["Roles", "RoleApps", "RolePermissions"],
    }),

    deleteRole: builder.mutation({
      query: (id) => ({
        url: `/rbac/${id}`,
        method: "DELETE",
      }),
      invalidatesTags: ["Roles", "RoleApps", "RolePermissions"],
    }),

    // =========================
    // PERMISSIONS (/permissions)
    // =========================

    createPermission: builder.mutation({
      query: (body) => ({
        url: "/permissions",
        method: "POST",
        body,
      }),
      invalidatesTags: ["Permissions"],
    }),

    getPermissions: builder.query({
      query: (resource) =>
        resource ? `/permissions?resource=${resource}` : "/permissions",
      providesTags: ["Permissions"],
    }),

    getPermissionById: builder.query({
      query: (id) => `/permissions/${id}`,
      providesTags: ["Permissions"],
    }),

    updatePermission: builder.mutation({
      query: ({ id, ...body }) => ({
        url: `/permissions/${id}`,
        method: "PATCH",
        body,
      }),
      invalidatesTags: ["Permissions"],
    }),

    deletePermission: builder.mutation({
      query: (id) => ({
        url: `/permissions/${id}`,
        method: "DELETE",
      }),
      invalidatesTags: ["Permissions"],
    }),

    // =========================
    // ROLE-PERMISSIONS
    // =========================

    grantPermissionToRole: builder.mutation({
      query: (body) => ({
        url: "/role-permissions",
        method: "POST",
        body,
      }),
      invalidatesTags: ["RolePermissions"],
    }),

    getPermissionPackages: builder.query({
      query: () => '/role-permissions/packages',
    }),
    applyPermissionPackage: builder.mutation({
      query: (body) => ({ url: '/role-permissions/packages/apply', method: 'POST', body }),
      invalidatesTags: ['RolePermissions'],
    }),

    bulkAssignPermissions: builder.mutation({
      query: (body) => ({
        url: "/role-permissions/bulk",
        method: "POST",
        body,
      }),
      invalidatesTags: ["RolePermissions"],
    }),

    getRolePermissions: builder.query({
      query: (roleId) =>
        roleId ? `/role-permissions?role_id=${roleId}` : "/role-permissions",
      providesTags: ["RolePermissions"],
    }),
    getRolePermissionMatrix: builder.query({
      query: () => "/role-permissions/matrix",
      providesTags: ["RolePermissions"],
    }),
    revokeRolePermission: builder.mutation({
      query: ({ roleId, permissionId }) => ({
        url: `/role-permissions/${roleId}/${permissionId}`,
        method: "DELETE",
      }),
      invalidatesTags: ["RolePermissions"],
    }),

    // =========================
    // ROLE-APPS
    // =========================

    grantAppToRole: builder.mutation({
      query: (body) => ({
        url: "/role-apps",
        method: "POST",
        body,
      }),
      invalidatesTags: ["RoleApps"],
    }),

    bulkAssignApps: builder.mutation({
      query: (body) => ({
        url: "/role-apps/bulk",
        method: "POST",
        body,
      }),
      invalidatesTags: ["RoleApps"],
    }),

    setRoleApps: builder.mutation({
      query: ({ roleId, app_codes, granted_by }) => ({
        url: `/role-apps/${roleId}`,
        method: "PUT",
        body: { app_codes, granted_by },
      }),
      invalidatesTags: ["RoleApps"],
    }),

    getRoleApps: builder.query({
      query: (roleId) =>
        roleId ? `/role-apps?role_id=${roleId}` : "/role-apps",
      providesTags: ["RoleApps"],
    }),

    getRoleAppMatrix: builder.query({
      query: () => "/role-apps/matrix",
      providesTags: ["RoleApps"],
    }),

    revokeRoleApp: builder.mutation({
      query: ({ roleId, appCode }) => ({
        url: `/role-apps/${roleId}/${appCode}`,
        method: "DELETE",
      }),
      invalidatesTags: ["RoleApps"],
    }),

    // =========================
    // NAMED ACCESS LEVELS (/role-access)
    // =========================
    getRoleAccessCatalogue: builder.query({
      query: () => "/role-access/catalogue",
      providesTags: ["RolePermissions"],
    }),
    getRoleAccess: builder.query({
      query: (roleId) => `/role-access/${roleId}`,
      providesTags: (_r, _e, roleId) => [{ type: "RolePermissions", id: roleId }, "RolePermissions"],
    }),
    getAppRoleAccess: builder.query({
      query: (code) => `/role-access/app/${code}`,
      providesTags: ["RolePermissions"],
    }),
    setFrontendRouteRestriction: builder.mutation({
      query: ({ roleId, pattern, restricted }) => ({
        url: `/role-access/${roleId}/frontend-routes`,
        method: "PATCH",
        body: { pattern, restricted },
      }),
      invalidatesTags: (_result, error, { roleId }) =>
        error ? [] : [{ type: "RolePermissions", id: roleId }],
    }),
    setRoleAccess: builder.mutation({
      query: ({ roleId, apps, parts, source_role_id }) => ({
        url: `/role-access/${roleId}`,
        method: "PUT",
        body: { apps, parts, source_role_id },
      }),
      invalidatesTags: ["RolePermissions", "RoleApps", "Roles"],
    }),
    setLauncherApp: builder.mutation({
      query: ({ roleId, code, enabled }) => ({
        url: `/role-access/${roleId}/launcher/${code}`,
        method: "PATCH",
        body: { enabled },
      }),
      invalidatesTags: (_result, error, { roleId }) =>
        error ? [] : [{ type: "RolePermissions", id: roleId }, "RoleApps"],
    }),
    setDocumentTypeAccess: builder.mutation({
      query: ({ roleId, typeId, level }) => ({
        url: `/role-access/${roleId}/document-types/${typeId}`,
        method: "PATCH",
        body: { level },
      }),
      invalidatesTags: (_result, error, { roleId }) =>
        error ? [] : [{ type: "RolePermissions", id: roleId }],
    }),
  }),
  overrideExisting: false,
});

// =========================
// EXPORT HOOKS
// =========================

export const {
  // roles
  useCreateRoleMutation,
  useGetRolesQuery,
  useGetRoleByIdQuery,
  useGetRoleWithAccessQuery,
  useUpdateRoleMutation,
  useDeleteRoleMutation,

  // permissions
  useCreatePermissionMutation,
  useGetPermissionsQuery,
  useGetPermissionByIdQuery,
  useUpdatePermissionMutation,
  useDeletePermissionMutation,
  useGetRolePermissionMatrixQuery,

  // role-permissions
  useGrantPermissionToRoleMutation,
  useGetPermissionPackagesQuery,
  useApplyPermissionPackageMutation,
  useBulkAssignPermissionsMutation,
  useGetRolePermissionsQuery,
  useRevokeRolePermissionMutation,

  // role-apps
  useGrantAppToRoleMutation,
  useBulkAssignAppsMutation,
  useSetRoleAppsMutation,
  useGetRoleAppsQuery,
  useGetRoleAppMatrixQuery,
  useRevokeRoleAppMutation,

  // access levels
  useGetRoleAccessCatalogueQuery,
  useGetRoleAccessQuery,
  useGetAppRoleAccessQuery,
  useSetFrontendRouteRestrictionMutation,
  useSetRoleAccessMutation,
  useSetLauncherAppMutation,
  useSetDocumentTypeAccessMutation,
} = rbacApi;
