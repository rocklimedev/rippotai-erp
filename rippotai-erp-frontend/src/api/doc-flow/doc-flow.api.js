// Shared review workflow + revisions for every flow document (DocumentListPage).
import { baseApi } from '../../store/baseApi';
import { documentUploadTags } from '../documents/document.api';

const recordTags = {
  boq: 'BOQ',
  document: 'Document',
  drawing: 'Drawing',
  'payment-schedule': 'PaymentSchedule',
  'project-planner': 'ProjectPlanner',
};
const commandCenterReviewTypes = new Set(['payment-schedule', 'project-planner']);

export const docFlowApi = baseApi
  .enhanceEndpoints({ addTagTypes: ['DocReviews', 'DocComments', 'MyApprovals', 'ApprovalQueue', 'MySubmissions'] })
  .injectEndpoints({
    endpoints: (builder) => ({
      getDocComments: builder.query({
        query: ({ type, id }) => `/document-reviews/comments/${type}/${id}`,
        providesTags: (_result, _error, { type, id }) => [
          { type: 'DocComments', id: `${type}:${id}` },
        ],
      }),
      addDocComment: builder.mutation({
        query: ({ type, id, comment, parentId }) => ({
          url: `/document-reviews/comments/${type}/${id}`,
          method: 'POST',
          body: { comment, parent_id: parentId },
        }),
        invalidatesTags: (result, _error, { type, id }) =>
          result ? [{ type: 'DocComments', id: `${type}:${id}` }] : [],
      }),
      getDocMeta: builder.query({
        query: (type) => ({ url: '/document-reviews/meta', params: { entity_type: type } }),
        providesTags: (r, e, type) => [{ type: 'DocReviews', id: `meta:${type}` }],
      }),
      getDocRows: builder.query({
        query: (type) => ({ url: '/document-reviews/rows', params: { entity_type: type } }),
        providesTags: (r, e, type) => [{ type: 'DocReviews', id: `rows:${type}` }],
      }),
      getDocCapabilities: builder.query({
        query: (target) => ({
          url: '/document-reviews/capabilities',
          params:
            typeof target === 'string'
              ? { entity_type: target }
              : { entity_type: target.type, entity_id: target.id },
        }),
        providesTags: ['ApprovalQueue'],
      }),
      getDocReviews: builder.query({
        query: ({ type, id }) => ({
          url: '/document-reviews',
          params: { entity_type: type, entity_id: id },
        }),
        providesTags: (r, e, { type, id }) => [
          'ApprovalQueue',
          { type: 'DocReviews', id: `${type}:${id}` },
        ],
      }),
      getDocRevision: builder.query({
        query: ({ type, snapshotId }) => ({
          url: `/document-reviews/revisions/${snapshotId}`,
          params: { entity_type: type },
        }),
      }),
      getDocExisting: builder.query({
        query: ({ type, projectId }) => ({
          url: '/document-reviews/existing',
          params: { entity_type: type, project_id: projectId },
        }),
        keepUnusedDataFor: 0,
      }),
      // Make an earlier revision current again (the current state is kept as a revision).
      restoreDocRevision: builder.mutation({
        query: ({ type, snapshotId }) => ({
          url: `/document-reviews/revisions/${snapshotId}/restore`,
          method: 'POST',
          params: { entity_type: type },
        }),
        invalidatesTags: (r, e, { type, id }) => [
          { type: 'DocReviews', id: `meta:${type}` },
          { type: 'DocReviews', id: `${type}:${id}` },
          { type: 'DocReviews', id: `rows:${type}` },
        ],
      }),
      reviewDocument: builder.mutation({
        query: (body) => ({ url: '/document-reviews', method: 'POST', body }),
        invalidatesTags: (r, e, { entity_type, entity_id }) => [
          ...(r && recordTags[entity_type] ? [recordTags[entity_type]] : []),
          ...(r && entity_type === 'drawing' ? ['DrawingRevision', ...documentUploadTags] : []),
          ...(r && commandCenterReviewTypes.has(entity_type)
            ? ['CommandCenterProjectPhases', 'CommandCenterDocuments']
            : []),
          ...(r ? ['DocumentHub', 'Leads'] : []),
          'MyApprovals',
          'MySubmissions',
          'ApprovalQueue',
          { type: 'DocReviews', id: `meta:${entity_type}` },
          { type: 'DocReviews', id: `${entity_type}:${entity_id}` },
        ],
      }),
      submitDocument: builder.mutation({
        query: ({ type, id }) => ({
          url: `/document-reviews/submit/${encodeURIComponent(type)}/${encodeURIComponent(id)}`,
          method: 'POST',
        }),
        invalidatesTags: (result, error, { type, id }) =>
          result
            ? [
                'MyApprovals',
                'MySubmissions',
                'ApprovalQueue',
                'DocumentHub',
                ...(commandCenterReviewTypes.has(type) ? ['CommandCenterProjectPhases', 'CommandCenterDocuments'] : []),
                { type: 'DocReviews', id: `meta:${type}` },
                { type: 'DocReviews', id: `${type}:${id}` },
              ]
            : [],
      }),
    }),
  });

export const {
  useGetDocCommentsQuery,
  useAddDocCommentMutation,
  useGetDocMetaQuery,
  useGetDocCapabilitiesQuery,
  useGetDocRowsQuery,
  useGetDocReviewsQuery,
  useGetDocRevisionQuery,
  useLazyGetDocRevisionQuery,
  useRestoreDocRevisionMutation,
  useLazyGetDocExistingQuery,
  useReviewDocumentMutation,
  useSubmitDocumentMutation,
} = docFlowApi;
