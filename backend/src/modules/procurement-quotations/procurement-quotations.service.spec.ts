import {
  linesFromComparison,
  ProcurementQuotationsService,
  quotationTotals,
} from './procurement-quotations.service';

const snapshot = {
  boq: {
    categories: [
      {
        id: 'c1',
        name: 'Civil Work',
        items: [
          {
            id: 'i1',
            description: 'Demolition',
            specification: 'Spec A',
            unit: 'sqft',
            quantity: 100,
          },
          {
            id: 'i2',
            description: 'Debris removal',
            specification: '-',
            unit: '-',
            quantity: 0,
          },
          { id: 'i3', description: 'Not quoted', quantity: 5 },
        ],
      },
      {
        id: 'c2',
        name: 'Electrical',
        items: [{ id: 'i4', description: 'Wiring', quantity: 10 }],
      },
    ],
  },
  finalised_vendors: { c1: 'v1', c2: 'v2' },
  vendor_rates: { i1__v1: '12.5', i2__v1: 900, i4__v2: '30' },
  rows: [{ item_id: 'i3', quotes: [{ vendor_id: 'v1', rate: 0 }] }],
};

describe('procurement quotation lines', () => {
  it('takes only the categories finalised for the vendor, with its quoted rates', () => {
    const lines = linesFromComparison(snapshot, 'v1', 18);
    expect(lines.map((l) => l.item_name)).toEqual([
      'Demolition',
      'Debris removal',
    ]);
    expect(lines[0]).toMatchObject({
      category_name: 'Civil Work',
      description: 'Spec A',
      unit: 'sqft',
      quantity: 100,
      rate: 12.5,
      tax_percent: 18,
      source_item_id: 'i1',
    });
    expect(lines[1].unit).toBeUndefined();
    expect(linesFromComparison(snapshot, 'v2').map((l) => l.item_name)).toEqual(
      ['Wiring'],
    );
    expect(linesFromComparison(snapshot, 'v3')).toEqual([]);
  });

  it('totals amount (qty × rate, or the rate for lump sums) and tax', () => {
    const t = quotationTotals([
      { item_name: 'a', quantity: 100, rate: 12.5, tax_percent: 18 },
      { item_name: 'b', quantity: 0, rate: 900 },
    ]);
    expect(t.rows).toEqual([
      { amount: 1250, tax: 225 },
      { amount: 900, tax: 0 },
    ]);
    expect(t).toMatchObject({ subtotal: 2150, tax: 225, total: 2375 });
  });
});

describe('automatic quotation creation', () => {
  it('creates a linked draft once and leaves an existing quotation alone on retry', async () => {
    const transaction = { LOCK: { UPDATE: 'UPDATE' } };
    const findByPk = jest.fn().mockResolvedValue({ id: 'sheet', project_id: 'project', snapshot });
    const findOne = jest.fn().mockResolvedValueOnce(null).mockResolvedValueOnce({ id: 'quotation' });
    const createDraft = jest.fn().mockResolvedValue('quotation');
    const update = jest.fn();
    const service: ProcurementQuotationsService = Object.assign(
      Object.create(ProcurementQuotationsService.prototype),
      {
        sequelize: { transaction: (run: (tx: typeof transaction) => unknown) => run(transaction) },
        comparisons: { findByPk },
        quotations: { findOne },
        get: jest.fn().mockResolvedValue({ id: 'quotation' }),
        createDraft,
        update,
      },
    );
    const request = { comparison_id: 'sheet', vendor_id: 'v1', mode: 'create-only' as const };

    await expect(service.fromComparison(request, 'staff')).resolves.toMatchObject({ created: true });
    await expect(service.fromComparison(request, 'staff')).resolves.toMatchObject({ created: false });
    expect(findByPk).toHaveBeenCalledWith('sheet', { transaction, lock: 'UPDATE' });
    expect(createDraft).toHaveBeenCalledTimes(1);
    expect(createDraft).toHaveBeenCalledWith(
      { project_id: 'project', vendor_id: 'v1', items: linesFromComparison(snapshot, 'v1') },
      'staff',
      transaction,
      'sheet',
    );
    expect(update).not.toHaveBeenCalled();
  });
});

// The new trade snapshot is consumed directly when creating a quotation.
describe('vendor-only comparison quotation lines', () => {
  it('preserves independent scope, lump sums, discounts and zero amounts', () => {
    const lines = linesFromComparison(
      {
        schema_version: 2,
        trades: [
          {
            name: 'Civil',
            finalised_vendor_id: 'v1',
            vendors: [
              {
                id: 'v1',
                items: [
                  {
                    id: 'i1',
                    description: 'Work',
                    quantity: null,
                    rate: 130000,
                  },
                  {
                    id: 'i2',
                    description: 'Discount',
                    quantity: null,
                    rate: -1000,
                  },
                  {
                    id: 'i3',
                    description: 'Unused option',
                    quantity: 0,
                    rate: 100,
                  },
                ],
              },
            ],
          },
          { name: 'Other', finalised_vendor_id: 'v2', vendors: [] },
        ],
      },
      'v1',
    );
    expect(lines.map((l) => l.item_name)).toEqual([
      'Work',
      'Discount',
      'Unused option',
    ]);
    expect(quotationTotals(lines).total).toBe(129000);
    expect(lines[0].category_name).toBe('Civil');
  });
});

describe('missing comparison quotations', () => {
  function fixture(data: object, existing: string[]) {
    return Object.assign(Object.create(ProcurementQuotationsService.prototype), {
      comparisons: { findByPk: async () => ({ id: 'sheet', project_id: 'p', snapshot: data }) },
      quotations: { findAll: async () => existing.map((vendor_id) => ({ vendor_id })) },
      vendors: { findAll: async ({ where }: { where: { id: string[] } }) => where.id },
    });
  }

  it('offers only missing historical finalised vendors', async () => {
    await expect(fixture(snapshot, ['v1']).missingQuotationVendors('sheet')).resolves.toEqual(['v2']);
    await expect(fixture(snapshot, ['v1', 'v2']).missingQuotationVendors('sheet')).resolves.toEqual([]);
  });

  it('groups finalised trades and excludes incomplete quotes and other bidders', async () => {
    const trade = (id: string, rate: number | null) => ({
      finalised_vendor_id: id,
      vendors: [{ id, items: [{ rate }] }, { id: 'other', items: [{ rate: 4 }] }],
    });
    const data = { schema_version: 2, trades: [
      trade('a', 3), trade('a', 5), trade('b', 2), trade('b', null), trade('c', 8),
    ] };
    await expect(fixture(data, ['c']).missingQuotationVendors('sheet')).resolves.toEqual(['a']);
  });
});
