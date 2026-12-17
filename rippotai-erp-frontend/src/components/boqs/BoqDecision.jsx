import { fmtINR } from '@/lib/format';

const timestampFormat = new Intl.DateTimeFormat('en-IN', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
  timeZoneName: 'short',
});

export function ApprovalTime({ value }) {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return <time dateTime={date.toISOString()}>{timestampFormat.format(date)}</time>;
}

export function BoqDecision({ decision }) {
  const total = decision.data?.total ?? decision.total;
  return (
    <div className="space-y-1 text-sm">
      <p className="font-semibold text-[#1F453B]">
        {decision.kind === 'boq_approved' ? 'Approved by Client' : 'Client Requested Changes'}
      </p>
      <p className="text-[#6B7B7C]">
        {decision.signatory_name && <>{decision.signatory_name} · </>}
        <ApprovalTime value={decision.created_at} />
      </p>
      {(decision.data?.version != null || total != null) && (
        <p className="text-[#6B7B7C]">
          {decision.data?.version != null && (
            <>
              Revision {decision.data.version}
              {total != null && ' · '}
            </>
          )}
          {total != null && fmtINR(total)}
        </p>
      )}
      {decision.comments && <p className="whitespace-pre-wrap break-words">{decision.comments}</p>}
      <p className="break-all text-xs text-[#6B7B7C]">Reference {decision.id}</p>
    </div>
  );
}
