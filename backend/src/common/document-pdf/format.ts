export const has = (v: unknown) =>
  Array.isArray(v)
    ? v.length > 0
    : v !== null && v !== undefined && v !== false && String(v).trim() !== '';

export const fmtDate = (
  v: string | Date | null | undefined,
  month: 'short' | 'long' = 'long',
) => {
  if (!v) return '';
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) return String(v);
  return d.toLocaleDateString('en-IN', {
    day: 'numeric',
    month,
    year: 'numeric',
    timeZone: 'Asia/Kolkata',
  });
};

export const yesNo = (v: unknown) =>
  v === true ||
  v === 1 ||
  v === '1' ||
  v === 'Yes' ||
  v === 'YES' ||
  v === 'true'
    ? 'Yes'
    : v === false ||
        v === 0 ||
        v === '0' ||
        v === 'No' ||
        v === 'NO' ||
        v === 'false'
      ? 'No'
      : '';

export const inr = (n: number) => {
  const x = Number(n);
  if (!Number.isFinite(x) || x <= 0) return null;
  const exact =
    '₹' +
    x.toLocaleString('en-IN', {
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    });
  let short = exact;
  if (x >= 1e7)
    short = `₹${(x / 1e7).toLocaleString('en-IN', { maximumFractionDigits: 2 })} crore`;
  else if (x >= 1e5)
    short = `₹${(x / 1e5).toLocaleString('en-IN', { maximumFractionDigits: 2 })} lakh`;
  return { short, exact };
};

export const listOf = <K extends string>(
  arr: (string | Partial<Record<K, string>>)[] | undefined,
  field: K,
) =>
  Array.isArray(arr)
    ? arr
        .map((e) => (typeof e === 'string' ? e : e?.[field]))
        .filter(
          (value): value is string => typeof value === 'string' && has(value),
        )
    : [];

export const bySort = <T extends { sortOrder?: number }>(arr?: T[]) =>
  [...(arr || [])].sort((a, b) => (a?.sortOrder ?? 0) - (b?.sortOrder ?? 0));

export function padRows<T>(rows: T[], min: number, cols: number) {
  return [
    ...rows,
    ...Array.from({ length: Math.max(0, min - rows.length) }, () => ({
      cells: Array<string>(cols).fill(''),
    })),
  ];
}
