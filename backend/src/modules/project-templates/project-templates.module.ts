import { Module } from '@nestjs/common';
import { ProjectBriefsModule } from '../brief/brief.module';
import { CdnModule } from '../cdn/cdn.module';
import { SiteRecceModule } from '../reki/reki.module';
import { ScopeOfWorkModule } from '../scope-of-work/scope-of-work.module';
import { ProjectTemplatesController } from './project-templates.controller';
import { BuildTemplatesService } from './build-templates.service';
import { BoqModule } from '../boqs/boq.module';
import { ProcurementQuotationsModule } from '../procurement-quotations/procurement-quotations.module';
import { SiteOperationsModule } from '../site-operations/site-operations.module';

@Module({
  imports: [
    CdnModule,
    ProjectBriefsModule,
    SiteRecceModule,
    ScopeOfWorkModule,
    BoqModule,
    ProcurementQuotationsModule,
    SiteOperationsModule,
  ],
  controllers: [ProjectTemplatesController],
  providers: [BuildTemplatesService],
})
export class ProjectTemplatesModule {}
