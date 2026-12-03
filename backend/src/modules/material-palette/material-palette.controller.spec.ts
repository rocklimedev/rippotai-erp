import type { Sequelize } from 'sequelize-typescript';
import { projectAccessContext } from '@/common/security/project-access';
import { DocumentType } from '../documents/models/document-type.model';
import { Project } from '../projects/models/projects.model';
import { MaterialPaletteController } from './material-palette.controller';

describe('saved material palettes', () => {
  const query = jest.fn();
  const controller = new MaterialPaletteController({ query } as unknown as Sequelize, null!);
  const request = {
    user: { id: 'staff', name: 'Staff', email: '', roleId: null, roleName: null, permissions: ['documents:read', 'documents:update'] },
  };

  beforeEach(() => {
    query.mockReset();
    jest.spyOn(DocumentType, 'findOne').mockResolvedValue({ id: 'palette-type' } as DocumentType);
    jest.spyOn(Project, 'findByPk').mockResolvedValue({ id: 'project' } as Project);
  });
  afterEach(() => jest.restoreAllMocks());

  it('saves and reloads named spaces and materials', async () => {
    const spaces = [{ name: 'Living room', materials: [{ name: 'Limestone' }] }];
    query.mockResolvedValueOnce([]).mockResolvedValueOnce([{ spaces: JSON.stringify(spaces) }]);

    await controller.save('project', request, { spaces });
    await expect(controller.read('project', request)).resolves.toEqual({ spaces, images: {} });
    expect(query).toHaveBeenNthCalledWith(1, expect.stringContaining('ON DUPLICATE KEY UPDATE'),
      { replacements: { projectId: 'project', spaces: JSON.stringify(spaces) } });
  });

  it('rejects a palette referencing another project’s images', async () => {
    query.mockResolvedValueOnce([]);

    await expect(controller.save('project', request, {
      spaces: [{ name: 'Entry', materials: [{ name: 'Limestone', materialImage: 'other-image' }] }],
    })).rejects.toThrow('Select images uploaded to this project palette');
    expect(query).toHaveBeenCalledTimes(1);
  });

  it('blocks reads for a restricted project', async () => {
    await expect(projectAccessContext.run(
      { projectIds: ['project'], clientIds: [] },
      () => controller.read('project', request),
    )).rejects.toThrow('You do not have access to this project');
    expect(query).not.toHaveBeenCalled();
  });
});
