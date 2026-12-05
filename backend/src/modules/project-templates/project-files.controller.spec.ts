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
  const controller = new ProjectFilesController(
    { query } as unknown as Sequelize,
    cdn as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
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
});
