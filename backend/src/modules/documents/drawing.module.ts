import { Module } from '@nestjs/common';
import { ApprovalPolicyModule } from '../doc-flow/approval-policy.module';
import { SequelizeModule } from '@nestjs/sequelize';
import { Drawing } from './models/drawing.model';
import { DrawingRevision } from './models/drawing-revision.model';
import { DrawingsService } from './drawing.service';
import { DrawingsController } from './drawing.controller';
import { DrawingReminderController } from './drawing-reminder.controller';
import { CdnModule } from '../cdn/cdn.module';
import { DocumentsModule } from './document.module';
import { GateEngineModule } from '../gates/gate-engine.module';

@Module({
  imports: [
    ApprovalPolicyModule,
    SequelizeModule.forFeature([Drawing, DrawingRevision]),
    CdnModule,
    DocumentsModule, // reuses DocumentType / DocumentRequirement models & services
    GateEngineModule,
  ],
  controllers: [DrawingsController, DrawingReminderController],
  providers: [DrawingsService],
  exports: [DrawingsService],
})
export class DrawingsModule {}
