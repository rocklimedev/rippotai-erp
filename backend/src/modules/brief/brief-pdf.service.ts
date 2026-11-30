import {
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import {
  DocumentPdfRenderError,
  inlineDocumentImage,
} from '@/common/document-pdf/render-document-pdf';
import { projectDownloadName } from '@/common/download-name';
import { CurrentUserPayload } from '@/common/interfaces/current-user-payload.interface';
import { stripSecrets } from '@/common/interceptors/strip-secrets.interceptor';
import { assertDocumentTypeAccess } from '@/common/security/document-type-access';
import {
  isProjectFinancialField,
  PROJECT_FINANCIAL_VALUES_PERMISSION,
} from '@/common/security/project-financial-values';
import { CdnService } from '../cdn/cdn.service';
import { DocumentType } from '../documents/models/document-type.model';
import { ProjectsService } from '../projects/projects.service';
import { ProjectBriefsService } from './brief.service';
import { renderBriefPdf } from './document/render-brief-pdf';

@Injectable()
export class BriefPdfService {
  private readonly logger = new Logger(BriefPdfService.name);
  private rendering = false;

  constructor(
    private readonly briefs: ProjectBriefsService,
    private readonly projects: ProjectsService,
    private readonly cdn: CdnService,
    @InjectModel(DocumentType)
    private readonly documentTypes: typeof DocumentType,
  ) {}

  async export(id: string, actor: CurrentUserPayload) {
    const type = await this.documentTypes.findOne({
      attributes: ['id'],
      where: { code: 'BRIEF_CLIENT_BRIEF' },
    });
    if (!type)
      throw new ServiceUnavailableException(
        'Client Brief document type is unavailable',
      );
    assertDocumentTypeAccess(actor, type.id, 'read');
    const saved = await this.briefs.findOne(id);
    const brief = stripSecrets(
      saved,
      actor.permissions.includes(PROJECT_FINANCIAL_VALUES_PERMISSION)
        ? undefined
        : (key) => isProjectFinancialField(key, 'project-briefs:read'),
    );

    if (this.rendering) {
      throw new ServiceUnavailableException(
        'Client Brief PDF generation is busy. Try again shortly.',
      );
    }
    this.rendering = true;
    try {
      const people =
        actor.permissions.includes('projects:read') && brief.projectId
          ? await this.projects.getDocumentPeople(brief.projectId)
          : { architect: '', lead: '' };
      for (const reference of brief.references ?? []) {
        if (!reference.fileUrl) continue;
        reference.fileUrl = await inlineDocumentImage(
          this.cdn,
          'briefs',
          reference.fileUrl,
        );
        if (!reference.fileUrl) {
          reference.description = [
            reference.description,
            'Reference image unavailable',
          ]
            .filter(Boolean)
            .join(' — ');
        }
      }

      const bytes = await renderBriefPdf(brief, people);
      return {
        bytes,
        filename: projectDownloadName({
          project: brief.project?.name,
          document: 'Client Brief',
          date: brief.briefDate || brief.createdAt,
          version: brief.version,
        }),
      };
    } catch (error) {
      this.logger.error(
        `Client Brief PDF generation failed (${error instanceof DocumentPdfRenderError ? error.message : error instanceof Error ? error.name : 'unknown error'})`,
      );
      throw new ServiceUnavailableException(
        'Could not generate the Client Brief PDF',
      );
    } finally {
      this.rendering = false;
    }
  }
}
