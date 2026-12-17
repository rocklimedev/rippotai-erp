import { baseApi } from '@/store/baseApi';
import { canOpenApp, canUseDocumentRoute } from '@/lib/permissions';

const url = '/auth/me/shortcuts';
const tag = (id) => [{ type: 'SidebarShortcuts', id }];
const api = baseApi.enhanceEndpoints({ addTagTypes: ['SidebarShortcuts'] }).injectEndpoints({
  endpoints: (builder) => ({
    myShortcuts: builder.query({
      query: () => url,
      providesTags: (_, __, userId) => tag(userId),
      keepUnusedDataFor: 0,
    }),
    saveMyShortcuts: builder.mutation({
      query: ({ ids }) => ({ url, method: 'PATCH', body: { ids } }),
      invalidatesTags: (_, error, { userId }) => (error ? [] : tag(userId)),
    }),
    saveShortcutVisit: builder.mutation({
      query: ({ kind, to, label }) => ({
        url: url + '/visit',
        method: 'PATCH',
        body: { kind, to, label },
      }),
      async onQueryStarted({ userId }, { dispatch, queryFulfilled }) {
        try {
          const { data } = await queryFulfilled;
          dispatch(
            api.util.updateQueryData('myShortcuts', userId, (draft) => {
              draft.history = data;
            }),
          );
        } catch {
          // Tracking is best effort. Keep the last successfully saved links.
        }
      },
    }),
    saveShortcutProject: builder.mutation({
      query: ({ id, label }) => ({ url: url + '/project', method: 'PATCH', body: { id, label } }),
      invalidatesTags: (_, error, { userId }) => (error ? [] : tag(userId)),
    }),
  }),
});

export const {
  useSaveShortcutVisitMutation,
  useSaveMyShortcutsMutation,
  useSaveShortcutProjectMutation,
} = api;

export function useAccountShortcuts(user) {
  const result = api.useMyShortcutsQuery(user?.id, {
    skip: !user?.id,
    refetchOnMountOrArgChange: true,
    refetchOnFocus: true,
  });
  const project = result.currentData?.project;
  const to = project && '/projects/' + project.id;
  return {
    ...result,
    project:
      to && canOpenApp(user, 'projects') && canUseDocumentRoute(user, to)
        ? { ...project, to }
        : null,
  };
}
