// ---------------------------------------------------------------------------
// Code blocks (Scratch / MakeCode) as black-and-white, interlocking shapes.
// ---------------------------------------------------------------------------

import { INK, TINT, PictureError, escapeXml, svgDoc, textWidth } from './shared';

export interface ScratchBlock {
  type: 'event' | 'motion' | 'control' | 'looks' | 'sound' | 'sensing' | 'operator' | 'variable';
  text: string;
  shape: 'hat' | 'stack' | 'cap' | 'c_start' | 'c_end';
  children?: ScratchBlock[];
  elseChildren?: ScratchBlock[];
}

export interface ScratchBlocksConfig {
  blocks: ScratchBlock[];
}

const H = 34;
const HAT = 12;
const INDENT = 18;
const MOUTH_MIN = 22;
const ARM = 20;
const FONT_SIZE = 14;

function bodyHeight(blocks: ScratchBlock[]): number {
  return Math.max(
    MOUTH_MIN,
    blocks.reduce((n, b) => n + blockHeight(b), 0)
  );
}

function blockHeight(b: ScratchBlock): number {
  if (b.shape === 'hat') return H + HAT;
  if (b.shape !== 'c_start') return H;
  return (
    H +
    bodyHeight(b.children ?? []) +
    (b.elseChildren ? ARM + 8 + bodyHeight(b.elseChildren) : 0) +
    ARM
  );
}

function neededWidth(blocks: ScratchBlock[], depth = 0): number {
  return blocks.reduce((max, b) => {
    const own = textWidth(b.text, FONT_SIZE) * 1.08 + 30 + depth * INDENT;
    return Math.max(
      max,
      own,
      neededWidth(b.children ?? [], depth + 1),
      neededWidth(b.elseChildren ?? [], depth + 1)
    );
  }, 170);
}

/** Top edge going right, with the notch the block above plugs into. */
const topEdge = (x: number, y: number, right: number) => `M${x},${y} h12 l4,5 h14 l4,-5 H${right}`;
/** Bottom edge going left, with the matching bump. */
const bottomEdge = (x: number, y: number) => `H${x + 34} l-4,5 h-14 l-4,-5 H${x}`;

function draw(b: ScratchBlock, x: number, y: number, right: number, out: string[]): number {
  const text = (t: string, ty: number) =>
    out.push(
      `<text x="${x + 12}" y="${ty}" font-size="${FONT_SIZE}" font-weight="bold" fill="${INK}">${escapeXml(t)}</text>`
    );
  const shape = (d: string, fill: string) =>
    out.push(
      `<path d="${d}" fill="${fill}" stroke="${INK}" stroke-width="1.6" stroke-linejoin="round"/>`
    );

  if (b.shape === 'hat') {
    const bottom = y + H + HAT;
    shape(
      `M${x},${y + HAT} q45,${-HAT * 1.6} 90,0 H${right} V${bottom} ${bottomEdge(x, bottom)} Z`,
      TINT
    );
    text(b.text, y + HAT + 22);
    return bottom;
  }
  if (b.shape !== 'c_start') {
    const bottom = y + H;
    const end = b.shape === 'cap' ? `H${x}` : bottomEdge(x, bottom);
    shape(`${topEdge(x, y, right)} V${bottom} ${end} Z`, '#fff');
    text(b.text, y + 23);
    return bottom;
  }

  const inner = x + INDENT;
  const mouths = [b.children ?? [], ...(b.elseChildren ? [b.elseChildren] : [])];
  let d = topEdge(x, y, right);
  let at = y + H;
  const starts: number[] = [];
  mouths.forEach((mouth, i) => {
    starts.push(at);
    d += ` V${at} ${bottomEdge(inner, at)} V${at + bodyHeight(mouth)} h12 l4,5 h14 l4,-5 H${right}`;
    at += bodyHeight(mouth) + (i < mouths.length - 1 ? ARM + 8 : ARM);
  });
  shape(`${d} V${at} ${bottomEdge(x, at)} Z`, TINT);
  text(b.text, y + 23);
  if (b.elseChildren) text('else', starts[1] - 9);
  mouths.forEach((mouth, i) =>
    mouth.reduce((childY, child) => draw(child, inner, childY, right, out), starts[i])
  );
  return at;
}

export function generateScratchBlocksSvg(config: ScratchBlocksConfig): string {
  const right = 10 + neededWidth(config.blocks);
  const out: string[] = [];
  let y = 10;
  config.blocks.forEach((b, i) => {
    // A second event starts a second script.
    if (i > 0 && b.shape === 'hat') y += 18;
    y = draw(b, 10, y, right, out);
  });
  return svgDoc(right + 12, y + 14, out.join(''));
}

function toBlock(text: string): ScratchBlock {
  const t = text.toLowerCase();
  const is = (
    type: ScratchBlock['type'],
    shape: ScratchBlock['shape'] = 'stack'
  ): ScratchBlock => ({ type, text, shape });

  if (
    /^(when|on)\b.*(flag|click|press|start|receive|shake|key|button|gesture|logo)/.test(t) ||
    t.startsWith('when ')
  )
    return is('event', 'hat');
  if (/^(repeat|forever|if|while|for)\b/.test(t)) return is('control', 'c_start');
  if (t.startsWith('stop')) return is('control', 'cap');
  if (/^(wait|pause)/.test(t)) return is('control');
  if (/\b(play|sound|volume)\b/.test(t)) return is('sound');
  if (/\b(say|think|show|hide|size|costume|backdrop|effect)\b/.test(t)) return is('looks');
  if (/\b(ask|touching|distance|mouse)\b/.test(t)) return is('sensing');
  if (/^set .* to\b/.test(t) || /^change .* by\b/.test(t)) return is('variable');
  return is('motion');
}

/** One block per line; two spaces put a block inside the one above; "end" closes it. */
export function parseScratchBlocksPrompt(prompt: string): ScratchBlocksConfig {
  const lines = prompt
    .replace(/\\n/g, '\n')
    .replace(/^\s*BLOCK_SEQUENCE\s*=\s*/i, '')
    .split('\n')
    .map((l) => l.replace(/\t/g, '  ').trimEnd())
    .filter((l) => l.trim());
  let i = 0;
  const indentOf = (l: string) => l.length - l.trimStart().length;
  const word = (l: string) => l.trim().toLowerCase().replace(/:$/, '');

  function readLevel(indent: number): ScratchBlock[] {
    const result: ScratchBlock[] = [];
    while (i < lines.length) {
      const raw = lines[i];
      if (indentOf(raw) < indent || word(raw) === 'end' || word(raw) === 'else') break;
      i++;
      const b = toBlock(raw.trim());
      if (b.shape === 'c_start') {
        b.children = readLevel(indentOf(raw) + 1);
        if (i < lines.length && word(lines[i]) === 'else' && indentOf(lines[i]) >= indentOf(raw)) {
          i++;
          b.elseChildren = readLevel(indentOf(raw) + 1);
        }
        if (i < lines.length && word(lines[i]) === 'end' && indentOf(lines[i]) >= indentOf(raw))
          i++;
      }
      result.push(b);
    }
    return result;
  }

  const blocks: ScratchBlock[] = [];
  while (i < lines.length) {
    blocks.push(...readLevel(0));
    // A stray "end" or "else" closes nothing; step over it.
    if (i < lines.length) i++;
  }
  if (blocks.length === 0) throw new PictureError('there are no code blocks');
  return { blocks };
}
