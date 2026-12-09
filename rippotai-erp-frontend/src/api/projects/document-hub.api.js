import { baseApi } from '../../store/baseApi';
import { documentUploadTags } from '../documents/document.api';

// Project › Documents: per flow document, does the project have one, latest
// version / status / last edit (GET /projects/:id/document-hub).
export const documentHubApi = baseApi
  .enhanceEndpoints({ addTagTypes: ['DocumentHub'] })
  .injectEndpoints({
    endpoints: (builder) => ({
      getSequenceRecord: builder.query({
        query: ({ projectId, key }) => ({
          url: `/projects/${projectId}/document-hub`,
          params: { key },
        }),
        providesTags: (_r, _e, { projectId }) => [
          { type: 'DocumentHub', id: projectId },
          ...documentUploadTags,
          'Drawing',
        ],
      }),
      getDocumentHub: builder.query({
        query: (projectId) => `/projects/${projectId}/document-hub`,
        // Any document / drawing change refreshes the hub.
        providesTags: (r, e, projectId) => [
          'DocumentHub',
          { type: 'DocumentHub', id: projectId },
          ...documentUploadTags,
          'Drawing',
          { type: 'Drawing', id: 'LIST' },
          'ProjectBriefs',
          'SiteRecces',
          'ScopeOfWork',
          'PaymentSchedule',
          'PlanOfActions',
          'ProjectPlanner',
          'RateComparison',
          'MaterialProcurement',
          'BOQ',
          'PurchaseOrders',
          'WorkOrders',
          'DeliveryChallans',
        ],
      }),
      getProjectPendingWork: builder.query({
        query: (projectId) => `/projects/${projectId}/pending-work`,
        providesTags: (r, e, projectId) => [{ type: 'DocumentHub', id: projectId }],
      }),
    }),
  });

export const {
  useGetDocumentHubQuery,
  useGetProjectPendingWorkQuery,
  useGetSequenceRecordQuery,
  useLazyGetSequenceRecordQuery,
} = documentHubApi;
