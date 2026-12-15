jest.mock('../cdn/cdn.service', () => ({ CdnService: class {} }));

import { DocumentsService } from './document.service';
import { DrawingsService } from './drawing.service';
import { DocumentsController } from './document.controller';
import { DrawingsController } from './drawing.controller';
import { PERMISSION_KEY } from '@/common/decorator/require-permission.decorator';

describe('Uploaded evidence approval', () => {
  let afterCommit: (() => unknown)[];
  const transaction = { LOCK: { UPDATE: 'UPDATE' }, afterCommit: (callback: () => unknown) => afterCommit.push(callback) };
  beforeEach(() => { afterCommit = []; });
  function documentSetup() {
    const document: any = {
      id: 'document', projectId: 'project', documentTypeId: 'type',
      requirementId: 'requirement', storageFilename: 'stored.pdf',
      status: 'submitted', isLocked: false,
      versions: [], attachments: [], destroy: jest.fn(),
      update: jest.fn(async (fields) => Object.assign(document, fields)),
    };
    const requirement = { update: jest.fn() };
    const service: any = Object.create(DocumentsService.prototype);
    Object.assign(service, {
      findOne: jest.fn(async () => document),
      documentModel: {
        findOne: jest.fn(async () => document),
        sequelize: { query: jest.fn().mockResolvedValue([]), transaction: (save: (tx: typeof transaction) => unknown) => save(transaction) },
      },
      versionModel: { create: jest.fn(async (record) => record) },
      requirementModel: { findByPk: jest.fn(async () => requirement) },
      documentTypeModel: { findByPk: jest.fn(async () => ({ requiresApproval: true })) },
      gateEngine: { invalidateReadinessCache: jest.fn() },
      cdnService: { uploadFile: jest.fn(async () => ({ filename: 'new.pdf', url: '/new.pdf' })), deleteFile: jest.fn() },
    });
    return { service, document, requirement };
  }

  it('requires the existing approval permission on both routes', () => {
    expect(Reflect.getMetadata(PERMISSION_KEY, DocumentsController.prototype.approve)).toBe('documents:approve');
    expect(Reflect.getMetadata(PERMISSION_KEY, DrawingsController.prototype.approve)).toBe('documents:approve');
  });

  it('approves the latest file, completes its requirement and invalidates final checks', async () => {
    const { service, document, requirement } = documentSetup();
    const currentVersion = { storageFilename: document.storageFilename, update: jest.fn() };
    document.versions = [currentVersion];
    document.status = 'draft';
    await service.approveUploaded('document');
    expect(document.status).toBe('approved');
    expect(currentVersion.update).toHaveBeenCalledWith({ status: 'approved' }, { transaction });
    expect(requirement.update).toHaveBeenCalledWith({ isCompleted: true, completedAt: expect.any(Date) }, { transaction });
    expect(service.gateEngine.invalidateReadinessCache).toHaveBeenCalledWith('project');
  });

  it('starts a new Pre Design version in draft and clears the previous approval', async () => {
    const { service, document, requirement } = documentSetup();
    document.status = 'approved';
    document.documentType = { code: 'PRE_BUSINESS_PROPOSAL' };
    const version = await service.addVersion('document', {}, { originalname: 'new.pdf', mimetype: 'application/pdf', size: 10 });
    expect(version.status).toBe('draft');
    expect(document.status).toBe('draft');
    expect(requirement.update).toHaveBeenCalledWith({ isCompleted: false, completedAt: null }, { transaction });
    expect(service.gateEngine.invalidateReadinessCache).toHaveBeenCalledWith('project');
  });

  it.each(['missing-file', 'archived', 'old-version', 'locked'])('rejects %s document approval', async (reason) => {
    const { service, document, requirement } = documentSetup();
    if (reason === 'missing-file') document.storageFilename = null;
    if (reason === 'archived') document.status = 'archived';
    if (reason === 'old-version') service.documentModel.findOne.mockResolvedValue({ id: 'newer' });
    if (reason === 'locked') document.isLocked = true;
    await expect(service.approveUploaded('document')).rejects.toThrow();
    expect(document.update).not.toHaveBeenCalled();
    expect(requirement.update).not.toHaveBeenCalled();
  });

  it('requires another review after replacing an approved document file', async () => {
    const { service, document, requirement } = documentSetup();
    document.status = 'approved';
    await service.replaceFile('document', { originalname: 'new.pdf', mimetype: 'application/pdf', size: 10 });
    expect(document.status).toBe('submitted');
    expect(service.versionModel.create).toHaveBeenNthCalledWith(1, expect.objectContaining({
      version: 'V1', storageFilename: 'stored.pdf', status: 'approved',
    }), { transaction });
    expect(service.versionModel.create).toHaveBeenNthCalledWith(2, expect.objectContaining({
      version: 'V2', storageFilename: 'new.pdf', status: 'submitted',
    }), { transaction });
    expect(service.cdnService.deleteFile).not.toHaveBeenCalled();
    expect(service.documentModel.sequelize.query).toHaveBeenCalledWith(
      expect.stringContaining('UPDATE document_approval_requests'),
      { replacements: { type: 'document', id: 'document' }, transaction },
    );
    expect(requirement.update).toHaveBeenCalledWith({ isCompleted: false, completedAt: null }, { transaction });
    expect(service.gateEngine.invalidateReadinessCache).toHaveBeenCalledWith('project');
  });

  it('preserves first approval as a version before a revision can be requested', async () => {
    const { service } = documentSetup();
    await service.approveUploaded('document');
    expect(service.versionModel.create).toHaveBeenCalledWith(expect.objectContaining({
      version: 'V1', storageFilename: 'stored.pdf', status: 'approved',
    }), { transaction });
  });

  function drawingSetup() {
    const drawing: any = {
      id: 'drawing', projectId: 'project', documentTypeId: 'type', requirementId: 'requirement',
      status: 'For Review', revisions: [],
      destroy: jest.fn(),
      update: jest.fn(async (fields) => Object.assign(drawing, fields)),
    };
    const revision = { revision: 'V2', storageFilename: 'drawing.pdf', update: jest.fn() };
    const requirement = { update: jest.fn() };
    const service: any = Object.create(DrawingsService.prototype);
    Object.assign(service, {
      findOne: jest.fn(async () => drawing),
      drawingModel: {
        findAll: jest.fn(async () => [drawing, { status: 'Superseded' }]),
        sequelize: {
          query: jest.fn().mockResolvedValue([]),
          transaction: async (save: (tx: typeof transaction) => unknown) => {
            const result = await save(transaction);
            for (const callback of afterCommit.splice(0)) await callback();
            return result;
          },
        },
      },
      revisionModel: { findOne: jest.fn(async () => revision), create: jest.fn(async (record) => record), update: jest.fn() },
      requirementModel: { findByPk: jest.fn(async () => requirement) },
      gateEngine: { invalidateReadinessCache: jest.fn() },
      cdnService: {
        uploadFile: jest.fn(async () => ({ filename: 'new.pdf', url: '/new.pdf' })),
        deleteFile: jest.fn(),
      },
    });
    return { service, drawing, revision, requirement };
  }

  it.each([
    ['revise', 'Changes requested'],
    ['reject', 'Rejected'],
    ['approve', 'Approved'],
  ])('notifies the uploader and drafter after committing %s', async (action, label) => {
    const { service, drawing, revision } = drawingSetup();
    drawing.drawnBy = 'drafter';
    Object.assign(revision, { uploadedBy: 'uploader' });
    const createMany = jest.fn();
    service.notifications = { createMany };
    await service.recordReviewDecision('drawing', 'approver', action, transaction, undefined, 'Check dimensions');
    expect(createMany).not.toHaveBeenCalled();
    for (const callback of afterCommit) await callback();
    expect(createMany).toHaveBeenCalledWith(['uploader', 'drafter'].map((user_id) => expect.objectContaining({
      user_id, entity_type: 'drawing', entity_id: 'drawing',
      title: expect.stringContaining(label), message: expect.stringContaining('Check dimensions'),
    })));
  });

  it('deduplicates the direct approval notification', async () => {
    const { service, drawing, revision } = drawingSetup();
    drawing.drawnBy = 'author';
    Object.assign(revision, { uploadedBy: 'author' });
    service.notifications = { createMany: jest.fn() };
    await service.approveUploaded('drawing', 'approver');
    expect(service.notifications.createMany).toHaveBeenCalledWith([expect.objectContaining({ user_id: 'author' })]);
  });

  it('shares marks on the same revision without changing the uploader or approval request', async () => {
    const { service, drawing, revision } = drawingSetup();
    const marks = [{ page: 2, points: '0,10 1000,20' }];
    Object.assign(revision, { id: 'rev', uploadedBy: 'uploader' });
    drawing.revisions = [revision];
    const db = service.drawingModel.sequelize;
    await service.saveRedlines('drawing', 'rev', { id: 'approver' }, marks);
    expect(db.query).toHaveBeenCalledTimes(1);
    expect(db.query).toHaveBeenCalledWith(expect.stringContaining('INSERT INTO drawing_redlines'),
      expect.objectContaining({ replacements: expect.objectContaining({ strokes: JSON.stringify(marks), revisionId: 'rev' }) }));
    expect(drawing.update).not.toHaveBeenCalled();
    expect(revision.update).not.toHaveBeenCalled();
    db.query.mockResolvedValueOnce([{ strokes: JSON.stringify(marks) }, { strokes: marks }]);
    await expect(service.redlines('drawing', 'rev', { id: 'viewer' })).resolves.toEqual([...marks, ...marks]);
    await expect(service.saveRedlines('drawing', 'old', { id: 'approver' }, marks)).rejects.toMatchObject({ status: 409 });
    await expect(service.saveRedlines('drawing', 'rev', { id: 'approver' }, [{ page: 1, points: 'bad' }])).rejects.toMatchObject({ status: 400 });
    await expect(service.redlines('drawing', 'rev', { document_type_access: { type: 'none' } })).rejects.toMatchObject({ status: 403 });
  });

  it('moves a draft drawing and its latest revision to Approved', async () => {
    const { service, drawing, revision, requirement } = drawingSetup();
    drawing.status = 'Draft';
    drawing.revisions = [{ ...revision, id: 'rev-1', status: 'Draft' }];
    Object.assign(revision, { id: 'rev-1' });
    const approved = await service.approveUploaded('drawing', 'reviewer');
    expect(revision.update).toHaveBeenCalledWith({ status: 'Approved' }, { transaction });
    expect(drawing).toMatchObject({ status: 'Approved', approvedBy: 'reviewer' });
    expect(approved.revisions[0].status).toBe('Approved');
    expect(requirement.update).toHaveBeenCalledWith({ isCompleted: true, completedAt: expect.any(Date) }, { transaction });
    expect(service.drawingModel.sequelize.query).toHaveBeenCalledWith(
      expect.stringContaining('INSERT INTO document_reviews'),
      expect.objectContaining({ replacements: expect.objectContaining({ version: 2 }), transaction }),
    );
    expect(service.gateEngine.invalidateReadinessCache).toHaveBeenCalledWith('project');
  });

  it('requires resubmission before deciding on an updated drawing or document', async () => {
    const { service: drawings, revision } = drawingSetup();
    drawings.drawingModel.sequelize.query.mockResolvedValueOnce([{ state: 'resubmit' }]);
    await expect(drawings.approveUploaded('drawing', 'reviewer')).rejects.toMatchObject({ status: 409 });
    expect(revision.update).not.toHaveBeenCalled();

    const { service: documents, document } = documentSetup();
    documents.documentModel.sequelize.query.mockResolvedValueOnce([{ state: 'resubmit' }]);
    await expect(documents.approveUploaded('document', 'reviewer')).rejects.toMatchObject({ status: 409 });
    expect(document.update).not.toHaveBeenCalled();
  });

  it('keeps the checklist pending until every current drawing is approved', async () => {
    const { service, requirement } = drawingSetup();
    service.drawingModel.findAll.mockResolvedValue([{ status: 'Approved' }, { status: 'For Review' }]);
    await service.approveUploaded('drawing', 'reviewer');
    expect(requirement.update).toHaveBeenCalledWith({ isCompleted: false, completedAt: null }, { transaction });
  });

  it('issues only the latest approved working revision and supersedes the preceding issue', async () => {
    const { service, drawing, revision } = drawingSetup();
    drawing.phaseCode = '07_WORKING';
    Object.assign(revision, { id: 'latest', status: 'Approved' });
    await expect(service.issueForConstruction('drawing', 'older')).rejects.toThrow('latest revision');
    await expect(service.issueForConstruction('drawing', 'latest')).rejects.toThrow('Approve this revision');
    expect(service.revisionModel.update).not.toHaveBeenCalled();
    drawing.status = 'Approved';
    await service.issueForConstruction('drawing', 'latest');
    expect(service.revisionModel.update).toHaveBeenCalledWith(
      { status: 'Superseded' },
      { where: { drawingId: 'drawing', status: 'For Construction' }, transaction },
    );
    expect(revision.update).toHaveBeenCalledWith({ status: 'For Construction' }, { transaction });
    expect(drawing.status).toBe('For Construction');
  });

  it('rejects the current drawing in both records and clears checklist completion', async () => {
    const { service, drawing, revision, requirement } = drawingSetup();
    drawing.approvedBy = 'previous';
    await service.recordReviewDecision('drawing', 'reviewer', 'reject', transaction);
    expect(revision.update).toHaveBeenCalledWith({ status: 'Rejected' }, { transaction });
    expect(drawing).toMatchObject({ status: 'Rejected', approvedBy: null });
    expect(requirement.update).toHaveBeenCalledWith({ isCompleted: false, completedAt: null }, { transaction });
  });

  it('cannot approve a drawing without an uploaded revision', async () => {
    const { service, drawing } = drawingSetup();
    service.revisionModel.findOne.mockResolvedValue(null);
    await expect(service.approveUploaded('drawing', 'reviewer')).rejects.toThrow('Upload a revision file');
    expect(drawing.update).not.toHaveBeenCalled();
  });

  it('clears an old approval when a new drawing revision is uploaded', async () => {
    const { service, drawing, requirement } = drawingSetup();
    drawing.status = 'Approved';
    drawing.approvedBy = 'old-reviewer';
    await service.addRevision('drawing', {}, { originalname: 'new.pdf', mimetype: 'application/pdf', size: 10 });
    expect(drawing).toMatchObject({ status: 'Draft', approvedBy: null });
    expect(service.drawingModel.sequelize.query).toHaveBeenCalledWith(
      expect.stringContaining('UPDATE document_approval_requests'),
      { replacements: { type: 'drawing', id: 'drawing' }, transaction },
    );
    expect(requirement.update).toHaveBeenCalledWith({ isCompleted: false, completedAt: null }, { transaction });
    expect(service.gateEngine.invalidateReadinessCache).toHaveBeenCalledWith('project');
  });

  it('keeps approved document files when the current version is a draft', async () => {
    const { service, document } = documentSetup();
    const version = { id: 'approved-version', status: 'approved', storageFilename: 'old.pdf', destroy: jest.fn() };
    document.versions = [version];
    await expect(service.remove('document')).rejects.toThrow('Approved documents');
    await expect(service.removeVersion('document', version.id)).rejects.toThrow('Approved document versions');
    expect(document.destroy).not.toHaveBeenCalled();
    expect(version.destroy).not.toHaveBeenCalled();
    expect(service.cdnService.deleteFile).not.toHaveBeenCalled();
  });

  it('keeps approved drawing files when the current revision is a draft', async () => {
    const { service, drawing } = drawingSetup();
    const revision = { id: 'approved-revision', status: 'Approved', storageFilename: 'old.pdf', destroy: jest.fn() };
    drawing.revisions = [revision];
    await expect(service.remove('drawing')).rejects.toThrow('Approved drawings');
    await expect(service.removeRevision('drawing', revision.id)).rejects.toThrow('Approved drawing revisions');
    expect(drawing.destroy).not.toHaveBeenCalled();
    expect(revision.destroy).not.toHaveBeenCalled();
    expect(service.cdnService.deleteFile).not.toHaveBeenCalled();
  });
});
