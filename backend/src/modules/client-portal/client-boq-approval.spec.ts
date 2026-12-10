import { ClientPortalService } from './client-portal.service';

jest.mock('archiver', () => jest.fn());
jest.mock('../cdn/cdn.service', () => ({ CdnService: class {} }));
jest.mock('../engagement/notifications.service', () => ({ NotificationsService: class {} }));

function approvalFixture() {
  const service: any = Object.create(ClientPortalService.prototype);
  const link = { id: 'link', target_id: 'boq', project_id: 'project', purpose: 'boq_approval', options: { show_rates: false, boq_revision: '' } };
  const boq = { id: 'boq', status: 'awaiting_approval', version: 2, title: 'Scope', total_value: '120.00' };
  const item = { id: 'item', description: 'Original scope', quantity: '1.00', rate: '120.00', amount: '120.00' };
  let response: Record<string, unknown> | undefined;
  const transaction = {};
  service.resolve = jest.fn().mockResolvedValue(link);
  service.sequelize = { transaction: (run: (tx: object) => unknown) => run(transaction) };
  service.select = jest.fn(async (sql: string) => {
    if (sql.includes('FROM boqs')) return [boq];
    if (sql.includes('FROM boq_items')) return [item];
    if (sql.includes('FROM client_link_responses')) return response ? [response] : [];
    throw new Error('Unexpected query');
  });
  service.exec = jest.fn(async (sql: string, fields: any[], tx: object) => {
    expect(tx).toBe(transaction);
    if (sql.includes('INSERT INTO client_link_responses')) {
      const [id, , , kind, , signatory_name, , comments, data_json] = fields;
      response = { id, kind, signatory_name, comments, data_json, created_at: new Date('2026-12-10T09:00:00Z') };
    }
  });
  service.notifyStaff = jest.fn().mockResolvedValue(undefined);
  return { service, link, item };
}

describe('BOQ client approval', () => {
  it('returns the reviewed copy and original receipt when the same link is reopened or retried', async () => {
    const { service, link, item } = approvalFixture();
    const review = await service.publicBoq('token', 'boq');
    link.options.boq_revision = review.content_revision;
    const body = { approved: true, signatory_name: 'Client', content_revision: review.content_revision };
    const decision = await service.publicBoqDecision('token', 'boq', body);
    expect(decision.receipt).toMatchObject({
      kind: 'boq_approved', signatory_name: 'Client', total: 120,
      created_at: new Date('2026-12-10T09:00:00Z'), snapshot_available: true,
    });
    expect(service.exec).toHaveBeenCalledTimes(2);
    item.description = 'Revised scope';
    const receiptPage = await service.publicBoq('token', 'boq');
    expect(receiptPage).toMatchObject({
      version: 2, can_respond: false, last_response: decision.receipt,
      items: [{ description: 'Original scope', rate: null }],
    });
    expect(await service.publicBoqDecision('token', 'boq', body)).toEqual(decision);
    expect(service.exec).toHaveBeenCalledTimes(2);
    expect(service.notifyStaff).toHaveBeenCalledTimes(1);
  });

  it('rejects a decision when the reviewed line items changed', async () => {
    const { service, link, item } = approvalFixture();
    const review = await service.publicBoq('token', 'boq');
    link.options.boq_revision = review.content_revision;
    item.description = 'Revised scope';
    await expect(service.publicBoq('token', 'boq')).rejects.toThrow('changed after it was shared');
    await expect(service.publicBoqDecision('token', 'boq', {
      approved: true, signatory_name: 'Client', content_revision: review.content_revision,
    })).rejects.toThrow('This BOQ changed');
    expect(service.exec).not.toHaveBeenCalled();
  });
});
