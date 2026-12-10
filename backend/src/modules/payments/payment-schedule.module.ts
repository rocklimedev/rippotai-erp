import { ProjectsModule } from '../projects/projects.module';
import { UsersModule } from '../users/users.module';
import { PaymentSchedulePdfService } from './payment-schedule-pdf.service';
import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { PaymentSchedule } from './models/payment-schedule.model';
import { PaymentScheduleMilestone } from './models/payment-schedule-milestone.model';
import { PaymentSchedulesService } from './payment-schedule.service';
import { PaymentSchedulesController } from './payment-schedule.controller';
import { ClientCollectionsController } from './collections/client-collections.controller';
import { ClientCollectionsService } from './collections/client-collections.service';
import { TermsTemplate } from '../metas/models/terms-templates.model';
import { TermsTemplateVersion } from '../metas/models/terms-template-version.model';
import { GateEngineModule } from '../gates/gate-engine.module';

@Module({
  imports: [
    UsersModule,
    ProjectsModule,
    GateEngineModule,
    SequelizeModule.forFeature([
      PaymentSchedule,
      PaymentScheduleMilestone,
      TermsTemplate,
      TermsTemplateVersion,
    ]),
  ],
  controllers: [PaymentSchedulesController, ClientCollectionsController],
  providers: [
    PaymentSchedulesService,
    PaymentSchedulePdfService,
    ClientCollectionsService,
  ],
  exports: [
    PaymentSchedulesService,
    PaymentSchedulePdfService,
    SequelizeModule,
  ],
})
export class PaymentSchedulesModule {}
