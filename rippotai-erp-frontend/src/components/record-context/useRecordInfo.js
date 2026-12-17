import { formatRevision } from '@/lib/format-revision';
// Info line under a document's page title: "Aurum Offices · BOQ-2026-105"
import { useGetRecordContextQuery } from '@/api/doc-flow/record-context.api';
import { useGetDocReviewsQuery } from '@/api/doc-flow/doc-flow.api';
import { docCode } from './codes';

export function useRecordContext(type, id) {
  const skip = !type || !id;
  const ctx = useGetRecordContextQuery({ type, id }, { skip });
  const reviews = useGetDocReviewsQuery({ type, id }, { skip });
  return { ctx: ctx.data, reviews: reviews.data, isLoading: ctx.isLoading, isError: ctx.isError };
}

export const currentVersion = (ctx, reviews) => {
  const fileV = ctx?.files?.find((f) => f.current)?.version;
  const n =
    ctx?.version ??
    reviews?.state?.snapshotVersion ??
    (fileV ? parseInt(String(fileV).replace(/\D/g, ''), 10) || null : null);
  return n || 1;
};

export function versionLabel(ctx, reviews) {
  const file = ctx?.files?.find((f) => f.current)?.version;
  return formatRevision(file || currentVersion(ctx, reviews));
}

/** Line under a document's title: "Kapoor Farmhouse · BOQ-024" (project name and document code only). */
export function recordInfo(ctx, title) {
  if (!ctx) return null;
  const code = docCode(ctx.number);
  const heading = title?.trim().toLowerCase();
  return [ctx.project?.name, code]
    .filter((part) => part && part.trim().toLowerCase() !== heading)
    .join(' · ') || null;
}

export function useRecordInfo(type, id, title) {
  const { ctx } = useRecordContext(type, id);
  return recordInfo(ctx, title);
}
