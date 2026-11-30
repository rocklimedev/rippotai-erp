import { paymentScheduleHtml } from './payment-html';
import { readDocumentTerms } from '@/common/document-pdf/document-terms';
import type { PaymentSchedule } from '../models/payment-schedule.model';
import type { Page } from 'puppeteer';

it('renders the saved values, ordered milestone details, and escaped terms', () => {
  const schedule = {
    project: { name: 'Project <One>', client: { name: 'Client & Co' } },
    totalContractValue: 100000,
    gstRate: 18,
    acceptedByClient: true,
    milestones: [
      { sortOrder: 2, milestoneNumber: 2, title: 'Handover', percentage: 60 },
      {
        sortOrder: 1,
        milestoneNumber: 1,
        title: 'Booking',
        percentage: 40,
        status: 'PAID',
        paidAt: '2026-11-23',
      },
    ],
  } as PaymentSchedule;
  const layout = paymentScheduleHtml(
    schedule,
    [{ title: 'Payment terms', body: 'Release <after approval>' }],
    {},
    '',
  );
  const blocks = layout.measurementHtml.match(/class="pd-block"/g) ?? [];
  const markup = layout.printHtml(blocks.map(() => 100));

  expect(markup).toContain('Project &lt;One&gt;');
  expect(markup).toContain('Client &amp; Co');
  expect(markup.indexOf('BOOKING')).toBeLessThan(markup.indexOf('HANDOVER'));
  expect(markup).toContain('Paid on 23 Nov 2026');
  expect(markup).toContain('₹40,000');
  expect(markup).toContain('₹1,18,000');
  expect(markup).toContain('Release &lt;after approval&gt;');
});

it('accepts plain-text terms without evaluating HTML', async () => {
  const evaluate = jest.fn();
  await expect(
    readDocumentTerms(
      { evaluate } as unknown as Page,
      '1. Booking\n- Handover',
    ),
  ).resolves.toEqual([{ body: 'Booking' }, { body: 'Handover' }]);
  expect(evaluate).not.toHaveBeenCalled();
});
