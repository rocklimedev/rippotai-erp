import {
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { projectDownloadName } from '@/common/download-name';
import { DocumentPdfRenderError } from '@/common/document-pdf/render-document-pdf';
import type { CurrentUserPayload } from '@/common/interfaces/current-user-payload.interface';
import { stripSecrets } from '@/common/interceptors/strip-secrets.interceptor';
import {
  isProjectFinancialField,
  PROJECT_FINANCIAL_VALUES_PERMISSION,
} from '@/common/security/project-financial-values';
import { ClientsService } from '../clients/clients.service';
import { ProjectsService } from '../projects/projects.service';
import { renderPoaPdf } from './document/render-poa-pdf';
import { PlanOfActionsService } from './plan-of-actions.service';

@Injectable()
export class PlanOfActionPdfService {
  private readonly logger = new Logger(PlanOfActionPdfService.name);
  private rendering = false;

  constructor(
    private readonly plans: PlanOfActionsService,
    private readonly projects: ProjectsService,
    private readonly clients: ClientsService,
  ) {}

  async export(id: string, actor: CurrentUserPayload) {
    const saved = await this.plans.findOne(id);
    const plan = stripSecrets(
      saved,
      actor.permissions.includes(PROJECT_FINANCIAL_VALUES_PERMISSION)
        ? undefined
        : (key) => isProjectFinancialField(key, 'plan-of-actions:read'),
    );

    if (this.rendering) {
      throw new ServiceUnavailableException(
        'Plan of Action PDF generation is busy. Try again shortly.',
      );
    }
    this.rendering = true;
    try {
      const projectId = plan.project_id || plan.project?.id;
      const [people, client] = await Promise.all([
        projectId && actor.permissions.includes('projects:read')
          ? this.projects.getDocumentPeople(projectId)
          : {},
        this.coverClient(
          plan.project?.client_id,
          plan.project?.client?.name,
          actor,
        ),
      ]);
      return {
        bytes: await renderPoaPdf(plan, { ...people, client }),
        filename: projectDownloadName({
          project: plan.project?.name,
          document: 'Plan of Action',
          date: plan.published_at || plan.createdAt,
          version: plan.version,
        }),
      };
    } catch (error) {
      this.logger.error(
        `Plan of Action PDF generation failed (${error instanceof DocumentPdfRenderError ? error.message : error instanceof Error ? error.name : 'unknown error'})`,
      );
      throw new ServiceUnavailableException(
        'Could not generate the Plan of Action PDF',
      );
    } finally {
      this.rendering = false;
    }
  }

  private async coverClient(
    id: string | null | undefined,
    name: string | undefined,
    actor: CurrentUserPayload,
  ) {
    if (name || !id || !actor.permissions.includes('clients:read')) return name;
    try {
      return (await this.clients.findOne(id)).name;
    } catch (error) {
      if (!(error instanceof NotFoundException)) throw error;
      return undefined;
    }
  }
}
