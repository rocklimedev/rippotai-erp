import { NotFoundException } from '@nestjs/common';
import type { CurrentUserPayload } from '@/common/interfaces/current-user-payload.interface';
import { PROJECT_FINANCIAL_VALUES_PERMISSION } from '@/common/security/project-financial-values';
import type { SettingsService } from '../settings/settings.service';
import { renderQuotationPdf } from './document/render-quotation-pdf';
import { ProcurementQuotationPdfService } from './procurement-quotation-pdf.service';
import type { ProcurementQuotationsService } from './procurement-quotations.service';

jest.mock('@/common/document-pdf/render-document-pdf', () => ({
  DocumentPdfRenderError: class extends Error {},
}));
jest.mock('./document/render-quotation-pdf', () => ({
  renderQuotationPdf: jest.fn(),
}));

it('exports the requested immutable snapshot and rejects a missing revision', async () => {
  const snapshots = jest
    .fn()
    .mockResolvedValueOnce({
      snapshot: {
        quotation_number: 'Q-1',
        project_name: 'North Square',
        quotation_date: '2026-11-30',
        terms: 'Saved terms',
        items: [{ rate: 100 }],
      },
    })
    .mockRejectedValueOnce(new NotFoundException('Version not found'));
  const service = new ProcurementQuotationPdfService(
    {
      get: async () => ({
        quotation_number: 'Q-1',
        version: 3,
        terms: 'Current terms',
      }),
      getVersion: snapshots,
    } as unknown as ProcurementQuotationsService,
    {} as SettingsService,
  );
  const actor = {
    permissions: [PROJECT_FINANCIAL_VALUES_PERMISSION],
  } as CurrentUserPayload;
  const bytes = Buffer.from('%PDF-');
  jest.mocked(renderQuotationPdf).mockResolvedValue(bytes);

  await expect(service.export('quotation-id', 2, actor)).resolves.toEqual({
    bytes,
    filename: 'North-Square_Quotation-Q-1_2026-11-30_V2.pdf',
  });
  expect(snapshots).toHaveBeenCalledWith('quotation-id', 2);
  expect(renderQuotationPdf).toHaveBeenCalledWith(
    expect.objectContaining({ terms: 'Saved terms' }),
    expect.anything(),
    true,
  );
  await expect(service.export('quotation-id', 1, actor)).rejects.toBeInstanceOf(
    NotFoundException,
  );
  expect(renderQuotationPdf).toHaveBeenCalledTimes(1);
});
