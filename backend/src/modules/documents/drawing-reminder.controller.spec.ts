import { ConflictException, ForbiddenException } from '@nestjs/common';
import { Project } from '../projects/models/projects.model';
import { Drawing } from './models/drawing.model';
import { DocumentType } from './models/document-type.model';
import { DrawingReminderController } from './drawing-reminder.controller';

describe('drawing reminders', () => {
  const createMany = jest.fn();
  const controller = new DrawingReminderController({ createMany } as any);
  const send = (roleName: string) =>
    controller.notify(
      { user: { id: 'admin', roleName } },
      'project',
      'category',
    );

  beforeEach(() => {
    createMany.mockClear();
    jest.spyOn(Project, 'findByPk').mockResolvedValue({
      id: 'project',
      name: 'Office',
      team_members: [
        'Senior Architect',
        'JUNIOR_INTERIOR_DESIGNER',
        'Client',
        'Senior Architect',
      ].map((name) => ({ user: { id: name, role: { name } } })),
    } as any);
    jest
      .spyOn(DocumentType, 'findAll')
      .mockResolvedValue([{ id: 'category', name: 'Floor plans' }] as any);
    jest.spyOn(Drawing, 'findAll').mockResolvedValue([]);
  });
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('rejects non-admins', async () => {
    await expect(send('ARCHITECT')).rejects.toThrow(ForbiddenException);
    expect(createMany).not.toHaveBeenCalled();
  });
  it('sends one reminder per eligible member', async () => {
    await expect(send('SUPERADMIN')).resolves.toEqual({ count: 2 });
    expect(createMany).toHaveBeenCalledWith([
      expect.objectContaining({
        user_id: 'Senior Architect',
        message: expect.stringContaining('not started'),
      }),
      expect.objectContaining({ user_id: 'JUNIOR_INTERIOR_DESIGNER' }),
    ]);
  });
  it('rechecks approval before sending', async () => {
    jest
      .spyOn(Drawing, 'findAll')
      .mockResolvedValue([
        { documentTypeId: 'category', status: 'Approved' },
      ] as any);
    await expect(send('ADMIN')).rejects.toThrow(ConflictException);
    expect(createMany).not.toHaveBeenCalled();
  });
});
