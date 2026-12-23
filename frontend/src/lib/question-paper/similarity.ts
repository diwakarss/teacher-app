// ---------------------------------------------------------------------------
// Similarity: decides in code whether a question repeats another question or
// copies a line of the book. Nothing here asks a model.
// ---------------------------------------------------------------------------

import type { FlexibleQuestion } from '@/lib/prompts/question-paper-prompt';

const STOP_WORDS = new Set(
  (
    'a an the this that these those it its is are was were be been being am do does did done has have had ' +
    'of to in on at by for from with as and or but if then than so not no can could will would should may might must ' +
    'i you he she they we his her their our your my me him them us who whom whose which what when where why how ' +
    // exam wording that says nothing about the subject
    'question answer write give name list state explain describe define identify complete fill blank following word words ' +
    'sentence sentences look picture shown show shows below above diagram read each one two three correct true false ' +
    'using use used also there here all any some mark marks box tick choose circle match column'
  ).split(' ')
);

export function words(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/_+/g, ' ')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .split(' ')
    .filter(Boolean);
}

function stem(word: string): string {
  if (word.length > 5 && word.endsWith('ing')) return word.slice(0, -3);
  if (word.length > 4 && word.endsWith('ies')) return `${word.slice(0, -3)}y`;
  if (word.length > 4 && word.endsWith('ed')) return word.slice(0, -2);
  if (word.length > 4 && /(s|x|z|ch|sh)es$/.test(word)) return word.slice(0, -2);
  if (word.length > 3 && word.endsWith('s') && !word.endsWith('ss')) return word.slice(0, -1);
  return word;
}

export function contentTokens(text: string): Set<string> {
  return new Set(
    words(text)
      .filter((w) => !STOP_WORDS.has(w))
      .map(stem)
  );
}

export function overlap(a: Set<string>, b: Set<string>): { jaccard: number; containment: number } {
  if (a.size === 0 || b.size === 0) return { jaccard: 0, containment: 0 };
  let shared = 0;
  for (const t of a) if (b.has(t)) shared++;
  return {
    jaccard: shared / (a.size + b.size - shared),
    containment: shared / Math.min(a.size, b.size),
  };
}

export function answerText(answer: FlexibleQuestion['answer'] | undefined): string {
  if (answer == null) return '';
  if (Array.isArray(answer)) return answer.map(String).join(', ');
  if (typeof answer === 'object') {
    return Object.entries(answer as Record<string, unknown>)
      .map(([k, v]) => `${k}: ${Array.isArray(v) ? v.join(', ') : String(v)}`)
      .join('; ');
  }
  return String(answer);
}

/** The question as a full line: a blank is read with its answer put back. */
export function filledText(q: Pick<FlexibleQuestion, 'type' | 'text' | 'answer'>): string {
  if (q.type !== 'fill_blank' && q.type !== 'fill_blank_word_bank') return q.text;
  return q.text.replace(/_{2,}/, answerText(q.answer));
}

/** Everything that makes one question different from another. */
function signature(q: FlexibleQuestion): Set<string> {
  const parts = [filledText(q)];
  if (q.items?.length) parts.push(q.items.join(' '));
  if (q.tableRows?.length) parts.push(JSON.stringify(q.tableRows));
  if (q.type === 'mcq' && q.options?.length) parts.push(q.options.join(' '));
  if (q.image?.prompt) parts.push(q.image.prompt);
  return contentTokens(parts.join(' '));
}

/** Short closed answers can repeat by accident only when the wording differs a lot. */
export function isRepeat(a: FlexibleQuestion, b: FlexibleQuestion): boolean {
  const sa = signature(a);
  const sb = signature(b);
  const { jaccard, containment } = overlap(sa, sb);
  const smaller = Math.min(sa.size, sb.size);

  if (smaller < 3) return smaller > 0 && jaccard === 1;
  if (jaccard >= 0.6) return true;
  if (smaller >= 4 && containment >= 0.85) return true;

  const answerA = words(answerText(a.answer)).join(' ');
  const answerB = words(answerText(b.answer)).join(' ');
  const saysSomething = answerA.length > 0 && !/^(true|false|[a-d])$/.test(answerA);
  return saysSomething && answerA === answerB && jaccard >= 0.4;
}

/** Same check against a plain line, e.g. an exercise printed in the book. */
export function isSameAsLine(q: FlexibleQuestion, line: string): boolean {
  const question = contentTokens(filledText(q));
  const other = contentTokens(line);
  const { jaccard, containment } = overlap(question, other);
  const smaller = Math.min(question.size, other.size);
  if (smaller < 3) return smaller > 0 && jaccard === 1;
  return jaccard >= 0.6 || (smaller >= 5 && containment >= 0.9 && jaccard >= 0.45);
}

const RUN = 7;

/** Index of the book's word runs, so a lifted sentence is found at once. */
export function buildRunIndex(text: string): Set<string> {
  const all = words(text);
  const runs = new Set<string>();
  for (let n = 4; n <= RUN; n++) {
    for (let i = 0; i + n <= all.length; i++) runs.add(all.slice(i, i + n).join(' '));
  }
  return runs;
}

/** True when a sentence of the question is lifted from the book. */
export function copiesBook(q: FlexibleQuestion, bookRuns: Set<string>): boolean {
  for (const sentence of filledText(q).split(/[.!?\n;]+/)) {
    const w = words(sentence);
    if (w.length < 4) continue;
    const n = Math.min(w.length, RUN);
    for (let i = 0; i + n <= w.length; i++) {
      if (bookRuns.has(w.slice(i, i + n).join(' '))) return true;
    }
  }
  return false;
}
