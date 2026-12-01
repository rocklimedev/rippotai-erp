import type { Response } from 'express';
import type { CurrentUserPayload } from '@/common/interfaces/current-user-payload.interface';
import type { CdnService } from '../cdn/cdn.service';
import { DocumentType } from '../documents/models/document-type.model';
import { ProjectTemplate } from './project-template.model';
import { ProjectTemplatesController } from './project-templates.controller';

describe('Shared template access', () => {
  const user: CurrentUserPayload = {
    id: 'staff',
    email: 'staff@example.test',
    name: 'Staff',
    roleId: null,
    roleName: 'STAFF',
    permissions: ['project-briefs:read'],
  };
  const brief = {
    id: 'type',
    code: 'BRIEF_CLIENT_BRIEF',
    name: 'Client Brief',
  } as DocumentType;
  const cdn = { uploadFile: jest.fn(), streamFile: jest.fn() };
  const controller = new ProjectTemplatesController(
    cdn as unknown as CdnService,
  );

  afterEach(() => {
    jest.restoreAllMocks();
    jest.clearAllMocks();
  });

  it('allows a staff account to download a visible template with source access', async () => {
    jest.spyOn(DocumentType, 'findAll').mockResolvedValue([brief]);
    const find = jest.spyOn(ProjectTemplate, 'findOne').mockResolvedValue({
      name: 'Template.pdf',
      storageFilename: 'stored-file',
    } as ProjectTemplate);
    const response = { setHeader: jest.fn() } as unknown as Response;

    await controller.download('template', { user }, response);

    expect(find).toHaveBeenCalledWith({
      where: { id: 'template', documentTypeId: ['type'] },
    });
    expect(cdn.streamFile).toHaveBeenCalledWith('stored-file', response);
  });

  it('rejects direct downloads when document type access is hidden', async () => {
    jest.spyOn(DocumentType, 'findAll').mockResolvedValue([brief]);
    const restricted = {
      ...user,
      document_type_access: { type: 'none' as const },
    };

    await expect(
      controller.download('template', { user: restricted }, {} as Response),
    ).rejects.toMatchObject({ status: 404 });
    expect(cdn.streamFile).not.toHaveBeenCalled();
  });

  it('lists only types with source access, even when general documents access is granted', async () => {
    const purchaseOrder = {
      id: 'po',
      code: 'MAT_PURCHASE_ORDERS',
      name: 'Purchase Order',
    } as DocumentType;
    jest
      .spyOn(DocumentType, 'findAll')
      .mockResolvedValue([brief, purchaseOrder]);
    const find = jest.spyOn(ProjectTemplate, 'findAll').mockResolvedValue([]);
    const staff = {
      ...user,
      permissions: [...user.permissions, 'documents:read'],
    };

    await expect(controller.list({ user: staff })).resolves.toEqual([
      { id: 'type', name: 'Client Brief', folder: 'Design', files: [] },
    ]);
    expect(find).toHaveBeenCalledWith(
      expect.objectContaining({ where: { documentTypeId: ['type'] } }),
    );
  });

  it('rejects direct downloads with missing source permission or a restricted source route', async () => {
    jest.spyOn(DocumentType, 'findAll').mockResolvedValue([brief]);
    const find = jest.spyOn(ProjectTemplate, 'findOne');
    const response = {} as Response;

    await expect(
      controller.download(
        'template',
        { user: { ...user, permissions: [] } },
        response,
      ),
    ).rejects.toMatchObject({ status: 404 });
    await expect(
      controller.download(
        'template',
        {
          user: { ...user, frontend_route_restrictions: ['/crm/brief/*'] },
        },
        response,
      ),
    ).rejects.toMatchObject({ status: 404 });
    expect(find).not.toHaveBeenCalled();
  });
  it('rejects uploads by an Admin and accepts uploads by a Super Admin', async () => {
    const file = {
      originalname: 'Template.pdf',
      size: 10,
    } as Express.Multer.File;
    await expect(
      controller.upload('type', { user: { ...user, roleName: 'ADMIN' } }, file),
    ).rejects.toMatchObject({ status: 403 });
    expect(cdn.uploadFile).not.toHaveBeenCalled();

    jest.spyOn(DocumentType, 'findAll').mockResolvedValue([brief]);
    cdn.uploadFile.mockResolvedValue({ filename: 'stored-file' });
    const create = jest.spyOn(ProjectTemplate, 'create').mockResolvedValue({
      id: 'template',
      name: file.originalname,
    });

    await expect(
      controller.upload(
        'type',
        { user: { ...user, roleName: 'SUPERADMIN' } },
        file,
      ),
    ).resolves.toEqual({ id: 'template', name: file.originalname });
    expect(create).toHaveBeenCalledWith({
      documentTypeId: 'type',
      name: file.originalname,
      storageFilename: 'stored-file',
    });
  });
});
