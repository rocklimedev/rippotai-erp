import { scopeHtml } from './scope-html';
import type { ScopeRecord } from './types';

describe('Scope of Work HTML', () => {
  it('renders saved scope, brief answers, grouped exclusions, and acceptance', () => {
    const scope = {
      project: { name: 'Project <One>' },
      projectMode: 'PMC',
      scopeSummary: 'Retain the façade',
      specificExclusions: 'External paving',
      clientSignatureName: 'Client & Co',
      items: [
        {
          scopeCategory: { id: '1', name: 'Doors' },
          projectSpace: { id: '2', name: 'Office' },
          scopeOfWork: 'Replace <door>',
          isExcluded: true,
        },
      ],
    } as ScopeRecord;
    const document = scopeHtml(
      scope,
      {
        siteArea: 100,
        siteAreaUnit: 'GAJ',
        services: [{ serviceType: 'INTERIOR_DESIGN' }],
        procurementCategories: [
          { category: 'DOORS' },
          { category: 'OTHER', otherDescription: 'Lights' },
        ],
      },
      { architect: 'Architect' },
      '',
    );
    const blocks = document.measurementHtml.match(/class="pd-block"/g) ?? [];
    const pdfHtml = document.printHtml(blocks.map(() => 100));

    expect(pdfHtml).toContain('Project &lt;One&gt;');
    expect(pdfHtml).toContain('Architect');
    expect(pdfHtml).toContain('900');
    expect(pdfHtml).toContain('PMC Work');
    expect(pdfHtml).toContain('Interior: Doors\nOther: Lights');
    expect(pdfHtml).toContain('Retain the façade');
    expect(pdfHtml).toContain('Not included: Doors');
    expect(pdfHtml).toContain('Replace &lt;door&gt;<b> · Not included</b>');
    expect(pdfHtml).toContain('Client &amp; Co');
  });
});
