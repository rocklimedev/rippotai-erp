import { html } from '@/common/document-pdf/html';
import { wordCover } from '@/common/document-pdf/word-cover';
import { wordDocument } from '@/common/document-pdf/word-document';
import type { PaymentSchedule } from '../models/payment-schedule.model';
import { buildScheduleSections } from './payment-sections';
import type { DocumentTerm } from '@/common/document-pdf/document-terms';

export interface PaymentCoverPeople {
  architect?: string;
  lead?: string;
  signature?: string | null;
  signerName?: string;
}

const footer = html`<footer class="wd-foot">PAYMENT SCHEDULE</footer>`;

export function paymentScheduleHtml(
  schedule: PaymentSchedule,
  terms: DocumentTerm[],
  people: PaymentCoverPeople,
  logo: string,
) {
  return wordDocument({
    title: 'Payment Schedule',
    className: 'wd-ps',
    bodyHeightMm: 248,
    footer,
    cover: wordCover({
      title: 'PAYMENT SCHEDULE',
      className: 'wd-ps-cover',
      logo,
      logoWidth: 66,
      logoTop: 52,
      rowsTop: 236,
      footer: html``,
      fields: {
        project: schedule.project?.name,
        address: schedule.project?.site_location,
        client: schedule.project?.client?.name,
        architect: people.architect,
        lead: people.lead,
      },
    }),
    sections: buildScheduleSections(schedule, terms, people),
  });
}
