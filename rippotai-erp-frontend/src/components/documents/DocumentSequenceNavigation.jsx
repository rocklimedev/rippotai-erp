import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { useGetRecordContextQuery } from '@/api/doc-flow/record-context.api';
import { useLazyGetSequenceRecordQuery } from '@/api/projects/document-hub.api';
import { usePrefetchDocumentData } from '@/api/documents/shared-project-data.api';
import { useAccess } from '@/hooks/use-permission';
import { FORM_SEQUENCE } from '@/hooks/document-prefill';
import { canUseDocumentRoute } from '@/lib/permissions';
import {
  DOCUMENT_SEQUENCE,
  currentSequenceDocument,
  nextSequenceDestinations,
  sequenceHubKey,
  sequenceProject,
  sequenceRecord,
} from '@/config/documentSequence';

export default function DocumentSequenceNavigation({ children }) {
  const { pathname, search } = useLocation();
  const current = currentSequenceDocument(pathname, search);
  const next = current && DOCUMENT_SEQUENCE[DOCUMENT_SEQUENCE.indexOf(current) + 1];
  const params = new URLSearchParams(search);
  const record = sequenceRecord(current, pathname, params);
  const context = useGetRecordContextQuery(record, { skip: !record });
  const projectId = context.currentData?.project?.id || sequenceProject(pathname, params);
  const navigate = useNavigate();
  const access = useAccess();
  const [lookup, { isFetching }] = useLazyGetSequenceRecordQuery();
  const [error, setError] = useState(null);
  const prefetch = usePrefetchDocumentData('getDocumentPrefill');
  const activeLocation = useRef(null);
  useEffect(() => {
    activeLocation.current = { pathname, search, projectId };
    return () => { activeLocation.current = null; };
  }, [pathname, search, projectId]);

  async function openNext() {
    const location = activeLocation.current;
    setError(null);
    try {
      const key = sequenceHubKey(next);
      let latest;
      if (key) {
        const result = await lookup({ projectId, key }, false).unwrap();
        if (activeLocation.current !== location) return;
        const entry = result[key];
        if (!entry || entry.unavailable || (entry.count && !entry.latest)) {
          setError({ pathname, search, message: 'Could not confirm the next document for this project.' });
          return;
        }
        latest = entry.latest;
      }
      const destination = nextSequenceDestinations(next, projectId, latest).find(
        (path) => canUseDocumentRoute(access.user, path) &&
          (!path.includes('upload=1') || access.can('documents', 'create')),
      );
      if (!destination) {
        setError({ pathname, search, message: 'You do not have access to open the next document.' });
        return;
      }
      if (!latest && (Object.values(FORM_SEQUENCE).includes(next.id) || next.id === 'boq-vendor-comparison')) {
        prefetch({ projectId, sequence: next.id });
      }
      navigate(destination);
    } catch {
      if (activeLocation.current === location) {
        setError({ pathname, search, message: 'Could not look up the next document. Try again.' });
      }
    }
  }
  return (
    <>
      {children}
      {current && (
        <nav
          aria-label="Document sequence"
          className="print:hidden mt-5 flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-white p-4"
        >
          <span className="text-sm text-[#4D4D4D]">
            {DOCUMENT_SEQUENCE.indexOf(current) + 1} / {DOCUMENT_SEQUENCE.length} · {current.name}
          </span>
          {next ? (
            <button
              type="button"
              className="inline-flex items-center gap-2 rounded-md px-4 py-2 text-sm font-medium text-white hover:opacity-90"
              style={{ background: '#0D3D2F' }}
              disabled={!projectId || isFetching || (record && context.isLoading)}
              onClick={openNext}
            >
              {isFetching ? 'Finding next document…' : `Next Document: ${next.name}`}
              <ArrowRight size={16} />
            </button>
          ) : (
            <span className="text-sm text-[#4D4D4D]">End of document sequence</span>
          )}
          {next && !projectId && !context.isFetching && <span className="text-sm">Select a project to continue.</span>}
          {error?.pathname === pathname && error.search === search && <p role="alert" className="w-full text-sm">{error.message}</p>}
        </nav>
      )}
    </>
  );
}

export function DocumentReference() {
  const { pathname, search } = useLocation();
  const document = currentSequenceDocument(pathname, search);
  return (
    <section className="rounded-lg border bg-white p-6">
      <h1 className="text-xl font-semibold">{document?.name || 'Document reference'}</h1>
      <p className="mt-2 text-sm text-[#4D4D4D]">
        Reference only — this document's UI is being built.
      </p>
    </section>
  );
}
