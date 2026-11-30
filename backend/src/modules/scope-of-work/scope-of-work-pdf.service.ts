import {
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { DocumentPdfRenderError } from '@/common/document-pdf/render-document-pdf';
import { projectDownloadName } from '@/common/download-name';
import { CurrentUserPayload } from '@/common/interfaces/current-user-payload.interface';
import { stripSecrets } from '@/common/interceptors/strip-secrets.interceptor';
import {
  assertDocumentTypeAccess,
  hiddenDocumentTypes,
} from '@/common/security/document-type-access';
import {
  isProjectFinancialField,
  PROJECT_FINANCIAL_VALUES_PERMISSION,
} from '@/common/security/project-financial-values';
import { ProjectBriefsService } from '../brief/brief.service';
import { DocumentType } from '../documents/models/document-type.model';
import { ProjectsService } from '../projects/projects.service';
import { UserSignaturesService } from '../users/user-signature.service';
import { ScopeOfWorkService } from './scope-of-work.service';
import { renderScopePdf } from './document/render-scope-pdf';
import type { ScopeBrief } from './document/types';

@Injectable()
export class ScopeOfWorkPdfService {
  private readonly logger = new Logger(ScopeOfWorkPdfService.name);
  private rendering = false;

  constructor(
    private readonly scopes: ScopeOfWorkService,
    private readonly briefs: ProjectBriefsService,
    private readonly projects: ProjectsService,
    @InjectModel(DocumentType)
    private readonly documentTypes: typeof DocumentType,
    private readonly signatures?: UserSignaturesService,
  ) {}

  async export(id: string, actor: CurrentUserPayload) {
    const type = await this.documentTypes.findOne({
      attributes: ['id'],
      where: { code: 'BRIEF_SCOPE_OF_WORK' },
    });
    if (!type)
      throw new ServiceUnavailableException(
        'Scope of Work document type is unavailable',
      );
    assertDocumentTypeAccess(actor, type.id, 'read');
    const saved = await this.scopes.getScopeOfWorkById(id);
    const scope = stripSecrets(
      saved.toJSON(),
      actor.permissions.includes(PROJECT_FINANCIAL_VALUES_PERMISSION)
        ? undefined
        : (key) => isProjectFinancialField(key, 'scope-of-work:read'),
    );

    if (this.rendering) {
      throw new ServiceUnavailableException(
        'Scope of Work PDF generation is busy. Try again shortly.',
      );
    }
    this.rendering = true;
    try {
      const projectId = scope.projectId || scope.project?.id;
      const [brief, people] = projectId
        ? await Promise.all([
            this.briefFields(projectId, actor),
            actor.permissions.includes('projects:read')
              ? this.projects.getDocumentPeople(projectId)
              : {},
          ])
        : [null, {}];
      return {
        bytes: await renderScopePdf(scope, brief, people, {
          image: await this.signatures?.documentImage(actor.id),
          name: actor.name,
        }),
        filename: projectDownloadName({
          project: scope.project?.name,
          document: 'Scope of Work',
          date: scope.createdAt,
          version: scope.version,
        }),
      };
    } catch (error) {
      this.logger.error(
        `Scope of Work PDF generation failed (${error instanceof DocumentPdfRenderError ? error.message : error instanceof Error ? error.name : 'unknown error'})`,
      );
      throw new ServiceUnavailableException(
        'Could not generate the Scope of Work PDF',
      );
    } finally {
      this.rendering = false;
    }
  }

  private async briefFields(
    projectId: string,
    actor: CurrentUserPayload,
  ): Promise<ScopeBrief | null> {
    if (!actor.permissions.includes('project-briefs:read')) return null;
    const type = await this.documentTypes.findOne({
      attributes: ['id'],
      where: { code: 'BRIEF_CLIENT_BRIEF' },
    });
    if (!type || hiddenDocumentTypes(actor).includes(type.id.toLowerCase()))
      return null;

    const brief = await this.briefs
      .findLatestByProject(projectId)
      .catch((error: unknown) => {
        if (error instanceof NotFoundException) return null;
        throw error;
      });
    if (!brief) return null;

    return {
      siteArea: brief.siteArea,
      siteAreaUnit: brief.siteAreaUnit,
      projectCategory: brief.projectCategory,
      projectType: brief.projectType ? { name: brief.projectType.name } : null,
      siteType: brief.siteType,
      siteTypeOther: brief.siteTypeOther,
      siteCondition: brief.siteCondition,
      siteConditionOther: brief.siteConditionOther,
      siteAddress: brief.siteAddress,
      services: brief.services?.map(({ serviceType }) => ({ serviceType })),
      servicesOther: brief.servicesOther,
      procurementCategories: brief.procurementCategories?.map(
        ({ category, otherDescription }) => ({
          category,
          otherDescription,
        }),
      ),
    };
  }
}
