import { has } from './format';
import { Html, html, styleAttr, type Style } from './html';

type Text = Html | string | number | null | undefined;
interface Content {
  children: Text;
  style?: Style;
}

export function subheading({
  children,
  size,
  className,
  rule,
  style,
}: Content & { size?: number; className?: string; rule?: 'none' }) {
  return html`<div
    class="wd-sub${[rule === 'none' && 'wd-sub--plain', className]
      .filter(Boolean)
      .map((name) => ' ' + name)
      .join('')}"
    ${styleAttr({
      ...(size ? { fontSize: (size + 1.5) + 'pt' } : {}),
      ...style,
    })}
  >
    ${children}
  </div>`;
}

export function intro({ children, style }: Content) {
  return html`<p class="wd-intro" ${styleAttr(style)}>${children}</p>`;
}

export function filledValue({ children, style }: Content) {
  return html`<div class="wd-value" ${styleAttr(style)}>${children}</div>`;
}

interface Field {
  label: Text;
  value: Text;
}

export function fields({
  items,
  cols = 2,
  labelSize,
  gap,
  style,
  omitEmpty = false,
}: {
  items: Field[];
  cols?: number;
  labelSize?: number;
  gap?: number;
  style?: Style;
  omitEmpty?: boolean;
}) {
  const list = items.filter(({ value }) => !omitEmpty || has(value));
  if (!list.length) return null;
  return html`<div
    class="wd-fields"
    ${styleAttr({
      gridTemplateColumns: 'repeat(' + cols + ', 1fr)',
      ...(gap != null ? { rowGap: gap + 'mm' } : {}),
      ...style,
    })}
  >
    ${list.map(
      ({ label, value }) =>
        html`<div class="wd-field">
          <span
            class="wd-field__label"
            ${styleAttr(labelSize ? { fontSize: (labelSize + 1.5) + 'pt' } : undefined)}
            >${label}</span
          >
          <div class="wd-field__value">${value}</div>
        </div>`,
    )}
  </div>`;
}

export function answer({
  value,
  style,
}: {
  value: Text | string[];
  style?: Style;
}) {
  return html`<div class="wd-answer" ${styleAttr(style)}>
    <div class="wd-field__value">
      ${Array.isArray(value) ? value.filter(has).join('\n') : value}
    </div>
  </div>`;
}

export function checkedAnswers({
  items,
  style,
}: {
  style?: Style;
  items: {
    label: string;
    checked: boolean;
    other?: boolean;
    value?: string | null;
  }[];
}) {
  return answer({
    value: items
      .filter((item) => item.checked || (item.other && has(item.value)))
      .map((item) =>
        item.other && has(item.value) ? 'Other: ' + item.value : item.label,
      )
      .join(', '),
    style: { marginBottom: '8mm', ...style },
  });
}

export function labelTable({
  rows,
  labelWidth = '57mm',
  minHeight = 6,
  labelTone,
  top = true,
  omitEmpty = false,
}: {
  rows: (Field & { minHeight?: number })[];
  labelWidth?: string;
  minHeight?: number;
  labelTone?: 'green' | 'ink';
  top?: boolean;
  omitEmpty?: boolean;
}) {
  const list = rows.filter(
    ({ value }) => !omitEmpty || value instanceof Html || has(value),
  );
  if (!list.length) return null;
  return html`<div
    class="wd-ltable${top ? ' wd-ltable--top' : ''}"
    ${styleAttr({ gridTemplateColumns: labelWidth + ' 1fr' })}
  >
    ${list.map(
      (row) => html`
        <div
          class="wd-ltable__label${labelTone
            ? ' wd-ltable__label--' + labelTone
            : ''}"
          style="min-height:${row.minHeight ?? minHeight}mm"
        >
          ${row.label}
        </div>
        <div class="wd-ltable__value">${row.value}</div>
      `,
    )}
  </div>`;
}

export function ruledLines({
  value,
  count,
  lineHeight,
  charsPerLine = 105,
  style,
}: {
  value: string | null;
  count: number;
  lineHeight: number;
  charsPerLine?: number;
  style?: Style;
}) {
  const needed =
    value
      ?.split('\n')
      .reduce(
        (total, line) =>
          total + Math.max(1, Math.ceil(line.length / charsPerLine)),
        0,
      ) ?? 0;
  const lines = Math.max(count, needed);
  return html`<div
    class="wd-lines"
    ${styleAttr({
      '--wd-line': lineHeight + 'mm',
      minHeight: lines * lineHeight + 'mm',
      ...style,
    })}
  >
    ${Array.from(
      { length: lines },
      (_, i) =>
        html`<span
          class="wd-lines__rule"
          style="top:${(i + 1) * lineHeight}mm"
        ></span>`,
    )}
    <div class="wd-lines__text">${value}</div>
  </div>`;
}

export { signature } from './signature';
