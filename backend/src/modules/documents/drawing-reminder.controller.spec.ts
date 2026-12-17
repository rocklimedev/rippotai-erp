import { ConflictException, ForbiddenException } from '@nestjs/common';
import { Project } from '../projects/models/projects.model';
import { User } from '../users/models/user.model';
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
    jest.spyOn(User, 'findAll').mockResolvedValue([]);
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
    await expect(send('SUPERADMIN')).resolves.toEqual({
      count: 2,
      usedFallback: false,
    });
    expect(User.findAll).not.toHaveBeenCalled();
    expect(createMany).toHaveBeenCalledWith([
      expect.objectContaining({
        user_id: 'Senior Architect',
        message: expect.stringContaining('not started'),
      }),
      expect.objectContaining({ user_id: 'JUNIOR_INTERIOR_DESIGNER' }),
    ]);
  });
  it.each([
    ['no assignments', []],
    [
      'no eligible assignees',
      [
        { user: { id: 'other', role: { name: 'Client' } } },
        {
          user: {
            id: 'restricted',
            role: {
              name: 'Architect',
              document_type_access: { category: 'none' },
            },
          },
        },
      ],
    ],
  ] as const)(
    'falls back to all eligible designers when there are %s',
    async (_, team_members) => {
      jest
        .mocked(Project.findByPk)
        .mockResolvedValue({
          id: 'project',
          name: 'Office',
          team_members,
        } as any);
      jest.mocked(User.findAll).mockResolvedValue([
        { id: 'a', role: { name: 'Senior Architect' } },
        { id: 'a', role: { name: 'Architect' } },
        { id: 'b', role: { name: 'INTERIOR-DESIGNER' } },
        { id: 'c', role: { name: 'Junior Interior Designer' } },
        { id: 'inactive', is_active: false, role: { name: 'Architect' } },
        {
          id: 'restricted',
          role: {
            name: 'Architect',
            document_type_access: { category: 'none' },
          },
        },
        { id: 'admin', role: { name: 'Architect' } },
        { id: 'other', role: { name: 'Client' } },
      ] as any);
      await expect(send('ADMIN')).resolves.toEqual({
        count: 3,
        usedFallback: true,
      });
      expect(User.findAll).toHaveBeenCalledWith(
        expect.objectContaining({ where: { is_active: true } }),
      );
      expect(createMany).toHaveBeenCalledTimes(1);
      expect(
        createMany.mock.calls[0][0].map(
          (row: { user_id: string }) => row.user_id,
        ),
      ).toEqual(['a', 'b', 'c']);
    },
  );
  it('does not send when the organisation also has no eligible designers', async () => {
    jest
      .mocked(Project.findByPk)
      .mockResolvedValue({ id: 'project', name: 'Office' } as any);
    await expect(send('ADMIN')).resolves.toEqual({
      count: 0,
      usedFallback: true,
    });
    expect(createMany).not.toHaveBeenCalled();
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
