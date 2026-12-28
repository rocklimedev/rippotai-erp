// Edit a quotation. Saving creates the next version (v2, v3 …); earlier versions stay viewable.
import { Fragment, useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import { ArrowLeft, Loader2, Plus, Save, Trash2 } from 'lucide-react';
import { lineAmount, quotationTotals } from '@/components/quotation-documents/quotationModel';
import {
  useGetProcurementQuotationQuery,
  useUpdateProcurementQuotationMutation,
} from '@/api/procuerment/procurement-quotation.api';
import { cn } from '@/lib/utils';

const LIST = '/procurement/quotations';
const money = (v) =>
  Number(v || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const blankLine = () => ({
  category_name: '',
  item_name: '',
  description: '',
  unit: '',
  quantity: '',
  rate: '',
  tax_percent: 18,
  remarks: '',
});
const blankStage = () => ({ stage: '', date: '', amount: '', remarks: '' });
const n = (v) => (v === '' || v === null || v === undefined ? 0 : Number(v));

function fromQuotation(q) {
  return {
    vendor_kind: q.vendor_kind,
    quotation_date: q.quotation_date || '',
    valid_until: q.valid_until || '',
    vendor_name: q.vendor_name || '',
    vendor_type: q.vendor_type || '',
    vendor_phone: q.vendor_phone || '',
    vendor_address: q.vendor_address || '',
    project_name: q.project_name || '',
    project_address: q.project_address || '',
    client_name: q.client_name || '',
    terms: q.terms || '',
    notes: q.notes || '',
    payment_terms: (q.payment_terms || []).map((p) => ({
      ...blankStage(),
      ...p,
      date: p.date || '',
      amount: p.amount ?? '',
    })),
    items: (q.items || []).map((i) => ({
      category_name: i.category_name || '',
      item_name: i.item_name || '',
      description: i.description || '',
      unit: i.unit || '',
      quantity: i.quantity,
      rate: i.rate,
      tax_percent: i.tax_percent,
      remarks: i.remarks || '',
      source_item_id: i.source_item_id || undefined,
      material_id: i.material_id || undefined,
    })),
  };
}

export default function QuotationEdit() {
  const { id } = useParams();
  const nav = useNavigate();
  const { data: q, isLoading } = useGetProcurementQuotationQuery(id, {
    refetchOnMountOrArgChange: true,
  });
  const [save, { isLoading: saving }] = useUpdateProcurementQuotationMutation();
  const [form, setForm] = useState(null);

  useEffect(() => {
    if (q) setForm(fromQuotation(q));
  }, [q]);

  const update = (fn) => setForm((prev) => (prev ? fn(prev) : prev));

  const totals = useMemo(
    () =>
      quotationTotals(
        (form?.items || []).map((l) => ({
          ...l,
          quantity: n(l.quantity),
          rate: n(l.rate),
          tax_percent: n(l.tax_percent),
        })),
      ),
    [form],
  );

  if (isLoading || !form)
    return (
      <div className="min-h-screen bc-page-bg flex items-center justify-center">
        <div className="flex items-center gap-2 text-[#6B7B7C]">
          <Loader2 size={16} className="animate-spin" /> Loading quotation…
        </div>
      </div>
    );

  const set = (key) => (e) => update((f) => ({ ...f, [key]: e.target.value }));
  const setLine = (i, key, value) =>
    update((f) => ({ ...f, items: f.items.map((l, k) => (k === i ? { ...l, [key]: value } : l)) }));
  const setStage = (i, key, value) =>
    update((f) => ({
      ...f,
      payment_terms: f.payment_terms.map((p, k) => (k === i ? { ...p, [key]: value } : p)),
    }));

  const submit = async () => {
    const items = form.items.filter((l) => l.item_name.trim());
    if (!items.length) {
      toast.error('Add at least one line.');
      return;
    }
    try {
      const saved = await save({
        id,
        version: q.version,
        ...form,
        valid_until: form.valid_until || undefined,
        quotation_date: form.quotation_date || undefined,
        items: items.map((l) => ({
          ...l,
          category_name: l.category_name || undefined,
          description: l.description || undefined,
          unit: l.unit || undefined,
          remarks: l.remarks || undefined,
          quantity: n(l.quantity),
          rate: n(l.rate),
          tax_percent: n(l.tax_percent),
        })),
        payment_terms: form.payment_terms
          .filter((p) => p.stage.trim())
          .map((p) => ({
            stage: p.stage,
            date: p.date || undefined,
            amount: p.amount === '' ? undefined : n(p.amount),
            remarks: p.remarks || undefined,
          })),
      }).unwrap();
      toast.success(`Saved as revision ${saved.version}`);
      nav(`${LIST}/${id}`);
    } catch (e) {
      toast.error(e?.data?.message?.toString?.() || 'Could not save the quotation.');
    }
  };

  const inputCls =
    'w-full h-9 px-3 rounded-lg border border-[#B5C4B6] bg-white text-[13px] text-[#333333] placeholder:text-[#9AA8A0] focus:outline-none focus:ring-2 focus:ring-[#1F453B]/20 focus:border-[#1F453B]';
  const labelCls = 'text-[11px] normal-case tracking-widest text-[#6B7B7C] mb-1';
  const thCls =
    'p-2.5 text-left text-[11px] normal-case tracking-widest text-[#6B7B7C] font-semibold';

  // Consecutive lines that share a category form one group, so the table reads
  // like the BOQ: category band, lines, subtotal. Indices stay the same as form.items.
  const lineValue = (l) =>
    lineAmount({ ...l, quantity: n(l.quantity), rate: n(l.rate), tax_percent: n(l.tax_percent) });
  const runs = [];
  form.items.forEach((line, i) => {
    const name = line.category_name || '';
    const last = runs[runs.length - 1];
    if (last && last.name === name) last.indices.push(i);
    else runs.push({ name, indices: [i] });
  });
  const setRunCategory = (indices, value) =>
    update((f) => ({
      ...f,
      items: f.items.map((l, k) => (indices.includes(k) ? { ...l, category_name: value } : l)),
    }));
  const lineCount = form.items.length;

  return (
    <div className="min-h-screen bc-page-bg">
      <header className="sticky top-0 z-20 bg-white/90 backdrop-blur border-b border-[#B5C4B6]">
        <div className="h-14 px-4 lg:px-8 flex items-center gap-3">
          <button
            type="button"
            onClick={() => nav(`${LIST}/${id}`)}
            disabled={saving}
            className="flex items-center gap-2 text-[13px] text-[#6B7B7C] hover:text-[#333333]"
          >
            <ArrowLeft size={15} /> Quotation
          </button>
          <div className="text-[12px] text-[#B5C4B6] hidden md:flex items-center gap-2 min-w-0">
            <span>/</span>
            <span className="text-[#6B7B7C] truncate max-w-[180px]">{q.quotation_number}</span>
            <span>/</span>
            <span className="text-[#333333] font-medium">Edit</span>
          </div>
          <div className="ml-auto flex items-center gap-2 shrink-0">
            <span className="text-[12px] text-[#6B7B7C] hidden lg:inline">
              Rev {q.version} → {q.version + 1} ·{' '}
              <strong className="text-[#333333]">₹{money(totals.total)}</strong>
            </span>
            <button
              type="button"
              onClick={() => nav(`${LIST}/${id}`)}
              disabled={saving}
              className="h-9 px-3 rounded-lg border border-[#B5C4B6] hover:bg-[#EAEEF0] text-[12.5px] font-semibold text-[#6B7B7C]"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={submit}
              disabled={saving}
              className="h-9 px-3 rounded-lg bg-[#1F453B] hover:opacity-90 text-white text-[12.5px] font-semibold flex items-center gap-1.5 disabled:opacity-60"
            >
              {saving ? <Loader2 size={13} className="animate-spin" /> : <Save size={13} />}
              Save as rev {q.version + 1}
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        {/* Hero: document identity, vendor and project, total */}
        <section className="bc-card p-6 md:p-7">
          <div className="grid grid-cols-1 lg:grid-cols-[1fr_auto] gap-8">
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-[11px] normal-case tracking-widest text-[#6B7B7C]">Quotation</span>
                <span className="text-[11.5px] font-semibold text-[#333333] bg-[#EAEEF0] px-2.5 py-0.5 rounded-full">
                  {String(q.status || 'draft').toLowerCase()}
                </span>
                <span className="text-[11.5px] font-semibold text-[#1F453B] bg-white border border-[#B5C4B6] px-2.5 py-0.5 rounded-md">
                  {q.quotation_number}
                </span>
              </div>
              <h2 className="text-[26px] font-bold text-[#333333] mt-2 truncate">
                {form.vendor_name || 'Untitled vendor'}
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4 mt-5">
                <div>
                  <div className={labelCls}>Vendor type</div>
                  <input className={inputCls} value={form.vendor_type} onChange={set('vendor_type')} />
                </div>
                <div>
                  <div className={labelCls}>Vendor phone</div>
                  <input className={inputCls} value={form.vendor_phone} onChange={set('vendor_phone')} />
                </div>
                <div>
                  <div className={labelCls}>Order type</div>
                  <select className={inputCls} value={form.vendor_kind} onChange={set('vendor_kind')}>
                    <option value="MATERIAL">Material — purchase order</option>
                    <option value="LABOUR">Labour — work order</option>
                  </select>
                </div>
                <div className="sm:col-span-2 xl:col-span-3">
                  <div className={labelCls}>Vendor name</div>
                  <input className={inputCls} value={form.vendor_name} onChange={set('vendor_name')} />
                </div>
                <div className="sm:col-span-2">
                  <div className={labelCls}>Vendor address</div>
                  <input className={inputCls} value={form.vendor_address} onChange={set('vendor_address')} />
                </div>
                <div>
                  <div className={labelCls}>Project name</div>
                  <input className={inputCls} value={form.project_name} onChange={set('project_name')} />
                </div>
                <div>
                  <div className={labelCls}>Client name</div>
                  <input className={inputCls} value={form.client_name} onChange={set('client_name')} />
                </div>
                <div className="sm:col-span-2">
                  <div className={labelCls}>Project address</div>
                  <input className={inputCls} value={form.project_address} onChange={set('project_address')} />
                </div>
                <div>
                  <div className={labelCls}>Quotation date</div>
                  <input type="date" className={inputCls} value={form.quotation_date} onChange={set('quotation_date')} />
                </div>
                <div>
                  <div className={labelCls}>Valid until</div>
                  <input type="date" className={inputCls} value={form.valid_until} onChange={set('valid_until')} />
                </div>
              </div>
            </div>
            <div className="lg:border-l lg:border-[#B5C4B6]/60 lg:pl-8 flex flex-col justify-end lg:self-end">
              <div className="text-[11px] normal-case tracking-widest text-[#6B7B7C]">Quotation total</div>
              <div className="text-[36px] font-bold text-[#333333] tabular-nums leading-tight mt-1">
                ₹{money(totals.total)}
              </div>
              <div className="text-[12px] text-[#6B7B7C] mt-1 tabular-nums">
                Subtotal ₹{money(totals.subtotal)} · Tax ₹{money(totals.tax)}
              </div>
            </div>
          </div>
        </section>

        {/* Action row, as on the BOQ workspace */}
        <div className="flex items-center gap-3 flex-wrap">
          <button
            type="button"
            onClick={() => update((f) => ({ ...f, items: [...f.items, blankLine()] }))}
            className="h-10 px-4 rounded-xl border-2 border-[#1F453B] text-[#333333] hover:bg-[#EAEEF0] text-[13px] font-semibold flex items-center gap-2"
          >
            <Plus size={14} /> Add line
          </button>
          <span className="text-[12px] text-[#6B7B7C]">
            Lines with the same category name are grouped. Tax is applied per line.
          </span>
          <span className="ml-auto text-[12px] text-[#6B7B7C] tabular-nums">
            {runs.length} {runs.length === 1 ? 'category' : 'categories'} · {lineCount} line items
          </span>
        </div>

        {/* Line items */}
        <section className="bc-card overflow-hidden" data-testid="quotation-line-table">
          <div className="overflow-x-auto">
            <table className="w-full text-[13px] min-w-[960px]">
              <thead className="bg-[#EAEEF0] border-b border-[#B5C4B6] sticky top-0">
                <tr>
                  <th className={cn(thCls, 'w-16 text-center whitespace-nowrap')}>S. No.</th>
                  <th className={cn(thCls, 'min-w-[220px]')}>Item</th>
                  <th className={cn(thCls, 'w-[84px]')}>Unit</th>
                  <th className={cn(thCls, 'w-[96px] text-right')}>Quantity</th>
                  <th className={cn(thCls, 'w-[110px] text-right')}>Rate</th>
                  <th className={cn(thCls, 'w-[84px] text-right')}>Tax %</th>
                  <th className={cn(thCls, 'w-[128px] text-right')}>Amount</th>
                  <th className={cn(thCls, 'min-w-[140px]')}>Remarks</th>
                  <th className={cn(thCls, 'w-11')} />
                </tr>
              </thead>
              <tbody>
                {runs.length === 0 && (
                  <tr>
                    <td colSpan={9} className="p-10 text-center text-[#6B7B7C]">
                      No line items yet. Use “Add line” to start the quotation.
                    </td>
                  </tr>
                )}
                {runs.map((run, r) => {
                  const runTotal = run.indices.reduce((sum, i) => sum + lineValue(form.items[i]), 0);
                  return (
                    <Fragment key={`run-${r}`}>
                      <tr className="bg-[#EAEEF0]/70 border-b border-[#B5C4B6]">
                        <td colSpan={9} className="px-3 py-2.5">
                          <div className="flex items-center gap-3">
                            <span className="h-7 min-w-[28px] px-1.5 rounded-md bg-[#1F453B] text-white text-[12px] font-semibold flex items-center justify-center tabular-nums">
                              {String(r + 1).padStart(2, '0')}
                            </span>
                            <input
                              className={cn(inputCls, 'h-8 max-w-[280px] font-semibold')}
                              value={run.name}
                              placeholder="Category name"
                              onChange={(e) => setRunCategory(run.indices, e.target.value)}
                            />
                            <span className="ml-auto text-[12px] text-[#6B7B7C] tabular-nums">
                              {run.indices.length} {run.indices.length === 1 ? 'item' : 'items'} · Subtotal{' '}
                              <strong className="text-[#333333]">₹{money(runTotal)}</strong>
                            </span>
                          </div>
                        </td>
                      </tr>
                      {run.indices.map((i) => {
                        const line = form.items[i];
                        return (
                          <tr key={i} className="border-b border-[#B5C4B6]/60 hover:bg-[#EAEEF0]/40 align-top">
                            <td className="p-2 text-center text-[#6B7B7C] tabular-nums pt-3">{i + 1}</td>
                            <td className="p-2">
                              <input
                                className={inputCls}
                                value={line.item_name}
                                onChange={(e) => setLine(i, 'item_name', e.target.value)}
                                placeholder="Item name"
                              />
                              <input
                                className={cn(inputCls, 'mt-1 text-[12px]')}
                                value={line.description}
                                onChange={(e) => setLine(i, 'description', e.target.value)}
                                placeholder="Description"
                              />
                            </td>
                            <td className="p-2">
                              <input className={inputCls} value={line.unit} onChange={(e) => setLine(i, 'unit', e.target.value)} />
                            </td>
                            <td className="p-2">
                              <input type="number" className={cn(inputCls, 'text-right tabular-nums')} value={line.quantity} onChange={(e) => setLine(i, 'quantity', e.target.value)} />
                            </td>
                            <td className="p-2">
                              <input type="number" className={cn(inputCls, 'text-right tabular-nums')} value={line.rate} onChange={(e) => setLine(i, 'rate', e.target.value)} />
                            </td>
                            <td className="p-2">
                              <input type="number" className={cn(inputCls, 'text-right tabular-nums')} value={line.tax_percent} onChange={(e) => setLine(i, 'tax_percent', e.target.value)} />
                            </td>
                            <td className="p-2 text-right tabular-nums font-semibold text-[#333333] pt-3">
                              ₹{money(lineValue(line))}
                            </td>
                            <td className="p-2">
                              <input className={inputCls} value={line.remarks} onChange={(e) => setLine(i, 'remarks', e.target.value)} />
                            </td>
                            <td className="p-2">
                              <button
                                type="button"
                                aria-label="Remove line"
                                onClick={() => update((f) => ({ ...f, items: f.items.filter((_, k) => k !== i) }))}
                                className="h-9 w-9 rounded-lg border border-[#B5C4B6] hover:bg-[#EAEEF0] flex items-center justify-center text-[#6B7B7C]"
                              >
                                <Trash2 size={14} />
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        {/* Payment stages */}
        <section className="bc-card overflow-hidden">
          <div className="px-5 py-4 border-b border-[#B5C4B6] flex items-center gap-3">
            <div className="text-[13px] font-semibold text-[#333333]">Payment stages</div>
            <div className="text-[12px] text-[#6B7B7C]">Optional schedule the vendor will invoice against</div>
            <button
              type="button"
              onClick={() => update((f) => ({ ...f, payment_terms: [...f.payment_terms, blankStage()] }))}
              className="ml-auto h-9 px-3 rounded-lg border border-[#B5C4B6] hover:bg-[#EAEEF0] text-[12.5px] font-semibold text-[#6B7B7C] flex items-center gap-1.5"
            >
              <Plus size={14} /> Add stage
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-[13px]">
              <thead className="bg-[#EAEEF0] border-b border-[#B5C4B6]">
                <tr>
                  <th className={thCls}>Stage</th>
                  <th className={thCls}>Date</th>
                  <th className={cn(thCls, 'text-right')}>Amount</th>
                  <th className={thCls}>Remarks</th>
                  <th className={cn(thCls, 'w-11')} />
                </tr>
              </thead>
              <tbody>
                {(form.payment_terms || []).map((stage, i) => (
                  <tr key={i} className="border-b border-[#B5C4B6]/60">
                    <td className="p-2"><input className={inputCls} value={stage.stage} onChange={(e) => setStage(i, 'stage', e.target.value)} placeholder="e.g. Advance" /></td>
                    <td className="p-2"><input type="date" className={inputCls} value={stage.date} onChange={(e) => setStage(i, 'date', e.target.value)} /></td>
                    <td className="p-2"><input type="number" className={cn(inputCls, 'text-right tabular-nums')} value={stage.amount} onChange={(e) => setStage(i, 'amount', e.target.value)} /></td>
                    <td className="p-2"><input className={inputCls} value={stage.remarks} onChange={(e) => setStage(i, 'remarks', e.target.value)} /></td>
                    <td className="p-2">
                      <button
                        type="button"
                        aria-label="Remove stage"
                        onClick={() => update((f) => ({ ...f, payment_terms: f.payment_terms.filter((_, k) => k !== i) }))}
                        className="h-9 w-9 rounded-lg border border-[#B5C4B6] hover:bg-[#EAEEF0] flex items-center justify-center text-[#6B7B7C]"
                      >
                        <Trash2 size={14} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Bottom row: notes and terms, cost summary */}
        <div className="grid grid-cols-1 lg:grid-cols-[1fr_380px] gap-6">
          <section className="bc-card p-5 md:p-6 space-y-4">
            <div className="text-[13px] font-semibold text-[#333333]">Notes & terms</div>
            <div>
              <div className={labelCls}>Terms & conditions</div>
              <textarea rows={4} className={cn(inputCls, 'h-auto py-2')} value={form.terms} onChange={set('terms')} />
            </div>
            <div>
              <div className={labelCls}>Notes</div>
              <textarea rows={3} className={cn(inputCls, 'h-auto py-2')} value={form.notes} onChange={set('notes')} />
            </div>
          </section>

          <section className="bc-card p-5 md:p-6">
            <div className="text-[11px] normal-case tracking-widest text-[#6B7B7C] mb-4">Cost summary</div>
            <div className="space-y-2.5 text-[13px] tabular-nums">
              <div className="flex justify-between text-[#333333]">
                <span>Subtotal</span>
                <span>₹{money(totals.subtotal)}</span>
              </div>
              {totals.taxes.map((t) => (
                <div key={t.rate} className="flex justify-between text-[#6B7B7C]">
                  <span>GST {t.rate}%</span>
                  <span>₹{money(t.value)}</span>
                </div>
              ))}
              <div className="flex justify-between items-baseline border-t border-[#B5C4B6] pt-3 mt-3">
                <span className="text-[13px] font-semibold text-[#333333]">Total</span>
                <span className="text-[22px] font-bold text-[#333333]">₹{money(totals.total)}</span>
              </div>
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}
