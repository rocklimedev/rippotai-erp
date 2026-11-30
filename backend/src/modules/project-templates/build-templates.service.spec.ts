import { Workbook } from 'exceljs';
import type { CurrentUserPayload } from '@/common/interfaces/current-user-payload.interface';
import { Boq } from '../boqs/models/boq.model';
import { MaterialProcurement } from '../material-procurement/models/material-procurement.model';
import { MaterialProcurementItem } from '../material-procurement/models/material-procurement-item.model';
import type { Project } from '../projects/models/projects.model';
import { BuildTemplatesService } from './build-templates.service';

jest.mock('../boqs/boq-export.service', () => ({ BoqExportService: class {} }));
jest.mock('../procurement-quotations/procurement-quotation-pdf.service', () => ({
  ProcurementQuotationPdfService: class {},
}));

const project = { id: 'project', name: 'Sample' } as Project;
const actor: CurrentUserPayload = {
  id: 'user', email: 'staff@example.test', name: 'Staff', roleId: 'role', roleName: 'STAFF',
  permissions: ['material-procurement:read', 'boq:read'],
};
const fakeRow = <T>(row: object) => ({ get: () => row }) as T;

describe('Build Templates', () => {
  const service = new BuildTemplatesService(null!, null!, null!, null!);

  afterEach(() => jest.restoreAllMocks());

  it('lists project-scoped Excel files and fills them with saved line items', async () => {
    const list = jest.spyOn(MaterialProcurement, 'findAll').mockResolvedValue([
      fakeRow<MaterialProcurement>({ id: 'sheet', procurementNo: 'PS-001', status: 'SUBMITTED' }),
    ]);
    const items = jest.spyOn(MaterialProcurementItem, 'findAll').mockResolvedValue([
      fakeRow<MaterialProcurementItem>({ serialNo: 1, brand: 'Example', quantity: 12 }),
    ]);
    const boq = jest.spyOn(Boq, 'findAll');
    const files = await service.entries(project, actor, () => true);
    expect(list).toHaveBeenCalledWith(expect.objectContaining({ where: { projectId: project.id } }));
    expect(boq).not.toHaveBeenCalled();
    expect(files).toEqual([expect.objectContaining({ folder: 'Build', id: 'procurement-sheet-xlsx' })]);
    expect(items).not.toHaveBeenCalled();
    const book = new Workbook();
    await book.xlsx.load((await files[0].generate()).bytes);
    expect(items).toHaveBeenCalledWith(expect.objectContaining({ where: { procurementId: 'sheet' } }));
    expect(book.getWorksheet('Record')?.getCell('A2').value).toBe('PS-001');
    expect(book.getWorksheet('Items')?.getCell('H2').value).toBe(12);
  });

  it('hides files when their type or every source route is restricted', async () => {
    const list = jest.spyOn(MaterialProcurement, 'findAll').mockResolvedValue([
      fakeRow<MaterialProcurement>({ id: 'sheet', procurementNo: 'PS-001' }),
    ]);
    expect(await service.entries(project, actor, () => false)).toEqual([]);
    expect(list).not.toHaveBeenCalled();
    const restricted = { ...actor, frontend_route_restrictions: ['/procurement/material-procurement/*'] };
    expect(await service.entries(project, restricted, () => true)).toEqual([]);
  });
});
