import { clientBriefHtml } from './brief-html';
import type { BriefRecord } from './types';

const people = { architect: 'Cover architect', lead: 'Cover lead' };

describe('Client Brief HTML', () => {
  it('escapes saved text and embeds only inlined reference images', () => {
    const brief = {
      project: { name: '<Project & Co>', client: { name: 'Client' } },
      projectCategory: 'COMMERCIAL',
      siteType: 'HOTEL',
      siteCondition: 'OCCUPIED',
      references: [
        { title: 'Remote image', fileUrl: 'https://example.test/photo.png' },
        { title: 'Private image', fileUrl: 'data:image/png;base64,abc' },
      ],
    } as BriefRecord;
    const document = clientBriefHtml(
      brief,
      people,
      'data:image/png;base64,logo',
    );
    const markup = document.printHtml([]);

    expect(markup).toContain('&lt;Project &amp; Co&gt;');
    expect(markup).toContain('Cover architect');
    expect(markup).toContain('Commercial — Hospitality — Hotel');
    expect(markup).toContain('Commercial — Existing Operational');
    expect(markup).toContain('src="data:image/png;base64,abc"');
    expect(markup).toContain('Remote image');
    expect(markup).not.toContain('https://example.test/photo.png');
  });

  it('repeats table headings across page breaks and keeps the last row', () => {
    const brief = {
      spaceRequirements: Array.from({ length: 7 }, (_, index) => ({
        spaceName: 'Room ' + (index + 1),
        requirementDetails: 'Room requirement',
      })),
    } as BriefRecord;
    const document = clientBriefHtml(brief, people, '');
    const blocks = document.measurementHtml.match(/class="pd-block"/g) ?? [];
    const markup = document.printHtml(blocks.map(() => 200));

    expect(markup.match(/<span>Requirements<\/span>/g)?.length).toBeGreaterThan(
      1,
    );
    expect(markup).toContain('Room 7');
  });
});
