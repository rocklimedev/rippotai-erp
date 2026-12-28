// Document workspaces for purchase orders, work orders, delivery challans and
// quotations. Mirrors the BOQ workspace: summary, detail, activity, approval
// revisions, the submit / approve / return workflow, and Excel export.
// Backend: /workspaces/<resource>/… (see backend document-workspace module).

import { baseApi } from '../../store/baseApi';

export const WORKSPACE_RESOURCES = {
  'purchase-order': 'purchase-orders',
  'work-order': 'work-orders',
  'delivery-challan': 'delivery-challans',
  quotation: 'procurement-quotations',
};

export const WORKSPACE_ACTIONS = ['submit', 'approve', 'return'];

// Existing procurement list/detail caches that a workflow step can change.
const RELATED_TAGS = {
  'purchase-order': ['PurchaseOrders'],
  'work-order': ['WorkOrders'],
  'delivery-challan': ['DeliveryChallans'],
  quotation: ['Quotation', 'QuotationDashboard'],
};

const base = (docType) => {
  const resource = WORKSPACE_RESOURCES[docType];
  if (!resource) throw new Error(`Unknown document workspace "${docType}"`);
  return `/workspaces/${resource}`;
};

export const documentWorkspaceApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getWorkspaceSummary: builder.query({
      query: ({ docType, projectId }) => ({
        url: `${base(docType)}/summary`,
        params: projectId ? { project_id: projectId } : undefined,
      }),
      providesTags: (result, error, { docType }) => [
        { type: 'DocumentWorkspace', id: `summary-${docType}` },
      ],
    }),

    getWorkspaceDocument: builder.query({
      query: ({ docType, id }) => `${base(docType)}/${id}`,
      providesTags: (result, error, { docType, id }) => [
        { type: 'DocumentWorkspace', id: `${docType}-${id}` },
      ],
    }),

    getWorkspaceActivity: builder.query({
      query: ({ docType, id }) => `${base(docType)}/${id}/activity`,
      providesTags: (result, error, { docType, id }) => [
        { type: 'DocumentWorkspace', id: `activity-${docType}-${id}` },
      ],
    }),

    getWorkspaceRevisions: builder.query({
      query: ({ docType, id }) => `${base(docType)}/${id}/revisions`,
      providesTags: (result, error, { docType, id }) => [
        { type: 'DocumentWorkspace', id: `revisions-${docType}-${id}` },
      ],
    }),

    runWorkspaceStep: builder.mutation({
      query: ({ docType, id, action, note }) => {
        if (!WORKSPACE_ACTIONS.includes(action)) {
          throw new Error(`Unknown workspace action "${action}"`);
        }
        return {
          url: `${base(docType)}/${id}/${action}`,
          method: 'POST',
          body: note ? { note } : {},
        };
      },
      invalidatesTags: (result, error, { docType, id }) => [
        { type: 'DocumentWorkspace', id: `${docType}-${id}` },
        { type: 'DocumentWorkspace', id: `summary-${docType}` },
        { type: 'DocumentWorkspace', id: `activity-${docType}-${id}` },
        { type: 'DocumentWorkspace', id: `revisions-${docType}-${id}` },
        ...(RELATED_TAGS[docType] ?? []),
      ],
    }),

    downloadWorkspaceExcel: builder.query({
      query: ({ docType, id }) => ({
        url: `${base(docType)}/${id}/export/excel`,
        responseHandler: (response) => response.blob(),
      }),
    }),
  }),
});

export const {
  useGetWorkspaceSummaryQuery,
  useGetWorkspaceDocumentQuery,
  useGetWorkspaceActivityQuery,
  useGetWorkspaceRevisionsQuery,
  useRunWorkspaceStepMutation,
  useLazyDownloadWorkspaceExcelQuery,
} = documentWorkspaceApi;
