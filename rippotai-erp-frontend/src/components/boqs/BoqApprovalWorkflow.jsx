import { useState } from 'react';
import { RefreshCw, Share2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/inos';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { usePermission } from '@/hooks/use-permission';
import api from '@/lib/api';
import { useGetBoqApprovalHistoryQuery } from '@/api/boq/boq.api';
import { ApprovalTime, BoqDecision } from './BoqDecision';

const statusLabels = {
  draft: 'Draft',
  in_progress: 'In progress',
  awaiting_approval: 'Awaiting team review',
  approved: 'Approved',
  returned: 'Changes requested',
  final: 'Final',
};

export default function BoqApprovalWorkflow({ boq, busy, refreshBoq, children }) {
  const projectId = boq.project_id ?? boq.project?.id;
  const canShare = usePermission('client-portal', 'create');
  const canRead = usePermission('client-portal', 'read');
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [showRates, setShowRates] = useState(true);
  const [link, setLink] = useState(null);
  const [creating, setCreating] = useState(false);
  const { data: history, isFetching: loading, isError: failed, refetch } = useGetBoqApprovalHistoryQuery(
    { projectId, boqId: boq.id },
    { skip: !canRead || !projectId, refetchOnMountOrArgChange: true },
  );

  const createLink = async (event) => {
    event.preventDefault();
    if (creating || busy || !name.trim() || !email.trim()) return;
    setCreating(true);
    try {
      const { data } = await api.post('/v1/client-links', {
        project_id: projectId,
        purpose: 'boq_approval',
        target_id: boq.id,
        client_name: name.trim(),
        client_email: email.trim(),
        options: { show_rates: showRates },
      });
      setLink(data);
      if (canRead) void refetch();
    } catch (error) {
      toast.error(error?.response?.data?.message || 'Could not create the approval link');
    } finally {
      setCreating(false);
    }
  };

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(link.url);
      toast.success('Approval link copied');
    } catch {
      toast.error('Could not copy the approval link');
    }
  };

  const events = [
    ...(history?.links ?? []).map((entry) => ({ ...entry, isLink: true })),
    ...(history?.decisions ?? []),
  ].sort((a, b) => new Date(b.created_at) - new Date(a.created_at));

  return (
    <section aria-labelledby="boq-approval-heading" className="bc-card space-y-4 p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="boq-approval-heading" className="text-base font-semibold text-[#333333]">Approval Workflow</h2>
          <p className="mt-1 text-sm text-[#6B7B7C]">
            Revision {boq.version || 1} · {statusLabels[boq.status] || boq.status}
            {boq.approved_at && <> · <ApprovalTime value={boq.approved_at} /></>}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {children}
          {canShare && projectId && (
            <Button size="sm" icon={Share2} disabled={busy} onClick={() => {
              setName((current) => current || boq.client_name || boq.project?.client?.name || '');
              setEmail((current) => current || boq.project?.client?.email || '');
              setOpen(true);
            }}>
              Share with Client
            </Button>
          )}
        </div>
      </div>
      {canRead && projectId && (
        <div className="border-t border-[#EAEEF0] pt-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold">Client Approval History</h3>
            <Button size="sm" variant="secondary" icon={RefreshCw} disabled={loading} onClick={() => {
              void refetch();
              void refreshBoq();
            }}>Refresh</Button>
          </div>
          {failed && <p role="alert" className="mt-2 text-sm">Could not load the client approval history.</p>}
          {loading && !history && <p className="mt-2 text-sm text-[#6B7B7C]">Loading approval history…</p>}
          {!loading && !failed && !events.length && <p className="mt-2 text-sm text-[#6B7B7C]">No client approval links or decisions for this revision yet.</p>}
          {events.length > 0 && (
            <ol className="mt-2 divide-y divide-[#EAEEF0]">
              {events.map((event) => (
                <li key={event.id} className="py-2">
                  {event.isLink ? (
                    <div className="text-sm">
                      <p className="font-semibold">Approval link created{event.client_name && ` for ${event.client_name}`}</p>
                      <p className="text-[#6B7B7C]">
                        {event.created_by_name && <>{event.created_by_name} · </>}
                        <ApprovalTime value={event.created_at} />
                        {event.revoked_at
                          ? <> · Withdrawn <ApprovalTime value={event.revoked_at} /></>
                          : <> · {event.expired ? 'Expired' : 'Expires'} <ApprovalTime value={event.expires_at} /></>}
                      </p>
                      {event.last_opened_at && (
                        <p className="text-[#6B7B7C]">Last opened <ApprovalTime value={event.last_opened_at} /></p>
                      )}
                    </div>
                  ) : <BoqDecision decision={event} />}
                </li>
              ))}
            </ol>
          )}
        </div>
      )}

      <Dialog open={open} onOpenChange={(next) => { if (!creating) setOpen(next); }}>
        <DialogContent className="max-w-md">
          <DialogTitle>Share with Client</DialogTitle>
          <DialogDescription>
            Create a 30-day link to review the visible items and notes in BOQ revision {boq.version || 1}. The client can approve or request changes.
          </DialogDescription>
          {link ? (
            <div className="space-y-3">
              <label className="block text-sm font-semibold">
                Approval Link
                <input className="inos-input mt-1 w-full" value={link.url || ''} readOnly onFocus={(event) => event.target.select()} />
              </label>
              <p className="text-sm text-[#6B7B7C]">Anyone with this link can open the review. Send it directly to your client.</p>
              <div className="flex flex-wrap gap-2">
                <Button size="sm" disabled={!link.url} onClick={copyLink}>Copy Approval Link</Button>
                <Button size="sm" variant="secondary" onClick={() => setLink(null)}>Create Another Link</Button>
              </div>
            </div>
          ) : (
            <form className="space-y-3" onSubmit={createLink}>
              <label className="block text-sm font-semibold">
                Client Name
                <input className="inos-input mt-1 w-full" value={name} onChange={(event) => setName(event.target.value)} required />
              </label>
              <label className="block text-sm font-semibold">
                Client Email
                <input className="inos-input mt-1 w-full" type="email" value={email} onChange={(event) => setEmail(event.target.value)} required />
              </label>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={showRates} onChange={(event) => setShowRates(event.target.checked)} />
                Show Unit Rates
              </label>
              <p className="text-sm text-[#6B7B7C]">If this BOQ changes, create a new link for the revised copy.</p>
              <Button size="sm" type="submit" loading={creating} disabled={busy}>Create Approval Link</Button>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </section>
  );
}
