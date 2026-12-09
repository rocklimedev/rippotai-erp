import DestructiveActionMenu from '@/components/record-context/DestructiveActionMenu';
import { useGetDocCapabilitiesQuery } from '@/api/doc-flow/doc-flow.api';
import { appConfirm } from '@/lib/app-dialog';
import RecordContext from '@/components/record-context/RecordContext';
import VersionHistory from '@/components/record-context/VersionHistory';
import { useRecordInfo } from '@/components/record-context/useRecordInfo';
import { useParams, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { Edit3, Download, CheckCircle2, FileText } from 'lucide-react';
import { Page, PageHeader, Button, EmptyState } from '@/components/inos';
import { useDocumentPdf } from '@/hooks/use-document-pdf';
import DocumentPdfPreview from '@/components/print-document/DocumentPdfPreview';
import {
  useGetPlanOfActionQuery,
  useDeletePlanOfActionMutation,
  usePublishPlanOfActionMutation,
} from '../../api/documents/plan-of-actions.api';

export function PlanOfActionView() {
  const { id } = useParams();
  const recordInfo = useRecordInfo('plan-of-action', id);
  const nav = useNavigate();
  const { data: poa, isFetching, isError } = useGetPlanOfActionQuery(id, { skip: !id });
  const pdf = useDocumentPdf('/plan-of-actions', id, poa, 'Plan of Action');
  const [deletePlanOfAction, { isLoading: deleting }] = useDeletePlanOfActionMutation();
  const { data: approval } = useGetDocCapabilitiesQuery(
    { type: 'plan-of-action', id },
    { skip: !id },
  );
  const [publishPlanOfAction, { isLoading: publishing }] = usePublishPlanOfActionMutation();

  const crumbs = [
    { label: 'CRM', to: '/crm' },
    { label: 'Plans of action', to: '/crm/plan-of-action/all' },
    { label: 'Plan' },
  ];

  const removePlan = async () => {
    if (
      !(await appConfirm('This permanently removes the plan of action.', {
        title: 'Delete plan of action?',
        confirmLabel: 'Delete plan of action',
        tone: 'danger',
      }))
    )
      return;
    try {
      await deletePlanOfAction(id).unwrap();
      toast.success('Plan of Action deleted');
      nav('/crm/plan-of-action/all');
    } catch (e) {
      toast.error(e?.data?.detail || e?.data?.message || 'Failed to delete');
    }
  };
  const publishPlan = async () => {
    if (!(await appConfirm('Publish this Plan of Action? The client will be able to view it.')))
      return;
    try {
      await publishPlanOfAction(id).unwrap();
      toast.success('Plan of Action published');
    } catch (e) {
      toast.error(e?.data?.detail || e?.data?.message || 'Failed to publish');
    }
  };

  if (isFetching && !poa)
    return (
      <Page>
        <PageHeader crumbs={crumbs} title="Plan of action" subtitle="Loading…" />
      </Page>
    );
  if (isError || !poa)
    return (
      <Page>
        <PageHeader crumbs={crumbs} title="Plan of action" />
        <div className="inos-card">
          <EmptyState
            icon={FileText}
            title="Plan of action not found"
            text="It may have been deleted, or you don't have access to it."
          />
        </div>
      </Page>
    );

  const projectName = poa.project?.name || 'Project';

  return (
    <Page>
      <PageHeader
        info={recordInfo}
        crumbs={crumbs}
        title={projectName}
        actions={
          <>
            <DestructiveActionMenu
              label="Delete plan of action"
              onSelect={removePlan}
              disabled={deleting}
            />
            <Button
              variant="secondary"
              icon={Edit3}
              onClick={() => nav(`/crm/forms/plan-of-action/${id}/edit`)}
            >
              Edit
            </Button>
            {approval?.canReview && poa.status !== 'published' && (
              <Button
                variant="secondary"
                icon={CheckCircle2}
                onClick={publishPlan}
                loading={publishing}
              >
                Publish
              </Button>
            )}
            <Button variant="primary" icon={Download} disabled={!pdf.url} onClick={pdf.download}>
              Download PDF
            </Button>
          </>
        }
      />
      <RecordContext type="plan-of-action" id={id} />
      <DocumentPdfPreview pdf={pdf} title="Plan of Action" />
      <VersionHistory type="plan-of-action" id={id} />
    </Page>
  );
}

export default PlanOfActionView;
