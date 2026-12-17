import { useEffect, useRef, useState } from 'react';
import './vendorComparisonWorkspace.css';
import { ChevronLeft, ChevronRight, Pencil, Plus } from 'lucide-react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import {
  Page,
  PageHeader,
  Tabs,
  Card,
  Button,
  Field,
  TextInput,
  SelectInput,
  TextArea,
  Pill,
} from '@/components/inos';
import vendorComparisonTemplate from '@/assets/xlsx-templates/vendor-comparison-v2.xlsx?url';
import { useGetProjectsQuery } from '../../api/projects/project.api';
import { useGetVendorsQuery } from '../../api/vendors/vendor.api';
import { useGetUnitsQuery } from '../../api/meta/unit.api';
import { useGetDocumentPrefillQuery } from '@/api/documents/shared-project-data.api';
import { UNITS } from '../../hooks/constants';
import {
  useGetRateComparisonQuery,
  useCreateRateComparisonMutation,
  useUpdateRateComparisonMutation,
  useGetVendorTradesQuery,
  useCreateVendorTradeMutation,
  useGetRateComparisonsQuery,
} from '../../api/procuerment/vendor-rate-comparison.api';
import RecordContext from '@/components/record-context/RecordContext';
import VersionHistory from '@/components/record-context/VersionHistory';
import DeleteRateComparison from '@/components/materials/DeleteRateComparison';
import { usePermission } from '@/hooks/use-permission';
import { useCreateQuotationFromComparisonMutation } from '@/api/procuerment/procurement-quotation.api';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { appConfirm, appPrompt } from '@/lib/app-dialog';
import { projectDownloadName } from '@/lib/download-name';
import { downloadXlsx, writeXlsx } from '@/lib/xlsxTemplate';
import { buildVendorComparisonWorkbook } from './vendorComparisonExcel';
import { buildVendorEstimateWorkbook } from './vendorEstimateExcel';
import {
  comparisonTrades,
  withComparisonItems,
  comparisonTradesFromProcurement,
  tradeNameKey,
  completeQuote,
  quoteTotal,
} from './vendorComparisonData';

const basePath = '/procurement/vendors/rate-comparison';
const LUMP_SUM_UNIT = 'Lump';
const uid = () => crypto.randomUUID();
const cx = (...classes) => classes.filter(Boolean).join(' ');
const plural = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`;
const money = (n) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(n);
const list = (response) => {
  const data = response?.data?.data ?? response?.data ?? response;
  return Array.isArray(data) ? data : data?.items || data?.projects || data?.vendors || [];
};

export default function VendorRateComparison() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const prefillProject = params.get('projectId') || params.get('project_id');
  const prefill = useGetDocumentPrefillQuery(
    { projectId: prefillProject, sequence: 'boq-vendor-comparison' },
    { skip: !!id || !prefillProject },
  );
  const catalogueQuery = useGetVendorTradesQuery();
  const query = useGetRateComparisonQuery(id, {
    skip: !id,
    refetchOnMountOrArgChange: true,
  });
  if (id && query.isError)
    return (
      <Page>
        <PageHeader title="Vendor Comparison" />
        <p role="alert">
          Could not load comparison. <button onClick={query.refetch}>Retry</button>
        </p>
      </Page>
    );
  if (id && !query.currentData)
    return (
      <Page>
        <PageHeader title="Vendor Comparison" />
        Loading comparison…
      </Page>
    );
  if (!id && !catalogueQuery.data)
    return (
      <Page>
        <PageHeader title="Vendor Comparison" />
        {catalogueQuery.isError ? (
          <p role="alert">
            Could not load vendor trades.{' '}
            <Button variant="secondary" onClick={catalogueQuery.refetch}>
              Retry
            </Button>
          </p>
        ) : (
          'Loading Vendor trades…'
        )}
      </Page>
    );
  if (!id && prefillProject && !prefill.currentData)
    return (
      <Page>
        <PageHeader title="Vendor Comparison" />
        {prefill.isError ? (
          <p role="alert">Could not load the preceding project documents. <Button onClick={prefill.refetch}>Retry</Button></p>
        ) : <p role="status">Loading project details…</p>}
      </Page>
    );
  return (
    <Workspace
      key={id || prefillProject || 'new'}
      initialSheet={id ? query.currentData : null}
      catalogue={list(catalogueQuery.data)}
      catalogueError={catalogueQuery.isError}
      retryCatalogue={catalogueQuery.refetch}
      procurement={prefill.currentData?.documents?.['material-procurement-sheet']}
    />
  );
}

function Workspace({ initialSheet, catalogue, catalogueError, retryCatalogue, procurement }) {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [title, setTitle] = useState(initialSheet?.title || '');
  const projectId = initialSheet?.project_id || searchParams.get('projectId') || searchParams.get('project_id') || '';
  const projectLookup = useGetRateComparisonsQuery(projectId, {
    skip: Boolean(initialSheet) || !projectId,
    refetchOnMountOrArgChange: true,
  });
  const checkingProject = projectLookup.isFetching;
  const existingId = list(projectLookup.currentData)[0]?.id;
  const checkedProjectId = initialSheet?.project_id ||
    (projectLookup.currentData && !projectLookup.isError && !checkingProject && !existingId ? projectId : '');
  useEffect(() => {
    if (initialSheet || checkingProject || projectLookup.isError || !existingId) return;
    const query = new URLSearchParams(searchParams);
    query.set('projectId', projectId);
    navigate(`${basePath}/${existingId}/edit?${query}`, { replace: true });
  }, [initialSheet, checkingProject, projectLookup.isError, existingId, navigate, projectId, searchParams]);
  const [notes, setNotes] = useState(initialSheet?.notes || '');
  const [trades, setTrades] = useState(() =>
    initialSheet ? comparisonTrades(initialSheet.snapshot) : comparisonTradesFromProcurement(catalogue, procurement),
  );
  const [activeId, setActiveId] = useState(() =>
    trades.some((t) => t.id === searchParams.get('trade'))
      ? searchParams.get('trade')
      : trades[0]?.id || '',
  );
  const requestedTab = searchParams.get('tab');
  const [workspaceTab, setWorkspaceTab] = useState(() => {
    if (requestedTab === 'history') return 'history';
    if (requestedTab === 'comparison' || searchParams.has('trade')) return 'comparison';
    return 'overview';
  });
  const [tradeSearch, setTradeSearch] = useState('');
  const [tradeFilter, setTradeFilter] = useState('all');
  const tradeStrip = useRef(null);
  const [vendorSelection, setVendorSelection] = useState(null);
  const quoteBoard = useRef(null);
  const openTrade = (id) => {
    if (id !== activeId) setVendorSelection(null);
    setActiveId(id);
    setWorkspaceTab('comparison');
  };
  useEffect(() => {
    const strip = tradeStrip.current;
    const selected = strip?.querySelector('[aria-current="true"]');
    if (!selected) return;
    const viewport = strip.getBoundingClientRect();
    const trade = selected.getBoundingClientRect();
    if (trade.left < viewport.left) strip.scrollBy({ left: trade.left - viewport.left });
    else if (trade.right > viewport.right) strip.scrollBy({ left: trade.right - viewport.right });
  }, [activeId, workspaceTab, tradeFilter, tradeSearch]);
  const [revision, setRevision] = useState(initialSheet?.revision || 1);
  const [saved, setSaved] = useState(() => JSON.stringify({ title, projectId, notes, trades }));
  const [exporting, setExporting] = useState(false);
  const projects = useGetProjectsQuery();
  const vendors = useGetVendorsQuery({ status: 'ACTIVE' });
  const { data: units } = useGetUnitsQuery();
  const unitOptions = new Set([
    ...(units?.length ? units.map(({ code }) => code) : UNITS),
    LUMP_SUM_UNIT,
  ]);
  const [create, creating] = useCreateRateComparisonMutation();
  const [update, updating] = useUpdateRateComparisonMutation();
  const saving = creating.isLoading || updating.isLoading;
  const canCreateQuotation = usePermission('procurement-quotations', 'create');
  const canCreateTrade = usePermission('vendor-rate-comparisons', 'create');
  const canRename = usePermission('vendor-rate-comparisons', initialSheet ? 'update' : 'create');
  const [renameOpen, setRenameOpen] = useState(false);
  const [createTrade, creatingTrade] = useCreateVendorTradeMutation();
  const [createQuotation] = useCreateQuotationFromComparisonMutation();
  const [quotationPending, setQuotationPending] = useState(false);
  const saveInProgress = useRef(false);
  const state = JSON.stringify({ title, projectId, notes, trades });
  const dirty = state !== saved;
  useEffect(() => {
    const warn = (event) => {
      if (dirty) {
        event.preventDefault();
        event.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);
  const active = trades.find((trade) => trade.id === activeId);
  const editTrade = (id, patch) =>
    setTrades((old) => old.map((trade) => (trade.id === id ? { ...trade, ...patch } : trade)));
  const editVendor = (id, patch) =>
    editTrade(active.id, {
      vendors: active.vendors.map((v) => (v.id === id ? { ...v, ...patch } : v)),
    });
  const editSharedItem = (id, patch) =>
    editTrade(
      active.id,
      withComparisonItems(
        active,
        active.items.map((item) => (item.id === id ? { ...item, ...patch } : item)),
      ),
    );
  const addSharedItem = () => {
    const item = { id: uid(), description: '', quantity: null, unit: '' };
    editTrade(active.id, withComparisonItems(active, [...active.items, item]));
  };
  const removeSharedItem = (id) =>
    editTrade(
      active.id,
      withComparisonItems(
        active,
        active.items.filter((item) => item.id !== id),
      ),
    );
  const editRate = (vendor, id, rate) =>
    editVendor(vendor.id, {
      items: vendor.items.map((item) => (item.id === id ? { ...item, rate } : item)),
    });
  const addVendor = () => {
    const id = uid();
    const slot = Math.max(-1, ...active.vendors.map((vendor, index) => vendor.slot ?? index)) + 1;
    editTrade(active.id, {
      vendors: [
        ...active.vendors,
        {
          id,
          custom: true,
          slot,
          name: 'New vendor',
          items: active.items.map((item) => ({ ...item, rate: null })),
        },
      ],
    });
    setVendorSelection({ tradeId: active.id, vendorId: id });
  };
  const validate = (nextTrades = trades) => {
    if (!initialSheet && (!projectId || checkedProjectId !== projectId || checkingProject))
      return 'Select a project and wait for its existing comparison check.';
    if (!title.trim() || !projectId) return 'Enter a sheet name and select a project.';
    if (!nextTrades.length || nextTrades.some((t) => !t.name.trim()))
      return 'Enter a name for every trade.';
    for (const trade of nextTrades) {
      if (
        trade.items.some(
          (item) =>
            !item.description.trim() ||
            (item.quantity !== null && (!Number.isFinite(item.quantity) || item.quantity < 0)),
        )
      )
        return 'Check shared item descriptions and quantities.';
      for (const vendor of trade.vendors) {
        if (!vendor.name.trim()) return 'Enter a name for every vendor.';
        if (
          vendor.items.some(
            (i) =>
              !i.description.trim() ||
              (i.quantity !== null && (!Number.isFinite(i.quantity) || i.quantity < 0)) ||
              (i.rate !== null && !Number.isFinite(i.rate)),
          )
        )
          return 'Check quote descriptions, quantities and rates.';
      }
    }
    return null;
  };
  const save = async ({ nextTrades = trades, finalisedVendor } = {}) => {
    if (saveInProgress.current) return;
    const error = validate(nextTrades);
    if (error) {
      toast.error(error);
      return;
    }
    const body = {
      title: title.trim(),
      project_id: projectId,
      notes,
      snapshot: { schema_version: 2, trades: nextTrades },
    };
    saveInProgress.current = true;
    setQuotationPending(true);
    try {
      const result = await (
        initialSheet ? update({ id: initialSheet.id, revision, ...body }) : create(body)
      ).unwrap();
      setRevision(result.revision);
      setSaved(JSON.stringify({ title, projectId, notes, trades: nextTrades }));
      let created = false;
      let failed = false;
      if (canCreateQuotation) {
        const finalisedVendors = new Map();
        for (const trade of nextTrades) {
          const vendor = trade.vendors.find((entry) => entry.id === trade.finalised_vendor_id);
          if (!vendor || vendor.custom) continue;
          finalisedVendors.set(vendor.id, (finalisedVendors.get(vendor.id) ?? true) && completeQuote(vendor));
        }
        for (const [vendorId, complete] of finalisedVendors) {
          if (!complete) continue;
          try {
            const quotation = await createQuotation({
              comparison_id: result.id,
              vendor_id: vendorId,
              mode: 'create-only',
            }).unwrap();
            if (quotation.created) {
              created = true;
              toast.success(`Quotation ${quotation.quotation_number} created`);
            }
          } catch (error) {
            failed = true;
            toast.error([error?.data?.message || 'Could not create quotation'].flat().join('. '));
          }
        }
      }
      if (!created && !failed) {
        if (canCreateQuotation && finalisedVendor?.custom) {
          toast.info('Vendor finalised. To create a quotation, select and finalise a vendor from the directory.');
        } else if (canCreateQuotation && finalisedVendor && nextTrades.some((trade) =>
          trade.finalised_vendor_id === finalisedVendor.id &&
          !completeQuote(trade.vendors.find((vendor) => vendor.id === finalisedVendor.id)),
        )) {
          toast.info('Vendor finalised. A quotation will be created when all their finalised rates are saved.');
        } else {
          toast.success('Vendor comparison saved');
        }
      }
      if (!initialSheet) {
        const query = new URLSearchParams({
          tab: workspaceTab,
          ...(workspaceTab === 'comparison' && activeId && { trade: activeId }),
        });
        navigate(`${basePath}/${result.id}/edit?${query}`, { replace: true });
      }
      return result;
    } catch (error) {
      if (!initialSheet && error?.status === 409 && error?.data?.comparison_id) {
        toast.info('This project already has a vendor comparison. Opening its saved data.');
        navigate(`${basePath}/${error.data.comparison_id}/edit`, {
          replace: true,
        });
        return;
      }
      toast.error([error?.data?.message || 'Could not save comparison'].flat().join('. '));
    } finally {
      saveInProgress.current = false;
      setQuotationPending(false);
    }
  };
  const finaliseVendor = (vendor) => {
    if (saveInProgress.current) return;
    const nextTrades = trades.map((trade) =>
      trade.id === active.id ? { ...trade, finalised_vendor_id: vendor.id } : trade,
    );
    setTrades(nextTrades);
    void save({ nextTrades, finalisedVendor: vendor });
  };
  const exportExcel = async () => {
    const error = validate();
    if (error) return toast.error(error);
    setExporting(true);
    try {
      const project = list(projects.data).find((p) => p.id === projectId) || initialSheet?.project;
      downloadXlsx(
        await buildVendorComparisonWorkbook(vendorComparisonTemplate, {
          title,
          projectName: project?.name,
          notes,
          trades,
        }),
        projectDownloadName({ project: project?.name, document: title, version: revision, source: 'export.xlsx' }),
      );
    } catch {
      toast.error('Could not export comparison');
    } finally {
      setExporting(false);
    }
  };
  // Estimate of one vendor across every trade it quoted in (finalised or not).
  const exportEstimate = async (vendor) => {
    try {
      const project = list(projects.data).find((p) => p.id === projectId) || initialSheet?.project;
      const wb = await buildVendorEstimateWorkbook({
        title,
        projectName: project?.name,
        vendor,
        trades,
      });
      downloadXlsx(
        await writeXlsx(wb),
        projectDownloadName({ project: project?.name, document: `Estimate ${vendor.name || 'Vendor'}`, version: revision, source: 'export.xlsx' }),
      );
    } catch {
      toast.error('Could not export the estimate');
    }
  };
  const estimateVendors = [
    ...new Map(
      trades.flatMap((trade) =>
        trade.vendors
          .filter((vendor) => vendor.name?.trim() && vendor.items.length)
          .map((vendor) => [
            vendor.custom ? `n:${vendor.name.trim().toLowerCase()}` : vendor.id,
            vendor,
          ]),
      ),
    ).values(),
  ].sort((a, b) => a.name.localeCompare(b.name));
  const total = trades.reduce(
    (sum, t) =>
      sum + quoteTotal(t.vendors.find((v) => v.id === t.finalised_vendor_id) || { items: [] }),
    0,
  );
  const completeTotals = active?.vendors.filter(completeQuote).map(quoteTotal) || [];
  const lowest = completeTotals.length ? Math.min(...completeTotals) : null;
  const directory = list(vendors.data);
  const availableTrades = catalogue.filter(
    (record) => !trades.some((t) => tradeNameKey(t.name) === tradeNameKey(record.name)),
  );
  const addTrade = (id) => {
    const record = availableTrades.find((t) => t.id === id);
    if (!record) return;
    const trade = {
      id: record.id,
      name: record.name,
      items: [],
      vendors: [],
      finalised_vendor_id: '',
    };
    setTrades([...trades, trade]);
    openTrade(trade.id);
  };
  const createNewTrade = async () => {
    const name = await appPrompt(
      'New vendor trade name. This will be added to the shared catalogue and this comparison sheet.',
    );
    if (name === null || name === false || !String(name).trim()) return;
    try {
      const record = await createTrade({ name: String(name).trim() }).unwrap();
      setTrades((current) => [
        ...current,
        {
          id: record.id,
          name: record.name,
          items: [],
          vendors: [],
          finalised_vendor_id: '',
        },
      ]);
      openTrade(record.id);
      toast.success('Vendor trade created and added to this sheet');
    } catch (error) {
      toast.error([error?.data?.message || 'Could not create trade'].flat().join('. '));
    }
  };
  const selectVendor = (current, value) => {
    const source = directory.find((v) => String(v.id) === value);
    if (!source || active.vendors.some((v) => v.id === String(source.id))) return;
    const next = {
      slot: current.slot,
      id: String(source.id),
      name: source.name || source.company_name || source.business_name,
      notes: current?.notes || '',
      items: current?.items || active.items.map((item) => ({ ...item, rate: null })),
    };
    editTrade(active.id, {
      vendors: active.vendors.map((v) => (v.id === current.id ? next : v)),
      finalised_vendor_id:
        current.id === active.finalised_vendor_id ? '' : active.finalised_vendor_id,
    });
    setVendorSelection({ tradeId: active.id, vendorId: next.id });
  };
  const removeTrade = async (trade) => {
    if (
      !(await appConfirm(
        `Remove ${trade.name} and its quotes from this sheet? The shared trade catalogue will remain unchanged.`,
      ))
    )
      return;
    setTrades((current) => current.filter((t) => t.id !== trade.id));
    if (activeId === trade.id) setActiveId(trades.find((t) => t.id !== trade.id)?.id || '');
  };
  const tradeActions = (
    <>
      {availableTrades.length > 0 && (
        <SelectInput
          aria-label="Add Existing Trade"
          value=""
          onChange={(e) => addTrade(e.target.value)}
          placeholder="Add Existing Trade"
          style={{ width: 220 }}
        >
          {availableTrades.map((record) => (
            <option key={record.id} value={record.id}>
              {record.name}
            </option>
          ))}
        </SelectInput>
      )}
      {canCreateTrade && (
        <Button
          variant="secondary"
          disabled={creatingTrade.isLoading || catalogueError}
          onClick={createNewTrade}
        >
          {creatingTrade.isLoading ? 'Creating…' : '+ Create trade'}
        </Button>
      )}
    </>
  );
  const projectName =
    list(projects.data).find((project) => project.id === projectId)?.name ||
    initialSheet?.project?.name;
  const finalisedTrades = trades.filter((trade) => trade.finalised_vendor_id);
  const pendingCount = trades.length - finalisedTrades.length;
  const activeIndex = trades.findIndex((trade) => trade.id === activeId);
  const nextTrade = trades[activeIndex + 1];
  const previousTrade = trades[activeIndex - 1];
  const matchingTrades = trades.filter(
    (trade) =>
      trade.name.toLowerCase().includes(tradeSearch.trim().toLowerCase()) &&
      (tradeFilter === 'all' ||
        Boolean(trade.finalised_vendor_id) === (tradeFilter === 'finalised')),
  );
  const orderedVendors = [...(active?.vendors || [])].sort((a, b) => a.slot - b.slot);
  const selectedVendorId =
    vendorSelection?.tradeId === activeId ? vendorSelection.vendorId : undefined;
  const expandedVendorId =
    selectedVendorId === null
      ? null
      : (orderedVendors.find(({ id }) => id === selectedVendorId) || orderedVendors[0])?.id;
  const showVendor = (vendorId) => setVendorSelection({ tradeId: active.id, vendorId });
  const revealExpandedQuote = () => {
    const board = quoteBoard.current;
    const card = board?.querySelector('.vc-quote.is-expanded');
    if (!card) return;
    const left =
      card.offsetLeft + Number.parseFloat(getComputedStyle(card).scrollMarginLeft || '0');
    const right = card.offsetLeft + card.offsetWidth;
    if (left < board.scrollLeft || right > board.scrollLeft + board.clientWidth)
      board.scrollTo({ left: left - 4 });
  };
  useEffect(revealExpandedQuote, [activeId, expandedVendorId, workspaceTab]);

  const lowestRates = active?.items.map((_, index) => {
    const rates = orderedVendors
      .map((vendor) => vendor.items[index]?.rate)
      .filter((rate) => rate != null && Number.isFinite(rate));
    return rates.length ? Math.min(...rates) : null;
  });
  const saveState = dirty
    ? 'Unsaved changes. Save to keep them.'
    : initialSheet
      ? 'All changes saved'
      : 'Not saved yet';
  const removeVendor = async (vendor) => {
    if (!(await appConfirm('Remove this vendor and its rates?'))) return;
    editTrade(active.id, {
      vendors: active.vendors.filter((v) => v.id !== vendor.id),
      finalised_vendor_id:
        active.finalised_vendor_id === vendor.id ? '' : active.finalised_vendor_id,
    });
  };

  const renderScope = (renderRate) => (
    <>
      <div className="vc-quote-labels vc-quote-row has-scope" aria-hidden="true">
        <span>No.</span>
        <span>Item Details</span>
        <span>Unit</span>
        <span>Qty</span>
        <span>Rate</span>
        <span />
      </div>
      {active.items.map((item, index) => (
        <div key={item.id} className="vc-quote-row has-scope">
          <div className="vc-no">{index + 1}</div>
          <div className="vc-item">
            <TextArea
              className="vc-cell-text"
              aria-label={`Item description ${index + 1}`}
              rows={2}
              value={item.description}
              onChange={(e) =>
                editSharedItem(item.id, {
                  description: e.target.value,
                })
              }
            />
          </div>
          <div className="vc-unit">
            <SelectInput
              className="vc-cell-input vc-unit-select"
              aria-label={`Unit ${index + 1}`}
              placeholder="—"
              value={item.unit ?? ''}
              onChange={(e) => {
                const unit = e.target.value;
                editSharedItem(item.id, {
                  unit,
                  ...(unit === LUMP_SUM_UNIT ? { quantity: null } : {}),
                });
              }}
            >
              {item.unit && !unitOptions.has(item.unit) && (
                <option value={item.unit}>{item.unit}</option>
              )}
              {Array.from(unitOptions, (unit) => (
                <option key={unit} value={unit}>
                  {unit === LUMP_SUM_UNIT ? 'Lump Sum' : unit}
                </option>
              ))}
            </SelectInput>
          </div>
          <div className="vc-qty">
            <TextInput
              className="vc-cell-input vc-num"
              aria-label={`Quantity ${index + 1}`}
              type="number"
              min="0"
              step="any"
              placeholder="—"
              disabled={item.unit === LUMP_SUM_UNIT && item.quantity === null}
              value={item.quantity ?? ''}
              onChange={(e) =>
                editSharedItem(item.id, {
                  quantity: e.target.value === '' ? null : Number(e.target.value),
                })
              }
            />
          </div>
          {renderRate ? renderRate(item, index) : <span />}
          <button
            type="button"
            className="vc-remove-item"
            aria-label={'Remove Item ' + (index + 1)}
            onClick={() => removeSharedItem(item.id)}
          >
            ×
          </button>
        </div>
      ))}
      <div className="vc-add-item-row">
        <Button size="sm" variant="ghost" icon={Plus} onClick={addSharedItem}>Add Item</Button>
      </div>
    </>
  );

  return (
    <Page className="vendor-comparison-workspace">
      <PageHeader
        title={title || 'Vendor Comparison Workspace'}
        titleAction={canRename && (
          <Popover open={renameOpen} onOpenChange={setRenameOpen}>
            <PopoverTrigger asChild>
              <Button size="sm" variant="ghost" icon={Pencil} aria-label="Rename Sheet" title="Rename Sheet" />
            </PopoverTrigger>
            <PopoverContent align="start">
              <form onSubmit={(event) => {
                event.preventDefault();
                const name = new FormData(event.currentTarget).get('title')?.trim();
                if (name) {
                  setTitle(name);
                  setRenameOpen(false);
                }
              }}>
                <Field label="Sheet Name" required htmlFor="comparison-title">
                  <TextInput id="comparison-title" name="title" defaultValue={title} required maxLength={255} />
                </Field>
                <Button size="sm" type="submit">Apply Name</Button>
              </form>
            </PopoverContent>
          </Popover>
        )}
        info={
          <span className="vc-meta">
            {!initialSheet ? (
              <SelectInput
                aria-label="Project"
                value={projectId}
                onChange={async (event) => {
                  const value = event.target.value;
                  if (dirty && !(await appConfirm('Discard unsaved changes and switch projects?'))) return;
                  setSearchParams((previous) => {
                    const next = new URLSearchParams(previous);
                    next.delete('project_id');
                    if (value) next.set('projectId', value);
                    else next.delete('projectId');
                    return next;
                  }, { replace: true });
                }}
                placeholder="Select Project"
              >
                {list(projects.data).map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}
              </SelectInput>
            ) : projectName && (
              <Pill tone="mute" dot={false}>
                {projectName}
              </Pill>
            )}
            <Pill tone="mute" dot={false}>
              Rev {revision}
            </Pill>
            <Pill tone={dirty ? 'warn' : initialSheet ? 'ok' : 'info'}>
              {dirty ? 'Unsaved Changes' : initialSheet ? 'Saved' : 'New comparison'}
            </Pill>
          </span>
        }
        actions={
          <>
            <Button
              variant="ghost"
              onClick={async () => {
                if (!dirty || (await appConfirm('Discard unsaved changes?'))) navigate(basePath);
              }}
            >
              Back
            </Button>
            <Button
              variant="secondary"
              disabled={
                exporting || checkingProject || (!initialSheet && checkedProjectId !== projectId)
              }
              onClick={exportExcel}
            >
              {exporting ? 'Exporting…' : 'Export Excel'}
            </Button>
            {estimateVendors.length > 0 && (
              <details className="vc-menu" data-testid="vendor-estimate-menu">
                <summary>Vendor Estimate</summary>
                <div className="vc-menu-content">
                  {estimateVendors.map((vendor) => (
                    <Button
                      key={vendor.id}
                      variant="ghost"
                      onClick={(e) => {
                        e.currentTarget.closest('details')?.removeAttribute('open');
                        exportEstimate(vendor);
                      }}
                    >
                      {vendor.name}
                    </Button>
                  ))}
                </div>
              </details>
            )}
            <Button
              disabled={
                saving ||
                quotationPending ||
                checkingProject ||
                (!initialSheet && (!projectId || checkedProjectId !== projectId))
              }
              onClick={() => save()}
            >
              {saving ? 'Saving…' : 'Save Comparison'}
            </Button>
            {initialSheet && (
              <DeleteRateComparison sheet={initialSheet} onDeleted={() => navigate(basePath)} />
            )}
          </>
        }
      />
      {initialSheet && <RecordContext type="vendor-comparison" id={initialSheet.id} />}
      {checkingProject && <p role="status">Checking for an existing vendor comparison…</p>}
      {projectLookup.isError && (
        <p role="alert">
          Could not check this project for an existing vendor comparison.{' '}
          <Button variant="ghost" onClick={projectLookup.refetch}>Retry</Button>
        </p>
      )}
      {!initialSheet && projects.isError && (
        <p role="alert">
          Could not load projects.{' '}
          <Button variant="ghost" onClick={projects.refetch}>Retry</Button>
        </p>
      )}
      <Tabs
        value={workspaceTab}
        onChange={setWorkspaceTab}
        options={[
          { value: 'overview', label: 'Overview' },
          { value: 'comparison', label: 'Sheet' },
          { value: 'history', label: 'Revision History' },
        ]}
      />
      {workspaceTab === 'overview' && (
        <Card title="Comparison Summary" flush>
          <div role="tabpanel" aria-label="Overview">
            <div className="inos-table-wrap">
              <table className="inos-table vc-overview-table" aria-label="Finalised Vendor Summary">
                <thead>
                  <tr>
                    <th scope="col">S.no</th>
                    <th scope="col">Trade</th>
                    <th scope="col">Finalised Vendor</th>
                    <th scope="col" className="text-right">
                      Amount
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {!trades.length && (
                    <tr>
                      <td colSpan={4}>No trades in this sheet.</td>
                    </tr>
                  )}
                  {trades.map((trade, index) => {
                    const vendor = trade.vendors.find(({ id }) => id === trade.finalised_vendor_id);
                    return (
                      <tr key={trade.id}>
                        <td>{index + 1}</td>
                        <td>
                          <button
                            className="vc-overview-trade"
                            type="button"
                            onClick={() => openTrade(trade.id)}
                          >
                            {trade.name}
                          </button>
                        </td>
                        <td>
                          {vendor?.name || 'Pending'}
                          {vendor && !completeQuote(vendor) && (
                            <span className="vc-incomplete"> · Incomplete quote</span>
                          )}
                        </td>
                        <td className="text-right whitespace-nowrap">
                          {money(vendor ? quoteTotal(vendor) : 0)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr className="vc-total">
                    <th scope="row" colSpan={3}>
                      Total Finalised Amount
                    </th>
                    <td className="text-right">{money(total)}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
            <div className="vc-overview-notes">
              <p className="inos-hint">
                {pendingCount} {pendingCount === 1 ? 'trade' : 'trades'} pending selection
              </p>
              <Field label="Comparison Notes" htmlFor="vc-overview-notes">
                <TextArea
                  id="vc-overview-notes"
                  rows={3}
                  maxLength={10000}
                  value={notes}
                  onChange={(event) => setNotes(event.target.value)}
                />
              </Field>
            </div>
          </div>
        </Card>
      )}
      {workspaceTab === 'comparison' && (
        <div className="vc-layout" role="tabpanel" aria-label="Sheet">
          <Card className="vc-trades">
            <div className="vc-trades-heading">
              <h2>
                Trades <span>{trades.length}</span>
              </h2>
              <details className="vc-menu">
                <summary>+ Trade</summary>
                <div className="vc-menu-content">
                  {tradeActions}
                  {!availableTrades.length && !canCreateTrade && (
                    <span>No Trades Available to Add</span>
                  )}
                </div>
              </details>
            </div>
            {catalogueError && (
              <p role="alert">
                Trade catalogue unavailable.{' '}
                <Button variant="ghost" onClick={retryCatalogue}>
                  Retry
                </Button>
              </p>
            )}
            <TextInput
              type="search"
              aria-label="Search Trades"
              placeholder="Search trades…"
              value={tradeSearch}
              onChange={(event) => setTradeSearch(event.target.value)}
            />
            <div className="vc-trade-controls">
              <div className="vc-filters" aria-label="Filter Trades" role="group">
                {[
                  ['all', `All ${trades.length}`],
                  ['pending', `Pending ${pendingCount}`],
                  ['finalised', `Finalised ${finalisedTrades.length}`],
                ].map(([filter, label]) => (
                  <button
                    key={filter}
                    type="button"
                    aria-pressed={tradeFilter === filter}
                    onClick={() => setTradeFilter(filter)}
                  >
                    {label}
                  </button>
                ))}
              </div>
              {active && (
                <div className="vc-toolbar-actions">
                  <button
                    type="button"
                    className="vc-arrow"
                    aria-label="Scroll Left"
                    onClick={() => quoteBoard.current?.scrollBy({ left: -360 })}
                  >
                    <ChevronLeft size={18} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    className="vc-arrow"
                    aria-label="Scroll Right"
                    onClick={() => quoteBoard.current?.scrollBy({ left: 360 })}
                  >
                    <ChevronRight size={18} aria-hidden="true" />
                  </button>
                  <button type="button" className="vc-add-vendor" onClick={addVendor}>
                    <Plus size={16} aria-hidden="true" /> Add Vendor
                  </button>
                </div>
              )}
            </div>
            <div className="vc-trade-band">
              <div ref={tradeStrip} className="vc-trade-list" aria-label="Trades">
                {!matchingTrades.length && <p className="inos-hint">No matching trades.</p>}
                {matchingTrades.map((trade) => (
                  <button
                    key={trade.id}
                    type="button"
                    className="vc-trade"
                    aria-current={trade.id === activeId ? 'true' : undefined}
                    onClick={() => openTrade(trade.id)}
                  >
                    {trade.name || 'Unnamed Trade'}
                  </button>
                ))}
              </div>
              {active && (
                <p className="vc-quote-legend">
                  {plural(active.vendors.length, 'vendor quote')} · lowest rate per item in green
                </p>
              )}
            </div>
          </Card>
          <div className="vc-main">
            {!active && (
              <Card title="No Trades in This Sheet">
                <p className="inos-hint">
                  Add an existing trade or create a new trade to start comparing vendors.
                </p>
              </Card>
            )}
            {active && (
              <Card flush className="vc-sheet">
                {vendors.isError && (
                  <p role="alert" className="vc-hint">
                    Vendor directory unavailable.{' '}
                    <Button variant="ghost" onClick={vendors.refetch}>
                      Retry
                    </Button>
                  </p>
                )}
                <div
                  ref={quoteBoard}
                  className="vc-quote-board"
                  role="region"
                  aria-label="Vendor Quotes"
                  tabIndex={0}
                  onTransitionEnd={(event) => {
                    if (
                      event.propertyName === 'width' &&
                      event.target.matches('.vc-quote.is-expanded')
                    )
                      revealExpandedQuote();
                  }}
                  data-testid="trade-comparison-table"
                >
                  {!orderedVendors.length && (
                    <section className="vc-quote is-expanded">
                      <header className="vc-quote-header">
                        <strong>Item Scope</strong>
                        <p>Add a vendor to enter rates for these items.</p>
                      </header>
                      <div className="vc-quote-body">{renderScope()}</div>
                    </section>
                  )}
                  {orderedVendors.map((vendor, position) => {
                    const picked = active.finalised_vendor_id === vendor.id;
                    const expanded = expandedVendorId === vendor.id;
                    const total = quoteTotal(vendor);
                    const complete = completeQuote(vendor);
                    const hasRates = vendor.items.some(({ rate }) => rate != null && rate !== '');
                    const renderRate = (item, index) => {
                      const rate = vendor.items[index]?.rate;
                      const pending = rate == null || rate === '';
                      const isLowest = !pending && rate === lowestRates[index];
                      const className = cx(
                        'vc-quote-rate',
                        isLowest && 'is-low',
                        pending && 'is-pending',
                      );
                      return expanded ? (
                        <div className={className}>
                          {!pending && <span aria-hidden="true">₹</span>}
                          <TextInput
                            className="vc-cell-input"
                            aria-label={
                              'Rate ' +
                              (index + 1) +
                              ' for ' +
                              vendor.name +
                              (isLowest ? ', lowest rate' : '')
                            }
                            type="number"
                            step="any"
                            placeholder="Pending"
                            value={rate ?? ''}
                            onChange={(event) =>
                              editRate(
                                vendor,
                                item.id,
                                event.target.value === '' ? null : Number(event.target.value),
                              )
                            }
                          />
                        </div>
                      ) : (
                        <span
                          className={className}
                          aria-label={isLowest ? money(rate) + ', lowest rate' : undefined}
                        >
                          {pending ? 'Pending' : money(rate)}
                        </span>
                      );
                    };
                    return (
                      <article
                        key={vendor.id}
                        className={cx('vc-quote', expanded && 'is-expanded')}
                        style={{ zIndex: orderedVendors.length - position }}
                      >
                        <header className="vc-quote-header">
                          <div className="vc-quote-heading">
                            <span className="vc-quote-kicker">Vendor {position + 1}</span>
                            <Popover>
                              <PopoverTrigger asChild>
                                <button
                                  type="button"
                                  className="vc-quote-edit"
                                  aria-label={'Edit Vendor ' + (position + 1)}
                                  title={'Edit ' + vendor.name}
                                >
                                  <Pencil size={13} aria-hidden="true" />
                                </button>
                              </PopoverTrigger>
                              <PopoverContent
                                align="start"
                                sideOffset={8}
                                className="vc-quote-editor"
                                aria-label={'Edit vendor ' + (position + 1) + ' details'}
                              >
                                <Field label="Vendor Name">
                                  <TextInput
                                    aria-label={'Vendor ' + (position + 1) + ' name'}
                                    value={vendor.name}
                                    onChange={(event) =>
                                      editVendor(vendor.id, { name: event.target.value })
                                    }
                                  />
                                </Field>
                                <Field label="Directory Vendor">
                                  <SelectInput
                                    aria-label={'Select Vendor ' + (position + 1)}
                                    value={vendor.custom ? '' : vendor.id}
                                    placeholder="Select Directory Vendor"
                                    onChange={(event) => selectVendor(vendor, event.target.value)}
                                  >
                                    {!vendor.custom &&
                                      !directory.some(
                                        (entry) => String(entry.id) === vendor.id,
                                      ) && <option value={vendor.id}>{vendor.name}</option>}
                                    {directory
                                      .filter(
                                        (entry) =>
                                          !active.vendors.some(
                                            ({ id }) => id === String(entry.id) && id !== vendor.id,
                                          ),
                                      )
                                      .map((entry) => (
                                        <option key={entry.id} value={entry.id}>
                                          {entry.name || entry.company_name || entry.business_name}
                                        </option>
                                      ))}
                                  </SelectInput>
                                </Field>
                                <Field label="Vendor Notes">
                                  <TextArea
                                    aria-label={'Vendor ' + (position + 1) + ' notes'}
                                    rows={2}
                                    maxLength={10000}
                                    value={vendor.notes || ''}
                                    onChange={(event) =>
                                      editVendor(vendor.id, { notes: event.target.value })
                                    }
                                  />
                                </Field>
                                <div className="vc-footer-actions">
                                  {picked && (
                                    <Button
                                      variant="secondary"
                                      onClick={() =>
                                        editTrade(active.id, { finalised_vendor_id: '' })
                                      }
                                    >
                                      Clear Finalisation
                                    </Button>
                                  )}
                                  <Button
                                    variant="ghost"
                                    className="vc-danger"
                                    onClick={() => removeVendor(vendor)}
                                  >
                                    Remove Vendor
                                  </Button>
                                </div>
                              </PopoverContent>
                            </Popover>
                          </div>
                          <button
                            type="button"
                            className="vc-quote-toggle"
                            aria-expanded={expanded}
                            onClick={() => showVendor(expanded ? null : vendor.id)}
                          >
                            <strong title={vendor.name}>{vendor.name || 'Unnamed Vendor'}</strong>
                            <ChevronRight
                              size={18}
                              className="vc-quote-chevron"
                              aria-hidden="true"
                            />
                            <span className="vc-quote-summary">
                              <span className="vc-quote-total">
                                <span className="vc-quote-kicker">Quoted Total</span>
                                <strong>{hasRates ? money(total) : '—'}</strong>
                              </span>
                              <span className="vc-quote-badges">
                                {complete && total === lowest && (
                                  <span className="vc-lowest-badge">Lowest</span>
                                )}
                                {picked && (
                                  <Pill tone="ok" dot={false}>
                                    Finalised
                                  </Pill>
                                )}
                                {hasRates && !complete && (
                                  <Pill tone="warn" dot={false}>
                                    Incomplete Quote
                                  </Pill>
                                )}
                                {!picked && (!hasRates || complete) && (
                                  <Pill dot={false}>Draft</Pill>
                                )}
                              </span>
                            </span>
                          </button>
                        </header>
                        <div
                          className={cx('vc-quote-body', expanded && 'vc-reveal')}
                          onClick={expanded ? undefined : () => showVendor(vendor.id)}
                        >
                          {expanded ? (
                            renderScope(renderRate)
                          ) : (
                            <>
                              <div className="vc-quote-labels vc-quote-row">Rate</div>
                              {active.items.map((item, index) => (
                                <div
                                  key={item.id}
                                  className="vc-quote-row"
                                  aria-label={item.description}
                                >
                                  {renderRate(item, index)}
                                </div>
                              ))}
                            </>
                          )}
                          {!active.items.length && !expanded && <p className="vc-empty-quote">No items yet</p>}
                          {expandedVendorId === null && position === 0 && (
                            <div className="vc-add-item-row">
                              <Button size="sm" variant="ghost" icon={Plus} onClick={(event) => {
                                event.stopPropagation();
                                showVendor(vendor.id);
                                addSharedItem();
                              }}>Add Item</Button>
                            </div>
                          )}
                        </div>
                        <footer className="vc-quote-footer">
                          {expanded ? (
                            <>
                              <button
                                type="button"
                                className="vc-quote-link"
                                onClick={() => {
                                  showVendor(null);
                                  quoteBoard.current
                                    .querySelector('.is-expanded .vc-quote-toggle')
                                    ?.focus();
                                }}
                              >
                                Collapse
                              </button>
                              <Button
                                size="sm"
                                variant="secondary"
                                onClick={() => exportEstimate(vendor)}
                                data-testid="vendor-estimate-export"
                              >
                                Export Estimate
                              </Button>
                              {!picked && (
                                <Button
                                  size="sm"
                                  variant="primary"
                                  disabled={saving || quotationPending || !active.items.length}
                                  onClick={() => finaliseVendor(vendor)}
                                >
                                  Finalise Vendor
                                </Button>
                              )}
                            </>
                          ) : (
                            <button
                              type="button"
                              className="vc-quote-link"
                              onClick={(event) => {
                                showVendor(vendor.id);
                                event.currentTarget
                                  .closest('article')
                                  .querySelector('.vc-quote-toggle')
                                  .focus();
                              }}
                            >
                              Click to Open
                            </button>
                          )}
                        </footer>
                      </article>
                    );
                  })}
                  <button type="button" className="vc-add-tile" onClick={addVendor}>
                    <span aria-hidden="true">
                      <Plus size={18} />
                    </span>
                    Add Vendor
                  </button>
                </div>
                <div className="vc-footer">
                  <span className="vc-save-state">{saveState}</span>
                  <div className="vc-footer-actions">
                    <Button
                      variant="ghost"
                      className="vc-danger"
                      onClick={() => removeTrade(active)}
                    >
                      Remove Trade
                    </Button>
                    <Button
                      variant="secondary"
                      disabled={!previousTrade}
                      onClick={() => openTrade(previousTrade.id)}
                    >
                      Previous Trade
                    </Button>
                    <Button disabled={!nextTrade} onClick={() => openTrade(nextTrade.id)}>
                      {nextTrade ? `Next trade: ${nextTrade.name} →` : 'Next Trade'}
                    </Button>
                  </div>
                </div>
              </Card>
            )}
          </div>
        </div>
      )}
      {workspaceTab === 'history' && (
        <div role="tabpanel" aria-label="Revision History">
          {initialSheet ? (
            <VersionHistory
              type="vendor-comparison"
              id={initialSheet.id}
              title="Revision & Approval History"
            />
          ) : (
            <Card title="Revision & Approval History">
              <p className="inos-hint">
                Save this vendor comparison to start its revision and approval history.
              </p>
            </Card>
          )}
        </div>
      )}
    </Page>
  );
}
