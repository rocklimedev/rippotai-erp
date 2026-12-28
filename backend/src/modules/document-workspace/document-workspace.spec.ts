import { BadRequestException, NotFoundException, UnauthorizedException } from '@nestjs/common';
import {
  DOCUMENT_WORKSPACES,
  getWorkspaceConfig,
  permissionFor,
  resolveTransition,
} from './document-workspace.config';
import { DocumentWorkspaceService, lineRows } from './document-workspace.service';

const po = DOCUMENT_WORKSPACES['purchase-order'];

function makeRecord(status: string) {
  return {
    get: jest.fn((arg?: unknown) => {
      if (arg === 'status') return status;
      if (arg === 'project_id') return null;
      return { id: 'po-1', po_number: 'PO-1', status, total_amount: 100, project_id: null };
    }),
    update: jest.fn().mockResolvedValue(undefined),
  };
}

function setup(status: string) {
  const transaction = { LOCK: { UPDATE: 'UPDATE' } };
  const sequelize = { transaction: jest.fn((fn) => fn(transaction)) };
  const activityModel = { create: jest.fn().mockResolvedValue({}) };
  const revisionModel = {
    count: jest.fn().mockResolvedValue(0),
    create: jest.fn().mockResolvedValue({}),
  };
  const record = makeRecord(status);
  const findByPk = jest.spyOn(po.model, 'findByPk').mockResolvedValue(record as any);
  jest.spyOn(po.items.model, 'findAll').mockResolvedValue([
    { get: () => ({ line_number: 1, description: 'Cement', ordered_quantity: '10', rate: '250', amount: '2500' }) },
  ] as any);
  const service = new DocumentWorkspaceService(
    sequelize as any,
    activityModel as any,
    revisionModel as any,
  );
  return { service, transaction, record, activityModel, revisionModel, findByPk };
}

describe('document workspace transition rules', () => {
  it('moves a draft purchase order to pending approval on submit', () => {
    expect(resolveTransition(po, 'submit', 'DRAFT')).toBe('PENDING_APPROVAL');
  });

  it('rejects an approval that is not from the approval state', () => {
    expect(() => resolveTransition(po, 'approve', 'DRAFT')).toThrow(BadRequestException);
  });

  it('rejects a workflow step the document type does not have', () => {
    const challan = getWorkspaceConfig('delivery-challan');
    expect(() => resolveTransition(challan, 'approve', 'DRAFT')).toThrow(
      'A Delivery Challan cannot be approved',
    );
    expect(resolveTransition(challan, 'submit', 'DRAFT')).toBe('IN_TRANSIT');
  });

  it('gives every step a permission, falling back to the resource update key', () => {
    expect(permissionFor(po, 'approve')).toBe('purchase-orders:approve');
    expect(permissionFor(getWorkspaceConfig('delivery-challan'), 'approve')).toBe(
      'delivery-challans:update',
    );
  });

  it('answers unknown document types with 404', () => {
    expect(() => getWorkspaceConfig('boq-typo')).toThrow(NotFoundException);
  });
});

describe('document workspace transitions', () => {
  afterEach(() => jest.restoreAllMocks());

  it('approves inside a locked transaction, stamps the approver and writes activity and a snapshot', async () => {
    const { service, transaction, record, activityModel, revisionModel, findByPk } =
      setup('PENDING_APPROVAL');

    await service.transition('purchase-order', 'po-1', 'approve', 'Looks good', 'user-1');

    expect(findByPk).toHaveBeenNthCalledWith(1, 'po-1', {
      transaction,
      lock: 'UPDATE',
    });
    expect(record.update).toHaveBeenCalledWith(
      expect.objectContaining({ status: 'APPROVED', approved_by: 'user-1' }),
      { transaction },
    );
    expect(activityModel.create).toHaveBeenCalledWith(
      expect.objectContaining({
        doc_type: 'purchase-order',
        doc_id: 'po-1',
        action: 'approved',
        from_status: 'PENDING_APPROVAL',
        to_status: 'APPROVED',
        note: 'Looks good',
      }),
      { transaction },
    );
    expect(revisionModel.create).toHaveBeenCalledWith(
      expect.objectContaining({
        revision_no: 1,
        status: 'APPROVED',
        snapshot: expect.objectContaining({
          po_number: 'PO-1',
          items: [expect.objectContaining({ description: 'Cement' })],
        }),
      }),
      { transaction },
    );
  });

  it('numbers the next revision after the existing ones', async () => {
    const { service, revisionModel } = setup('PENDING_APPROVAL');
    revisionModel.count.mockResolvedValue(2);
    await service.transition('purchase-order', 'po-1', 'approve', undefined, 'user-1');
    expect(revisionModel.create).toHaveBeenCalledWith(
      expect.objectContaining({ revision_no: 3 }),
      expect.anything(),
    );
  });

  it('returns a document to draft without writing a snapshot', async () => {
    const { service, record, activityModel, revisionModel } = setup('PENDING_APPROVAL');
    await service.transition('purchase-order', 'po-1', 'return', 'Fix rates', 'user-1');
    expect(record.update).toHaveBeenCalledWith(
      { status: 'DRAFT' },
      expect.anything(),
    );
    expect(activityModel.create).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'returned', note: 'Fix rates' }),
      expect.anything(),
    );
    expect(revisionModel.create).not.toHaveBeenCalled();
  });

  it('blocks an approval on a document that is still a draft, without touching it', async () => {
    const { service, record, activityModel } = setup('DRAFT');
    await expect(
      service.transition('purchase-order', 'po-1', 'approve', undefined, 'user-1'),
    ).rejects.toThrow(BadRequestException);
    expect(record.update).not.toHaveBeenCalled();
    expect(activityModel.create).not.toHaveBeenCalled();
  });

  it('requires an authenticated actor', async () => {
    const { service, record } = setup('DRAFT');
    await expect(
      service.transition('purchase-order', 'po-1', 'submit', undefined, ' '),
    ).rejects.toThrow(UnauthorizedException);
    expect(record.update).not.toHaveBeenCalled();
  });

  it('reports a missing document as not found', async () => {
    const { service, findByPk } = setup('DRAFT');
    findByPk.mockResolvedValue(null);
    await expect(
      service.transition('purchase-order', 'missing', 'submit', undefined, 'user-1'),
    ).rejects.toThrow(NotFoundException);
  });
});

describe('document workspace export', () => {
  afterEach(() => jest.restoreAllMocks());

  it('builds an xlsx named after the document number', async () => {
    const { service } = setup('APPROVED');
    const { buffer, filename } = await service.exportExcel('purchase-order', 'po-1');
    expect(filename).toBe('purchase-order-PO-1.xlsx');
    // xlsx files are zip archives, so they start with the PK signature.
    expect(buffer.subarray(0, 2).toString()).toBe('PK');
  });

  it('coerces numeric columns and leaves blanks empty', () => {
    const rows = lineRows(po, [
      { line_number: '2', description: 'Sand', unit: null, ordered_quantity: '4.5', rate: '60', amount: '270' },
    ]);
    expect(rows).toEqual([[2, 'Sand', null, 4.5, 60, 270]]);
  });

  it('keeps every document type wired to a permission resource', () => {
    for (const cfg of Object.values(DOCUMENT_WORKSPACES)) {
      expect(cfg.resource).toMatch(/^[a-z-]+$/);
      expect(cfg.lineColumns.length).toBeGreaterThan(0);
    }
  });
});

describe('document workspace controllers', () => {
  // Controllers hard-code their permission keys (the route audit needs literals),
  // so this test keeps them in step with the workflow config.
  const {
    PurchaseOrderWorkspaceController,
    WorkOrderWorkspaceController,
    DeliveryChallanWorkspaceController,
    QuotationWorkspaceController,
  } = require('./document-workspace.controller');
  const { PERMISSION_KEY } = require('@/common/decorator/require-permission.decorator');

  const permissionOf = (Ctrl: any, method: string) =>
    Reflect.getMetadata(PERMISSION_KEY, Ctrl.prototype[method]);

  const cases: [string, any, string][] = [
    ['purchase-order', PurchaseOrderWorkspaceController, 'purchase-orders'],
    ['work-order', WorkOrderWorkspaceController, 'work-orders'],
    ['delivery-challan', DeliveryChallanWorkspaceController, 'delivery-challans'],
    ['quotation', QuotationWorkspaceController, 'procurement-quotations'],
  ];

  it.each(cases)('%s routes use the config permissions', (key, Ctrl, resource) => {
    const cfg = DOCUMENT_WORKSPACES[key as keyof typeof DOCUMENT_WORKSPACES];
    expect(cfg.resource).toBe(resource);
    expect(permissionOf(Ctrl, 'summary')).toBe(`${resource}:read`);
    expect(permissionOf(Ctrl, 'exportExcel')).toBe(`${resource}:read`);
    expect(permissionOf(Ctrl, 'submit')).toBe(cfg.steps.submit?.permission);
    if (cfg.steps.approve) {
      expect(permissionOf(Ctrl, 'approve')).toBe(cfg.steps.approve.permission);
      expect(permissionOf(Ctrl, 'returnForRevision')).toBe(cfg.steps.return?.permission);
    } else {
      expect(Ctrl.prototype.approve).toBeUndefined();
    }
  });
});
