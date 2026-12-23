export const SHEET_COLUMNS = {
  serialNo: '#',
  area: 'Area',
  location: 'Location',
  material: 'Material',
  imageUrl: 'Image',
  brand: 'Brand',
  wallArea: 'Wall (Sq.ft)',
  floorArea: 'Floor (Sq.ft)',
  ceilingArea: 'Ceiling (Sq.ft)',
  totalArea: 'Total area',
  quantity: 'Quantity',
  price: 'Price',
  amount: 'Amount',
};

export const EDIT_COLUMNS = Object.keys(SHEET_COLUMNS);
export const RECORD_COLUMNS = [...EDIT_COLUMNS.slice(0, 6), 'name', 'code', ...EDIT_COLUMNS.slice(6)];

export const customColumn = (index) => `custom-${index}`;
export const customColumnIndex = (column) => Number(column.slice('custom-'.length));

export function procurementColumnOrder(sheet, record = false) {
  const customColumns = (sheet?.customFields ?? []).map((_, index) => customColumn(index));
  const order = [...new Set([...(sheet?.columnOrder ?? []), ...EDIT_COLUMNS, ...customColumns])].filter(
    (column) => EDIT_COLUMNS.includes(column) || customColumns.includes(column),
  );

  // Older sheets have a saved order without an image column.
  if (!sheet?.columnOrder?.includes('imageUrl')) {
    order.splice(order.indexOf('imageUrl'), 1);
    order.splice(order.indexOf('material') + 1, 0, 'imageUrl');
  }
  if (record) order.splice(order.indexOf('brand') + 1, 0, 'name', 'code');
  return order;
}

export function placeProcurementColumn(order, column, anchor, side) {
  const next = order.filter((key) => key !== column);
  const index = next.indexOf(anchor);
  next.splice(index < 0 ? next.length : index + (side === 'after' ? 1 : 0), 0, column);
  return next;
}

export function sheetFields(sheet, order) {
  const hidden = sheet?.hiddenFields ?? [];
  const visible = order.filter((key) => !hidden.includes(key));
  if (!visible.length) visible.push(order[0]);
  const firstTotal = visible.findIndex((field) => ['totalArea', 'quantity', 'amount'].includes(field));
  return { visible, totalsStart: firstTotal < 0 ? visible.length : firstTotal };
}
