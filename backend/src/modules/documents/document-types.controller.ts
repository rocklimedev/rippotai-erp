import { RequirePermission } from '@/common/decorator/require-permission.decorator';
import { CurrentUser } from '@/common/decorator/current-user.decorator';
import { hiddenDocumentTypes } from '@/common/security/document-type-access';
import type { DocumentTypeActor } from '@/common/security/document-type-access';
import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';

import { DocumentTypesService } from './document-types.service';
import { ProjectDocumentPhaseService } from './project-document-phase.service';

import { CreateDocumentTypeDto } from './dto/create-document-type.dto';
import { UpdateDocumentTypeDto } from './dto/update-document-type.dto';

@Controller('document-types')
export class DocumentTypesController {
  constructor(
    private readonly documentTypesService: DocumentTypesService,
    private readonly projectDocumentPhaseService: ProjectDocumentPhaseService,
  ) {}

  /**
   * Create document type
   */
  @RequirePermission('document-types:create')
  @Post()
  create(@Body() dto: CreateDocumentTypeDto) {
    return this.documentTypesService.create(dto);
  }

  /**
   * Get all document types
   */
  @RequirePermission('document-types:read')
  @Get()
  findAll(
    @Query('phaseCode') phaseCode?: string,
    @Query('projectPhaseId') projectPhaseId?: string,
    @Query('targetType') targetType?: string,
    @Query('isActive') isActive?: string,
  ) {
    return this.documentTypesService.findAll({
      phaseCode,
      projectPhaseId,
      targetType,
      isActive: isActive === undefined ? undefined : isActive === 'true',
    });
  }

  @RequirePermission('document-types:read')
  @Get('project-phase-tree')
  getProjectDocumentPhaseTree(@CurrentUser() user?: DocumentTypeActor) {
    return this.projectDocumentPhaseService.getAllProjectsDocumentPhaseTree(
      hiddenDocumentTypes(user),
    );
  }

  /**
   * Get project-wise document phases and upload status.
   *
   * Example:
   * GET /document-types/projects/:projectId/phases
   *
   * Returns:
   *
   * Project
   *   └── Document Phases
   *         └── Document Types
   *               ├── isUploaded
   *               ├── uploadCount
   *               ├── documentIds
   *               └── completion information
   */
  @RequirePermission('document-types:read')
  @Get('projects/:projectId/phases')
  getProjectDocumentPhases(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @CurrentUser() user?: DocumentTypeActor,
  ) {
    return this.projectDocumentPhaseService.getProjectDocumentPhaseList(
      projectId,
      hiddenDocumentTypes(user),
    );
  }

  /**
   * Get single document type
   */
  @RequirePermission('document-types:read')
  @Get(':id')
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.documentTypesService.findOne(id);
  }

  /**
   * Update document type
   */
  @RequirePermission('document-types:update')
  @Patch(':id')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateDocumentTypeDto,
  ) {
    return this.documentTypesService.update(id, dto);
  }

  /**
   * Delete document type
   */
  @RequirePermission('document-types:delete')
  @Delete(':id')
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.documentTypesService.remove(id);
  }
}
