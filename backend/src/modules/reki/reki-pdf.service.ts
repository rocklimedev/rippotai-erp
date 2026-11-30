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
import { downloadName } from '@/common/download-name';
import { CurrentUserPayload } from '@/common/interfaces/current-user-payload.interface';
import { stripSecrets } from '@/common/interceptors/strip-secrets.interceptor';
import { assertDocumentTypeAccess } from '@/common/security/document-type-access';
import { CdnService } from '../cdn/cdn.service';
import { DocumentType } from '../documents/models/document-type.model';
import { renderReccePdf } from './document/render-recce-pdf';
import type { LayoutReference, ReccePdfRecord } from './document/types';
import { SiteRecceService } from './reki.service';

// Remote storage may open one connection per download.
const IMAGE_DOWNLOAD_CONCURRENCY = 4;
const PHOTO_IMAGE_FIELDS = [
  'layout_image_url',
  'photo_url',
  'marking_image_url',
] as const;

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
      const start = performance.now();
      const imageCount = await this.inlineImages(recce);
      const printStart = performance.now();
      const bytes = await renderReccePdf(recce);
      this.logger.log(
        'Site Recce PDF generated: ' +
          imageCount +
          ' unique image references in ' +
          Math.round(printStart - start) +
          ' ms, PDF rendering in ' +
          Math.round(performance.now() - printStart) +
          ' ms, ' +
          bytes.length +
          ' bytes',
      );
      return {
        bytes,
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

  private async inlineImages(recce: ReccePdfRecord) {
    const layoutFields = ['floor_layouts', 'existing_site_layouts'] as const;
    const layoutUrl = (layout: LayoutReference) =>
      typeof layout === 'string' ? layout : layout?.url || layout?.file_url;
    const photos = (recce.rooms ?? []).flatMap((room) => room.photos ?? []);
    const urls = [
      ...new Set(
        [
          ...layoutFields.flatMap((field) =>
            (recce[field] ?? []).map(layoutUrl),
          ),
          ...photos.flatMap((photo) =>
            PHOTO_IMAGE_FIELDS.map((field) => photo[field]),
          ),
        ].filter((url): url is string => Boolean(url)),
      ),
    ];

    const images = new Map<string, string>();
    let next = 0;
    await Promise.all(
      Array.from(
        { length: Math.min(urls.length, IMAGE_DOWNLOAD_CONCURRENCY) },
        async () => {
          while (next < urls.length) {
            const url = urls[next++];
            const image = await inlineDocumentImage(this.cdn, 'recce', url);
            images.set(url, image ?? 'unavailable');
          }
        },
      ),
    );

    const resolved = (url: string | null | undefined) =>
      url ? (images.get(url) ?? 'unavailable') : null;
    for (const field of layoutFields) {
      recce[field] = (recce[field] ?? []).map((layout) =>
        resolved(layoutUrl(layout)),
      );
    }
    for (const photo of photos) {
      for (const field of PHOTO_IMAGE_FIELDS)
        photo[field] = resolved(photo[field]);
    }
    return urls.length;
  }
}
