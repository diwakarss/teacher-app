// ---------------------------------------------------------------------------
// Chapter source: turns a saved chapter into (1) teaching text the paper is
// built from and (2) the book's own questions, which must never be reused.
// ---------------------------------------------------------------------------
// Scanned pages are saved as page text plus labelled blocks, e.g. [Activities]
// (the book's exercises) and [Question Seeds]. Feeding those blocks to the
// model as "chapter content" is what made papers repeat the book's questions.
// ---------------------------------------------------------------------------

export interface ChapterInput {
  name: string;
  content: string;
}

export interface ChapterSource {
  name: string;
  /** One entry per scanned page, without the book's exercises. */
  pages: string[];
  bookQuestions: string[];
}

/** Characters of teaching text sent to the model for a whole paper. */
export const TEACHING_TEXT_BUDGET = 90_000;

const PAGE_BREAK = /\n\s*---\s*\n/;
const BLOCK_LABEL = /^\[(Visual Elements|Key Facts|Activities|Question Seeds)\]$/i;
const LIST_MARK = /^\s*(?:[-•*]|\(?\d{1,2}[.)]|\(?[a-h][.)])\s+/i;
const EXERCISE_START =
  /^(name|list|write|define|explain|describe|give|state|draw|label|match|fill|circle|tick|choose|complete|find|identify|answer|sort|solve|calculate|discuss|compare|look at)\b/i;

function cleanLine(line: string): string {
  return line.replace(LIST_MARK, '').trim();
}

/** A page saved as raw JSON (the scan reply was cut off or badly formed). */
function pageFromRawJson(page: string): { text: string; questions: string[] } | null {
  if (!/"(text_content|question_seeds|activities)"\s*:/.test(page)) return null;

  const unquote = (s: string) =>
    s.replace(/\\n/g, '\n').replace(/\\"/g, '"').replace(/\\\\/g, '\\');
  const stringField = (key: string) => {
    const m = page.match(new RegExp(`"${key}"\\s*:\\s*"((?:[^"\\\\]|\\\\.)*)`));
    return m ? unquote(m[1]) : '';
  };
  const listField = (key: string) => {
    const start = page.search(new RegExp(`"${key}"\\s*:\\s*\\[`));
    if (start < 0) return [];
    const body = page.slice(page.indexOf('[', start) + 1);
    const nextField = body.search(/\]\s*,\s*"[a-z_]+"\s*:/);
    const list = nextField >= 0 ? body.slice(0, nextField) : body;
    return [...list.matchAll(/"((?:[^"\\]|\\.)*)"/g)].map((m) => unquote(m[1]));
  };

  const facts = listField('key_facts');
  const text = [stringField('text_content') || stringField('summary'), ...facts]
    .filter(Boolean)
    .join('\n');
  return { text, questions: [...listField('activities'), ...listField('question_seeds')] };
}

export function readChapter({ name, content }: ChapterInput): ChapterSource {
  const pages: string[] = [];
  const bookQuestions: string[] = [];

  for (const page of content.split(PAGE_BREAK)) {
    const raw = pageFromRawJson(page);
    if (raw) {
      if (raw.text.trim()) pages.push(raw.text.trim());
      bookQuestions.push(...raw.questions);
      continue;
    }

    const kept: string[] = [];
    let block = 'text';
    for (const line of page.split('\n')) {
      const label = line.trim().match(BLOCK_LABEL);
      if (label) {
        block = label[1].toLowerCase();
        if (block === 'key facts') kept.push('', 'Key facts:');
        if (block === 'visual elements') kept.push('', 'Pictures on the page:');
        continue;
      }
      if (block === 'activities' || block === 'question seeds') {
        if (line.trim()) bookQuestions.push(cleanLine(line));
        continue;
      }
      kept.push(line);
      // Exercises printed inside the page text stay readable for the model,
      // but we remember them so a copy can be caught.
      const text = cleanLine(line);
      if (
        block === 'text' &&
        (text.endsWith('?') || (LIST_MARK.test(line) && EXERCISE_START.test(text)))
      ) {
        bookQuestions.push(text);
      }
    }
    const text = kept
      .join('\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
    if (text) pages.push(text);
  }

  return { name, pages, bookQuestions: [...new Set(bookQuestions.filter((q) => q.length > 3))] };
}

/**
 * Teaching text for all chapters inside one budget. A chapter that is too long
 * gives up a little of every page, so its last pages are never dropped.
 */
export function teachingText(sources: ChapterSource[], budget = TEACHING_TEXT_BUDGET): string {
  const length = (s: ChapterSource) => s.pages.reduce((n, p) => n + p.length, 0);

  // Short chapters keep everything; what they leave over goes to the long ones.
  const share = new Map<ChapterSource, number>();
  let left = budget;
  [...sources]
    .sort((a, b) => length(a) - length(b))
    .forEach((s, i, all) => {
      const given = Math.min(length(s), Math.floor(left / (all.length - i)));
      share.set(s, given);
      left -= given;
    });

  return sources
    .map((s) => {
      const total = length(s);
      const ratio = total > 0 ? Math.min(1, share.get(s)! / total) : 1;
      const pages = s.pages.map((p) =>
        ratio === 1 ? p : p.slice(0, Math.floor(p.length * ratio))
      );
      return `### ${s.name}\n${pages.map((p, i) => `[Page ${i + 1}]\n${p}`).join('\n\n')}`;
    })
    .join('\n\n');
}
