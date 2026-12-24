import { useState } from 'react';
import { useLocation } from 'react-router-dom';
import { Copy, Share2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/inos';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { usePermission } from '@/hooks/use-permission';
import api from '@/lib/api';

const whatsapp = (url) => 'https://wa.me/?text=' + encodeURIComponent(url);
const recordParams = new Set(['projectId', 'project_id', 'checklistId', 'view', 'version']);

export default function ShareDocument({ type, id, projectId, label = 'Share' }) {
  const { pathname, search } = useLocation();
  const canShareWithClient = usePermission('client-portal', 'create');
  const [open, setOpen] = useState(false);
  const [file, setFile] = useState(null);
  const [clientUrl, setClientUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const teamUrl = new URL(type === 'consent-form' ? '/build/consent-form' : pathname, window.location.origin);
  for (const [key, value] of new URLSearchParams(search)) {
    if (recordParams.has(key)) teamUrl.searchParams.append(key, value);
  }
  if (type === 'consent-form' && projectId) teamUrl.searchParams.set('projectId', projectId);

  const copy = async (url) => {
    try {
      await navigator.clipboard.writeText(url);
      toast.success('Link copied');
    } catch {
      toast.error('Could not copy the link');
    }
  };

  const create = async (event) => {
    event.preventDefault();
    if (!file || busy) return;
    if (file.size > 20 * 1024 * 1024) {
      toast.error('Choose a file no larger than 20 MB');
      return;
    }
    setBusy(true);
    try {
      const payload = new FormData();
      payload.append('file', file);
      const { data } = await api.post(`/v1/client-links/document/${encodeURIComponent(type)}/${encodeURIComponent(id)}`, payload);
      setClientUrl(data.url);
      toast.success('Client link created');
    } catch (error) {
      toast.error(error?.response?.data?.message || 'Could not create the client link');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Button size="sm" variant="secondary" icon={Share2} onClick={() => setOpen(true)}>{label}</Button>
      <Dialog open={open} onOpenChange={(next) => { if (!busy) setOpen(next); }}>
        <DialogContent className="max-w-md">
          <DialogTitle>Share Document</DialogTitle>
          <DialogDescription>Choose a link for your team or create a separate link for the project client.</DialogDescription>
          <section className="space-y-2">
            <h3 className="text-sm font-semibold">Team</h3>
            <p className="text-sm text-muted-foreground">Recipients sign in to INOS with their existing access.</p>
            <div className="flex flex-wrap items-center gap-3">
              <Button size="sm" variant="secondary" icon={Copy} onClick={() => copy(teamUrl.href)}>Copy Team Link</Button>
              <a className="text-sm font-semibold underline" href={whatsapp(teamUrl.href)} target="_blank" rel="noopener noreferrer">Share on WhatsApp</a>
            </div>
          </section>
          {canShareWithClient && projectId && (
            <section className="space-y-2 border-t pt-4">
              <h3 className="text-sm font-semibold">Project Client</h3>
              {clientUrl ? (
                <div className="space-y-2">
                  <input className="inos-input w-full" aria-label="Client Link" value={clientUrl} readOnly onFocus={(event) => event.target.select()} />
                  <div className="flex flex-wrap items-center gap-3">
                    <Button size="sm" variant="secondary" icon={Copy} onClick={() => copy(clientUrl)}>Copy Client Link</Button>
                    <a className="text-sm font-semibold underline" href={whatsapp(clientUrl)} target="_blank" rel="noopener noreferrer">Share Client Link on WhatsApp</a>
                  </div>
                </div>
              ) : (
                <form className="space-y-2" onSubmit={create}>
                  <p className="text-sm text-muted-foreground">Choose the PDF or Excel copy you want the client to see. Anyone with this link can download that file for 30 days.</p>
                  <input type="file" accept=".pdf,.xlsx" aria-label="Client Document File" className="block w-full text-sm" onChange={(event) => setFile(event.target.files?.[0] ?? null)} />
                  <Button size="sm" type="submit" loading={busy} disabled={!file}>Create Client Link</Button>
                </form>
              )}
            </section>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
