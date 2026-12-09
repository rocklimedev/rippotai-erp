import { NotFoundException } from '@nestjs/common';
import ExcelJS from 'exceljs';
import { QueryTypes } from 'sequelize';
import type { Sequelize } from 'sequelize-typescript';
import type { BuildFileKind } from './build-project-files';

type Row = Record<string, unknown>;
type Bindings = { id: string; projectId: string };

const records = (value: unknown): Row[] => {
  if (typeof value === 'string') value = JSON.parse(value);
  return Array.isArray(value)
    ? value.map((entry) =>
        entry && typeof entry === 'object' ? (entry as Row) : { entry },
      )
    : [];
};

function parsed(value: unknown): Row {
  if (typeof value === 'string') value = JSON.parse(value);
  return value && typeof value === 'object' ? (value as Row) : {};
}

function cell(value: unknown): ExcelJS.CellValue {
  if (value == null) return null;
  if (
    value instanceof Date ||
    typeof value === 'number' ||
    typeof value === 'boolean'
  )
    return value;
  return (
    typeof value === 'object' ? JSON.stringify(value) : String(value)
  ).slice(0, 32767);
}

function sheet(book: ExcelJS.Workbook, name: string, rows: Row[]) {
  const tab = book.addWorksheet(name);
  if (!rows.length) {
    tab.addRow(['No records']);
    return;
  }
  const keys = [...new Set(rows.flatMap(Object.keys))];
  tab.columns = keys.map((key) => ({
    header: key
      .replaceAll('_', ' ')
      .replace(/^./, (char) => char.toUpperCase()),
    width: 24,
  }));
  tab.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
  tab.getRow(1).fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FF1F453B' },
  };
  tab.views = [{ state: 'frozen', ySplit: 1 }];
  tab.autoFilter = {
    from: { row: 1, column: 1 },
    to: { row: 1, column: keys.length },
  };
  for (const row of rows) tab.addRow(keys.map((key) => cell(row[key])));
}

const recordQueries = {
  checklist: `SELECT checklist_name, description, status, completion_percentage, work_head, template_version
    FROM quality_checklists WHERE id = :id AND project_id = :projectId AND deleted_at IS NULL`,
  'daily-site-report': `SELECT report_date, status, weather_condition, weather_notes, site_condition,
    work_completed, work_items, materials, equipment, issue_items, issues, needs_attention,
    safety_incident, safety_notes, photos, next_day_plan
    FROM daily_site_reports WHERE id = :id AND project_id = :projectId`,
  'material-procurement': `SELECT procurement_no, status, remarks, sheets FROM material_procurements
    WHERE id = :id AND project_id = :projectId`,
  'vendor-rate-comparison': `SELECT title, notes, revision, snapshot FROM vendor_rate_comparisons
    WHERE id = :id AND project_id = :projectId`,
  'purchase-order': `SELECT po_number, po_date, target_delivery_date, agency_name, contact_person,
    phone, email, vendor_gstin, vendor_pan, ship_to_address, status, subtotal, discount,
    gst_percent, gst_amount, cartage, total_amount, notes, terms_and_conditions
    FROM purchase_orders WHERE id = :id AND project_id = :projectId`,
  'delivery-challan': `SELECT d.challan_number, d.challan_date, p.po_number, d.site_address, d.status,
    d.gate_pass_received, d.material_checked, d.general_remarks, d.discrepancy_notes,
    d.dispatched_at, d.received_at, d.attachment_url
    FROM delivery_challans d LEFT JOIN purchase_orders p ON p.id = d.purchase_order_id
    WHERE d.id = :id AND d.project_id = :projectId`,
};

const itemQueries = {
  checklist: `SELECT serial_number, checkpoint_name, checkpoint_description, phase, status,
    is_accepted, inspection_date, remarks FROM quality_checklist_items
    WHERE checklist_id = :id AND deleted_at IS NULL ORDER BY serial_number, id`,
  'material-procurement': `SELECT i.sheet_name, i.serial_no, m.name AS material, i.area, i.location,
    i.wall_area, i.floor_area, i.ceiling_area, i.total_area, i.quantity, i.brand,
    i.price, i.amount, i.custom_values FROM material_procurement_items i
    LEFT JOIN material_masters m ON m.id = i.material_id
    WHERE i.procurement_id = :id ORDER BY i.sheet_name, i.serial_no, i.id`,
  'purchase-order': `SELECT line_number, description, specification, brand, unit, ordered_quantity,
    received_quantity, pending_quantity, rate, amount, remarks FROM purchase_order_items
    WHERE purchase_order_id = :id ORDER BY line_number, id`,
  'delivery-challan': `SELECT line_number, description, brand, specification, quantity,
    accepted_quantity, shortage_quantity, damaged_quantity, rejected_quantity, condition_status,
    condition_notes, stored_at, remarks FROM delivery_challan_items
    WHERE delivery_challan_id = :id ORDER BY line_number, id`,
};

const pricedFields = new Set([
  'price',
  'rate',
  'amount',
  'subtotal',
  'discount',
  'gst_amount',
  'gst_percent',
  'cartage',
  'total_amount',
  'custom_values',
  'sheets',
]);
const withoutPrices = (row: Row) =>
  Object.fromEntries(
    Object.entries(row).filter(([key]) => !pricedFields.has(key)),
  );

const inventoryLedger = `SELECT t.transaction_date, m.material_code, m.name AS material, t.unit,
  t.transaction_type, t.quantity + 0e0 AS quantity, t.direction, t.site_location, t.storage_location,
  t.trade, t.work_reference, t.reference_type, t.reference_id, t.challan_bill_no,
  t.gate_pass_received, t.material_checked, t.condition_status, t.condition_notes,
  t.issued_to, t.reversal_reason, t.remarks
  FROM inventory_transactions t LEFT JOIN material_masters m ON m.id = t.material_id
  WHERE t.project_id = :projectId ORDER BY t.transaction_date, t.created_at, t.id`;

const inventoryBalance = `SELECT m.material_code, m.name AS material, t.unit,
  SUM(CASE WHEN t.direction = 'IN' THEN t.quantity ELSE 0 END) + 0e0 AS total_in,
  SUM(CASE WHEN t.direction = 'OUT' THEN t.quantity ELSE 0 END) + 0e0 AS total_out,
  SUM(CASE WHEN t.direction = 'IN' THEN t.quantity ELSE -t.quantity END) + 0e0 AS stock_in_store,
  MAX(t.transaction_date) AS last_movement
  FROM inventory_transactions t LEFT JOIN material_masters m ON m.id = t.material_id
  WHERE t.project_id = :projectId
  GROUP BY t.material_id, m.material_code, m.name, t.unit ORDER BY material, t.unit`;

export async function buildProjectWorkbook(
  db: Sequelize,
  kind: BuildFileKind,
  bindings: Bindings,
  canReadPrices: boolean,
) {
  const query = (sql: string) =>
    db.query<Row>(sql, { replacements: bindings, type: QueryTypes.SELECT });
  if (kind === 'snag-list') {
    const [row] = await query(
      'SELECT excel_data FROM snag_lists WHERE id = :id AND project_id = :projectId',
    );
    if (!Buffer.isBuffer(row?.excel_data))
      throw new NotFoundException('Snag List workbook unavailable');
    return row.excel_data;
  }
  const book = new ExcelJS.Workbook();
  book.creator = 'Rippotai Architecture';
  if (kind === 'site-inventory') {
    const [ledger, balances] = await Promise.all([
      query(inventoryLedger),
      query(inventoryBalance),
    ]);
    sheet(
      book,
      'Material Received',
      ledger.filter((row) => row.direction === 'IN'),
    );
    sheet(
      book,
      'Material Issued',
      ledger.filter((row) => row.direction === 'OUT'),
    );
    sheet(book, 'Stock in Store', balances);
  } else {
    const [record] = await query(recordQueries[kind]);
    if (!record) throw new NotFoundException('Build workbook unavailable');
    if (kind === 'daily-site-report') {
      const {
        work_items,
        materials,
        equipment,
        issue_items,
        photos,
        ...summary
      } = record;
      sheet(book, 'Summary', [summary]);
      sheet(book, 'Work', records(work_items));
      sheet(book, 'Materials', records(materials));
      sheet(book, 'Equipment', records(equipment));
      sheet(book, 'Issues', records(issue_items));
      sheet(book, 'Photos', records(photos));
    } else if (kind === 'vendor-rate-comparison') {
      const { snapshot, ...summary } = record;
      const data = parsed(snapshot);
      const trades = data.trades ? records(data.trades) : [data];
      sheet(book, 'Summary', [summary]);
      sheet(
        book,
        'Items',
        trades.flatMap((trade) =>
          records(trade.items).map((item) => ({
            trade: trade.name,
            description: item.description,
            unit: item.unit,
            quantity: item.quantity,
          })),
        ),
      );
      sheet(
        book,
        'Vendor Rates',
        trades.flatMap((trade) =>
          records(trade.vendors).flatMap((vendor) =>
            records(vendor.items).map((item) => ({
              trade: trade.name,
              vendor: vendor.name,
              description: item.description,
              unit: item.unit,
              quantity: item.quantity,
              rate: item.rate,
            })),
          ),
        ),
      );
    } else {
      const rows = await query(itemQueries[kind]);
      sheet(book, 'Summary', [canReadPrices ? record : withoutPrices(record)]);
      sheet(book, 'Items', canReadPrices ? rows : rows.map(withoutPrices));
    }
  }
  return Buffer.from(await book.xlsx.writeBuffer());
}
