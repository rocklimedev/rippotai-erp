import { siteRecceHtml } from './recce-html';
import type { ReccePdfRecord } from './types';

describe('Site Recce HTML', () => {
  it('renders legacy dimensions, sorted shots, and safe image placeholders', () => {
    const recce = {
      project_name: 'Site <One>',
      project_type: 'RESIDENTIAL',
      site_condition_category: 'COMMERCIAL',
      site_condition: 'OCCUPIED',
      video_links: ['https://example.org/a?x=1&y=2', 'https://example.org/b', 'javascript:bad'],
      rooms: [
        {
          room_name: 'Kitchen',
          length: 120,
          width: 96,
          measurement_unit: 'IN',
          photos: [
            { shot_number: 2, photo_url: 'https://example.test/photo.jpg' },
            {
              shot_number: 1,
              photo_url: 'data:image/png;base64,abc',
              notes: '<Existing>',
            },
          ],
        },
      ],
    } as ReccePdfRecord;
    const document = siteRecceHtml(recce, { logo: '', howTo1: '', howTo2: '' });
    const blocks = document.measurementHtml.match(/class="pd-block"/g) ?? [];
    const markup = document.printHtml(blocks.map(() => 100));

    expect(markup).toContain('href="https://example.org/a?x=1&amp;y=2"');
    expect(markup).toContain('href="https://example.org/b"');
    expect(markup).not.toContain('javascript:bad');
    expect(markup).toContain('Site &lt;One&gt;');
    expect(markup).toContain('Commercial — Existing Operational');
    expect(markup).toContain('80 sq ft');
    expect(markup.indexOf('PHOTO 1')).toBeLessThan(markup.indexOf('PHOTO 2'));
    expect(markup).toContain('src="data:image/png;base64,abc"');
    expect(markup).toContain('&lt;Existing&gt;');
    expect(markup).toContain('Image unavailable');
    expect(markup).not.toContain('https://example.test/photo.jpg');
    expect(markup.match(/Make sure one photo each covers/g)).toHaveLength(1);
  });
});
