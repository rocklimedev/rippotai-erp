import { BadRequestException } from '@nestjs/common';
import { Op, type Transaction } from 'sequelize';
import { PlannerLocationType } from '@/common/enums/project-planner.enum';
import { assertProjectAccess } from '@/common/security/project-access';
import { ProjectLocation } from './models/project_locations.model';

export async function validateProjectFloor(projectId: string, floorId?: string | null, transaction?: Transaction) {
  assertProjectAccess(projectId);
  if (!floorId) return;
  const floor = await ProjectLocation.findOne({
    where: {
      id: floorId,
      project_id: projectId,
      type: { [Op.in]: [PlannerLocationType.FLOOR, PlannerLocationType.AREA, PlannerLocationType.ROOM] },
    },
    transaction,
  });
  if (!floor) throw new BadRequestException('Choose an area or space that belongs to this project');
}
