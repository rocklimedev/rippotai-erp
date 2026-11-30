import type { CurrentUserPayload } from '@/common/interfaces/current-user-payload.interface';
import type { CdnService } from '../cdn/cdn.service';
import type { DocumentType } from '../documents/models/document-type.model';
import { renderReccePdf } from './document/render-recce-pdf';
import { SiteReccePdfService } from './reki-pdf.service';
import type { SiteRecceService } from './reki.service';

jest.mock('@/modules/cdn/cdn.service', () => ({ CdnService: jest.fn() }));
jest.mock('@/common/document-pdf/render-document-pdf', () => ({
  inlineDocumentImage: jest.fn((cdn: CdnService, _scope: string, url: string) =>
    cdn.downloadFile(url),
  ),
}));
jest.mock('./document/render-recce-pdf', () => ({ renderReccePdf: jest.fn() }));

it('loads unique Recce images in parallel with a four-download limit', async () => {
  const urls = Array.from({ length: 14 }, (_, index) => 'image-' + index);
  const saved = {
    floor_layouts: urls.map((url) => ({ url })),
    rooms: [{ photos: [{ photo_url: urls[0], marking_image_url: 'missing' }] }],
  };
  let active = 0;
  let peak = 0;
  const fetch = jest.fn(async (url: string) => {
    peak = Math.max(peak, ++active);
    await new Promise((resolve) => setTimeout(resolve, 5));
    active--;
    return url === 'missing' ? null : 'embedded:' + url;
  });

  const service = new SiteReccePdfService(
    {
      findOne: async () => ({ toJSON: () => saved }),
    } as unknown as SiteRecceService,
    { downloadFile: fetch } as unknown as CdnService,
    {
      findOne: async () => ({ id: 'recce-type' }),
    } as unknown as typeof DocumentType,
  );
  jest.mocked(renderReccePdf).mockResolvedValue(Buffer.from('%PDF-'));

  await service.export('recce-id', {} as CurrentUserPayload);

  expect(peak).toBe(4);
  expect(fetch).toHaveBeenCalledTimes(15);
  expect(renderReccePdf).toHaveBeenCalledWith(
    expect.objectContaining({
      floor_layouts: urls.map((url) => 'embedded:' + url),
      rooms: [
        {
          photos: [
            {
              photo_url: 'embedded:' + urls[0],
              marking_image_url: 'unavailable',
              layout_image_url: null,
            },
          ],
        },
      ],
    }),
  );
});
