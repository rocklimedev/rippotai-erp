// My approvals: documents waiting for the current user's review (all types).
import { baseApi } from '../../store/baseApi';
import { usePollingInterval } from '@/hooks/use-polling-interval';

export const approvalsApi = baseApi
  .enhanceEndpoints({ addTagTypes: ['MyApprovals', 'ApprovalQueue', 'MySubmissions'] })
  .injectEndpoints({
    endpoints: (builder) => ({
      getMyApprovals: builder.query({
        query: () => ({ url: '/document-reviews/pending' }),
        providesTags: [{ type: 'MyApprovals', id: 'list' }],
      }),
      getMyApprovalsCount: builder.query({
        query: () => ({ url: '/document-reviews/pending/count' }),
        providesTags: [{ type: 'MyApprovals', id: 'count' }],
      }),
      getMySubmissions: builder.query({
        query: () => ({ url: '/document-reviews/submissions' }),
        providesTags: ['MySubmissions'],
      }),
      getApprovalQueue: builder.query({
        query: () => '/approval-queue',
        providesTags: ['ApprovalQueue'],
      }),
      setApprovalRule: builder.mutation({
        query: ({ type, ...body }) => ({
          url: `/approval-queue/rules/${encodeURIComponent(type)}`,
          method: 'PUT',
          body,
        }),
        invalidatesTags: (result) => (result ? ['ApprovalQueue', 'MyApprovals'] : []),
      }),
    }),
  });

export const {
  useGetMyApprovalsQuery,
  useGetMyApprovalsCountQuery,
  useGetMySubmissionsQuery,
  useGetApprovalQueueQuery,
  useSetApprovalRuleMutation,
} = approvalsApi;

/** Waiting-approvals count for badges; null while unknown or without access. */
export function useMyApprovalsCount(skip) {
  const pollingInterval = usePollingInterval(60_000, !skip);
  const { data, isError } = useGetMyApprovalsCountQuery(undefined, {
    skip,
    pollingInterval,
    refetchOnFocus: true,
    refetchOnMountOrArgChange: 60,
  });
  if (isError || data?.count == null) return null;
  return Number(data.count) || 0;
}

// Where each document type opens (same targets as its list page).
const VIEW = {
  'client-brief': (r) => `/crm/brief/${r.id}`,
  'scope-of-work': (r) => `/crm/scope-of-work/${r.id}`,
  'procurement-sheet': (r) => `/procurement/material-procurement/${r.id}`,
  boq: (r) => `/ledger/boq/${r.id}/preview`,
  quotation: (r) => `/procurement/quotations/${r.id}`,
  'purchase-order': (r) => `/procurement/purchase-orders/${r.id}`,
  'work-order': (r) => `/procurement/work-order/${r.id}`,
  checklist: (r) =>
    `/site-operations/checklists/workspace?${new URLSearchParams({ projectId: r.project_id || '', checklistId: r.id, view: '1' })}`,
  document: (r) => `/projects/documents/${r.id}`,
  'payment-schedule': (r) => `/ledger/payment-schedule/${r.id}`,
  'plan-of-action': (r) => `/crm/plan-of-action/${r.id}`,
  'budget-guide': (r) => `/ledger/budget-guides/${r.id}`,
  'budget-estimate': (r) => `/ledger/budget-estimate/${r.id}`,
  'site-recce': (r) => `/crm/recce/${r.id}`,
  'project-planner': (r) => `/projects/planner/${r.id}`,
  'business-proposal': (r) => `/crm/business-proposal/${r.id}`,
  'vendor-comparison': (r) => `/procurement/vendors/rate-comparison/${r.id}`,
  'delivery-challan': (r) => `/procurement/delivery-challans/${r.id}`,
  'snag-list': (r) => `/site-operations/snag-lists/${r.id}`,
  'daily-site-report': (r) => `/site-operations/daily-reports/${r.id}`,
  'admin-dpr': (r) => `/site-operations/admin-dpr/${r.id}`,
  drawing: (r) => `/design-studio/${r.id}`,
};

export const approvalPath = (r) => VIEW[r.type]?.(r) || null;
