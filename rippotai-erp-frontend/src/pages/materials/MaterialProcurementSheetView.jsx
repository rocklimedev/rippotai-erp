import { usePermission } from '@/hooks/use-permission';
import SheetSettings from '@/components/procurement-sheet/SheetSettings';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Modal } from '@/components/projects/_projects-ui';
import { customValuesOf, itemSheet, sheetsOf } from '@/components/procurement-sheet/sheets';
import ProcurementColumns from '@/components/procurement-sheet/ProcurementColumns';
import ProcurementImage from '@/components/procurement-sheet/ProcurementImage';
import { addProcurementImage } from '@/components/procurement-sheet/excel-image';
import {
  customColumnIndex,
  procurementColumnOrder,
  sheetFields,
  RECORD_COLUMNS,
} from '@/components/procurement-sheet/columns';
import '@/components/procurement-sheet/procurement-sheet.css';
import RecordContext from '@/components/record-context/RecordContext';
import VersionHistory from '@/components/record-context/VersionHistory';
import { useRecordInfo } from '@/components/record-context/useRecordInfo';
import DeleteMaterialProcurement from '@/components/materials/DeleteMaterialProcurement';
import {
  ArrowLeft,
  Download,
  Edit,
  FileSpreadsheet,
  Layers,
  Pencil,
  Send,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import ExcelJS from 'exceljs';
import {
  AREA_FORMAT,
  INR_FORMAT,
  QTY_FORMAT,
  addMonogram,
  finishSheet,
  saveWorkbook,
  setWidths,
  styleBodyRow,
  styleHeaderRow,
  styleTotalsRow,
  writeBrandHeader,
  xlToday,
} from '@/lib/brandExcel';

import {
  useGetMaterialProcurementQuery,
  useSubmitMaterialProcurementMutation,
  useUpdateMaterialProcurementMutation,
} from '../../api/procuerment/material-procurement.api';
import { Input } from '@/components/ui/input';
import { useGetProjectsQuery } from '../../api/projects/project.api';
import { Label } from '@/components/ui/label';

import { PageHeader } from '@/components/site-ops/PageHeader';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';

const numberValue = (value) => Number(value || 0);

const formatNumber = (value, maximumFractionDigits = 2) =>
  numberValue(value).toLocaleString('en-IN', {
    minimumFractionDigits: 0,
    maximumFractionDigits,
  });

const formatCurrency = (value) =>
  numberValue(value).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

/** Resolve display values from item + materialMaster (matches your Excel columns) */
const resolveItem = (item) => {
  const master = item.materialMaster || {};

  return {
    serialNo: item.serialNo,
    area: item.area || '—',
    location: item.location || '—',
    material: item.material || master.category || master.name || '—',
    brand: item.brand || master.brand || '—',
    imageUrl: item.imageUrl,
    name: item.name || master.name || '—',
    code: item.code || master.material_code || '—',
    customValues: customValuesOf(item),
    wallArea: item.wallArea,
    floorArea: item.floorArea,
    ceilingArea: item.ceilingArea,
    totalArea: item.totalArea,
    quantity: item.quantity,
    price: item.price,
    amount: item.amount,
  };
};

export default function MaterialProcurementSheetView() {
  const navigate = useNavigate();
  const { id } = useParams();
  const canConfigure = usePermission('material-procurement', 'update');
  const recordInfo = useRecordInfo('procurement-sheet', id);

  const {
    data: response,
    refetch,
    isLoading,
    isFetching,
    error,
  } = useGetMaterialProcurementQuery(id, {
    skip: !id,
    refetchOnMountOrArgChange: true,
  });

  const [submitMaterialProcurement, { isLoading: submitting }] =
    useSubmitMaterialProcurementMutation();
  const [updateMaterialProcurement, { isLoading: savingSheets }] =
    useUpdateMaterialProcurementMutation();
  const [activeSheet, setActiveSheet] = useState(null);
  const [exporting, setExporting] = useState(false);
  const { data: projectsData } = useGetProjectsQuery({});
  const [sheetDialog, setSheetDialog] = useState(null);

  const procurement = response?.data ?? response;

  if (isLoading || (isFetching && !procurement)) {
    return (
      <div className="space-y-6">
        <PageHeader
          eyebrow="Procurement"
          title="Material Procurement"
          description="Loading procurement sheet..."
        />
        <Card>
          <CardContent className="py-16 text-center text-sm text-muted-foreground">
            Loading procurement sheet...
          </CardContent>
        </Card>
      </div>
    );
  }

  if (error || !procurement) {
    return (
      <div className="space-y-6">
        <PageHeader
          eyebrow="Procurement"
          title="Material Procurement"
          description="The requested procurement sheet could not be found."
        />
        <Card>
          <CardContent className="flex flex-col items-center gap-4 py-16 text-center">
            <FileSpreadsheet className="h-10 w-10 text-muted-foreground" />
            <p className="text-sm text-muted-foreground">Unable to load this procurement sheet.</p>
            <Button
              variant="outline"
              onClick={() => navigate('/procurement/material-procurement/list')}
            >
              <ArrowLeft className="mr-2 h-4 w-4" />
              Back to Procurement
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  const allItems = procurement.items || [];
  const sheets = sheetsOf(procurement);
  const sheetOf = (item) => itemSheet(item, sheets);
  const activeName = sheets.some((sheet) => sheet.name === activeSheet)
    ? activeSheet
    : sheets[0]?.name;
  const activeSheetDefinition = sheets.find((sheet) => sheet.name === activeName);
  const customFields = activeSheetDefinition?.customFields ?? [];
  const columnOrder = procurementColumnOrder(activeSheetDefinition, true);
  const { visible, totalsStart } = sheetFields(activeSheetDefinition, columnOrder);
  const sheetStats = Object.fromEntries(
    sheets.map((sheet) => [sheet.name, { count: 0, amount: 0 }]),
  );
  allItems.forEach((item) => {
    const stat = sheetStats[sheetOf(item)];
    if (stat) {
      stat.count += 1;
      stat.amount += numberValue(item.amount);
    }
  });
  const items = allItems.filter((item) => sheetOf(item) === activeName);
  const resolvedItems = items.map(resolveItem);
  // Every procurement sheet can be edited (submitted ones keep their status).
  const canEdit = true;

  const toPayloadItem = (item, sheetName, index) => {
    const num = (v) => (v === null || v === undefined || v === '' ? undefined : Number(v));
    return {
      serialNo: index + 1,
      materialId: item.materialId || item.materialMaster?.id || null,
      brand: item.brand || undefined,
      imageUrl: item.imageUrl || undefined,
      customValues: customValuesOf(item),
      sheetName,
      area: item.area || undefined,
      location: item.location || undefined,
      wallArea: num(item.wallArea),
      floorArea: num(item.floorArea),
      ceilingArea: num(item.ceilingArea),
      totalArea: num(item.totalArea),
      isTotalAreaManual: item.isTotalAreaManual ?? undefined,
      quantity: Number(item.quantity || 0),
      price: Number(item.price || 0),
      amount: Number(item.amount || 0),
    };
  };

  /** Save a new sheet list; rows of a renamed sheet follow it, rows of a deleted sheet are dropped. */
  const saveSheets = async (nextSheets, { rename, remove } = {}) => {
    const nextItems = allItems
      .map((item) => {
        const current = sheetOf(item);
        if (remove && current === remove) return null;
        return { item, sheetName: rename && current === rename.from ? rename.to : current };
      })
      .filter(Boolean)
      .map(({ item, sheetName }, index) => toPayloadItem(item, sheetName, index));
    try {
      await updateMaterialProcurement({
        id: procurement.id,
        sheets: nextSheets.map((sheet) => ({
          name: sheet.name,
          ...(sheet.type ? { type: sheet.type } : {}),
          customFields: sheet.customFields,
          columnOrder: sheet.columnOrder,
        })),
        ...(rename && {
          sheetSettings: [{
            sheetName: rename.to,
            hiddenFields: nextSheets.find((sheet) => sheet.name === rename.to)?.hiddenFields ?? [],
          }],
        }),
        ...(rename || remove ? { items: nextItems } : {}),
      }).unwrap();
      return true;
    } catch (saveError) {
      toast.error(saveError?.data?.message || saveError?.message || 'Unable to update the sheets.');
      return false;
    }
  };

  const confirmSheetDialog = async () => {
    if (sheetDialog.mode === 'delete') {
      if (sheets.length === 1)
        return toast.error('A procurement sheet needs at least one material type.');
      const remaining = sheets.filter((sheet) => sheet.name !== sheetDialog.from);
      if (await saveSheets(remaining, { remove: sheetDialog.from })) {
        toast.success(`${sheetDialog.from} deleted.`);
        setActiveSheet(remaining[0].name);
        setSheetDialog(null);
      }
      return;
    }
    const name = String(sheetDialog.name || '').trim();
    if (!name) return toast.error('Enter a category name.');
    if (
      sheets.some(
        (sheet) =>
          sheet.name.toLowerCase() === name.toLowerCase() && sheet.name !== sheetDialog.from,
      )
    )
      return toast.error('A category with this name already exists.');
    const next =
      sheetDialog.mode === 'new'
        ? [...sheets, { name, type: null }]
        : sheets.map((sheet) => (sheet.name === sheetDialog.from ? { ...sheet, name } : sheet));
    const ok = await saveSheets(
      next,
      sheetDialog.mode === 'rename' ? { rename: { from: sheetDialog.from, to: name } } : {},
    );
    if (ok) {
      toast.success(sheetDialog.mode === 'new' ? `${name} category added.` : 'Category renamed.');
      setActiveSheet(name);
      setSheetDialog(null);
    }
  };

  const projectList = Array.isArray(projectsData)
    ? projectsData
    : projectsData?.data || projectsData?.items || [];
  const project = procurement.project || projectList.find((p) => p.id === procurement.projectId);
  const projectName = project?.name || project?.projectName || project?.title || '—';

  const allResolved = allItems.map(resolveItem);
  const sheetArea = resolvedItems.reduce((total, item) => total + numberValue(item.totalArea), 0);
  const sheetQuantity = resolvedItems.reduce(
    (total, item) => total + numberValue(item.quantity),
    0,
  );
  const sheetAmount = resolvedItems.reduce((total, item) => total + numberValue(item.amount), 0);

  const totalQuantity = allResolved.reduce((total, item) => total + numberValue(item.quantity), 0);
  const totalAmount = allResolved.reduce((total, item) => total + numberValue(item.amount), 0);

  const handleSubmit = async () => {
    try {
      await submitMaterialProcurement(procurement.id).unwrap();
      toast.success('Material procurement submitted.');
    } catch (submitError) {
      toast.error(
        submitError?.data?.message || submitError?.message || 'Unable to submit procurement.',
      );
    }
  };

  /** Download Excel: same columns as the shared template, in the Rippotai brand format. */
  const handleDownloadExcel = async () => {
    setExporting(true);
    try {
      // Hidden sheets may still hold signed links issued when the page first opened.
      const renew = allItems.some(({ imageUrl }) => {
        const expires = imageUrl?.match(/[?&]expires=(\d+)/)?.[1];
        return expires && Number(expires) * 1000 < Date.now() + 60000;
      });
      const fresh = renew ? await refetch().unwrap() : null;
      const exportRecord = fresh?.data ?? fresh ?? procurement;
      const exportSheets = sheetsOf(exportRecord);
      const headers = [
        'S. No.',
        'Area',
        'Location',
        'Material',
        'Image',
        'Brand',
        'Name',
        'Code',
        'Wall(Sq.ft)',
        'Floor(Sq.ft)',
        'Ceiling(Sq.ft)',
        'Total Area(Sq.ft)',
        'Quantity',
        'Price',
        'Amount',
      ];
      const HEADER = 5;
      const workbook = new ExcelJS.Workbook();
      workbook.creator = 'Rippotai Architecture';
      const imageId = await addMonogram(workbook);
      const standardFormats = {
        wallArea: AREA_FORMAT,
        floorArea: AREA_FORMAT,
        ceilingArea: AREA_FORMAT,
        totalArea: AREA_FORMAT,
        quantity: QTY_FORMAT,
        price: INR_FORMAT,
        amount: INR_FORMAT,
      };
      // Include sheets that have rows or custom column definitions.
      const groups = exportSheets
        .map((sheetDef) => ({
          name: sheetDef.name,
          customFields: sheetDef.customFields ?? [],
          columnOrder: procurementColumnOrder(sheetDef, true),
          rows: (exportRecord.items || []).filter((item) => itemSheet(item, exportSheets) === sheetDef.name).map(resolveItem),
        }))
        .filter((group) => group.rows.length || group.customFields.length);
      if (!groups.length)
        groups.push({
          name: 'Material Procurement',
          rows: [],
          customFields: [],
          columnOrder: RECORD_COLUMNS,
        });
      const usedNames = new Set();
      let missingImages = 0;
      for (const group of groups) {
        const fromStandard = (values, customValue) =>
          group.columnOrder.map((column) =>
            column.startsWith('custom-')
              ? customValue(customColumnIndex(column))
              : values[RECORD_COLUMNS.indexOf(column)],
          );
        const columnNumber = (column) => group.columnOrder.indexOf(column) + 1;
        const groupHeaders = fromStandard(headers, (index) => group.customFields[index]);
        const last = groupHeaders.length;
        const formats = Object.fromEntries(
          Object.entries(standardFormats).map(([column, format]) => [
            columnNumber(column),
            format,
          ]),
        );
        let tab =
          group.name
            .replace(/[\\/?*[\]:]/g, ' ')
            .slice(0, 31)
            .trim() || 'Sheet';
        while (usedNames.has(tab.toLowerCase())) tab = `${tab.slice(0, 28)} ${usedNames.size}`;
        usedNames.add(tab.toLowerCase());
        const sheet = workbook.addWorksheet(tab);
        setWidths(
          sheet,
          fromStandard([8, 14, 14, 18, 15, 14, 24, 12, 13, 13, 15, 15, 12, 14, 16], () => 22),
        );
        writeBrandHeader(sheet, {
          title: `Material procurement list – ${group.name}`,
          // projectName falls back to the raw project id when the project is not loaded — never print an id.
          project:
            projectName === '—' || /^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(projectName)
              ? ''
              : projectName,
          meta: [procurement.procurementNo, xlToday()].filter(Boolean).join(' · '),
          lastCol: last,
          imageId,
        });
        sheet.getRow(HEADER).values = groupHeaders;
        styleHeaderRow(sheet.getRow(HEADER), 1, last, { right: Object.keys(formats).map(Number) });
        for (const [index, item] of group.rows.entries()) {
          const row = sheet.getRow(HEADER + 1 + index);
          row.values = fromStandard(
            [
              index + 1,
              item.area,
              item.location,
              item.material,
              null,
              item.brand,
              item.name,
              item.code,
              numberValue(item.wallArea),
              numberValue(item.floorArea),
              numberValue(item.ceilingArea),
              numberValue(item.totalArea),
              numberValue(item.quantity),
              numberValue(item.price),
              numberValue(item.amount),
            ],
            (fieldIndex) => item.customValues[fieldIndex] ?? '',
          );
          styleBodyRow(row, 1, last, formats);
          row.getCell(columnNumber('serialNo')).alignment = {
            vertical: 'top',
            horizontal: 'center',
          };
          if (item.imageUrl) {
            const col = columnNumber('imageUrl');
            try {
              await addProcurementImage(workbook, sheet, row, col, item.imageUrl);
            } catch {
              missingImages++;
              row.getCell(col).value = 'Unavailable';
            }
          }
        }
        const lastItem = HEADER + group.rows.length;
        const totals = sheet.getRow(lastItem + 1);
        totals.getCell(columnNumber('ceilingArea')).value = 'Totals';
        totals.getCell(columnNumber('totalArea')).value = group.rows.reduce(
          (t, i) => t + numberValue(i.totalArea),
          0,
        );
        totals.getCell(columnNumber('quantity')).value = group.rows.reduce(
          (t, i) => t + numberValue(i.quantity),
          0,
        );
        totals.getCell(columnNumber('amount')).value = group.rows.reduce(
          (t, i) => t + numberValue(i.amount),
          0,
        );
        styleTotalsRow(totals, 1, last, formats);
        finishSheet(sheet, {
          headerRow: HEADER,
          lastCol: last,
          lastRow: lastItem + 1,
          filterTo: lastItem,
        });
      }

      await saveWorkbook(
        workbook,
        `${procurement.procurementNo || 'MP'}-Material-Procurement.xlsx`,
      );
      if (missingImages) toast.warning(`Excel downloaded with ${missingImages} unavailable image(s).`);
      else toast.success('Excel downloaded successfully.');
    } catch (err) {
      console.error(err);
      toast.error('Failed to generate Excel file.');
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-6 pb-10">
      <PageHeader
        eyebrow="Procurement"
        title={procurement.procurementNo || 'Material Procurement'}
        description={recordInfo}
      />
      <RecordContext type="procurement-sheet" id={id} />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button
          variant="outline"
          onClick={() => navigate('/procurement/material-procurement/list')}
        >
          <ArrowLeft className="mr-2 h-4 w-4" />
          Back
        </Button>

        <div className="flex flex-wrap gap-2">
          <DeleteMaterialProcurement
            procurement={procurement}
            onDeleted={() => navigate('/procurement/material-procurement/list')}
          />
          {/* Download Excel – always available */}
          <Button variant="outline" onClick={handleDownloadExcel} disabled={exporting}>
            <Download className="mr-2 h-4 w-4" />
            {exporting ? 'Preparing Excel…' : 'Download Excel'}
          </Button>

          <Button variant="outline" asChild>
            <Link
              to={`/procurement/material-procurement/${procurement.id}/edit`}
              data-testid="procurement-edit"
            >
              <Edit className="mr-2 h-4 w-4" />
              Edit
            </Link>
          </Button>
          {procurement.status === 'DRAFT' && (
            <Button disabled={submitting} onClick={handleSubmit}>
              <Send className="mr-2 h-4 w-4" />
              {submitting ? 'Submitting...' : 'Submit'}
            </Button>
          )}
        </div>
      </div>

      {procurement.remarks && (
        <div>
          <p className="text-xs normal-case tracking-wide text-muted-foreground">Remarks</p>
          <p className="mt-2 whitespace-pre-wrap text-sm">{procurement.remarks}</p>
        </div>
      )}

      {/* ========== Excel-like sheet view ========== */}
      <Card className="mps-sheet overflow-hidden">
        <CardContent className="p-0">
          <div className="px-4 pt-3">
            <div className="mps-tabs" role="tablist" aria-label="Procurement Categories">
              {sheets.map((sheet) => (
                <button
                  key={sheet.name}
                  type="button"
                  role="tab"
                  aria-selected={sheet.name === activeName}
                  className={`mps-tab ${sheet.name === activeName ? 'is-active' : ''}`}
                  onClick={() => setActiveSheet(sheet.name)}
                >
                  <span>{sheet.name}</span>
                  <span className="mps-tab__count">{sheetStats[sheet.name]?.count || 0}</span>
                </button>
              ))}
            </div>
            <div className="mps-sheetbar">
              <div>
                <strong>{activeName}</strong>
                <span className="mps-muted">
                  {' '}
                  · {items.length} item{items.length === 1 ? '' : 's'} · ₹{' '}
                  {formatCurrency(sheetAmount)}
                </span>
              </div>
              {canConfigure && activeSheetDefinition && (
                <SheetSettings
                  key={activeName}
                  sheet={activeSheetDefinition}
                  order={columnOrder}
                  onApply={(hiddenFields) => updateMaterialProcurement({
                    id: procurement.id,
                    sheetSettings: [{ sheetName: activeName, hiddenFields }],
                  }).unwrap()}
                />
              )}
              {canEdit && (
                <div className="flex flex-wrap gap-2">
                  <Button variant="outline" size="sm" asChild>
                    <Link
                      to={`/procurement/material-procurement/${procurement.id}/edit?sheet=${encodeURIComponent(activeName || '')}`}
                    >
                      <Edit className="mr-2 h-4 w-4" />
                      Edit Sheet
                    </Link>
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={savingSheets}
                    onClick={() => setSheetDialog({ mode: 'new', name: '' })}
                  >
                    <Layers className="mr-2 h-4 w-4" />
                    Add Category
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={savingSheets}
                    onClick={() =>
                      setSheetDialog({ mode: 'rename', from: activeName, name: activeName })
                    }
                  >
                    <Pencil className="mr-2 h-4 w-4" />
                    Rename
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    className="text-destructive hover:text-destructive"
                    disabled={savingSheets || sheets.length === 1}
                    onClick={() => setSheetDialog({ mode: 'delete', from: activeName })}
                  >
                    <Trash2 className="mr-2 h-4 w-4" />
                    Delete Sheet
                  </Button>
                </div>
              )}
            </div>
          </div>
          <div className="overflow-x-auto">
            {/* Excel-style table */}
            <table className="mps-table">
              <thead>
                {/* Title row (like Excel merged title) */}
                <tr className="mps-table__title">
                  <th colSpan={visible.length} className="mps-c">
                    Material Procurement List – {activeName}
                  </th>
                </tr>

                {/* Column headers – classic Excel look */}
                <tr className="mps-table__head">
                  <ProcurementColumns
                    order={visible}
                    standard={RECORD_COLUMNS}
                    renderCustom={(fieldIndex) => (
                      <th scope="col" className="mps-c">
                        {customFields[fieldIndex]}
                      </th>
                    )}
                  >
                    <th className="mps-c">S. No.</th>
                    <th className="mps-c">Area</th>
                    <th className="mps-c">Location</th>
                    <th className="mps-c">Material</th>
                    <th className="mps-c">Image</th>
                    <th className="mps-c">Brand</th>
                    <th className="mps-c">Name</th>
                    <th className="mps-c">Code</th>
                    <th className="mps-c is-num">Wall(Sq.ft)</th>
                    <th className="mps-c is-num">Floor(Sq.ft)</th>
                    <th className="mps-c is-num">Ceiling(Sq.ft)</th>
                    <th className="mps-c is-num">Total Area(Sq.ft)</th>
                    <th className="mps-c is-num">Quantity</th>
                    <th className="mps-c is-num">Price</th>
                    <th className="mps-c is-num">Amount</th>
                  </ProcurementColumns>
                </tr>
              </thead>

              <tbody>
                {resolvedItems.length === 0 ? (
                  <tr>
                    <td colSpan={visible.length} className="mps-c mps-empty">
                      No Materials in {activeName} yet.
                    </td>
                  </tr>
                ) : (
                  resolvedItems.map((item, index) => (
                    <tr
                      key={items[index]?.id || `${procurement.id}-${index}`}
                      className={index % 2 === 0 ? 'mps-row' : 'mps-row is-alt'}
                    >
                      <ProcurementColumns
                        order={visible}
                        standard={RECORD_COLUMNS}
                        renderCustom={(fieldIndex) => (
                          <td className="mps-c">{item.customValues[fieldIndex] || '—'}</td>
                        )}
                      >
                        <td className="mps-c mps-sno">{index + 1}</td>
                        <td className="mps-c">{item.area}</td>
                        <td className="mps-c">{item.location}</td>
                        <td className="mps-c is-strong">{item.material}</td>
                        <td className="mps-c"><ProcurementImage src={item.imageUrl} label={item.name} /></td>
                        <td className="mps-c">{item.brand}</td>
                        <td className="mps-c">{item.name}</td>
                        <td className="mps-c mps-code">{item.code}</td>
                        <td className="mps-c is-num">{formatNumber(item.wallArea)}</td>
                        <td className="mps-c is-num">{formatNumber(item.floorArea)}</td>
                        <td className="mps-c is-num">{formatNumber(item.ceilingArea)}</td>
                        <td className="mps-c is-num is-strong">{formatNumber(item.totalArea)}</td>
                        <td className="mps-c is-num">{formatNumber(item.quantity, 3)}</td>
                        <td className="mps-c is-num">{formatNumber(item.price, 2)}</td>
                        <td className="mps-c is-num is-strong">{formatNumber(item.amount, 2)}</td>
                      </ProcurementColumns>
                    </tr>
                  ))
                )}
              </tbody>

              {/* Totals row – Excel style */}
              <tfoot>
                <tr className="mps-table__total">
                  {totalsStart > 0 && (<td colSpan={totalsStart} className="mps-c is-num">
                    Totals · {activeName}
                  </td>)}
                  {visible.slice(totalsStart).map((column) => (
                    <td key={column} className="mps-c is-num">
                      {
                        {
                          totalArea: formatNumber(sheetArea),
                          quantity: formatNumber(sheetQuantity, 3),
                          amount: formatCurrency(sheetAmount),
                        }[column]
                      }
                    </td>
                  ))}
                </tr>
              </tfoot>
            </table>
          </div>
        </CardContent>
      </Card>

      {/* Summary footer */}
      <Card>
        <CardContent className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="font-medium">Procurement summary</p>
            <p className="text-sm text-muted-foreground">
              {allItems.length} items in {sheets.length} {sheets.length === 1 ? 'sheet' : 'sheets'}{' '}
              · {formatNumber(totalQuantity, 3)} total quantity
            </p>
          </div>
          <div className="text-left sm:text-right">
            <p className="text-sm text-muted-foreground">Total procurement value</p>
            <p className="text-2xl font-semibold">₹ {formatCurrency(totalAmount)}</p>
          </div>
        </CardContent>
      </Card>
      <VersionHistory type="procurement-sheet" id={id} />
      {sheetDialog && (
        <Modal
          open
          onClose={() => !savingSheets && setSheetDialog(null)}
          title={
            sheetDialog.mode === 'new'
              ? 'Add Procurement Category'
              : sheetDialog.mode === 'rename'
                ? 'Rename sheet'
                : 'Delete sheet?'
          }
          width={440}
          footer={
            <>
              <Button
                variant="outline"
                disabled={savingSheets}
                onClick={() => setSheetDialog(null)}
              >
                Cancel
              </Button>
              <Button
                variant={sheetDialog.mode === 'delete' ? 'destructive' : 'default'}
                disabled={savingSheets}
                onClick={confirmSheetDialog}
              >
                {savingSheets
                  ? 'Saving…'
                  : sheetDialog.mode === 'new'
                    ? 'Add category'
                    : sheetDialog.mode === 'rename'
                      ? 'Rename'
                      : 'Delete sheet'}
              </Button>
            </>
          }
        >
          {sheetDialog.mode === 'delete' ? (
            <p className="text-sm leading-relaxed">
              <strong>{sheetDialog.from}</strong> and its {sheetStats[sheetDialog.from]?.count || 0}{' '}
              material
              {(sheetStats[sheetDialog.from]?.count || 0) === 1 ? '' : 's'} will be removed from
              this procurement sheet.
            </p>
          ) : (
            <div className="space-y-2">
              <Label htmlFor="view-sheet-name">Category Name</Label>
              <Input
                id="view-sheet-name"
                autoFocus
                maxLength={120}
                value={sheetDialog.name}
                placeholder="e.g. Wallpaper"
                onChange={(event) => setSheetDialog((d) => ({ ...d, name: event.target.value }))}
                onKeyDown={(event) => event.key === 'Enter' && confirmSheetDialog()}
              />
            </div>
          )}
        </Modal>
      )}
    </div>
  );
}
