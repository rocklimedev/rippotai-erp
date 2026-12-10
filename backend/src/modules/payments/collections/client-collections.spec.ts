import { Sequelize } from 'sequelize-typescript';
import { ClientCollectionsService, summarise } from './client-collections.service';

describe('client collections summary', () => {
  it('splits token and project payments and caps the percentage', () => {
    const s = summarise(1000, [
      { type: 'TOKEN', amount: 100 },
      { type: 'PROJECT_PAYMENT', amount: 250 },
    ]);
    expect(s).toEqual({ total: 1000, token: 100, payments: 250, collected: 350, balance: 650, pct: 35 });
    expect(summarise(100, [{ type: 'PROJECT_PAYMENT', amount: 150 }]).pct).toBe(100);
    expect(summarise(0, []).pct).toBe(0);
  });
});

describe('recording a client collection', () => {
  const payment = {
    project_id: 'project',
    type: 'PROJECT_PAYMENT' as const,
    amount: 125,
    received_on: '2026-12-10',
  };

  it('records the entered amount with the selected milestone', async () => {
    const query = jest.fn()
      .mockResolvedValueOnce([{ id: 'project' }])
      .mockResolvedValueOnce([{ id: 'milestone' }])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([]);
    const service = new ClientCollectionsService({ query } as unknown as Sequelize);

    await service.create({ ...payment, payment_schedule_milestone_id: 'milestone' });

    expect(query).toHaveBeenNthCalledWith(3, expect.stringContaining('INSERT'), {
      replacements: expect.objectContaining({ milestoneId: 'milestone', amount: 125 }),
    });
  });

  it('rejects a milestone outside the selected project before inserting', async () => {
    const query = jest.fn()
      .mockResolvedValueOnce([{ id: 'project' }])
      .mockResolvedValueOnce([]);
    const service = new ClientCollectionsService({ query } as unknown as Sequelize);

    await expect(
      service.create({ ...payment, payment_schedule_milestone_id: 'other-milestone' }),
    ).rejects.toThrow('Choose a payment milestone for this project');
    expect(query).toHaveBeenCalledTimes(2);
  });
});
