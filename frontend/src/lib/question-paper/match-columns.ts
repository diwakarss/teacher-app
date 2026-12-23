// ---------------------------------------------------------------------------
// Match the Following: a question stores right pairs ("CPU - runs programs").
// Column B must be mixed before anyone sees it, and the answer key must follow
// that same order. Every screen and export uses this one function.
// ---------------------------------------------------------------------------

export interface MatchColumns {
  left: string[];
  /** Column B in printed order; index 0 is labelled "a". */
  right: string[];
  /** "1-c, 2-a, ..." for the printed order. */
  key: string;
}

export function splitPair(item: string): [string, string] {
  const spaced =
    item.match(/^(.*?)\s+[-–—=]\s+(.*)$/) ?? item.match(/^(.*?)\s*(?:[:–—]|->|→)\s*(.*)$/);
  if (spaced) return [spaced[1].trim(), spaced[2].trim()];
  const dash = item.match(/^([^-]+)-(.+)$/);
  return dash ? [dash[1].trim(), dash[2].trim()] : [item.trim(), ''];
}

function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

export function matchColumns(items: string[]): MatchColumns {
  const pairs = items.map(splitPair);
  const left = pairs.map((p) => p[0]);
  const answers = pairs.map((p) => p[1]);
  const n = pairs.length;

  // A fixed order for the same pairs: the paper, the export and the key agree.
  let order = answers
    .map((_, i) => i)
    .sort((a, b) => hash(answers[a] + n) - hash(answers[b] + n) || a - b);
  // No answer may sit beside its own question.
  if (n > 1 && order.some((from, at) => from === at)) {
    const fixed = order.filter((from, at) => from === at);
    if (fixed.length === 1) {
      const at = fixed[0];
      const other = (at + 1) % n;
      [order[at], order[other]] = [order[other], order[at]];
    } else {
      const next = [...order];
      fixed.forEach((at, i) => (next[at] = order[fixed[(i + 1) % fixed.length]]));
      order = next;
    }
  }

  const letter = (i: number) => String.fromCharCode(97 + i);
  return {
    left,
    right: order.map((i) => answers[i]),
    key: left.map((_, i) => `${i + 1}-${letter(order.indexOf(i))}`).join(', '),
  };
}
