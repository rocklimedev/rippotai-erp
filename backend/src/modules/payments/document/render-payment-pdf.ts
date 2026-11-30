import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import {
  loadWordAssets,
  renderWordPdf,
} from '@/common/document-pdf/render-word-pdf';
import { paymentScheduleHtml, type PaymentCoverPeople } from './payment-html';
import { readDocumentTerms } from '@/common/document-pdf/document-terms';
import type { PaymentSchedule } from '../models/payment-schedule.model';

export async function renderPaymentPdf(
  schedule: PaymentSchedule & { terms_content_snapshot?: string | null },
  people: PaymentCoverPeople,
) {
  const [{ css, logo }, paymentCss] = await Promise.all([
    loadWordAssets(),
    readFile(join(__dirname, 'assets/payment-schedule.css'), 'utf8'),
  ]);

  return renderWordPdf(
    async (page) => {
      const terms = await readDocumentTerms(
        page,
        schedule.terms_content_snapshot ?? schedule.termsTemplate?.content_html,
      );
      return paymentScheduleHtml(schedule, terms, people, logo);
    },
    css + '\n' + paymentCss,
  );
}
