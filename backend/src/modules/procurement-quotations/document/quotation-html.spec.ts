import { quotationCompanyDefaults, quotationHtml } from './quotation-html';

const quotation = {
  vendor_name: 'Vendor <One>',
  items: [
    { sort_order: 2, item_name: 'Lump sum', rate: 100, quantity: 0 },
    {
      sort_order: 1,
      item_name: 'Materials',
      rate: 200,
      quantity: 2,
      tax_percent: 18,
    },
  ],
  payment_terms: [{ stage: 'On signing', amount: 250 }],
  terms: '1. Work & delivery',
};

it('renders item order, lump sums, tax-inclusive totals and escaped terms', () => {
  const layout = quotationHtml(quotation, quotationCompanyDefaults, '', true);
  const { markup: html, pageCount } = layout.pages([
    100, 100, 100, 100, 100, 100,
  ]);
  expect(pageCount).toBe(1);
  expect(html).toContain('pd-doc--commerce pd-doc--compact');
  expect(html).toContain('Page 1 of 1');
  expect(html).toContain('Vendor &lt;One&gt;');
  expect(html.indexOf('Materials')).toBeLessThan(html.indexOf('Lump sum'));
  expect(html).toContain('₹500.00');
  expect(html).toContain('₹572.00');
  expect(html).toContain('₹250.00');
  expect(html).toContain('Work &amp; delivery');
});

it('omits prices when project financial values are hidden', () => {
  const { measurementHtml: html } = quotationHtml(
    quotation,
    quotationCompanyDefaults,
    '',
    false,
  );
  expect(html).toContain('Materials');
  expect(html).toContain('On signing');
  expect(html).not.toMatch(/₹\d/);
});
