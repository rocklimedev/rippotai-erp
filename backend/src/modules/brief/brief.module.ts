import { Module } from '@nestjs/common';
import { CdnModule } from '../cdn/cdn.module';
import { SequelizeModule } from '@nestjs/sequelize';

import { ProjectBriefsController } from './brief.controller';
import { ProjectBriefsService } from './brief.service';
import { BriefPdfService } from './brief-pdf.service';
import { DocumentType } from '../documents/models/document-type.model';
import { ProjectsModule } from '../projects/projects.module';

import { ProjectBrief } from './models/project-brief.model';
import { ProjectBriefDocument } from './models/project-brief-document.model';
import { ProjectBriefWorkType } from './models/project-brief-work-type.model';
import { ProjectBriefService } from './models/project-brief-service.model';
import { ProjectBriefProcurementCategory } from './models/project-brief-procurement-category.model';
import { ProjectBriefSpaceRequirement } from './models/project-brief-space-requirement.model';
import { ProjectBriefStyleDirection } from './models/project-brief-style-direction.model';
import { ProjectBriefReference } from './models/project-bref-reference.model';
import { ProjectBriefPhase } from './models/project-bref-phase.model';
import { ProjectBriefOccupant } from './models/project-brief-occupant.model';
import { ProjectBriefAttachment } from './models/project-brief-attachment.model';
import { ProjectBriefSiteRestriction } from './models/project-brief-site-restriction.model';

@Module({
  imports: [
    CdnModule,
    ProjectsModule,
    SequelizeModule.forFeature([
      ProjectBrief,
      DocumentType,
      ProjectBriefDocument,
      ProjectBriefWorkType,
      ProjectBriefService,
      ProjectBriefProcurementCategory,
      ProjectBriefSpaceRequirement,
      ProjectBriefStyleDirection,
      ProjectBriefReference,
      ProjectBriefPhase,
      ProjectBriefOccupant,
      ProjectBriefAttachment,
      ProjectBriefSiteRestriction,
    ]),
  ],

  controllers: [ProjectBriefsController],

  providers: [ProjectBriefsService, BriefPdfService],

  exports: [BriefPdfService, ProjectBriefsService],
})
export class ProjectBriefsModule {}
