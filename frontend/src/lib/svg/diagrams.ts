// ---------------------------------------------------------------------------
// Diagrams: flowchart, chain/cycle, grid path, clock, fraction, thermometer,
// networks, set-ups, device pictures, micro:bit and on-screen form.
// ---------------------------------------------------------------------------

import {
  INK,
  TINT,
  PictureError,
  arrow,
  blankLetter,
  block,
  box,
  label,
  letterAt,
  line,
  readFields,
  readList,
  readNumber,
  svgDoc,
  textWidth,
  wrap,
} from './shared';
import { DEVICE_NAMES, drawDevice, findDevice } from './devices';

function device(name: string): string {
  const found = findDevice(name);
  if (!found)
    throw new PictureError(
      `"${name}" is not a device we can draw. Use: ${DEVICE_NAMES.join(', ')}`
    );
  return found;
}

// ── Flowchart ───────────────────────────────────────────────────────────────

interface FlowStep {
  kind: 'start' | 'process' | 'decision' | 'end';
  text: string;
  yes?: string;
  no?: string;
}

/** Older papers wrote "START → Process: ... → Decision: ...? → Yes: ... → END; No: ... → END". */
function fromArrows(prompt: string): string {
  const [main, no = ''] = prompt
    .replace(/^\s*FLOWCHART_STEPS\s*=\s*/i, '')
    .split(/;\s*(?=no\s*:)/i);
  const steps = main
    .split(/\s*(?:→|->)\s*/)
    .map((s) => s.trim())
    .filter(Boolean);
  const clean = (s: string) => s.replace(/^(yes|no)\s*:\s*/i, '').replace(/^process\s*:\s*/i, '');
  const noStep = clean(no.split(/\s*(?:→|->)\s*/)[0] ?? '').trim();
  const out: string[] = [];
  steps.forEach((s) => {
    if (/^start$/i.test(s)) out.push('start: Start');
    else if (/^(end|stop)$/i.test(s)) out.push('end: End');
    else if (/^yes\s*:/i.test(s) && out.at(-1)?.startsWith('decision:')) {
      out[out.length - 1] +=
        ` | yes: ${clean(s)} | no: ${/^end$/i.test(noStep) || !noStep ? 'next' : noStep}`;
    } else if (/^decision\s*:/i.test(s)) out.push(s.replace(/^decision/i, 'decision'));
    else out.push(`process: ${clean(s)}`);
  });
  return out.join('\n');
}

export function parseFlowchart(prompt: string): FlowStep[] {
  let source = prompt.replace(/\\n/g, '\n');
  if (/→|->/.test(source)) source = fromArrows(source);
  const steps = source
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l): FlowStep => {
      const m = l.match(
        /^(?:\d+[.)]\s*)?(start|process|input|output|decision|end|stop)\s*:?\s*(.*)$/i
      );
      if (!m) throw new PictureError(`flowchart line "${l}" has no step name`);
      const name = m[1].toLowerCase();
      const [text, ...rest] = m[2].split('|').map((s) => s.trim());
      if (name === 'decision') {
        const branch = (b: string) =>
          rest.find((r) => new RegExp(`^${b}\\s*:`, 'i').test(r))?.replace(/^\w+\s*:\s*/, '');
        const yes = branch('yes');
        const no = branch('no');
        if (!yes || !no) throw new PictureError(`decision "${text}" needs both yes and no`);
        return { kind: 'decision', text, yes, no };
      }
      if (name === 'start') return { kind: 'start', text: text || 'Start' };
      if (name === 'end' || name === 'stop') return { kind: 'end', text: text || 'End' };
      return { kind: 'process', text };
    });
  if (steps[0]?.kind !== 'start') throw new PictureError('a flowchart must begin with start');
  if (steps.at(-1)?.kind !== 'end') throw new PictureError('a flowchart must finish with end');
  if (steps.length < 3) throw new PictureError('the flowchart has no steps');
  if (steps.length > 12) throw new PictureError('the flowchart is too long for a test paper');
  steps.forEach((s, i) => {
    for (const branch of [s.yes, s.no]) {
      const back = branch?.match(/^back to (\d+)$/i);
      if (back && (+back[1] < 2 || +back[1] > i))
        throw new PictureError(`"${branch}" does not point to an earlier step`);
    }
    if (s.kind === 'decision' && steps[i + 1] === undefined)
      throw new PictureError('a decision cannot be the last step');
  });
  return steps;
}

export function generateFlowchart(prompt: string): string {
  const steps = parseFlowchart(prompt);
  const SIZE = 14;
  const BOX_W = 190;
  const GAP = 30;
  const CX = 175;
  const SIDE_X = 300;
  const SIDE_W = 170;
  const out: string[] = [];

  const content = (text: string, width: number) => {
    const blank = blankLetter(text);
    return { blank, lines: blank ? [] : wrap(text, width, SIZE) };
  };
  const drawText = (
    text: string,
    cx: number,
    cy: number,
    width: number,
    left: number,
    top: number
  ) => {
    const { blank, lines } = content(text, width);
    if (blank) out.push(label(blank, left + 12, top + 18, { size: SIZE, bold: true }));
    else out.push(block(lines, cx, cy, SIZE));
  };

  const sizes = steps.map((s) => {
    if (s.kind === 'decision') {
      const n = content(s.text, 120).lines.length || 1;
      const branchLines = (b: string) =>
        /^(next|back to \d+)$/i.test(b) ? 0 : wrap(b, 145, SIZE).length;
      const yes = branchLines(s.yes!);
      const no = branchLines(s.no!);
      const h = Math.max(84, 56 + n * 17);
      const extra = yes ? GAP + 6 + Math.max(38, yes * 17 + 18) : 0;
      // The No branch rejoins below its own box and below the word "Yes".
      const noBottom = no ? h / 2 + 22 + Math.max(38, no * 17 + 18) + 12 : 0;
      const joinAt = Math.max(noBottom, extra ? 0 : h + 26);
      return { h, extra, pad: Math.max(0, joinAt + 13 - (h + extra + GAP)) };
    }
    const n = content(s.text, 165).lines.length || 1;
    return { h: Math.max(38, n * 17 + 18), extra: 0, pad: 0 };
  });

  const tops: number[] = [];
  let y = 12;
  sizes.forEach((s) => {
    tops.push(y);
    y += s.h + s.extra + s.pad + GAP;
  });
  const height = y - GAP + 14;
  let widest = CX + BOX_W / 2 + 12;
  let backLane = 0;

  steps.forEach((s, i) => {
    const top = tops[i];
    const { h, extra } = sizes[i];
    const cy = top + h / 2;
    const nextTop = tops[i + 1];

    if (s.kind === 'start' || s.kind === 'end') {
      const w = Math.max(100, textWidth(s.text, SIZE) + 40);
      out.push(box(CX - w / 2, top, w, h, `rx="${h / 2}"`), block([s.text], CX, cy, SIZE, true));
      if (nextTop !== undefined) out.push(arrow(CX, top + h, CX, nextTop));
      return;
    }
    if (s.kind === 'process') {
      out.push(box(CX - BOX_W / 2, top, BOX_W, h));
      drawText(s.text, CX, cy, 165, CX - BOX_W / 2, top);
      if (nextTop !== undefined) out.push(arrow(CX, top + h, CX, nextTop));
      return;
    }

    const half = 105;
    out.push(
      `<polygon points="${CX},${top} ${CX + half},${cy} ${CX},${top + h} ${CX - half},${cy}" fill="#fff" stroke="${INK}" stroke-width="1.8"/>`
    );
    drawText(s.text, CX, cy, 120, CX - 24, cy - 14);
    out.push(label('Yes', CX + 8, top + h + 16, { size: 13, anchor: 'start', bold: true }));
    out.push(label('No', CX + half + 6, cy - 7, { size: 13, anchor: 'start', bold: true }));

    const backTo = (b: string) => b.match(/^back to (\d+)$/i)?.[1];
    // Yes goes down.
    if (backTo(s.yes!)) {
      const target = tops[+backTo(s.yes!)! - 1] + sizes[+backTo(s.yes!)! - 1].h / 2;
      const lane = 14 + backLane++ * 12;
      const from = top + h + 22;
      out.push(
        line(CX, top + h, CX, from),
        line(CX, from, lane, from),
        line(lane, from, lane, target),
        arrow(
          lane,
          target,
          CX - (steps[+backTo(s.yes!)! - 1].kind === 'decision' ? half : BOX_W / 2),
          target
        )
      );
    } else if (extra) {
      const boxTop = top + h + GAP + 6;
      const boxH = extra - GAP - 6;
      out.push(arrow(CX, top + h, CX, boxTop), box(CX - BOX_W / 2, boxTop, BOX_W, boxH));
      drawText(s.yes!, CX, boxTop + boxH / 2, 165, CX - BOX_W / 2, boxTop);
      out.push(arrow(CX, boxTop + boxH, CX, nextTop));
    } else {
      out.push(arrow(CX, top + h, CX, nextTop));
    }
    // No goes right, and joins the main line again above the next step.
    const joinY = nextTop - 13;
    if (backTo(s.no!)) {
      const at = +backTo(s.no!)! - 1;
      const target = tops[at] + sizes[at].h / 2;
      const lane = SIDE_X + 26 + backLane++ * 12;
      const edge = CX + (steps[at].kind === 'decision' ? half : BOX_W / 2);
      out.push(
        line(CX + half, cy, lane, cy),
        line(lane, cy, lane, target),
        arrow(lane, target, edge, target)
      );
      widest = Math.max(widest, lane + 14);
    } else if (/^next$/i.test(s.no!)) {
      out.push(
        line(CX + half, cy, SIDE_X + 20, cy),
        line(SIDE_X + 20, cy, SIDE_X + 20, joinY),
        arrow(SIDE_X + 20, joinY, CX, joinY)
      );
      widest = Math.max(widest, SIDE_X + 34);
    } else {
      const { lines } = content(s.no!, 145);
      const boxH = Math.max(38, lines.length * 17 + 18);
      const boxTop = cy + 22;
      const mid = SIDE_X + SIDE_W / 2;
      out.push(
        line(CX + half, cy, mid, cy),
        arrow(mid, cy, mid, boxTop),
        box(SIDE_X, boxTop, SIDE_W, boxH)
      );
      drawText(s.no!, mid, boxTop + boxH / 2, 145, SIDE_X, boxTop);
      out.push(
        line(mid, boxTop + boxH, mid, Math.max(joinY, boxTop + boxH)),
        arrow(mid, joinY, CX, joinY)
      );
      widest = Math.max(widest, SIDE_X + SIDE_W + 12);
    }
  });
  return svgDoc(widest, height, out.join(''));
}

// ── Chain and cycle ─────────────────────────────────────────────────────────

export function generateChain(prompt: string): string {
  const f = readFields(prompt);
  const items = readList(f.items);
  const cycle = /cycle/i.test(f.shape ?? '');
  if (items.length < 3 || items.length > 7) throw new PictureError('a chain needs 3 to 7 items');
  const W = 112;
  const H = 52;
  const drawItem = (text: string, x: number, y: number) => {
    const blank = blankLetter(text);
    return (
      box(x, y, W, H, 'rx="6"') +
      (blank
        ? label(blank, x + 13, y + 18, { bold: true })
        : block(wrap(text, W - 14, 14), x + W / 2, y + H / 2, 14))
    );
  };

  if (cycle) {
    const R = 62 + items.length * 17;
    const cx = R * 1.25 + W / 2 + 10;
    const cy = R + H / 2 + 10;
    const at = items.map((_, i) => {
      const a = -Math.PI / 2 + (i * 2 * Math.PI) / items.length;
      return { x: cx + R * 1.25 * Math.cos(a), y: cy + R * Math.sin(a) };
    });
    // Stop each arrow at the edge of the box.
    const edge = (from: { x: number; y: number }, to: { x: number; y: number }, pad: number) => {
      const dx = to.x - from.x;
      const dy = to.y - from.y;
      const t = Math.min(
        (W / 2 + pad) / Math.abs(dx || 1e-6),
        (H / 2 + pad) / Math.abs(dy || 1e-6)
      );
      return { x: from.x + dx * t, y: from.y + dy * t };
    };
    const body = at.map((p, i) => {
      const q = at[(i + 1) % at.length];
      const a = edge(p, q, 3);
      const b = edge(q, p, 3);
      return arrow(a.x, a.y, b.x, b.y);
    });
    return svgDoc(
      cx * 2,
      cy * 2,
      body.join('') + items.map((t, i) => drawItem(t, at[i].x - W / 2, at[i].y - H / 2)).join('')
    );
  }

  // A long chain turns the corner like a snake, so the boxes stay readable.
  const perRow = items.length <= 4 ? items.length : Math.ceil(items.length / 2);
  const GAP = 34;
  const spot = (i: number) => {
    const row = Math.floor(i / perRow);
    const col = row % 2 === 0 ? i % perRow : perRow - 1 - (i % perRow);
    return { x: 10 + col * (W + GAP), y: 10 + row * (H + 40), row };
  };
  const out = items.map((t, i) => drawItem(t, spot(i).x, spot(i).y));
  for (let i = 0; i < items.length - 1; i++) {
    const a = spot(i);
    const b = spot(i + 1);
    if (a.row !== b.row) out.push(arrow(a.x + W / 2, a.y + H, b.x + W / 2, b.y));
    else if (b.x > a.x) out.push(arrow(a.x + W, a.y + H / 2, b.x, b.y + H / 2));
    else out.push(arrow(a.x, a.y + H / 2, b.x + W, b.y + H / 2));
  }
  const rows = Math.ceil(items.length / perRow);
  return svgDoc(
    20 + perRow * W + (perRow - 1) * GAP,
    20 + rows * H + (rows - 1) * 40,
    out.join('')
  );
}

// ── Grid path ───────────────────────────────────────────────────────────────

interface Cell {
  row: number;
  col: number;
}

export interface GridPathConfig {
  rows: number;
  cols: number;
  path?: Cell[];
  start?: Cell;
  end?: Cell;
  blocked?: Cell[];
  labels?: (Cell & { text: string })[];
}

export function generateGridPath(config: GridPathConfig): string {
  const C = 36;
  const M = 30;
  const x = (col: number) => M + col * C;
  const y = (row: number) => M + row * C;
  const same = (a: Cell | undefined, r: number, c: number) => a?.row === r && a?.col === c;
  const out: string[] = [];

  for (let r = 0; r < config.rows; r++) {
    for (let c = 0; c < config.cols; c++) {
      const onPath = config.path?.some((p) => same(p, r, c));
      const blocked = config.blocked?.some((p) => same(p, r, c));
      out.push(
        `<rect x="${x(c)}" y="${y(r)}" width="${C}" height="${C}" fill="${blocked ? INK : onPath ? '#d1d5db' : '#fff'}" stroke="#555" stroke-width="1"/>`
      );
    }
  }
  out.push(
    `<rect x="${M}" y="${M}" width="${config.cols * C}" height="${config.rows * C}" fill="none" stroke="${INK}" stroke-width="2"/>`
  );
  for (let r = 0; r < config.rows; r++)
    out.push(label(String(r + 1), M - 12, y(r) + C / 2 + 5, { size: 13 }));
  for (let c = 0; c < config.cols; c++)
    out.push(label(String(c + 1), x(c) + C / 2, M - 9, { size: 13 }));

  const mark = (cell: Cell, text: string) =>
    out.push(label(text, x(cell.col) + C / 2, y(cell.row) + C / 2 + 4, { size: 11.5, bold: true }));
  if (config.start) mark(config.start, 'Start');
  if (config.end) mark(config.end, 'Stop');
  config.labels?.forEach((l) => mark(l, l.text));
  return svgDoc(M + config.cols * C + 12, M + config.rows * C + 12, out.join(''));
}

export function parseGridPathPrompt(prompt: string): GridPathConfig & { showPath: boolean } {
  const f = readFields(prompt);
  const rows = Math.round(readNumber(f.rows ?? '6', 'rows'));
  const cols = Math.round(readNumber(f.cols ?? '6', 'cols'));
  if (rows < 2 || cols < 2 || rows > 10 || cols > 10)
    throw new PictureError('the grid must be 2 to 10 squares each way');

  const cell = (text: string): Cell => {
    const [r, c] = text.split(':').map((n) => parseInt(n, 10));
    if (!(r >= 1 && r <= rows && c >= 1 && c <= cols))
      throw new PictureError(`square ${text.trim()} is not on the grid`);
    return { row: r - 1, col: c - 1 };
  };
  const path = f.path ? readList(f.path).map(cell) : undefined;
  const start = f.start ? cell(f.start) : undefined;
  const end = f.end ? cell(f.end) : undefined;
  const blocked = f.blocked && !/none/i.test(f.blocked) ? readList(f.blocked).map(cell) : undefined;
  const equal = (a?: Cell, b?: Cell) => a?.row === b?.row && a?.col === b?.col;

  if (path?.length) {
    path.slice(1).forEach((p, i) => {
      if (Math.abs(p.row - path[i].row) + Math.abs(p.col - path[i].col) !== 1)
        throw new PictureError('the path jumps over a square');
    });
    if (start && !equal(path[0], start)) throw new PictureError('the path does not begin at start');
    if (end && !equal(path.at(-1), end)) throw new PictureError('the path does not finish at end');
    if (blocked?.some((b) => path.some((p) => equal(p, b))))
      throw new PictureError('the path goes through a blocked square');
  }
  // Papers saved before "showPath" existed always drew the path.
  const showPath = !/^no$/i.test(f.showpath ?? 'yes');
  return { rows, cols, path, start, end, blocked, showPath };
}

// ── Clock, fraction, thermometer ────────────────────────────────────────────

export function generateClocks(prompt: string): string {
  const times = readList(readFields(prompt).times);
  if (times.length < 1 || times.length > 4) throw new PictureError('give 1 to 4 clock times');
  const R = 56;
  const STEP = 142;
  const body = times.map((t, i) => {
    const m = t.match(/^(\d{1,2}):(\d{2})$/);
    if (!m || +m[1] > 23 || +m[2] > 59) throw new PictureError(`"${t}" is not a clock time`);
    const cx = 71 + i * STEP;
    const cy = times.length > 1 ? 88 : 68;
    const hand = (turn: number, length: number, width: number) => {
      const a = turn * 2 * Math.PI - Math.PI / 2;
      return line(
        cx,
        cy,
        cx + length * Math.cos(a),
        cy + length * Math.sin(a),
        width,
        'stroke-linecap="round"'
      );
    };
    let face = `<circle cx="${cx}" cy="${cy}" r="${R}" fill="#fff" stroke="${INK}" stroke-width="2.4"/>`;
    for (let k = 0; k < 60; k++) {
      const a = (k / 60) * 2 * Math.PI;
      const from = R - (k % 5 === 0 ? 7 : 3.5);
      face += line(
        cx + from * Math.cos(a),
        cy + from * Math.sin(a),
        cx + R * Math.cos(a),
        cy + R * Math.sin(a),
        k % 5 === 0 ? 1.8 : 0.8
      );
    }
    for (let k = 1; k <= 12; k++) {
      const a = (k / 12) * 2 * Math.PI - Math.PI / 2;
      face += label(String(k), cx + 41 * Math.cos(a), cy + 41 * Math.sin(a) + 4.5, { size: 13 });
    }
    const minutes = +m[2];
    face +=
      hand(((+m[1] % 12) + minutes / 60) / 12, 25, 4.5) +
      hand(minutes / 60, 42, 2.4) +
      `<circle cx="${cx}" cy="${cy}" r="3.5" fill="${INK}"/>`;
    return face + (times.length > 1 ? label(letterAt(i), cx, 20, { bold: true }) : '');
  });
  return svgDoc(times.length * STEP, times.length > 1 ? 152 : 134, body.join(''));
}

export function generateFractions(prompt: string): string {
  const shapes = readList(readFields(prompt).shapes);
  if (shapes.length < 1 || shapes.length > 4) throw new PictureError('give 1 to 4 fraction shapes');
  const STEP = 142;
  const body = shapes.map((s, i) => {
    const m = s.match(/^(bar|circle)\s+(\d+)\s*\/\s*(\d+)$/i);
    if (!m) throw new PictureError(`"${s}" is not "bar parts/shaded" or "circle parts/shaded"`);
    const parts = +m[2];
    const shaded = +m[3];
    if (parts < 2 || parts > 12 || shaded > parts) throw new PictureError(`"${s}" cannot be drawn`);
    const x = 11 + i * STEP;
    const top = shapes.length > 1 ? 32 : 12;
    let shape = '';
    for (let k = 0; k < parts; k++) {
      const fill = k < shaded ? '#9ca3af' : '#fff';
      if (/bar/i.test(m[1])) {
        const w = 120 / parts;
        shape += `<rect x="${x + k * w}" y="${top + 34}" width="${w}" height="50" fill="${fill}" stroke="${INK}" stroke-width="1.8"/>`;
      } else {
        const cx = x + 60;
        const cy = top + 58;
        const at = (n: number) => {
          const a = (n / parts) * 2 * Math.PI - Math.PI / 2;
          return `${cx + 55 * Math.cos(a)},${cy + 55 * Math.sin(a)}`;
        };
        shape += `<path d="M${cx},${cy} L${at(k)} A55,55 0 ${parts === 1 ? 1 : 0} 1 ${at(k + 1)} Z" fill="${fill}" stroke="${INK}" stroke-width="1.8"/>`;
      }
    }
    return shape + (shapes.length > 1 ? label(letterAt(i), x + 60, 20, { bold: true }) : '');
  });
  return svgDoc(shapes.length * STEP, shapes.length > 1 ? 158 : 138, body.join(''));
}

export function generateThermometer(prompt: string): string {
  const f = readFields(prompt);
  const min = readNumber(f.min, 'min');
  const max = readNumber(f.max, 'max');
  const step = readNumber(f.step, 'step');
  const reading = readNumber(f.reading, 'reading');
  const count = (max - min) / step;
  if (!(step > 0) || !Number.isInteger(+count.toFixed(6)) || count < 2 || count > 12)
    throw new PictureError('the scale must have 2 to 12 equal steps');
  if (reading < min || reading > max) throw new PictureError('the reading is off the scale');
  const half = ((reading - min) / step) * 2;
  if (!Number.isInteger(+half.toFixed(6)))
    throw new PictureError('the reading must sit on a mark or halfway between two marks');

  const TOP = 24;
  const LENGTH = 210;
  const x = 70;
  const y = (v: number) => TOP + LENGTH - ((v - min) / (max - min)) * LENGTH;
  let out = `<rect x="${x - 9}" y="${TOP - 12}" width="18" height="${LENGTH + 30}" rx="9" fill="#fff" stroke="${INK}" stroke-width="2"/>`;
  out += `<rect x="${x - 4}" y="${y(reading)}" width="8" height="${TOP + LENGTH + 22 - y(reading)}" fill="${INK}"/>`;
  out += `<circle cx="${x}" cy="${TOP + LENGTH + 28}" r="17" fill="${INK}"/>`;
  for (let i = 0; i <= count; i++) {
    const v = min + i * step;
    out +=
      line(x + 9, y(v), x + 23, y(v)) +
      label(String(+v.toFixed(4)), x + 28, y(v) + 5, { anchor: 'start' });
    if (i < count) out += line(x + 9, y(v + step / 2), x + 16, y(v + step / 2), 1.1);
  }
  out += label(f.unit ?? '', x - 34, TOP + 4);
  return svgDoc(150, TOP + LENGTH + 54, out);
}

// ── Devices and networks ────────────────────────────────────────────────────

type LabelStyle = 'letters' | 'blank' | 'names';

function labelStyle(value: string | undefined, fallback: LabelStyle): LabelStyle {
  if (/name/i.test(value ?? '')) return 'names';
  if (/blank/i.test(value ?? '')) return 'blank';
  if (/letter/i.test(value ?? '')) return 'letters';
  return fallback;
}

function deviceLabel(style: LabelStyle, i: number, name: string, cx: number, y: number): string {
  if (style === 'names') return block(wrap(name, 120, 13), cx, y + 8, 13);
  if (style === 'blank') return box(cx - 52, y - 4, 104, 26);
  return label(letterAt(i), cx, y + 12, { size: 16, bold: true });
}

export function generateDevices(prompt: string): string {
  const f = readFields(prompt);
  const names = readList(f.devices ?? f.devicedescriptions ?? f.devicelist);
  if (names.length < 1 || names.length > 8) throw new PictureError('show 1 to 8 devices');
  const devices = names.map(device);
  if (new Set(devices).size !== devices.length)
    throw new PictureError('the same device is drawn twice');
  const style = labelStyle(f.labels, 'blank');
  const perRow = names.length <= 4 ? names.length : Math.ceil(names.length / 2);
  const W = 138;
  const H = 128;
  const body = devices.map((d, i) => {
    const x = (i % perRow) * W;
    const y = Math.floor(i / perRow) * H;
    return drawDevice(d, x + 19, y + 8) + deviceLabel(style, i, d, x + W / 2, y + 96);
  });
  return svgDoc(perRow * W, Math.ceil(names.length / perRow) * H, body.join(''));
}

/** Three arcs opening towards the right, the usual sign for a wireless link. */
function waves(cx: number, cy: number, angle: number): string {
  const arcs = [7, 13, 19]
    .map(
      (r) =>
        `<path d="M${-r * 0.7},${-r * 0.7} A${r},${r} 0 0 1 ${-r * 0.7 + r * 1.4},${-r * 0.7}" fill="none" stroke="${INK}" stroke-width="2.2" stroke-linecap="round"/>`
    )
    .join('');
  return `<g transform="translate(${cx} ${cy}) rotate(${(angle * 180) / Math.PI + 90}) translate(0 8)">${arcs}</g>`;
}

export function generateNetwork(prompt: string, namesByDefault = false): string {
  const f = readFields(prompt);
  const entries = readList(f.devices ?? f.devicelist);
  if (entries.length < 2 || entries.length > 6)
    throw new PictureError('a network needs 2 to 6 devices round the centre');
  const centre = device(f.centre ?? f.center ?? 'router');
  const items = entries.map((e) => ({
    name: device(e),
    wireless: /~\s*$/.test(e) || /wireless|wi-?fi/i.test(e),
  }));
  const style = labelStyle(f.labels, namesByDefault ? 'names' : 'letters');

  const topRow = Math.ceil(items.length / 2);
  const W = 150;
  const width = Math.max(topRow, items.length - topRow, 2) * W + 20;
  const cx = width / 2;
  const centreY = 196;
  const back: string[] = [];
  const front: string[] = [];
  items.forEach((d, i) => {
    const top = i < topRow;
    const inRow = top ? topRow : items.length - topRow;
    const x = cx + ((top ? i : i - topRow) - (inRow - 1) / 2) * W;
    // Labels sit outside, so links never cross them.
    const y = top ? 34 : 288;
    const from = { x, y: top ? y + 78 : y };
    const to = {
      x: cx + Math.max(-34, Math.min(34, (x - cx) * 0.3)),
      y: top ? centreY + 4 : centreY + 58,
    };
    if (d.wireless) {
      const angle = Math.atan2(to.y - from.y, to.x - from.x);
      const mid = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 };
      back.push(line(from.x, from.y, to.x, to.y, 1.6, 'stroke-dasharray="3 6"'));
      front.push(
        `<circle cx="${mid.x}" cy="${mid.y}" r="17" fill="#fff"/>`,
        waves(mid.x, mid.y, angle + Math.PI)
      );
    } else {
      back.push(line(from.x, from.y, to.x, to.y, 3));
    }
    front.push(drawDevice(d.name, x - 48, y, 96));
    front.push(
      top ? deviceLabel(style, i, d.name, x, 8) : deviceLabel(style, i, d.name, x, y + 84)
    );
  });
  front.push(drawDevice(centre, cx - 42, centreY - 6, 84));
  if (style === 'names')
    front.push(label(centre, cx + 50, centreY + 40, { size: 13, anchor: 'start' }));
  const key = `${line(16, 408, 46, 408, 3)}${label('cable', 52, 413, { size: 13, anchor: 'start' })}${line(110, 408, 140, 408, 1.6, 'stroke-dasharray="3 6"')}${label('wireless', 146, 413, { size: 13, anchor: 'start' })}`;
  const bothKinds = items.some((d) => d.wireless) && items.some((d) => !d.wireless);
  return svgDoc(
    width,
    bothKinds ? 424 : 400,
    back.join('') + front.join('') + (bothKinds ? key : '')
  );
}

const SETUPS = {
  standalone_vs_networked: 'desktop computer | desktop computer - printer | laptop ~ router',
  wired_vs_wireless: 'desktop computer - router | laptop ~ router',
};

export function generateSetups(prompt: string, kind: keyof typeof SETUPS): string {
  const f = readFields(prompt);
  const panels = (f.panels || SETUPS[kind])
    .split('|')
    .map((p) => p.trim())
    .filter(Boolean);
  if (panels.length < 2 || panels.length > 4) throw new PictureError('show 2 to 4 set-ups');
  const parsed = panels.map((p) => {
    const m = p.match(/^(.*?)\s*(?:\s-\s|~)\s*(.*)$/);
    return m
      ? { a: device(m[1]), b: device(m[2]), wireless: p.includes('~') }
      : { a: device(p), b: null, wireless: false };
  });
  const D = 84;
  const LINK = 58;
  const widths = parsed.map((p) => (p.b ? D * 2 + LINK : D) + 30);
  const perRow =
    panels.length === 4
      ? 2
      : panels.length > 2 && widths.reduce((a, b) => a + b, 0) > 640
        ? 2
        : panels.length;
  const colW = Math.max(...widths);
  const H = 122;
  const body = parsed.map((p, i) => {
    const x0 = (i % perRow) * (colW + 10) + 6;
    const y0 = Math.floor(i / perRow) * (H + 10) + 6;
    const inner = p.b ? D * 2 + LINK : D;
    const x = x0 + (colW - inner) / 2;
    const y = y0 + 38;
    let out =
      `<rect x="${x0}" y="${y0}" width="${colW}" height="${H}" fill="#fff" stroke="#555" stroke-width="1.2"/>` +
      label(letterAt(i), x0 + 14, y0 + 21, { size: 16, bold: true });
    if (p.b) {
      const cy = y + 34;
      out += p.wireless
        ? waves(x + D + LINK / 2 - 4, cy, 0)
        : line(x + D - 8, cy, x + D + LINK + 8, cy, 3);
      out += drawDevice(p.b, x + D + LINK, y, D);
    }
    return out + drawDevice(p.a, x, y, D);
  });
  const rows = Math.ceil(panels.length / perRow);
  return svgDoc(perRow * (colW + 10) + 2, rows * (H + 10) + 2, body.join(''));
}

export function generateMicrobit(prompt: string): string {
  const f = readFields(prompt);
  const target = (f.target ?? f.targetcomponent ?? '').toLowerCase();
  // name, where the arrow starts, where its point lands. No arrow crosses another part.
  const PARTS: [RegExp, [number, number], [number, number]][] = [
    [/button a/, [44, 118], [92, 118]],
    [/button b/, [356, 118], [308, 118]],
    [/led|display|screen/, [44, 52], [152, 88]],
    [/edge|pins?\b/, [356, 214], [309, 214]],
    [/reset/, [356, 16], [274, 42]],
    [/usb/, [112, 12], [181, 34]],
  ];
  const part = PARTS.find(([re]) => re.test(target));
  if (!part) throw new PictureError(`"${target}" is not a part we can point to`);

  let out = `<rect x="80" y="34" width="240" height="194" rx="22" fill="#fff" stroke="${INK}" stroke-width="2.4"/>`;
  out += `<rect x="182" y="26" width="36" height="20" rx="2" fill="${TINT}" stroke="${INK}" stroke-width="1.8"/>`;
  out += `<rect x="252" y="38" width="20" height="12" rx="2" fill="${TINT}" stroke="${INK}" stroke-width="1.5"/>`;
  for (const bx of [112, 288]) {
    out += `<rect x="${bx - 19}" y="99" width="38" height="38" rx="4" fill="${TINT}" stroke="${INK}" stroke-width="1.8"/><circle cx="${bx}" cy="118" r="11" fill="#fff" stroke="${INK}" stroke-width="1.8"/>`;
  }
  for (let r = 0; r < 5; r++)
    for (let c = 0; c < 5; c++)
      out += `<rect x="${156 + c * 20}" y="${76 + r * 20}" width="8" height="11" fill="${TINT}" stroke="${INK}" stroke-width="1.1"/>`;
  out += `<rect x="92" y="200" width="216" height="28" fill="${TINT}" stroke="${INK}" stroke-width="1.6"/>`;
  for (let i = 0; i < 5; i++)
    out += `<circle cx="${106 + i * 47}" cy="211" r="8" fill="#fff" stroke="${INK}" stroke-width="1.8"/>`;

  const [, from, to] = part;
  out += arrow(from[0], from[1], to[0], to[1]);
  out += label('?', from[0] + (from[0] > to[0] ? 12 : -12), from[1] + 6, { size: 18, bold: true });
  return svgDoc(400, 240, out);
}

export function generateForm(prompt: string): string {
  const f = readFields(prompt);
  const question = f.question ?? f.questiontext;
  const options = readList(f.options ?? f.optionlist);
  if (!question || options.length < 2)
    throw new PictureError('a form needs a question and at least 2 options');
  const radio = /radio|one/i.test(f.kind ?? '');
  const field = f.field ?? f.fieldlabel;
  const W = 380;
  let y = 34;
  let out = '';
  if (f.title) {
    out +=
      `<rect x="6" y="6" width="${W - 12}" height="34" fill="${TINT}" stroke="${INK}" stroke-width="1.8"/>` +
      label(f.title, 20, 28, { size: 15, anchor: 'start', bold: true });
    y = 66;
  }
  const add = (text: string, x: number, bold = false) => {
    for (const l of wrap(text, W - x - 24, 14)) {
      out += label(l, x, y, { anchor: 'start', bold });
      y += 18;
    }
  };
  add(question, 20, true);
  y += 6;
  options.forEach((o) => {
    out += radio
      ? `<circle cx="32" cy="${y - 5}" r="7" fill="#fff" stroke="${INK}" stroke-width="1.8"/>`
      : `<rect x="25" y="${y - 12}" width="14" height="14" fill="#fff" stroke="${INK}" stroke-width="1.8"/>`;
    add(o, 50);
    y += 6;
  });
  if (field) {
    y += 6;
    add(field, 20, true);
    out += box(20, y - 6, W - 60, 28);
    y += 34;
  }
  return svgDoc(
    W,
    y + 4,
    `<rect x="6" y="6" width="${W - 12}" height="${y - 6}" fill="#fff" stroke="${INK}" stroke-width="1.8"/>${out}`
  );
}
