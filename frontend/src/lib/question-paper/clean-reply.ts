// ---------------------------------------------------------------------------
// The one door a question comes through, from the model or from a saved paper.
// A model asked for text sometimes sends a number, a list or an object. Here
// every field gets the type the rest of the app relies on; nothing here throws.
// ---------------------------------------------------------------------------

import type {
  FlexibleQuestion,
  ImageKind,
  PaperSection,
  QuestionImage,
  QuestionType,
} from '@/lib/prompts/question-paper-prompt';

type Fields = Record<string, unknown>;

const isFields = (v: unknown): v is Fields =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

const plainKey = (key: string) => key.toLowerCase().replace(/[^a-z]/g, '');

/** First filled field with one of these names, however it is spelt. */
function pick(from: Fields, names: string[]): unknown {
  const byName = new Map(Object.entries(from).map(([k, v]) => [plainKey(k), v]));
  return names.map((n) => byName.get(n)).find((v) => v != null && v !== '');
}

const TEXT_NAMES = ['text', 'label', 'value', 'word', 'name', 'item', 'title', 'option', 'content'];
const LEFT_NAMES = ['term', 'left', 'a', 'columna', 'item', 'word', 'name', 'key', 'question', 'text'];
const RIGHT_NAMES = [
  'description', 'definition', 'right', 'b', 'columnb', 'match', 'meaning', 'answer', 'value',
  'category', 'group',
];
const LIST_NAMES = ['items', 'list', 'values', 'words', 'options', 'pairs', 'data'];
/** Fields that number a thing and are not part of what the child reads. */
const isCounter = (key: string) => /^(id|no|num|number|index|marks?|letter|type|kind)$/.test(plainKey(key));

/** Any value as the text a person would read. */
export function toText(value: unknown): string {
  if (value == null) return '';
  if (typeof value === 'string') return value.trim();
  if (typeof value === 'boolean') return value ? 'True' : 'False';
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : '';
  if (Array.isArray(value)) return value.map(toText).filter(Boolean).join(', ');
  if (isFields(value)) {
    const pair = pairText(value, ': ');
    if (pair) return pair;
    const named = pick(value, TEXT_NAMES);
    if (named !== undefined) return toText(named);
    return Object.entries(value)
      .map(([k, v]) => [k, toText(v)])
      .filter(([, v]) => v)
      .map(([k, v]) => `${k}: ${v}`)
      .join('; ');
  }
  return '';
}

/** { term, description }, { left, right }, { a, b }... as one line; '' when it is no pair. */
function pairText(value: Fields, join: string): string {
  const right = pick(value, RIGHT_NAMES);
  const left = pick(value, LEFT_NAMES);
  return left !== undefined && right !== undefined
    ? `${toText(left)}${join}${toText(right)}`
    : '';
}

/** A list of texts from a list, a line of text, or an object of texts. */
export function toTextList(value: unknown, split: RegExp = /\n|;|,/): string[] {
  let list: unknown[];
  if (Array.isArray(value)) list = value.flat();
  else if (typeof value === 'string') list = value.split(split);
  else if (isFields(value)) {
    const inner = pick(value, LIST_NAMES);
    if (Array.isArray(inner)) return toTextList(inner, split);
    list = Object.values(value).flat();
  } else list = [value];
  return list.map(toText).filter(Boolean);
}

/** Match pairs, always "Term - Description". */
export function toPairs(value: unknown): string[] {
  // The first " - " parts the two sides, so the term itself may not hold one.
  const join = (a: unknown, b: unknown) =>
    `${toText(a).replace(/\s+[-–—=]\s+/g, ' ')} - ${toText(b)}`;

  if (typeof value === 'string') return toTextList(value, /\n|;/);
  if (Array.isArray(value)) {
    // One pair on its own: ["CPU", "runs programs"] inside the list of pairs.
    return value
      .map((item) => {
        if (Array.isArray(item)) return item.length >= 2 ? join(item[0], item[1]) : toText(item[0]);
        if (!isFields(item)) return toText(item);
        const right = pick(item, RIGHT_NAMES);
        const left = pick(item, LEFT_NAMES);
        if (left !== undefined && right !== undefined) return join(left, right);
        const rest = Object.entries(item).filter(([k, v]) => !isCounter(k) && v != null);
        if (rest.length === 1) return join(rest[0][0], rest[0][1]);
        return rest.length >= 2 ? join(rest[0][1], rest[1][1]) : toText(item);
      })
      .filter(Boolean);
  }
  if (!isFields(value)) return toTextList(value);

  const left = pick(value, LEFT_NAMES);
  const right = pick(value, RIGHT_NAMES);
  if (Array.isArray(left) && Array.isArray(right)) return left.map((l, i) => join(l, right[i]));
  const inner = pick(value, LIST_NAMES);
  if (inner !== undefined && typeof inner === 'object') return toPairs(inner);
  return Object.entries(value).map(([term, description]) => join(term, description));
}

/** { "columnA": [...], "columnB": [...] } beside the text of a question. */
function toColumns(from: Fields): string[] {
  const left = pick(from, ['columna', 'left', 'terms']);
  const right = pick(from, ['columnb', 'right', 'descriptions', 'definitions', 'meanings']);
  return Array.isArray(left) && Array.isArray(right) ? toPairs({ left, right }) : [];
}

/** What to sort: names only, with the groups and the answer when they came along. */
function toSortItems(value: unknown): { items: string[]; groups: string[]; answer: string[] } {
  const items: string[] = [];
  const answer: string[] = [];
  const groups: string[] = [];
  const add = (item: unknown, group?: unknown) => {
    const name = toText(item);
    if (!name) return;
    items.push(name);
    const to = toText(group);
    if (!to) return;
    answer.push(`${name}: ${to}`);
    if (!groups.includes(to)) groups.push(to);
  };

  if (isFields(value) && Object.values(value).some(Array.isArray) && !pick(value, LIST_NAMES)) {
    // { "Input": ["mouse"], "Output": ["printer"] }
    for (const [group, list] of Object.entries(value))
      for (const item of Array.isArray(list) ? list : [list]) add(item, group);
  } else {
    const list = Array.isArray(value) ? value.flat() : toTextList(value);
    for (const item of list) {
      if (!isFields(item)) add(item);
      else {
        const group = pick(item, ['category', 'group', 'answer', 'belongsto']);
        const name = pick(item, [...TEXT_NAMES, 'term', 'thing']);
        if (name !== undefined) add(name, group);
        else add(toText(item));
      }
    }
  }
  return { items, groups, answer };
}

function toRows(value: unknown): string[][] {
  const rows = Array.isArray(value) ? value : isFields(value) ? Object.values(value) : [];
  // A single row may come without its outer list; "a | b" is a row in one line.
  const single =
    rows.length > 0 &&
    rows.every((r) => (typeof r !== 'object' || r === null) && !String(r).includes('|'));
  const all = single ? [rows] : rows;
  return all.map((row) => {
    if (Array.isArray(row)) return row.map(toText);
    if (isFields(row)) return Object.values(row).map(toText);
    return toText(row).split('|').map((c) => c.trim());
  });
}

/** A choice or a bank word; { label: "A", text: "router" } is "router". */
function toChoices(value: unknown): string[] {
  const texts = ['text', 'value', 'option', 'content', 'word', 'name', 'answer', 'label'];
  const plain = (o: unknown) => (isFields(o) ? (pick(o, texts) ?? o) : o);
  return toTextList(Array.isArray(value) ? value.flat().map(plain) : value);
}

/** Empty text for an answer that is not there, never "undefined". */
function toAnswer(given: unknown, type: QuestionType): string | string[] {
  const said = isFields(given)
    ? pick(given, type === 'mcq' ? ['letter', 'answer', 'correct'] : ['answer', 'correct'])
    : undefined;
  const value = said ?? given;
  if (type === 'true_false') {
    const word = toText(value);
    if (/^t(rue)?\.?$/i.test(word)) return 'True';
    if (/^f(alse)?\.?$/i.test(word)) return 'False';
    return word;
  }
  if (type === 'complete_paragraph') {
    // One word for each blank, in order.
    if (typeof value === 'string') return value.trim();
    return isFields(value) ? Object.values(value).map(toText) : toTextList(value);
  }
  if (Array.isArray(value)) return value.map(toText).filter(Boolean);
  if (isFields(value)) {
    const lines = Object.entries(value)
      .map(([k, v]) => [k, toText(v)])
      .filter(([, v]) => v);
    return lines.length === 1 && type !== 'classify' ? lines[0][1] : lines.map(([k, v]) => `${k}: ${v}`);
  }
  return toText(value);
}

const LINE_KINDS = ['flowchart', 'scratch_blocks', 'scratch_blocks_ai', 'makecode_blocks_ai'];

/** A picture spec as the one line the drawing code reads. */
function toSpec(value: unknown, kind: string): string {
  if (typeof value === 'string') return value;
  if (Array.isArray(value)) return value.map(toText).join(LINE_KINDS.includes(kind) ? '\n' : '; ');
  if (!isFields(value)) return toText(value);
  if (LINE_KINDS.includes(kind)) {
    const lines = Object.values(value).find(Array.isArray);
    if (lines) return toSpec(lines, kind);
  }
  return Object.entries(value)
    .map(([field, v]) => {
      const between = field === 'panels' ? ' | ' : ', ';
      if (Array.isArray(v))
        return `${field}: ${v
          .map((x) => {
            if (!isFields(x)) return toText(x);
            const cells = Object.values(x).map(toText);
            return field === 'data' && cells.length >= 2 ? `${cells[0]}=${cells[1]}` : toText(x);
          })
          .join(between)}`;
      if (isFields(v))
        return `${field}: ${Object.entries(v)
          .map(([k, x]) => `${k}=${toText(x)}`)
          .join(between)}`;
      return `${field}: ${toText(v)}`;
    })
    .join('; ');
}

function toImage(value: unknown): QuestionImage | undefined {
  if (!isFields(value)) return undefined;
  const kind = toText(value.kind).toLowerCase().replace(/[\s-]+/g, '_');
  const prompt = toSpec(value.prompt, kind);
  if (!kind || !(prompt.trim() || kind === 'wired_vs_wireless')) return undefined;
  return {
    kind: kind as ImageKind,
    prompt,
    alt: toText(value.alt) || 'Picture for this question',
    // Only a saved picture has these; a reply of the model never brings its own.
    ...(typeof value.svgData === 'string' && value.svgData ? { svgData: value.svgData } : {}),
    ...(typeof value.base64Data === 'string' && value.base64Data
      ? { base64Data: value.base64Data }
      : {}),
  };
}

const LEVELS = ['recall', 'apply', 'reason'] as const;
const MAX_ANSWER_LINES = 15;

/** A question with every field in its right type, whatever came in. */
export function cleanQuestion(raw: unknown, type: QuestionType): FlexibleQuestion {
  const from: Fields = isFields(raw) ? raw : { text: raw };
  const out: FlexibleQuestion = {
    number: Number(from.number) || 1,
    type,
    text: toText(from.text ?? from.question ?? from.statement),
    marks: Number(from.marks) || 1,
    answer: toAnswer(from.answer, type),
  };

  const options = toChoices(from.options);
  if (options.length) out.options = options;

  let categories = toTextList(from.categories);
  if (type === 'match') {
    // The pairs may sit in another field, or as two separate columns
    const pairs =
      [toPairs(from.items), toPairs(from.pairs), toColumns(from), toPairs(from.tableRows)].find(
        (found) => found.length
      ) ?? [];
    if (pairs.length) out.items = pairs;
  } else {
    const sort = toSortItems(from.items);
    if (sort.items.length) out.items = sort.items;
    if (!categories.length) categories = type === 'classify' ? sort.groups : [];
    if (type === 'classify' && !out.answer.length && sort.answer.length) out.answer = sort.answer;
  }
  if (categories.length) out.categories = categories;

  const headers = Array.isArray(from.tableHeaders)
    ? from.tableHeaders.map(toText)
    : toTextList(from.tableHeaders, /\n|;|,|\|/);
  if (headers.some(Boolean)) out.tableHeaders = headers;
  const rows = toRows(from.tableRows).filter((r) => r.length);
  if (rows.length && out.tableHeaders) out.tableRows = rows;

  const lines = Math.round(Number(from.answerLines));
  if (lines > 0) out.answerLines = Math.min(MAX_ANSWER_LINES, lines);

  const image = toImage(from.image);
  if (image) out.image = image;
  const idea = toText(from.idea);
  if (idea) out.idea = idea;
  const level = LEVELS.find((l) => l === toText(from.level).toLowerCase());
  if (level) out.level = level;
  const needsCheck = toText(from.needsCheck);
  if (needsCheck) out.needsCheck = needsCheck;
  return out;
}

/**
 * One match question was asked for and it came in several. No pair the model
 * wrote may be lost, so they are put together again.
 */
export function joinMatch(raw: unknown[]): FlexibleQuestion {
  const parts = raw.map((q) => cleanQuestion(q, 'match'));
  const items = parts.flatMap(
    // One pair for each question: the text is the term, the answer its meaning
    (q) => q.items ?? (q.text && q.answer.length ? toPairs([[q.text, q.answer]]) : [])
  );
  const withPairs = parts.find((q) => q.items);
  return {
    ...parts[0],
    text: withPairs?.text || 'Match each word in Column A with its meaning in Column B.',
    ...(items.length ? { items: [...new Set(items)] } : {}),
  };
}

/** Questions of a section, sent as a list or as { "A1": {...}, "A2": {...} }. */
export function toQuestionList(value: unknown): unknown[] {
  const list = Array.isArray(value) ? value : isFields(value) ? Object.values(value) : [];
  return list.filter((q) => q != null && q !== '');
}

/** Sections of a saved paper. Papers made before these checks may hold odd values. */
export function cleanSections(saved: unknown): PaperSection[] {
  return toQuestionList(saved).map((raw, i) => {
    const s = isFields(raw) ? raw : {};
    const questionType = (toText(s.questionType) || 'short_answer') as QuestionType;
    const count = Number(s.count) || 0;
    const marksEach = Number(s.marksEach) || 0;
    return {
      name: toText(s.name) || `Section ${String.fromCharCode(65 + i)}`,
      instructions: toText(s.instructions),
      questionType,
      count,
      marksEach,
      totalMarks: Number(s.totalMarks) || count * marksEach,
      questions: toQuestionList(s.questions).map((q, k) => {
        const type = (isFields(q) && toText(q.type)) || questionType;
        const clean = cleanQuestion(q, type as QuestionType);
        return isFields(q) && Number(q.number) ? clean : { ...clean, number: k + 1 };
      }),
    };
  });
}
