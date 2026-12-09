import { baseApi } from '@/store/baseApi';

export const { useGetContractTemplatesQuery, useSaveContractTemplateMutation } =
  baseApi.injectEndpoints({
    endpoints: (builder) => ({
      getContractTemplates: builder.query({
        query: (kind) => `/contract-templates/${kind}`,
        providesTags: (_result, _error, kind) => [{ type: 'ContractTemplates', id: kind }],
      }),
      saveContractTemplate: builder.mutation({
        query: ({ kind, name, file }) => {
          const body = new FormData();
          body.append('name', name);
          body.append('file', file);
          return { url: `/contract-templates/${kind}`, method: 'POST', body };
        },
        invalidatesTags: (_result, error, { kind }) =>
          error ? [] : [{ type: 'ContractTemplates', id: kind }],
      }),
    }),
  });
