import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';

import { PlanOfAction } from './models/plan-of-action.model';
import { ProjectPhase } from '../projects/models/project-phase.model';
import { PlanOfActionPhase } from './models/plan-of-action-phase.model';

import { TermsTemplate } from '../metas/models/terms-templates.model';
import { TermsTemplateVersion } from '../metas/models/terms-template-version.model';

import { PlanOfActionsService } from './plan-of-actions.service';
import { PlanOfActionsController } from './plan-of-actions.controller';

import { ClientsModule } from '../clients/clients.module';
import { ProjectsModule } from '../projects/projects.module';
import { PlanOfActionPdfService } from './plan-of-action-pdf.service';
import { TeamModule } from '../users/team.module';

@Module({
  imports: [
    SequelizeModule.forFeature([
      PlanOfAction,
      ProjectPhase,
      PlanOfActionPhase,
      TermsTemplate,
      TermsTemplateVersion,
    ]),

    TeamModule,
    ClientsModule,
    ProjectsModule,
  ],

  controllers: [PlanOfActionsController],

  providers: [PlanOfActionsService, PlanOfActionPdfService],

  exports: [PlanOfActionsService, PlanOfActionPdfService],
})
export class PlanOfActionsModule {}
