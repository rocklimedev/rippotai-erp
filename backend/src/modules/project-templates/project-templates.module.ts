import { Module } from '@nestjs/common';
import { ProjectBriefsModule } from '../brief/brief.module';
import { CdnModule } from '../cdn/cdn.module';
import { SiteRecceModule } from '../reki/reki.module';
import { ScopeOfWorkModule } from '../scope-of-work/scope-of-work.module';
import { ProjectTemplatesController } from './project-templates.controller';

@Module({
  imports: [CdnModule, ProjectBriefsModule, SiteRecceModule, ScopeOfWorkModule],
  controllers: [ProjectTemplatesController],
})
export class ProjectTemplatesModule {}
