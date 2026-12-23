// ---------------------------------------------------------------------------
// Shared SVG helpers. All question pictures are black line art on white, so
// they survive a black-and-white printer and a photocopier.
// ---------------------------------------------------------------------------

export const INK = '#111';
export const TINT = '#e5e7eb';
export const FONT = 'Arial, Helvetica, sans-serif';

export class PictureError extends Error {}

export function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** Natural size is one unit = one CSS pixel, so 14 units print at about 10pt. */
export function svgDoc(width: number, height: number, body: string): string {
  const w = Math.ceil(width);
  const h = Math.ceil(height);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" font-family="${FONT}" style="max-width:100%;height:auto"><rect width="${w}" height="${h}" fill="#fff"/>${body}</svg>`;
}

export function textWidth(text: string, size: number): number {
  let units = 0;
  for (const ch of text)
    units += /[ilj.,:;|!'()[\] ]/.test(ch)
      ? 0.32
      : /[mwMW@%]/.test(ch)
        ? 0.88
        : /[A-Z]/.test(ch)
          ? 0.7
          : 0.56;
  return units * size;
}

export function wrap(text: string, maxWidth: number, size: number): string[] {
  const lines: string[] = [];
  let line = '';
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const next = line ? `${line} ${word}` : word;
    if (line && textWidth(next, size) > maxWidth) {
      lines.push(line);
      line = word;
    } else {
      line = next;
    }
  }
  if (line) lines.push(line);
  return lines.length ? lines : [''];
}

interface TextOptions {
  size?: number;
  anchor?: 'start' | 'middle' | 'end';
  bold?: boolean;
  rotate?: number;
}

export function label(text: string, x: number, y: number, opts: TextOptions = {}): string {
  const { size = 14, anchor = 'middle', bold = false, rotate } = opts;
  const turn = rotate ? ` transform="rotate(${rotate} ${x} ${y})"` : '';
  return `<text x="${x}" y="${y}" font-size="${size}" text-anchor="${anchor}" fill="${INK}"${bold ? ' font-weight="bold"' : ''}${turn}>${escapeXml(text)}</text>`;
}

/** Text of one or more lines, centred on (cx, cy). */
export function block(lines: string[], cx: number, cy: number, size = 14, bold = false): string {
  const lineHeight = size * 1.2;
  const first = cy - ((lines.length - 1) * lineHeight) / 2 + size * 0.35;
  return lines.map((l, i) => label(l, cx, first + i * lineHeight, { size, bold })).join('');
}

export function box(x: number, y: number, w: number, h: number, extra = ''): string {
  return `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#fff" stroke="${INK}" stroke-width="1.8" ${extra}/>`;
}

export function line(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  width = 1.8,
  extra = ''
): string {
  return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${INK}" stroke-width="${width}" ${extra}/>`;
}

export function arrowHead(x: number, y: number, angle: number, size = 9): string {
  const a = (d: number) => `${x + size * Math.cos(angle + d)},${y + size * Math.sin(angle + d)}`;
  return `<polygon points="${x},${y} ${a(Math.PI - 0.42)} ${a(Math.PI + 0.42)}" fill="${INK}"/>`;
}

export function arrow(x1: number, y1: number, x2: number, y2: number): string {
  const angle = Math.atan2(y2 - y1, x2 - x1);
  return (
    line(x1, y1, x2 - 5 * Math.cos(angle), y2 - 5 * Math.sin(angle)) + arrowHead(x2, y2, angle)
  );
}

/** "[A]" asks for an empty box marked A for the child to fill. */
export function blankLetter(text: string): string | null {
  return text.trim().match(/^\[([A-Z])\]$/)?.[1] ?? null;
}

export const letterAt = (i: number) => String.fromCharCode(65 + i);

/** Reads "field: value; field: value" and the older "FIELD=value; FIELD=value". */
export function readFields(prompt: string): Record<string, string> {
  const fields: Record<string, string> = {};
  for (const part of prompt.split(/;\s*(?=[A-Za-z_ ]+\s*[:=])/)) {
    const at = part.search(/[:=]/);
    if (at <= 0) continue;
    const key = part
      .slice(0, at)
      .trim()
      .toLowerCase()
      .replace(/[\s_]+/g, '');
    if (key)
      fields[key] = part
        .slice(at + 1)
        .trim()
        .replace(/;$/, '')
        .trim();
  }
  return fields;
}

export function readNumber(value: string | undefined, name: string): number {
  const n = parseFloat(value ?? '');
  if (!Number.isFinite(n)) throw new PictureError(`"${name}" needs a number`);
  return n;
}

export function readList(value: string | undefined): string[] {
  return (value ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

export function readPairs(value: string | undefined): { label: string; value: number }[] {
  const pairs = readList(value).map((pair) => {
    const at = pair.lastIndexOf('=');
    const number = at > 0 ? Number(pair.slice(at + 1).trim()) : NaN;
    if (!Number.isFinite(number)) throw new PictureError(`"${pair}" is not a label=number pair`);
    return { label: pair.slice(0, at).trim(), value: number };
  });
  if (pairs.length === 0) throw new PictureError('there is no data');
  return pairs;
}
