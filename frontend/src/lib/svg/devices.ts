// ---------------------------------------------------------------------------
// Line drawings of computing devices. Each is drawn inside a 100 x 80 frame.
// ---------------------------------------------------------------------------

import { INK, TINT } from './shared';

const S = `fill="#fff" stroke="${INK}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"`;
const T = `fill="${TINT}" stroke="${INK}" stroke-width="1.6" stroke-linejoin="round"`;
const L = `fill="none" stroke="${INK}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"`;
const r = (x: number, y: number, w: number, h: number, rx = 2, a = S) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" ${a}/>`;
const c = (x: number, y: number, rad: number, a = S) =>
  `<circle cx="${x}" cy="${y}" r="${rad}" ${a}/>`;
const p = (d: string, a = S) => `<path d="${d}" ${a}/>`;
const dot = (x: number, y: number, rad = 2) =>
  `<circle cx="${x}" cy="${y}" r="${rad}" fill="${INK}"/>`;

function keys(x: number, y: number, cols: number, rows: number, size: number, gap: number): string {
  let out = '';
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < cols; i++)
      out += r(
        x + i * (size + gap),
        y + j * (size + gap),
        size,
        size,
        1,
        `fill="#fff" stroke="${INK}" stroke-width="1"`
      );
  return out;
}

const DRAW: Record<string, () => string> = {
  'desktop computer': () =>
    r(8, 6, 58, 40, 3) +
    r(13, 11, 48, 30, 1, T) +
    p('M32,46 h10 l3,8 h-16 z') +
    r(72, 6, 20, 48, 2) +
    `<path d="M76,13 h12 M76,18 h12" ${L}/>` +
    dot(82, 46, 2.5) +
    r(10, 60, 62, 15, 2) +
    keys(14, 63, 13, 2, 3, 1.4) +
    p('M80,60 q10,0 10,8 q0,8 -5,8 q-6,0 -6,-8 z'),
  laptop: () =>
    p('M20,8 h60 a3,3 0 0 1 3,3 v40 h-66 v-40 a3,3 0 0 1 3,-3 z') +
    r(23, 14, 54, 32, 1, T) +
    p('M17,51 h66 l12,20 h-90 z') +
    p(
      'M22,55 h56 M20,59 h60 M18,63 h64',
      `fill="none" stroke="${INK}" stroke-width="1.4" stroke-dasharray="5 2"`
    ) +
    r(42, 65, 16, 4, 1, `fill="#fff" stroke="${INK}" stroke-width="1"`),
  tablet: () => r(22, 4, 56, 72, 6) + r(28, 12, 44, 54, 1, T) + c(50, 71, 2.2),
  smartphone: () =>
    r(33, 3, 34, 74, 6) + r(37, 12, 26, 52, 1, T) + p('M46,7.5 h8', L) + c(50, 70, 3),
  monitor: () =>
    r(10, 8, 80, 48, 3) +
    r(15, 13, 70, 38, 1, T) +
    p('M43,56 h14 l3,12 h-20 z') +
    p('M30,71 h40', L),
  keyboard: () =>
    r(3, 24, 94, 34, 4) +
    keys(8, 29, 12, 2, 5.4, 1.6) +
    keys(8, 43, 2, 1, 5.4, 1.6) +
    r(23, 43, 40, 5.4, 1, `fill="#fff" stroke="${INK}" stroke-width="1"`) +
    keys(64.8, 43, 4, 1, 5.4, 1.6) +
    p('M50,24 q0,-14 16,-14', L),
  mouse: () =>
    p('M50,24 q0,-18 18,-18', L) +
    `<ellipse cx="50" cy="50" rx="19" ry="27" ${S}/>` +
    p('M31,46 h38 M50,23 v23', L) +
    r(47, 30, 6, 11, 3, T),
  printer: () =>
    p('M28,28 V6 h38 l6,6 V28 z') +
    p('M34,13 h26 M34,19 h30', `fill="none" stroke="${INK}" stroke-width="1.3"`) +
    r(10, 28, 80, 30, 4) +
    p('M26,50 h48 l5,24 h-58 z') +
    p('M32,58 h36 M30,65 h40', `fill="none" stroke="${INK}" stroke-width="1.3"`) +
    dot(80, 36, 2.6) +
    dot(72, 36, 2),
  scanner: () =>
    p('M10,50 L20,14 h64 L90,50 z', T) +
    p('M27,42 L33,21 h42 L81,42 z', S) +
    r(6, 50, 88, 18, 3) +
    dot(80, 59, 2.5) +
    p('M16,59 h20', L),
  speaker: () =>
    r(28, 4, 44, 72, 4) + c(50, 24, 9) + c(50, 24, 3, T) + c(50, 53, 16) + c(50, 53, 7, T),
  headphones: () =>
    p('M18,50 V42 a32,32 0 0 1 64,0 v8', `fill="none" stroke="${INK}" stroke-width="4"`) +
    r(11, 46, 15, 26, 6) +
    r(74, 46, 15, 26, 6),
  microphone: () =>
    r(38, 4, 24, 42, 12) +
    p('M39,16 h22 M38,24 h24 M39,32 h22', `fill="none" stroke="${INK}" stroke-width="1.3"`) +
    p('M29,30 v6 a21,21 0 0 0 42,0 v-6 M50,57 v13 M34,72 h32', L),
  webcam: () =>
    c(50, 30, 24) +
    c(50, 30, 13, T) +
    c(50, 30, 5, `fill="${INK}"`) +
    dot(50, 11, 1.8) +
    p('M42,53 l-10,20 h36 l-10,-20 z'),
  projector: () =>
    r(8, 24, 84, 36, 5) +
    c(68, 42, 13) +
    c(68, 42, 7, T) +
    p('M18,34 h22 M18,42 h22 M18,50 h22', L) +
    p('M18,60 v7 M82,60 v7', L),
  router: () =>
    p(
      'M24,46 L16,8 M76,46 L84,8',
      `fill="none" stroke="${INK}" stroke-width="3.4" stroke-linecap="round"`
    ) +
    r(8, 46, 84, 22, 5) +
    dot(22, 57, 2.6) +
    dot(33, 57, 2.6) +
    dot(44, 57, 2.6) +
    p('M58,57 h24', L) +
    p('M41,33 a13,13 0 0 1 18,0 M35,25 a22,22 0 0 1 30,0', L),
  server: () =>
    r(24, 3, 52, 74, 3) +
    [8, 25, 42, 59]
      .map((y) => r(29, y, 42, 13, 1, T) + dot(65, y + 6.5, 2) + p(`M34,${y + 6.5} h16`, L))
      .join(''),
  'usb drive': () =>
    r(8, 27, 58, 28, 6) +
    r(66, 32, 24, 18, 1) +
    r(72, 36, 5, 4, 0, T) +
    r(80, 36, 5, 4, 0, T) +
    c(17, 41, 3.5),
  camera: () =>
    p('M36,18 l5,-10 h18 l5,10 z') +
    r(8, 18, 84, 52, 6) +
    c(50, 44, 20) +
    c(50, 44, 11, T) +
    r(72, 25, 13, 7, 1, T),
  smartwatch: () =>
    p('M36,22 l4,-19 h20 l4,19 z M36,58 l4,19 h20 l4,-19 z') +
    r(28, 20, 44, 40, 9) +
    r(34, 26, 32, 28, 4, T) +
    p('M50,33 v8 h7', L),
  'game controller': () =>
    p(
      'M26,20 h48 q20,0 22,38 q0,14 -10,12 q-6,-1 -14,-16 h-44 q-8,15 -14,16 q-10,2 -10,-12 q2,-38 22,-38 z'
    ) +
    p('M22,38 h14 M29,31 v14', `fill="none" stroke="${INK}" stroke-width="3.5"`) +
    c(68, 32, 3.4) +
    c(77, 38, 3.4) +
    c(68, 44, 3.4) +
    c(59, 38, 3.4),
  'barcode scanner': () =>
    p('M20,10 h44 q14,0 14,12 q0,12 -14,12 h-16 l-8,40 h-18 l8,-40 h-10 z') +
    r(12, 12, 9, 20, 2, T) +
    p('M48,34 q8,3 2,12', L) +
    p('M3,14 v16 M7,14 v16', L),
};

/** Words that also mean one of the devices above. Longer names win. */
const ALSO: [RegExp, string][] = [
  [/barcode (scanner|reader)/i, 'barcode scanner'],
  [/smart ?watch/i, 'smartwatch'],
  [/(game|gaming) ?(controller|pad)|joystick/i, 'game controller'],
  [/usb ?(drive|stick|flash|pen)?|pen ?drive|flash drive|memory stick/i, 'usb drive'],
  [/web ?cam/i, 'webcam'],
  [/head ?(phones|set)|earphones/i, 'headphones'],
  [/smart ?phone|mobile|cell ?phone|\bphone\b/i, 'smartphone'],
  [/laptop|notebook computer/i, 'laptop'],
  [/tablet|ipad/i, 'tablet'],
  [/desktop|personal computer|\bpc\b/i, 'desktop computer'],
  [/keyboard/i, 'keyboard'],
  [/mouse/i, 'mouse'],
  [/printer/i, 'printer'],
  [/scanner/i, 'scanner'],
  [/speaker/i, 'speaker'],
  [/microphone|\bmic\b/i, 'microphone'],
  [/projector/i, 'projector'],
  [/router|wi-?fi (box|hub)|\bhub\b|switch/i, 'router'],
  [/server/i, 'server'],
  [/monitor|screen|display/i, 'monitor'],
  [/camera/i, 'camera'],
  [/computer/i, 'desktop computer'],
];

/** "desktop computer with monitor and keyboard" is a desktop computer: the first device named wins. */
export function findDevice(name: string): string | null {
  let best: { at: number; device: string } | null = null;
  for (const [pattern, device] of ALSO) {
    const at = name.search(pattern);
    if (at >= 0 && (!best || at < best.at)) best = { at, device };
  }
  return best?.device ?? null;
}

export const DEVICE_NAMES = Object.keys(DRAW);

export function drawDevice(device: string, x: number, y: number, width = 100): string {
  return `<g transform="translate(${x} ${y}) scale(${width / 100})">${DRAW[device]()}</g>`;
}
