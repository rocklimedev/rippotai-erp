import { baseApi } from '../../store/baseApi';
import { documentUploadTags } from './document.api';

export const drawingApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getDrawingRedlines: builder.query({
      query: ({ id, revisionId }) => `/drawings/${id}/revisions/${revisionId}/redlines`,
      transformResponse: (response) => response.data ?? response,
      providesTags: (_data, _error, { revisionId }) => [
        { type: 'DrawingRevision', id: `redlines-${revisionId}` },
      ],
    }),
    saveDrawingRedlines: builder.mutation({
      query: ({ id, revisionId, strokes }) => ({
        url: `/document-reviews/drawing/${id}/revisions/${revisionId}/redlines`,
        method: 'POST',
        body: { strokes },
      }),
      invalidatesTags: (_data, error, { revisionId }) =>
        error ? [] : [{ type: 'DrawingRevision', id: `redlines-${revisionId}` }],
    }),
    notifyDrawingCategory: builder.mutation({
      query: ({ projectId, typeId }) => ({
        url: `/drawings/projects/${projectId}/categories/${typeId}/notify`,
        method: 'POST',
      }),
      transformResponse: (response) => response.data ?? response,
    }),
    getDrawingAreas: builder.query({
      query: (projectId) => `/drawings/projects/${projectId}/areas`,
      providesTags: (_result, _error, projectId) => [
        { type: 'ProjectLocation', id: `PROJECT-${projectId}` },
      ],
    }),
    getDocumentAreas: builder.query({
      query: (projectId) => `/documents/projects/${projectId}/areas`,
      providesTags: (_result, _error, projectId) => [
        { type: 'ProjectLocation', id: `PROJECT-${projectId}` },
      ],
    }),
    approveDrawing: builder.mutation({
      query: (id) => ({ url: `/drawings/${id}/approve`, method: 'POST' }),
      invalidatesTags: (result, error) =>
        error ? [] : ['Drawing', 'DrawingRevision', ...documentUploadTags],
    }),
    issueDrawingForConstruction: builder.mutation({
      query: ({ drawingId, revisionId }) => ({
        url: `/drawings/${drawingId}/revisions/${revisionId}/issue-for-construction`,
        method: 'POST',
      }),
      invalidatesTags: (_result, error) =>
        error ? [] : ['Drawing', 'DrawingRevision', ...documentUploadTags],
    }),
    // =========================================================
    // Get all drawings (optionally filtered by projectId,
    // discipline, status, phaseCode)
    // GET /drawings
    // =========================================================
    getDrawings: builder.query({
      query: (params = {}) => {
        const { projectId, discipline, status, phaseCode } = params || {};

        return {
          url: '/drawings',
          params: {
            ...(projectId ? { projectId } : {}),
            ...(discipline ? { discipline } : {}),
            ...(status ? { status } : {}),
            ...(phaseCode ? { phaseCode } : {}),
          },
        };
      },
      transformResponse: (response) =>
        [response, response?.data, response?.items].find(Array.isArray) ?? [],
      providesTags: (result) =>
        result
          ? [
              ...result.map(({ id }) => ({
                type: 'Drawing',
                id,
              })),
              { type: 'Drawing', id: 'LIST' },
            ]
          : [{ type: 'Drawing', id: 'LIST' }],
    }),

    // =========================================================
    // Get single drawing
    // GET /drawings/:id
    // =========================================================
    getDrawingById: builder.query({
      query: (id) => ({ url: `/drawings/${id}`, cache: 'no-store' }),
      providesTags: (result, error, id) => [{ type: 'Drawing', id }],
    }),

    // =========================================================
    // Create drawing
    // POST /drawings
    // =========================================================
    createDrawing: builder.mutation({
      query: (data) => ({
        url: '/drawings',
        method: 'POST',
        body: data,
      }),
      invalidatesTags: [{ type: 'Drawing', id: 'LIST' }],
    }),

    // =========================================================
    // Update drawing
    // PATCH /drawings/:id
    // =========================================================
    updateDrawing: builder.mutation({
      query: ({ id, data }) => ({
        url: `/drawings/${id}`,
        method: 'PATCH',
        body: data,
      }),
      invalidatesTags: (result, error, { id }) => [
        ...documentUploadTags,
        { type: 'Drawing', id },
        { type: 'Drawing', id: 'LIST' },
      ],
    }),

    // =========================================================
    // Delete drawing
    // DELETE /drawings/:id
    // =========================================================
    deleteDrawing: builder.mutation({
      query: (id) => ({
        url: `/drawings/${id}`,
        method: 'DELETE',
      }),
      invalidatesTags: (result, error, id) => [
        { type: 'Drawing', id },
        { type: 'Drawing', id: 'LIST' },
      ],
    }),

    // =========================================================
    // Add revision
    // POST /drawings/:id/revisions
    //
    // multipart/form-data
    // =========================================================
    addDrawingRevision: builder.mutation({
      query: ({ id, data, file }) => {
        const formData = new FormData();

        Object.entries(data || {}).forEach(([key, value]) => {
          if (value !== undefined && value !== null) {
            formData.append(key, String(value));
          }
        });

        if (file) {
          formData.append('file', file);
        }

        return {
          url: `/drawings/${id}/revisions`,
          method: 'POST',
          body: formData,
        };
      },
      invalidatesTags: (result, error, { id }) => [
        ...documentUploadTags,
        { type: 'Drawing', id },
        { type: 'Drawing', id: 'LIST' },
        { type: 'DrawingRevision', id: `DRAWING-${id}` },
        { type: 'RecordContext', id: `drawing:${id}` },
        { type: 'DocReviews', id: `drawing:${id}` },
      ],
    }),

    // =========================================================
    // Get drawing revisions
    // GET /drawings/:id/revisions
    // =========================================================
    getDrawingRevisions: builder.query({
      query: (drawingId) => `/drawings/${drawingId}/revisions`,
      providesTags: (result, error, drawingId) =>
        result
          ? [
              ...result.map(({ id }) => ({
                type: 'DrawingRevision',
                id,
              })),
              {
                type: 'DrawingRevision',
                id: `DRAWING-${drawingId}`,
              },
            ]
          : [
              {
                type: 'DrawingRevision',
                id: `DRAWING-${drawingId}`,
              },
            ],
    }),

    // =========================================================
    // Download revision
    // GET /drawings/:id/revisions/:revisionId/download
    // =========================================================
    downloadDrawingRevision: builder.query({
      query: ({ drawingId, revisionId }) => ({
        url: `/drawings/${drawingId}/revisions/${revisionId}/download`,
        responseHandler: (response) => response.blob(),
      }),
    }),

    // =========================================================
    // Delete revision
    // DELETE /drawings/:id/revisions/:revisionId
    // =========================================================
    deleteDrawingRevision: builder.mutation({
      query: ({ drawingId, revisionId }) => ({
        url: `/drawings/${drawingId}/revisions/${revisionId}`,
        method: 'DELETE',
      }),
      invalidatesTags: (result, error, { drawingId, revisionId }) => [
        { type: 'Drawing', id: drawingId },
        {
          type: 'DrawingRevision',
          id: revisionId,
        },
        {
          type: 'DrawingRevision',
          id: `DRAWING-${drawingId}`,
        },
      ],
    }),
  }),

  overrideExisting: false,
});

export const {
  useIssueDrawingForConstructionMutation,
  useApproveDrawingMutation,
  useNotifyDrawingCategoryMutation,
  useGetDrawingRedlinesQuery,
  useSaveDrawingRedlinesMutation,
  useGetDrawingsQuery,
  useGetDrawingByIdQuery,
  useCreateDrawingMutation,
  useUpdateDrawingMutation,
  useGetDrawingAreasQuery,
  useGetDocumentAreasQuery,
  useDeleteDrawingMutation,
  useAddDrawingRevisionMutation,
  useGetDrawingRevisionsQuery,
  useLazyDownloadDrawingRevisionQuery,
  useDeleteDrawingRevisionMutation,
} = drawingApi;
