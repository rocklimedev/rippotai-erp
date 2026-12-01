import { scopeHtml } from './scope-html';
import type { ScopeRecord } from './types';

describe('Scope of Work HTML', () => {
  it('paginates long exclusions and notes before the corresponding next sections', () => {
    const exclusions = Array.from(
      { length: 23 },
      (_, i) => `Exclusion ${i + 1}.`,
    );
    const notes = Array.from(
      { length: 23 },
      (_, i) => `Acceptance note ${i + 1}.`,
    );
    const document = scopeHtml(
      {
        specificExclusions: exclusions.join('\n'),
        notes: notes.join('\n'),
      } as ScopeRecord,
      null,
      {},
      '',
    );
    const blocks = document.measurementHtml.match(/class="pd-block"/g) ?? [];
    const pages = document
      .printHtml(blocks.map(() => 60))
      .split('class="pd-page wd-inner"');

    for (const lines of [exclusions, notes]) {
      const placements = lines.map((line) =>
        pages.findIndex((page) => page.includes(line)),
      );
      expect(placements[0]).toBeGreaterThan(0);
      expect(placements.at(-1)).toBeGreaterThan(placements[0]);
      expect(placements).toEqual([...placements].sort((a, b) => a - b));
    }
    expect(
      pages.findIndex((page) => page.includes('Accepted by the client')),
    ).toBeGreaterThanOrEqual(
      pages.findIndex((page) => page.includes(notes.at(-1)!)),
    );
  });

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
