jest.mock('../cdn/cdn.service', () => ({ CdnService: class {} }));

import { DrawingsService } from './drawing.service';
import { ValidationPipe } from '@nestjs/common';
import { Op } from 'sequelize';
import { CreateDrawingRevisionDto } from './dto/create-drawing-revision.dto';
import { UpdateDrawingDto } from './dto/update-drawing.dto';

describe('Connected drawing uploads', () => {
  function setup(targetType = 'DRAWING') {
    const drawings = { create: jest.fn(async (dto) => dto) };
    const requirements = {
      findOrCreate: jest.fn(async () => [{ id: 'requirement' }, false]),
    };
    const service = new DrawingsService(
      drawings as any,
      {} as any,
      {} as any,
      {
        findByPk: jest.fn(async () => ({
          targetType,
          requirementType: 'REQUIRED',
        })),
      } as any,
      requirements as any,
      { invalidateReadinessCache: jest.fn() } as any,
    );
    return { service, drawings, requirements };
  }
  const dto = {
    projectId: 'project',
    documentTypeId: 'type',
    title: 'Floor plan',
    drawingNumber: 'PRJ-001',
  };

  it('rejects an image renamed to a GLB model before uploading it', async () => {
    const { service } = setup();
    jest.spyOn(service, 'findOne').mockResolvedValue({} as any);
    const buffer = Buffer.from(
      '89504e470d0a1a0a0000000d4948445200000100',
      'hex',
    );
    await expect(
      service.addRevision('drawing', {}, {
        originalname: 'Floor plan.glb',
        mimetype: 'application/octet-stream',
        size: buffer.length,
        buffer,
      } as Express.Multer.File),
    ).rejects.toThrow('Upload a valid glTF 2.0 binary');
  });

  it('discards a marked upload when a newer revision is already current', async () => {
    const transaction = { LOCK: { UPDATE: 'UPDATE' } };
    const drawings = { sequelize: { transaction: (run) => run(transaction) } };
    const revisions = {
      findOne: jest.fn().mockResolvedValue({ id: 'newer' }),
      create: jest.fn(),
    };
    const cdn = {
      uploadFile: jest
        .fn()
        .mockResolvedValue({ filename: 'unused.png', url: '/unused.png' }),
      deleteFile: jest.fn().mockResolvedValue(undefined),
    };
    const service = new DrawingsService(
      drawings as any,
      revisions as any,
      cdn as any,
      {} as any,
      {} as any,
      {} as any,
    );
    jest.spyOn(service, 'findOne').mockResolvedValue({} as any);
    await expect(
      service.addRevision('drawing', { baseRevisionId: 'older' }, {
        originalname: 'plan.png',
      } as Express.Multer.File),
    ).rejects.toThrow('A newer drawing revision is available');
    expect(revisions.create).not.toHaveBeenCalled();
    expect(cdn.deleteFile).toHaveBeenCalledWith('unused.png');
  });

  it.each([UpdateDrawingDto, CreateDrawingRevisionDto])(
    'ignores manual approval fields in %p payloads',
    async (metatype) => {
      const pipe = new ValidationPipe({ whitelist: true, transform: true });
      const result = await pipe.transform(
        {
          status: 'Approved',
          approvedBy: 'another-user',
          remarks: 'Updated notes',
        },
        { type: 'body', metatype },
      );
      expect(result.remarks).toBe('Updated notes');
      expect(result.status).toBeUndefined();
      expect(result.approvedBy).toBeUndefined();
    },
  );

  it('saves a date-only edit to the current revision without uploading a file', async () => {
    const transaction = { LOCK: { UPDATE: 'UPDATE' } };
    const drawing = { set: jest.fn(), changed: () => false, save: jest.fn() };
    const revision = { id: 'current', update: jest.fn() };
    const drawings = { sequelize: { query: jest.fn(), transaction: (run) => run(transaction) } };
    const revisions = { findOne: jest.fn().mockResolvedValue(revision) };
    const service = new DrawingsService(
      drawings as any,
      revisions as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
    );
    jest.spyOn(service, 'findOne').mockResolvedValue(drawing as any);

    await service.update('drawing', {
      revisionIssueDate: { revisionId: 'current', issueDate: '2026-12-09' },
    });

    expect(revisions.findOne).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { drawingId: 'drawing' },
        transaction,
        lock: 'UPDATE',
      }),
    );
    expect(revision.update).toHaveBeenCalledWith(
      { issueDate: '2026-12-09' },
      { transaction },
    );
    expect(drawing.save).not.toHaveBeenCalled();
    expect(drawings.sequelize.query).toHaveBeenCalledWith(expect.stringContaining('UPDATE document_approval_requests'),
      expect.objectContaining({ transaction, replacements: { type: 'drawing', id: 'drawing' } }));

    revision.update.mockClear();
    drawing.set.mockClear();
    await expect(
      service.update('drawing', {
        revisionIssueDate: { revisionId: 'older', issueDate: '2026-12-09' },
      }),
    ).rejects.toThrow('This drawing has a newer revision');
    expect(revision.update).not.toHaveBeenCalled();
    expect(drawing.set).not.toHaveBeenCalled();
  });

  it('requires a valid calendar date for an issue date edit', async () => {
    const pipe = new ValidationPipe({ whitelist: true, transform: true });
    const args = { type: 'body' as const, metatype: UpdateDrawingDto };
    const revisionId = '3ed20738-0b34-411d-be39-47820bcefff1';
    await expect(
      pipe.transform(
        {
          revisionIssueDate: { revisionId, issueDate: '2026-12-09' },
        },
        args,
      ),
    ).resolves.toMatchObject({
      revisionIssueDate: { revisionId, issueDate: '2026-12-09' },
    });
    await expect(
      pipe.transform(
        {
          revisionIssueDate: { revisionId, issueDate: '2026-02-31' },
        },
        args,
      ),
    ).rejects.toThrow();
  });

  it('links the drawing to the project checklist without granting approval', async () => {
    const { service, requirements } = setup();
    const drawing = await service.create(dto);
    expect(drawing).toMatchObject({ ...dto, requirementId: 'requirement' });
    expect(drawing.status).toBe('Draft');
    expect(requirements.findOrCreate).toHaveBeenCalledWith({
      where: { projectId: 'project', documentTypeId: 'type' },
      defaults: {
        projectId: 'project',
        documentTypeId: 'type',
        requirementType: 'REQUIRED',
      },
    });
  });

  it('rejects a document-only checklist type', async () => {
    const { service, drawings, requirements } = setup('DOCUMENT');
    await expect(service.create(dto)).rejects.toThrow(
      'Select a drawing checklist type',
    );
    expect(drawings.create).not.toHaveBeenCalled();
    expect(requirements.findOrCreate).not.toHaveBeenCalled();
  });

  it('rejects a requirement from a different project or type', async () => {
    const { service, drawings } = setup();
    await expect(
      service.create({ ...dto, requirementId: 'other-project' }),
    ).rejects.toThrow('Requirement does not match');
    expect(drawings.create).not.toHaveBeenCalled();
  });

  it('still allows standalone drawings without a checklist type', async () => {
    const { service, requirements } = setup();
    const { documentTypeId, ...standalone } = dto;
    await expect(service.create(standalone)).resolves.toMatchObject(standalone);
    expect(requirements.findOrCreate).not.toHaveBeenCalled();
  });
});

describe('Project phase drawing docket', () => {
  it('downloads the issued file even when there is a newer approved revision', async () => {
    const drawings = {
      findAll: jest.fn().mockResolvedValue([
        {
          status: 'Approved',
          get: () => ({
            id: 'd',
            drawingNumber: 'A-1',
            revisions: [
              {
                id: 'new',
                revision: 'V2',
                status: 'Approved',
                storageFilename: 'new.dwg',
                createdAt: '2026-12-09',
              },
              {
                id: 'issued',
                revision: 'V1',
                status: 'For Construction',
                storageFilename: 'issued.dwg',
                createdAt: '2026-12-08',
              },
            ],
          }),
        },
      ]),
    };
    const typeModel = { findAll: jest.fn().mockResolvedValue([]) };
    const service = new DrawingsService(
      drawings as any,
      {} as any,
      {} as any,
      typeModel as any,
      {} as any,
      {} as any,
    );
    jest.spyOn(service, 'projectName').mockResolvedValue('Site');
    const docket = await service.buildPhaseDocket(
      'project',
      '07_WORKING',
      true,
    );
    expect(docket.count).toBe(1);
    expect(docket.filename).toContain('For-Construction');
  });
  it('scopes the docket to the project and includes typed and standalone drawings for the phase', async () => {
    const drawings = { findAll: jest.fn().mockResolvedValue([]) };
    const types = {
      findAll: jest
        .fn()
        .mockResolvedValue([{ id: 'electrical' }, { id: 'joinery' }]),
    };
    const service = new DrawingsService(
      drawings as any,
      {} as any,
      {} as any,
      types as any,
      {} as any,
      {} as any,
    );

    await expect(
      service.buildPhaseDocket('project', '06_TENDER'),
    ).rejects.toThrow('No uploaded drawings for this docket yet');
    expect(types.findAll).toHaveBeenCalledWith({
      where: { phaseCode: '06_TENDER', targetType: 'DRAWING' },
      attributes: ['id'],
    });
    expect(drawings.findAll).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          projectId: 'project',
          [Op.or]: [
            { documentTypeId: { [Op.in]: ['electrical', 'joinery'] } },
            { documentTypeId: null, phaseCode: '06_TENDER' },
          ],
        },
      }),
    );
  });
});
