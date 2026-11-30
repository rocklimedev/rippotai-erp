import { Module } from '@nestjs/common';
import { UsersModule } from '../users/users.module';
import { SequelizeModule } from '@nestjs/sequelize';

import { ScopeCategory } from './models/scope-category.model';
import { ProjectSpace } from './models/project-space.model';
import { ProjectScopeCategory } from './models/project-scope-category.model';
import { ScopeItem } from './models/scope-item.model';
import { ScopeOfWork } from './models/scope-of-work.model';
import { ScopeOfWorkController } from './scope-of-work.controller';
import { ScopeOfWorkService } from './scope-of-work.service';
import { ScopeOfWorkPdfService } from './scope-of-work-pdf.service';
import { ProjectBriefsModule } from '../brief/brief.module';
import { DocumentType } from '../documents/models/document-type.model';
import { ProjectsModule } from '../projects/projects.module';

@Module({
  imports: [
    UsersModule,
    ProjectBriefsModule,
    ProjectsModule,
    SequelizeModule.forFeature([
      ScopeCategory,
      ProjectSpace,
      ProjectScopeCategory,
      ScopeItem,
      ScopeOfWork,
      DocumentType,
    ]),
  ],

  controllers: [ScopeOfWorkController],

  providers: [ScopeOfWorkService, ScopeOfWorkPdfService],

  exports: [ScopeOfWorkPdfService, ScopeOfWorkService, SequelizeModule],
})
export class ScopeOfWorkModule {}
