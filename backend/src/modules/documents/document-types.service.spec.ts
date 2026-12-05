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
