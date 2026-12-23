// ---------------------------------------------------------------------------
// SVG Generators — pure functions for the pictures on a question paper
// ---------------------------------------------------------------------------
// Each generator takes a config object and returns an SVG string. A prompt that
// cannot be drawn truthfully throws PictureError; it is never drawn wrongly.
// ---------------------------------------------------------------------------

import {
  INK,
  PictureError,
  arrowHead,
  label,
  letterAt,
  line,
  readFields,
  readList,
  readNumber,
  readPairs,
  svgDoc,
  textWidth,
  wrap,
} from './svg/shared';
import {
  generateChain,
  generateClocks,
  generateDevices,
  generateFlowchart,
  generateForm,
  generateFractions,
  generateGridPath,
  generateMicrobit,
  generateNetwork,
  generateSetups,
  generateThermometer,
  parseGridPathPrompt,
} from './svg/diagrams';
import { generateScratchBlocksSvg, parseScratchBlocksPrompt } from './svg/blocks';
import type { ImageKind } from './prompts/question-paper-prompt';

export { PictureError } from './svg/shared';
export { generateGridPath, parseGridPathPrompt, type GridPathConfig } from './svg/diagrams';
export {
  generateScratchBlocksSvg,
  parseScratchBlocksPrompt,
  type ScratchBlock,
  type ScratchBlocksConfig,
} from './svg/blocks';

export interface PictogramConfig {
  title: string;
  key: string; // e.g. "1 icon = 2 students"
  data: { label: string; value: number }[];
  iconShape?: 'circle' | 'star' | 'square';
}

export interface BarChartConfig {
  title: string;
  xLabel: string;
  yLabel: string;
  data: { label: string; value: number }[];
  orientation?: 'vertical' | 'horizontal';
}

export interface NumberLineConfig {
  min: number;
  max: number;
  step: number;
  markers?: number[];
  arrows?: { from: number; to: number; label?: string }[];
  /** 'ends' prints only the first and last number, so the child must work out the rest. */
  labels?: 'all' | 'ends';
}

export interface TallyChartConfig {
  title: string;
  data: { label: string; tally: number }[];
  /** false leaves the Total column empty for the child. */
  showTotals?: boolean;
}

// ── Pictogram ───────────────────────────────────────────────────────────────

function icon(shape: string, x: number, y: number, size: number, half: boolean): string {
  const r = size / 2;
  const cx = x + r;
  const cy = y + r;
  const style = `fill="#9ca3af" stroke="${INK}" stroke-width="1.6" stroke-linejoin="round"`;
  if (shape === 'star') {
    const points: string[] = [];
    for (let i = 0; i < 10; i++) {
      const radius = i % 2 === 0 ? r : r * 0.42;
      const a = -Math.PI / 2 - (i * Math.PI) / 5;
      points.push(`${cx + radius * Math.cos(a)},${cy + radius * Math.sin(a)}`);
    }
    return `<polygon points="${(half ? points.slice(0, 6) : points).join(' ')}" ${style}/>`;
  }
  if (shape === 'square')
    return `<rect x="${x + 1}" y="${y + 1}" width="${half ? r - 1 : size - 2}" height="${size - 2}" ${style}/>`;
  if (half)
    return `<path d="M${cx},${y + 1} A${r - 1},${r - 1} 0 0 0 ${cx},${y + size - 1} Z" ${style}/>`;
  return `<circle cx="${cx}" cy="${cy}" r="${r - 1}" ${style}/>`;
}

export function pictogramKeyValue(key: string): number {
  const m = key.match(/(\d+)?\s*[a-z]*\s*=\s*(\d+)/i);
  const value = m ? parseInt(m[2], 10) / parseInt(m[1] ?? '1', 10) : 1;
  return value > 0 ? value : 1;
}

export function generatePictogram(config: PictogramConfig): string {
  const shape = config.iconShape || 'circle';
  const each = pictogramKeyValue(config.key);
  const SIZE = 24;
  const STEP = 29;
  const ROW = 36;

  for (const d of config.data) {
    const halves = (d.value / each) * 2;
    if (!Number.isInteger(halves) || d.value < 0) {
      throw new PictureError(
        `${d.label}=${d.value} cannot be shown with whole and half icons when one icon is ${each}`
      );
    }
  }
  const most = Math.max(...config.data.map((d) => Math.ceil(d.value / each)));
  if (most > 12) throw new PictureError('one row would need more than 12 icons');

  const left = Math.max(80, ...config.data.map((d) => textWidth(d.label, 14) + 26));
  const width = Math.max(
    left + most * STEP + 16,
    textWidth(config.title, 16) + 30,
    textWidth(`Key: ${config.key}`, 14) + 60
  );
  const bottom = 40 + config.data.length * ROW;
  const out = [label(config.title, width / 2, 22, { size: 16, bold: true })];

  config.data.forEach((d, i) => {
    const y = 40 + i * ROW;
    out.push(label(d.label, left - 12, y + ROW / 2 + 5, { anchor: 'end' }));
    const whole = Math.floor(d.value / each);
    for (let k = 0; k < Math.ceil(d.value / each); k++)
      out.push(icon(shape, left + 6 + k * STEP, y + 6, SIZE, k >= whole));
    out.push(line(10, y + ROW, width - 10, y + ROW, 0.8));
  });
  out.push(line(10, 40, width - 10, 40, 0.8), line(left, 40, left, bottom));
  // The key starts with the icon itself, so "icon" needs no explaining.
  const sample =
    shape === 'circle'
      ? `<ellipse cx="22" cy="${bottom + 21}" rx="10" ry="10" fill="#9ca3af" stroke="${INK}" stroke-width="1.6"/>`
      : icon(shape, 11, bottom + 10, 22, false);
  out.push(sample, label(`Key: ${config.key}`, 42, bottom + 26, { anchor: 'start' }));
  return svgDoc(width, bottom + 40, out.join(''));
}

// ── Bar chart ───────────────────────────────────────────────────────────────

/** A scale a child can read: 1, 2, 5, 10... and every bar ends on a line or halfway. */
export function chartStep(values: number[]): number {
  const max = Math.max(...values);
  const fits = (step: number) =>
    values.every((v) => Number.isInteger(+((v / step) * 2).toFixed(6)));
  const steps = [0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000];
  const step = steps.find((s) => max / s <= 10 && fits(s));
  if (!step)
    throw new PictureError(
      `the values ${values.join(', ')} do not end on or halfway between the lines of a simple scale`
    );
  return step;
}

export function generateBarChart(config: BarChartConfig): string {
  const values = config.data.map((d) => d.value);
  if (values.some((v) => v < 0) || Math.max(...values) <= 0)
    throw new PictureError('a bar chart needs positive numbers');
  if (config.data.length > 8) throw new PictureError('more than 8 bars are hard to read in print');
  const step = chartStep(values);
  const top = Math.ceil(+(Math.max(...values) / step).toFixed(6)) * step;
  const lines = Math.round(top / step);
  const fmt = (n: number) => String(+n.toFixed(4));
  const n = config.data.length;
  const out: string[] = [];

  if (config.orientation === 'horizontal') {
    const left = Math.max(70, ...config.data.map((d) => textWidth(d.label, 14) + 34));
    const W = 340;
    const ROW = 36;
    const T = 40;
    const H = n * ROW;
    for (let i = 0; i <= lines; i++) {
      const x = left + (i / lines) * W;
      out.push(
        line(x, T, x, T + H, i ? 0.8 : 2),
        label(fmt(i * step), x, T + H + 18, { size: 13 })
      );
    }
    config.data.forEach((d, i) => {
      const y = T + i * ROW + 6;
      out.push(
        `<rect x="${left}" y="${y}" width="${(d.value / top) * W}" height="${ROW - 12}" fill="#9ca3af" stroke="${INK}" stroke-width="1.6"/>`
      );
      out.push(label(d.label, left - 8, y + 17, { anchor: 'end' }));
    });
    out.push(line(left, T + H, left + W, T + H, 2));
    out.push(
      label(config.title, (left + W) / 2, 22, { size: 16, bold: true }),
      label(config.yLabel, left + W / 2, T + H + 40)
    );
    if (config.xLabel) out.push(label(config.xLabel, 14, T + H / 2, { rotate: -90 }));
    return svgDoc(left + W + 20, T + H + 52, out.join(''));
  }

  const left = 64;
  const T = 42;
  const H = 220;
  const slot = Math.max(58, Math.min(84, 400 / n));
  const W = Math.max(slot * n, textWidth(config.title, 16) - 30);
  const each = W / n;
  const names = config.data.map((d) => wrap(d.label, each - 6, 13));
  const nameLines = Math.max(...names.map((l) => l.length));
  for (let i = 0; i <= lines; i++) {
    const y = T + H - (i / lines) * H;
    out.push(
      line(left, y, left + W, y, i ? 0.8 : 2),
      label(fmt(i * step), left - 8, y + 5, { size: 13, anchor: 'end' })
    );
  }
  config.data.forEach((d, i) => {
    const bar = Math.min(46, each * 0.62);
    const x = left + each * i + (each - bar) / 2;
    const h = (d.value / top) * H;
    out.push(
      `<rect x="${x}" y="${T + H - h}" width="${bar}" height="${h}" fill="#9ca3af" stroke="${INK}" stroke-width="1.6"/>`
    );
    names[i].forEach((l, k) =>
      out.push(label(l, left + each * (i + 0.5), T + H + 18 + k * 15, { size: 13 }))
    );
  });
  out.push(line(left, T, left, T + H, 2));
  const under = T + H + 20 + nameLines * 15;
  out.push(
    label(config.title, left + W / 2, 22, { size: 16, bold: true }),
    label(config.xLabel, left + W / 2, under + 8)
  );
  out.push(label(config.yLabel, 18, T + H / 2, { rotate: -90 }));
  return svgDoc(left + W + 14, under + 20, out.join(''));
}

// ── Number line ─────────────────────────────────────────────────────────────

export function generateNumberLine(config: NumberLineConfig): string {
  const { min, max, step } = config;
  const count = +((max - min) / step).toFixed(6);
  if (!(step > 0) || !Number.isInteger(count) || count < 1 || count > 40)
    throw new PictureError('the steps do not fit the number line');
  for (const m of config.markers ?? [])
    if (m < min || m > max) throw new PictureError(`marker ${m} is off the number line`);

  const M = 34;
  const W = Math.max(440, Math.min(560, count * 34));
  const Y = 74;
  const x = (v: number) => M + ((v - min) / (max - min)) * W;
  const out = [
    line(M - 16, Y, M + W + 16, Y, 2),
    arrowHead(M + W + 22, Y, 0),
    arrowHead(M - 22, Y, Math.PI),
  ];
  const every = Math.max(1, Math.ceil((textWidth(String(max), 14) + 8) / (W / count)));

  for (let i = 0; i <= count; i++) {
    const v = +(min + i * step).toFixed(6);
    const end = i === 0 || i === count;
    out.push(line(x(v), Y - (end ? 11 : 7), x(v), Y + (end ? 11 : 7), end ? 2 : 1.3));
    if (config.labels === 'ends' ? end : i % every === 0) out.push(label(String(v), x(v), Y + 29));
  }
  config.markers?.forEach((m, i) => {
    out.push(
      label(letterAt(i), x(m), Y - 46, { size: 15, bold: true }),
      line(x(m), Y - 40, x(m), Y - 20, 2),
      arrowHead(x(m), Y - 12, Math.PI / 2)
    );
    out.push(`<circle cx="${x(m)}" cy="${Y}" r="4" fill="${INK}"/>`);
  });
  config.arrows?.forEach((a) => {
    const mid = (x(a.from) + x(a.to)) / 2;
    const up = Math.min(46, Math.abs(x(a.to) - x(a.from)) * 0.4 + 12);
    out.push(
      `<path d="M${x(a.from)},${Y - 12} Q${mid},${Y - 12 - up} ${x(a.to)},${Y - 12}" fill="none" stroke="${INK}" stroke-width="1.8"/>`
    );
    out.push(arrowHead(x(a.to), Y - 11, a.to > a.from ? 1 : Math.PI - 1));
    if (a.label) out.push(label(a.label, mid, Y - 16 - up / 2));
  });
  return svgDoc(W + M * 2, Y + 42, out.join(''));
}

// ── Tally chart ─────────────────────────────────────────────────────────────

function tallyMarks(count: number, x: number, y: number): string {
  let out = '';
  for (let i = 0; i < count; i++) {
    const g = x + Math.floor(i / 5) * 40;
    const k = i % 5;
    out +=
      k < 4 ? line(g + k * 7, y - 9, g + k * 7, y + 9, 2) : line(g - 5, y + 7, g + 26, y - 7, 2);
  }
  return out;
}

export function generateTallyChart(config: TallyChartConfig): string {
  if (config.data.some((d) => !Number.isInteger(d.tally) || d.tally < 0 || d.tally > 40))
    throw new PictureError('tallies must be whole numbers up to 40');
  const ROW = 34;
  const nameW = Math.max(100, ...config.data.map((d) => textWidth(d.label, 14) + 26));
  const tallyW = Math.max(
    130,
    Math.ceil(Math.max(...config.data.map((d) => d.tally)) / 5) * 40 + 24
  );
  const cols = [nameW, tallyW, 74];
  const width = 20 + cols.reduce((a, b) => a + b, 0);
  const out = [label(config.title, width / 2, 22, { size: 16, bold: true })];
  const row = (y: number, cells: string[], head = false) => {
    let x = 10;
    cells.forEach((cell, i) => {
      out.push(
        `<rect x="${x}" y="${y}" width="${cols[i]}" height="${ROW}" fill="${head ? '#e5e7eb' : '#fff'}" stroke="${INK}" stroke-width="1.4"/>`
      );
      if (cell)
        out.push(
          head || i > 0
            ? label(cell, x + cols[i] / 2, y + 22, { bold: head })
            : label(cell, x + 10, y + 22, { anchor: 'start' })
        );
      x += cols[i];
    });
  };
  row(36, ['Item', 'Tally', 'Total'], true);
  config.data.forEach((d, i) => {
    const y = 36 + (i + 1) * ROW;
    row(y, [d.label, '', config.showTotals === false ? '' : String(d.tally)]);
    out.push(tallyMarks(d.tally, 10 + nameW + 16, y + ROW / 2));
  });
  return svgDoc(width, 46 + (config.data.length + 1) * ROW, out.join(''));
}

// ── Prompt → picture ────────────────────────────────────────────────────────

const shapeOf = (v: string | undefined) => (v === 'star' || v === 'square' ? v : 'circle');

/** Draw any kind except "illustration". Throws PictureError when it cannot be drawn truthfully. */
export function generateSvgFromPrompt(
  kind: Exclude<ImageKind, 'illustration'>,
  prompt: string
): string {
  const f = readFields(prompt);
  switch (kind) {
    case 'pictogram':
      return generatePictogram({
        title: f.title || 'Pictogram',
        key: f.key || '1 icon = 1',
        data: readPairs(f.data),
        iconShape: shapeOf(f.iconshape),
      });
    case 'bar_chart':
      return generateBarChart({
        title: f.title || 'Bar Chart',
        xLabel: f.xlabel || '',
        yLabel: f.ylabel || '',
        data: readPairs(f.data),
        orientation: f.orientation === 'horizontal' ? 'horizontal' : 'vertical',
      });
    case 'number_line':
      return generateNumberLine({
        min: readNumber(f.min ?? '0', 'min'),
        max: readNumber(f.max ?? '10', 'max'),
        step: readNumber(f.step ?? '1', 'step'),
        markers: readList(f.markers).map((m) => readNumber(m, 'markers')),
        labels: /ends/i.test(f.labels ?? '') ? 'ends' : 'all',
      });
    case 'tally_chart':
      return generateTallyChart({
        title: f.title || 'Tally Chart',
        data: readPairs(f.data).map((d) => ({ label: d.label, tally: d.value })),
        showTotals: !/blank|hide|no/i.test(f.totals ?? ''),
      });
    case 'scale':
      return generateThermometer(prompt);
    case 'clock':
      return generateClocks(prompt);
    case 'fraction':
      return generateFractions(prompt);
    case 'scratch_blocks':
    case 'scratch_blocks_ai':
    case 'makecode_blocks_ai':
      return generateScratchBlocksSvg(parseScratchBlocksPrompt(prompt));
    case 'grid_path': {
      const { showPath, ...grid } = parseGridPathPrompt(prompt);
      return generateGridPath(showPath ? grid : { ...grid, path: undefined });
    }
    case 'flowchart':
      return generateFlowchart(prompt);
    case 'chain':
      return generateChain(prompt);
    case 'device_identification':
      return generateDevices(prompt);
    case 'network_diagram':
      return generateNetwork(prompt);
    case 'network_diagram_labeled':
      return generateNetwork(prompt, true);
    case 'standalone_vs_networked':
    case 'wired_vs_wireless':
      return generateSetups(prompt, kind);
    case 'microbit_device':
      return generateMicrobit(prompt);
    case 'electronic_form':
      return generateForm(prompt);
    default:
      throw new PictureError(`"${kind as string}" is not a picture we can draw`);
  }
}
