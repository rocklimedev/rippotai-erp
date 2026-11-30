import {
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { DocumentPdfRenderError } from '@/common/document-pdf/render-document-pdf';
import { projectDownloadName } from '@/common/download-name';
import type { CurrentUserPayload } from '@/common/interfaces/current-user-payload.interface';
import { stripSecrets } from '@/common/interceptors/strip-secrets.interceptor';
import {
  isProjectFinancialField,
  PROJECT_FINANCIAL_VALUES_PERMISSION,
} from '@/common/security/project-financial-values';
import { SettingsService } from '../settings/settings.service';
import { UserSignaturesService } from '../users/user-signature.service';
import {
  quotationCompanyDefaults,
  type QuotationCompany,
  type QuotationRecord,
} from './document/quotation-html';
import {
  renderQuotationPdf,
  renderQuotationPreview,
} from './document/render-quotation-pdf';
import { ProcurementQuotationsService } from './procurement-quotations.service';

@Injectable()
export class ProcurementQuotationPdfService {
  private readonly logger = new Logger(ProcurementQuotationPdfService.name);
  private activeRenders = 0;

  constructor(
    private readonly quotations: ProcurementQuotationsService,
    private readonly settings: SettingsService,
    private readonly signatures?: UserSignaturesService,
  ) {}

  async export(
    id: string,
    version: number | undefined,
    actor: CurrentUserPayload,
  ) {
    const { result: bytes, filename } = await this.render(
      id,
      version,
      actor,
      renderQuotationPdf,
    );
    return { bytes, filename };
  }

  async preview(
    id: string,
    version: number | undefined,
    actor: CurrentUserPayload,
  ) {
    const { result } = await this.render(
      id,
      version,
      actor,
      renderQuotationPreview,
    );
    return result;
  }

  private async render<T>(
    id: string,
    version: number | undefined,
    actor: CurrentUserPayload,
    render: (
      record: QuotationRecord,
      company: QuotationCompany,
      showPrices: boolean,
    ) => Promise<T>,
  ) {
    const current = await this.quotations.get(id);
    const saved: QuotationRecord =
      version !== undefined && version !== current.version
        ? (await this.quotations.getVersion(id, version)).snapshot
        : current;
    const showPrices = actor.permissions.includes(
      PROJECT_FINANCIAL_VALUES_PERMISSION,
    );
    const record = stripSecrets(
      saved,
      showPrices
        ? undefined
        : (key) => isProjectFinancialField(key, 'procurement-quotations:read'),
    );

    if (this.activeRenders >= 2) {
      throw new ServiceUnavailableException(
        'Quotation PDF generation is busy. Try again shortly.',
      );
    }
    this.activeRenders++;
    try {
      const company = actor.permissions.includes('settings:read')
        ? await this.loadCompany()
        : quotationCompanyDefaults;
      const revision = version ?? record.version ?? 1;
      if (record.approved_at && record.approved_by === actor.id) {
        record.approvalSignature = await this.signatures?.documentImage(
          actor.id,
        );
      }
      return {
        result: await render(record, company, showPrices),
        filename: projectDownloadName({
          project: record.project_name || record.project?.name,
          document: record.quotation_number
            ? `Quotation ${record.quotation_number}`
            : 'Quotation',
          date: record.quotation_date || record.created_at,
          version: revision,
        }),
      };
    } catch (error) {
      this.logger.error(
        `Quotation PDF generation failed (${error instanceof DocumentPdfRenderError ? error.message : error instanceof Error ? error.name : 'unknown error'})`,
      );
      throw new ServiceUnavailableException(
        'Could not generate the Quotation PDF',
      );
    } finally {
      this.activeRenders--;
    }
  }

  private async loadCompany(): Promise<QuotationCompany> {
    const rows = await this.settings.findAll();
    const settings = new Map(
      rows.map(({ key, value }) => [key.toLowerCase(), value]),
    );
    const raw = settings.get('company_profile');
    let profile: unknown = raw;
    if (typeof raw === 'string') {
      try {
        profile = JSON.parse(raw);
      } catch {
        profile = undefined;
      }
    }
    const values =
      profile && typeof profile === 'object'
        ? (profile as Record<string, unknown>)
        : {};
    const company = { ...quotationCompanyDefaults };
    for (const field of Object.keys(company) as (keyof QuotationCompany)[]) {
      const value = [
        settings.get('company_' + field),
        settings.get('company.' + field),
        values[field],
      ].find(
        (candidate): candidate is string =>
          typeof candidate === 'string' && candidate.trim() !== '',
      );
      if (value) company[field] = value.trim();
    }
    return company;
  }
}
