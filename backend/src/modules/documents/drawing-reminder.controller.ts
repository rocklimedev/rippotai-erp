import {
  ConflictException,
  Controller,
  ForbiddenException,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
} from '@nestjs/common';
import { RequirePermission } from '@/common/decorator/require-permission.decorator';
import { NotificationType } from '@/common/enums';
import {
  assertDocumentTypeAccess,
  type DocumentTypeActor,
} from '@/common/security/document-type-access';
import { NotificationsService } from '../engagement/notifications.service';
import { Project } from '../projects/models/projects.model';
import { TeamMember } from '../users/models/team-member.model';
import { User } from '../users/models/user.model';
import { Role } from '../rbac/models/role.model';
import { DocumentType } from './models/document-type.model';
import { Drawing } from './models/drawing.model';

type Actor = DocumentTypeActor & {
  id: string;
  roleName?: string;
  role?: string;
};

@Controller('drawings')
export class DrawingReminderController {
  constructor(private readonly notifications: NotificationsService) {}

  @RequirePermission('drawings:read')
  @Post('projects/:projectId/categories/:typeId/notify')
  async notify(
    @Req() { user }: { user: Actor },
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Param('typeId', ParseUUIDPipe) typeId: string,
  ) {
    if (!['ADMIN', 'SUPERADMIN'].includes(user.roleName || user.role || ''))
      throw new ForbiddenException();
    assertDocumentTypeAccess(user, typeId, 'read');
    const project = await Project.findByPk(projectId, {
      attributes: ['id', 'name'],
      include: [
        {
          model: TeamMember,
          as: 'team_members',
          attributes: ['user_id'],
          required: false,
          include: [
            {
              model: User,
              as: 'user',
              attributes: ['id'],
              where: { is_active: true },
              include: [
                {
                  model: Role,
                  as: 'role',
                  attributes: ['name', 'document_type_access'],
                },
              ],
            },
          ],
        },
      ],
    });
    const types = await DocumentType.findAll({
      where: { isActive: true, targetType: 'DRAWING' },
      attributes: ['id', 'name', 'code', 'phaseCode'],
    });
    const category = types.find((type) => type.id === typeId);
    if (!project || !category)
      throw new NotFoundException('Project or category not found');

    const drawings = await Drawing.findAll({
      where: { projectId },
      attributes: ['documentTypeId', 'discipline', 'phaseCode', 'status'],
    });
    const active = drawings.filter((drawing) => {
      if (drawing.status === 'Superseded') return false;
      if (drawing.documentTypeId) return drawing.documentTypeId === typeId;
      // Legacy uploads use a unique discipline match in the register.
      const key = drawing.discipline?.trim().toLowerCase();
      if (!key) return false;
      const matches = types.filter(
        (type) =>
          (!drawing.phaseCode || drawing.phaseCode === type.phaseCode) &&
          [type.name, type.code].some(
            (value) => value?.trim().toLowerCase() === key,
          ),
      );
      return matches.length === 1 && matches[0].id === typeId;
    });
    if (
      active.length &&
      active.every((d) =>
        ['Approved', 'For Construction'].includes(d.status || ''),
      )
    )
      throw new ConflictException('This drawing category is already complete.');

    const recipients = new Set<string>();
    for (const { user: member } of project.team_members) {
      const role = member?.role;
      if (
        !role ||
        member.id === user.id ||
        role.document_type_access?.[typeId] === 'none'
      )
        continue;
      if (
        /\barchitect\b|\binterior\s*designer\b/i.test(
          role.name.replace(/[_-]+/g, ' '),
        )
      )
        recipients.add(member.id);
    }
    if (recipients.size) {
      const status = active.length ? 'pending approval' : 'not started';
      await this.notifications.createMany(
        [...recipients].map((user_id) => ({
          user_id,
          type: NotificationType.REMINDER,
          entity_type: 'project',
          entity_id: project.id,
          title: 'Drawing category reminder',
          message: `${project.name} — ${category.name} is ${status}. Please review it in the drawing register.`,
        })),
      );
    }
    return { count: recipients.size };
  }
}
