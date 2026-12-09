import ExcelJS from 'exceljs';
import type { Sequelize } from 'sequelize-typescript';
import { buildProjectWorkbook } from './build-project-workbook';
import { visibleBuildFolders } from './build-project-files';

const bindings = { id: 'record', projectId: 'project' };

describe('Build files in File Manager', () => {
  it('keeps the existing export and route permissions', () => {
    const actor = {
      id: 'staff', email: '', name: 'Staff', roleId: null, roleName: 'STAFF',
      permissions: ['inventory:read', 'quality-checklists:read', 'site-ops-snag-lists:read', 'site-ops-snag-lists:export'],
      frontend_route_restrictions: ['/site-operations/snag-lists/*'],
    };
    expect(visibleBuildFolders(actor).map(({ id }) => id)).toEqual(['build-site-inventory']);
  });

  it('exports a project-wide inventory ledger and stock balance', async () => {
    const query = jest.fn(async (sql: string) => sql.includes('GROUP BY')
      ? [{ material: 'Cement', stock_in_store: 8 }]
      : [{ material: 'Cement', direction: 'IN', quantity: 10 }, { material: 'Cement', direction: 'OUT', quantity: 2 }]);
    const bytes = await buildProjectWorkbook({ query } as unknown as Sequelize, 'site-inventory', bindings, false);
    const book = new ExcelJS.Workbook();
    await book.xlsx.load(bytes as unknown as ExcelJS.Buffer);
    expect(book.worksheets.map(({ name }) => name)).toEqual(['Material Received', 'Material Issued', 'Stock in Store']);
    expect(book.getWorksheet('Material Received')!.getCell('C2').value).toBe(10);
    expect(book.getWorksheet('Material Issued')!.getCell('C2').value).toBe(2);
    expect(book.getWorksheet('Stock in Store')!.getCell('B2').value).toBe(8);
    expect(query.mock.calls.every(([sql]) => sql.includes('t.project_id = :projectId'))).toBe(true);
  });

  it('returns the saved Snag List workbook and scopes its lookup to the project', async () => {
    const bytes = Buffer.from('saved-workbook');
    const query = jest.fn().mockResolvedValue([{ excel_data: bytes }]);
    await expect(buildProjectWorkbook({ query } as unknown as Sequelize, 'snag-list', bindings, false)).resolves.toBe(bytes);
    expect(query).toHaveBeenCalledWith(expect.stringContaining('project_id = :projectId'), expect.objectContaining({ replacements: bindings }));
  });

  it('omits purchase order pricing from downloads without financial access', async () => {
    const query = jest.fn().mockResolvedValueOnce([{ po_number: 'PO-1', subtotal: 500 }])
      .mockResolvedValueOnce([{ description: 'Cement', ordered_quantity: 5, rate: 100 }]);
    const bytes = await buildProjectWorkbook({ query } as unknown as Sequelize, 'purchase-order', bindings, false);
    const book = new ExcelJS.Workbook();
    await book.xlsx.load(bytes as unknown as ExcelJS.Buffer);
    expect(book.getWorksheet('Summary')!.columnCount).toBe(1);
    expect(book.getWorksheet('Items')!.columnCount).toBe(2);
  });
});
