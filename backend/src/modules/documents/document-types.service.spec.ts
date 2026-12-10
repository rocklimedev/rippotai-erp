import { DocumentTypesService } from './document-types.service';

describe('Drawing category deletion', () => {
  function setup(drawings: number) {
    const category = {
      targetType: 'DRAWING',
      $count: jest.fn().mockResolvedValue(drawings),
      destroy: jest.fn().mockResolvedValue(undefined),
    };
    const service = new DocumentTypesService(
      { findByPk: jest.fn().mockResolvedValue(category) } as any,
      {} as any,
      {} as any,
      { invalidateCatalogueReadiness: jest.fn() } as any,
    );
    return { service, category };
  }

  it('deletes an unused drawing category', async () => {
    const { service, category } = setup(0);
    await service.remove('category');
    expect(category.destroy).toHaveBeenCalledTimes(1);
  });

  it('keeps a category that still has drawings', async () => {
    const { service, category } = setup(1);
    await expect(service.remove('category')).rejects.toThrow(
      'This drawing category is in use',
    );
    expect(category.$count).toHaveBeenCalledWith('drawings');
    expect(category.destroy).not.toHaveBeenCalled();
  });
});

it('updates checklist rows that inherited the previous requirement default', async () => {
  const type = { requirementType: 'REQUIRED', update: jest.fn() };
  const transaction = { LOCK: { UPDATE: 'UPDATE' } };
  const catalogue = {
    findByPk: jest.fn().mockResolvedValue(type),
    sequelize: { transaction: (run: (tx: typeof transaction) => unknown) => run(transaction) },
  };
  const requirements = { update: jest.fn() };
  const gateEngine = { invalidateCatalogueReadiness: jest.fn() };
  const service = new DocumentTypesService(
    catalogue as any, {} as any, requirements as any, gateEngine as any,
  );

  await service.update('category', { requirementType: 'OPTIONAL' });

  expect(type.update).toHaveBeenCalledWith({ requirementType: 'OPTIONAL' }, { transaction });
  expect(requirements.update).toHaveBeenCalledWith(
    { requirementType: 'OPTIONAL' },
    { where: { documentTypeId: 'category', requirementType: 'REQUIRED' }, transaction },
  );
  expect(gateEngine.invalidateCatalogueReadiness).toHaveBeenCalledTimes(1);
});
