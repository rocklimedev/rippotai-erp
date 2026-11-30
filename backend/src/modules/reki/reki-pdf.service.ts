import {
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import {
  DocumentPdfRenderError,
  inlineDocumentImage,
  renderDocumentPdf,
} from '@/common/document-pdf/render-document-pdf';
import { downloadName } from '@/common/download-name';
import { CurrentUserPayload } from '@/common/interfaces/current-user-payload.interface';
import { stripSecrets } from '@/common/interceptors/strip-secrets.interceptor';
import { assertDocumentTypeAccess } from '@/common/security/document-type-access';
import { CdnService } from '../cdn/cdn.service';
import { DocumentType } from '../documents/models/document-type.model';
import { SiteRecce } from './models/site-recce.model';
import { SiteRecceService } from './reki.service';

type LayoutReference = string | { url?: string; file_url?: string } | null;
type ReccePdfRecord = Omit<SiteRecce, 'existing_site_layouts'> & {
  floor_layouts?: LayoutReference[];
  existing_site_layouts: LayoutReference[] | null;
  version?: number;
};

@Injectable()
export class SiteReccePdfService {
  private readonly logger = new Logger(SiteReccePdfService.name);
  private rendering = false;

  constructor(
    private readonly recces: SiteRecceService,
    private readonly cdn: CdnService,
    @InjectModel(DocumentType)
    private readonly documentTypes: typeof DocumentType,
  ) {}

  async export(id: string, actor: CurrentUserPayload) {
    const type = await this.documentTypes.findOne({
      attributes: ['id'],
      where: { code: 'RECCE_SITE_RECCE' },
    });
    if (!type)
      throw new ServiceUnavailableException(
        'Site Recce document type is unavailable',
      );
    assertDocumentTypeAccess(actor, type.id, 'read');
    const saved = await this.recces.findOne(id);
    const recce = stripSecrets(saved.toJSON()) as ReccePdfRecord;

    if (this.rendering) {
      throw new ServiceUnavailableException(
        'Site Recce PDF generation is busy. Try again shortly.',
      );
    }
    this.rendering = true;
    try {
      const images = new Map<string, string>();
      const resolveImage = async (url: string | null | undefined) => {
        if (!url) return null;
        const cached = images.get(url);
        if (cached) return cached;
        const image =
          (await inlineDocumentImage(this.cdn, 'recce', url)) ?? 'unavailable';
        images.set(url, image);
        return image;
      };

      for (const key of ['floor_layouts', 'existing_site_layouts'] as const) {
        const layouts: LayoutReference[] = [];
        for (const layout of recce[key] ?? []) {
          layouts.push(
            await resolveImage(
              typeof layout === 'string'
                ? layout
                : layout?.url || layout?.file_url,
            ),
          );
        }
        recce[key] = layouts;
      }
      for (const room of recce.rooms ?? []) {
        for (const photo of room.photos ?? []) {
          for (const field of [
            'layout_image_url',
            'photo_url',
            'marking_image_url',
          ] as const) {
            photo[field] = await resolveImage(photo[field]);
          }
        }
      }

      return {
        bytes: await renderDocumentPdf('siteRecce', recce),
        filename: downloadName(
          [
            'Site Recce',
            recce.project?.name || recce.project_name,
            `v${recce.version || 1}`,
          ],
          'recce.pdf',
          'Site Recce',
        ),
      };
    } catch (error) {
      this.logger.error(
        `Site Recce PDF generation failed (${error instanceof DocumentPdfRenderError ? error.message : error instanceof Error ? error.name : 'unknown error'})`,
      );
      throw new ServiceUnavailableException(
        'Could not generate the Site Recce PDF',
      );
    } finally {
      this.rendering = false;
    }
  }
}
