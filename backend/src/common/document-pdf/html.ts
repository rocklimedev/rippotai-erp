// Only markup built by this module can bypass interpolation escaping.
export class Html {
  constructor(readonly markup: string) {}
}

function escape(value: string) {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function interpolate(value: unknown): string {
  if (value instanceof Html) return value.markup;
  if (Array.isArray(value)) return value.map(interpolate).join('');
  if (typeof value === 'string' || typeof value === 'number')
    return escape(String(value));
  return '';
}

export function html(
  strings: TemplateStringsArray,
  ...values: unknown[]
): Html {
  return new Html(
    strings.reduce(
      (output, part, i) => output + part + interpolate(values[i]),
      '',
    ),
  );
}

export type Style = Readonly<Record<string, string | number>>;

export function styleAttr(style?: Style) {
  if (!style) return;
  const css = Object.entries(style)
    .map(
      ([key, value]) =>
        key.replace(/[A-Z]/g, (letter) => '-' + letter.toLowerCase()) +
        ':' +
        value,
    )
    .join(';');
  return html` style="${css}"`;
}

export function isInlineImage(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    /^data:image\/(?:jpeg|png|gif|webp);base64,/.test(value)
  );
}
