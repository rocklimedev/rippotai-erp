import { html } from './html';

interface SignatureLine {
  label: string;
  value?: string | null;
}

export function signature({
  label,
  lines,
  image,
}: {
  label: string;
  lines: (string | SignatureLine)[];
  image?: string | null;
}) {
  return html`<div class="wd-sign">
    <div class="wd-sign__label">${label}</div>
    ${image
      ? html`<img
          src="${image}"
          alt="Signature"
          style="display:block;width:35mm;height:9mm;object-fit:contain;object-position:left"
        />`
      : ''}
    <div class="wd-sign__rule wd-sign__rule--dark"></div>
    ${lines.map(
      (line) =>
        html`<div class="wd-sign__line">
          ${typeof line === 'string'
            ? line
            : html`${line.label}<span class="wd-sign__fill"
                  >${line.value}</span
                >`}
        </div>`,
    )}
  </div>`;
}
