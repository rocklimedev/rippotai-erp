import { html } from '@/common/document-pdf/html';
import { wordDocument } from '@/common/document-pdf/word-document';
import { buildRecceSections } from './recce-sections';
import type { ReccePdfRecord } from './types';

const footer = html`<footer class="wd-foot">SITE RECCE</footer>`;

export function siteRecceHtml(
  recce: ReccePdfRecord,
  { logo, howTo1, howTo2 }: { logo: string; howTo1: string; howTo2: string },
) {
  return wordDocument({
    title: 'Site Recce',
    className: 'wd-sr',
    footer,
    cover: html`<section class="pd-page wd-cover">
      <div class="wd-cover__brand" style="padding-top:35.1mm">
        <img src="${logo}" alt="Rippotai" style="width:46mm" />
        <h1 class="wd-cover__title">SITE RECCE FORMAT</h1>
      </div>
      <div class="wd-sr-cover__foot">
        <div class="wd-sr-cover__lead">
          To be filled by the site engineer at the survey visit
        </div>
        <div class="wd-sr-cover__parts">
          <div>
            <span class="wd-sr-cover__part">PART 1</span>
            <span class="wd-sr-cover__what">TEXT &amp; CONTENT DETAILS</span>
          </div>
          <div>
            <span class="wd-sr-cover__part">PART 2</span>
            <span class="wd-sr-cover__what">LAYOUT &amp; PHOTO REFERENCE</span>
          </div>
        </div>
      </div>
      ${footer}
    </section>`,
    sections: buildRecceSections(recce, howTo1, howTo2),
  });
}
