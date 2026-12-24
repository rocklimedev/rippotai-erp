import type { Response } from 'express';
import type { Sequelize } from 'sequelize-typescript';
import { DocumentType } from '../documents/models/document-type.model';
import { ProjectFilesController } from './project-files.controller';

jest.mock('puppeteer', () => ({}));

describe('Project file manager', () => {
  const project = '00000000-0000-4000-8000-000000000001';
  const user = {
    id: 'staff',
    email: '',
    name: 'Staff',
    roleId: null,
    roleName: 'STAFF',
    permissions: ['documents:read'],
  };
  const type = {
    id: 'contract',
    code: 'PLAN_SIGNED_CONTRACT',
    name: 'Contract',
    targetType: 'DOCUMENT',
  } as DocumentType;
  const query = jest.fn();
  const cdn = { streamFile: jest.fn() };
  const quotations = { export: jest.fn() };
  const controller = new ProjectFilesController(
    { query } as unknown as Sequelize,
    cdn as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    quotations as never,
  );

  beforeEach(() => {
    jest.resetAllMocks();
    jest.spyOn(DocumentType, 'findAll').mockResolvedValue([type]);
  });

  afterEach(() => jest.restoreAllMocks());

  it('lists files for the requested project with NAS status and shared folder ordering', async () => {
    query.mockResolvedValue([
      {
        id: 'contract-file',
        typeId: 'contract',
        kind: 'document',
        name: 'Contract.pdf',
        storageFilename: 'contract.pdf',
        approved: 1,
        archiveReady: 1,
        revision: 'V1',
        state: 'uploaded',
      },
    ]);
    await expect(controller.list(project, { user })).resolves.toEqual([
      {
        id: 'contract',
        name: 'Contract',
        folder: 'Design',
        files: [
          {
            id: 'contract-file',
            kind: 'document',
            name: 'Contract.pdf',
            revision: 'V1',
            approved: true,
            canDownload: true,
            nasStatus: 'uploaded',
          },
        ],
      },
    ]);
    expect(query).toHaveBeenCalledWith(
      expect.stringContaining('f.project_id = :projectId'),
      {
        type: 'SELECT',
        replacements: {
          projectId: project,
          typeIds: ['contract', 'other-documents'],
        },
      },
    );
  });

  it.each(['MAT_MATERIAL_QUOTATION', 'VENDOR_QUOTATION'])(
    'lists %s in Build and generates its PDF with the requesting user permissions',
    async (code) => {
      jest.spyOn(DocumentType, 'findAll').mockResolvedValue([
        { ...type, code, id: 'qt', name: 'Quotation' } as DocumentType,
      ]);
      const actor = { ...user, permissions: ['procurement-quotations:read'] };
      query.mockResolvedValue([{
        id: 'q1', kind: 'quotation', typeId: 'qt', revision: '2',
        storageFilename: 'generated-pdf:2:1', approved: 1, archiveReady: 1,
      }]);
      const folders = await controller.list(project, { user: actor });
      expect(folders).toMatchObject([{
        id: 'qt', folder: 'Build', files: [{ approved: true, canDownload: true }],
      }]);
      const response = { setHeader: jest.fn(), end: jest.fn() };
      const bytes = Buffer.from('quotation');
      quotations.export.mockResolvedValue({ bytes, filename: 'QTN.pdf' });
      await controller.download(project, 'quotation', 'q1', { user: actor }, response as unknown as Response);
      expect(quotations.export).toHaveBeenCalledWith('q1', 2, actor);
      expect(response.end).toHaveBeenCalledWith(bytes);
      expect(cdn.streamFile).not.toHaveBeenCalled();
    },
  );

  it('checks the File Manager route restriction on direct downloads', async () => {
    await expect(
      controller.download(
        project,
        'document',
        'contract-file',
        {
          user: {
            ...user,
            frontend_route_restrictions: ['/projects/file-manager'],
          },
        },
        {} as Response,
      ),
    ).rejects.toMatchObject({ status: 403 });
    expect(query).not.toHaveBeenCalled();
  });

  it('queues only a visible Build file for the requested project', async () => {
    const previous = process.env.NAS_PROJECT_FILES_ENABLED;
    process.env.NAS_PROJECT_FILES_ENABLED = 'true';
    try {
      const actor = { ...user, permissions: ['inventory:read', 'settings:update'] };
      const file = { id: project, kind: 'site-inventory', sourceId: project, storageFilename: 'generated-xlsx:1:100', archiveReady: 1 };
      query.mockResolvedValueOnce([file]).mockResolvedValueOnce([]);
      await expect(controller.archive(project, file.kind, project, { user: actor })).resolves.toEqual({ queued: true });
      expect(query).toHaveBeenNthCalledWith(1, expect.stringContaining('f.project_id = :projectId'), expect.objectContaining({
        replacements: { projectId: project, kind: file.kind, id: project, typeIds: ['build-site-inventory'] },
      }));
      expect(query).toHaveBeenNthCalledWith(2, expect.stringContaining("'queued'"), {
        replacements: { key: expect.stringMatching(/^[0-9a-f]{64}$/) },
      });

      await expect(controller.archive(project, file.kind, project, { user })).rejects.toMatchObject({ status: 403 });
      await expect(controller.archive(project, 'delivery-challan', project, {
        user: { ...user, permissions: ['settings:update'] },
      })).rejects.toMatchObject({ status: 404 });
      expect(query).toHaveBeenCalledTimes(2);
    } finally {
      if (previous === undefined) delete process.env.NAS_PROJECT_FILES_ENABLED;
      else process.env.NAS_PROJECT_FILES_ENABLED = previous;
    }
  });

  it('excludes hidden document types from direct download lookups', async () => {
    query.mockResolvedValue([]);
    await expect(
      controller.download(
        project,
        'document',
        'contract-file',
        {
          user: { ...user, document_type_access: { contract: 'none' } },
        },
        {} as Response,
      ),
    ).rejects.toMatchObject({ status: 404 });
    expect(query).toHaveBeenCalledWith(
      expect.stringContaining('f.project_id = :projectId'),
      {
        type: 'SELECT',
        replacements: {
          projectId: project,
          id: 'contract-file',
          kind: 'document',
          typeIds: ['other-documents'],
        },
      },
    );
    expect(cdn.streamFile).not.toHaveBeenCalled();
  });

  describe('NAS staging', () => {
    const manager = { ...user, permissions: ['documents:read', 'settings:update'] };
    const file = {
      id: project,
      projectId: project,
      kind: 'document',
      sourceId: project,
      storageFilename: 'contract.pdf',
      archiveReady: 1,
      state: null,
    };
    let previous: string | undefined;

    beforeEach(() => {
      previous = process.env.NAS_PROJECT_FILES_ENABLED;
      process.env.NAS_PROJECT_FILES_ENABLED = 'true';
    });

    afterEach(() => {
      if (previous === undefined) delete process.env.NAS_PROJECT_FILES_ENABLED;
      else process.env.NAS_PROJECT_FILES_ENABLED = previous;
    });

    it('shows uploaded, stalled and blocked records with safe actions', async () => {
      query.mockResolvedValue([
        { ...file, state: 'uploading', staleTransfer: 1 },
        { ...file, storageFilename: null },
        { ...file, state: 'uploaded' },
      ]);

      await expect(controller.staging({ user: manager })).resolves.toMatchObject({
        canManage: true,
        files: [
          { status: 'retry', canQueue: true },
          { status: 'blocked', canQueue: false },
          { status: 'uploaded', canQueue: false },
        ],
      });
      await expect(controller.staging({ user })).resolves.toMatchObject({
        canManage: false,
        files: [{ canQueue: false }, { canQueue: false }, { canQueue: false }],
      });
    });

    it('queues only missing eligible transfers when syncing', async () => {
      query.mockResolvedValueOnce([
        file,
        { ...file, state: 'retry' },
        { ...file, state: 'uploaded' },
      ]).mockResolvedValueOnce([undefined, 1]);

      await expect(controller.syncStaging({ user: manager })).resolves.toEqual({
        eligible: 3, uploaded: 1, pending: 2, queued: 1,
      });
      expect(query).toHaveBeenNthCalledWith(2, expect.stringContaining('INSERT IGNORE'), {
        type: 'INSERT',
        replacements: [expect.stringMatching(/^[0-9a-f]{64}$/)],
      });
      await expect(controller.syncStaging({ user })).rejects.toMatchObject({ status: 403 });
      expect(query).toHaveBeenCalledTimes(2);
    });

    it('retries an eligible document without overriding approval rules', async () => {
      query.mockResolvedValueOnce([{ ...file, state: 'retry' }]).mockResolvedValueOnce([]);
      await expect(controller.archive(project, 'document', file.id, { user: manager }))
        .resolves.toEqual({ queued: true });
      expect(query).toHaveBeenNthCalledWith(2, expect.stringContaining("state = 'retry'"), {
        replacements: { key: expect.stringMatching(/^[0-9a-f]{64}$/) },
      });
      query.mockResolvedValueOnce([{ ...file, archiveReady: 0 }]);
      await expect(controller.archive(project, 'document', file.id, { user: manager }))
        .rejects.toMatchObject({ status: 409 });
      expect(query).toHaveBeenCalledTimes(3);
    });

    it('hides the upload action and rejects direct queueing for a comparison in review', async () => {
      const actor = { ...manager, permissions: [...manager.permissions, 'vendor-rate-comparisons:read'] };
      const comparison = { ...file, kind: 'vendor-rate-comparison', typeId: 'build-vendor-rate-comparison', archiveReady: 0 };
      query.mockResolvedValue([comparison]);

      const folders = await controller.list(project, { user: actor });
      expect(folders.find(({ id }) => id === comparison.typeId)?.files).toEqual([
        expect.objectContaining({ canQueueNas: false, nasStatus: null }),
      ]);
      await expect(controller.archive(project, 'vendor-rate-comparison', file.id, { user: actor }))
        .rejects.toMatchObject({ status: 409 });
      expect(query).toHaveBeenCalledTimes(2);
    });
  });
});
