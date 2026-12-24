import { ProcurementQuotationsModule } from '../procurement-quotations/procurement-quotations.module';
import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { CdnModule } from '../cdn/cdn.module';
import { ProjectBriefsModule } from '../brief/brief.module';
import { SiteRecceModule } from '../reki/reki.module';
import { ScopeOfWorkModule } from '../scope-of-work/scope-of-work.module';
import { PaymentSchedulesModule } from '../payments/payment-schedule.module';
import { PlanOfActionsModule } from '../plan-of-action/plan-of-actions.module';
import { ProjectTemplate } from './project-template.model';
import { ProjectTemplatesController } from './project-templates.controller';
import { ProjectFilesController } from './project-files.controller';
import { ProjectFileNasWorker } from './project-file-nas.worker';

@Module({
  imports: [
    CdnModule,
    ProcurementQuotationsModule,
    ProjectBriefsModule,
    SiteRecceModule,
    ScopeOfWorkModule,
    PaymentSchedulesModule,
    PlanOfActionsModule,
    SequelizeModule.forFeature([ProjectTemplate]),
  ],
  controllers: [ProjectTemplatesController, ProjectFilesController],
  providers: [ProjectFileNasWorker],
})
export class ProjectTemplatesModule {}
