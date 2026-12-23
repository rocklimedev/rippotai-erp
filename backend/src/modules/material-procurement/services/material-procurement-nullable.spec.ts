import { validateSync } from 'class-validator';
import { CreateMaterialProcurementItemDto } from '../dto/create-material-procurement.dto';
import { MaterialProcurementService } from './material-procurement.service';

describe('optional procurement materials', () => {
  const service = new MaterialProcurementService({} as any, {} as any, {} as any);
  it.each([null, undefined])('keeps row data with materialId %s', (materialId) => {
    const item = Object.assign(new CreateMaterialProcurementItemDto(), {
      serialNo: 1, materialId, location: 'Lobby', quantity: 3, price: 4,
    });
    expect(validateSync(item)).toEqual([]);
    expect(service['prepareItem'](item, 'p')).toMatchObject({
      materialId: null, location: 'Lobby', amount: 12,
    });
  });

  it('still validates supplied material IDs', () => {
    const item = Object.assign(new CreateMaterialProcurementItemDto(), {
      serialNo: 1, materialId: 'invalid',
    });
    expect(validateSync(item).map((error) => error.property)).toContain('materialId');
  });
});
