import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { getAppConfig } from './dashboard-widgets.config';

describe('Design and Build dashboards', () => {
  const registry = readFileSync(
    resolve(
      __dirname,
      '../../../rippotai-erp-frontend/src/widgets/registry.jsx',
    ),
    'utf8',
  );

  it.each(['design', 'design_studio', 'build'])(
    '%s has renderable widgets and a valid default layout',
    (app) => {
      const config = getAppConfig(app)!;
      const keys = config.widgets.map((widget) => widget.key);
      expect(new Set(keys).size).toBe(keys.length);
      for (const widget of config.widgets) {
        expect(registry).toContain(`"${widget.key}":`);
        expect(Boolean(widget.locked_required)).toBe(
          config.requiredKeys.includes(widget.key),
        );
      }
      for (const required of config.requiredKeys) {
        expect(config.defaultLayout.some((item) => item.key === required)).toBe(
          true,
        );
      }
      for (const [index, item] of config.defaultLayout.entries()) {
        expect(keys).toContain(item.key);
        expect(item.x + item.w).toBeLessThanOrEqual(12);
        for (const other of config.defaultLayout.slice(index + 1)) {
          const overlaps =
            item.x < other.x + other.w &&
            item.x + item.w > other.x &&
            item.y < other.y + other.h &&
            item.y + item.h > other.y;
          expect(overlaps).toBe(false);
        }
      }
    },
  );

  it('offers drawing widgets in Design and Design Studio, and construction widgets in Build', () => {
    for (const app of ['design', 'design_studio']) {
      const keys = getAppConfig(app)!.widgets.map((widget) => widget.key);
      expect(keys).toEqual(
        expect.arrayContaining([
          'design_studio.drawing_status',
          'design_studio.recent_revisions',
          'design_studio.drawings_to_revise',
        ]),
      );
    }
    const build = getAppConfig('build')!.widgets.map((widget) => widget.key);
    for (const prefix of ['inventory.', 'procurement.', 'siteops.', 'boq.']) {
      expect(build.some((key) => key.startsWith(prefix))).toBe(true);
    }
    expect(build.some((key) => key.startsWith('ledger.'))).toBe(false);
  });

  it('keeps payment widgets in Ledger and excludes them from Design', () => {
    const design = getAppConfig('design')!;
    const ledger = getAppConfig('ledger')!;
    const crm = getAppConfig('crm')!;
    const crmPaymentWidgets = [
      'crm.payable_amount',
      'crm.payment_schedules',
      'crm.upcoming_deadlines',
    ];
    for (const key of [
      ...ledger.widgets.map((widget) => widget.key),
      ...crmPaymentWidgets,
    ]) {
      expect(design.widgets.some((widget) => widget.key === key)).toBe(false);
      expect(design.defaultLayout.some((item) => item.key === key)).toBe(false);
    }
    expect(crm.widgets.map((widget) => widget.key)).toEqual(
      expect.arrayContaining(crmPaymentWidgets),
    );
  });
});
