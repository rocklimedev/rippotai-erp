import {
  Injectable,
  Logger,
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
import { ProjectsService } from '../projects/projects.service';
import { renderPaymentPdf } from './document/render-payment-pdf';
import { PaymentSchedulesService } from './payment-schedule.service';
import { UserSignaturesService } from '../users/user-signature.service';

@Injectable()
export class PaymentSchedulePdfService {
  private readonly logger = new Logger(PaymentSchedulePdfService.name);
  private rendering = false;

  constructor(
    private readonly schedules: PaymentSchedulesService,
    private readonly projects: ProjectsService,
    private readonly signatures?: UserSignaturesService,
  ) {}

  async export(id: string, actor: CurrentUserPayload) {
    const saved = await this.schedules.findOne(id);
    const schedule = stripSecrets(
      saved.toJSON(),
      actor.permissions.includes(PROJECT_FINANCIAL_VALUES_PERMISSION)
        ? undefined
        : (key) => isProjectFinancialField(key, 'payment-schedules:read'),
    );

    if (this.rendering) {
      throw new ServiceUnavailableException(
        'Payment Schedule PDF generation is busy. Try again shortly.',
      );
    }
    this.rendering = true;
    try {
      const people =
        actor.permissions.includes('projects:read') && schedule.projectId
          ? await this.projects.getDocumentPeople(schedule.projectId)
          : {};
      return {
        bytes: await renderPaymentPdf(schedule, {
          ...people,
          signature: await this.signatures?.documentImage(actor.id),
          signerName: actor.name,
        }),
        filename: projectDownloadName({
          project: schedule.project?.name,
          document: 'Payment Schedule',
          date: schedule.createdAt,
        }),
      };
    } catch (error) {
      this.logger.error(
        `Payment Schedule PDF generation failed (${error instanceof DocumentPdfRenderError ? error.message : error instanceof Error ? error.name : 'unknown error'})`,
      );
      throw new ServiceUnavailableException(
        'Could not generate the Payment Schedule PDF',
      );
    } finally {
      this.rendering = false;
    }
  }
}
