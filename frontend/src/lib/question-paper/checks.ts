// ---------------------------------------------------------------------------
// Checks done in code on every question. A question that fails is replaced;
// asking the model nicely is not enough.
// ---------------------------------------------------------------------------

import type {
  FlexibleQuestion,
  PaperSection,
  SectionConfig,
} from '@/lib/prompts/question-paper-prompt';
import { IMAGE_QUESTION_TYPES } from '@/lib/prompts/question-paper-prompt';
import type { ChapterSource } from './chapter-source';
import { gradeLevel } from './grade-level';
import { optionText, questionsNeeded, sectionLetter } from './layout';
import { splitPair } from './match-columns';
import { answerText, buildRunIndex, copiesBook, isRepeat, isSameAsLine, words } from './similarity';

export interface Problem {
  /** Printed number, e.g. "B3". */
  id: string;
  reason: string;
  /** Fewer match pairs than marks: the question may not go out like this. */
  missing?: { have: number; need: number };
}

export interface CheckContext {
  grade: string;
  sections: SectionConfig[];
  sources: ChapterSource[];
  /** Questions from earlier papers. */
  earlier: FlexibleQuestion[];
}

const BLANK = /_{2,}/g;
const PICTURE_WORDS =
  /\b(picture|image|diagram|chart|graph|pictogram|flowchart|table above|shown|grid|clock|clocks|thermometer|number line|network|set-?ups?|form|blocks|script|code|program|cycle|chain|drawing|device [a-h]|look at|life cycle|tally)\b/i;
const BOOK_WORDS =
  /\b(in|from|on|of) (the|your) (book|textbook|chapter|lesson|page|text ?book|passage above)\b|\bpage \d+\b|\bas (you )?(learned|learnt|read) in\b/i;

const norm = (s: string) => words(s).join(' ');

/** Match the Following: one pair for each mark. */
function pairCountProblem(q: FlexibleQuestion, marks: number): Omit<Problem, 'id'> | null {
  const have = q.items?.length ?? 0;
  if (q.type !== 'match' || have === marks) return null;
  return have < marks
    ? {
        reason: `it has ${have} pairs, but ${marks} marks need ${marks}; keep the good pairs and add ${marks - have} more, so that "items" has exactly ${marks}`,
        missing: { have, need: marks },
      }
    : { reason: `it has ${have} pairs, but ${marks} marks need exactly ${marks}` };
}

function typeProblems(q: FlexibleQuestion, marks: number, bank: string[]): string[] {
  const out: string[] = [];
  const answer = answerText(q.answer).trim();
  const blanks = q.text.match(BLANK)?.length ?? 0;

  if (!q.text?.trim()) return ['the question is empty'];
  if (!answer && q.type !== 'match') out.push('there is no answer');

  switch (q.type) {
    case 'fill_blank':
    case 'fill_blank_word_bank':
      if (blanks !== 1)
        out.push(`there must be exactly one blank "______", but there are ${blanks}`);
      if (words(answer).length > 4)
        out.push('the answer to a blank must be a word or a short phrase');
      if (q.type === 'fill_blank_word_bank' && !bank.some((w) => norm(w) === norm(answer)))
        out.push(`the answer "${answer}" is not in the word bank`);
      if (answer && words(q.text.replace(BLANK, ' ')).join(' ').split(' ').includes(norm(answer)))
        out.push('the answer is already written in the sentence');
      break;
    case 'complete_paragraph': {
      const list = Array.isArray(q.answer) ? q.answer : answer.split(',');
      if (blanks !== marks) out.push(`the paragraph needs ${marks} blanks, but has ${blanks}`);
      if (list.length !== blanks) out.push('the number of answers and the number of blanks differ');
      for (const a of list)
        if (!bank.some((w) => norm(w) === norm(String(a))))
          out.push(`"${a}" is not in the word bank`);
      break;
    }
    case 'true_false':
      if (!/^(true|false)\b/i.test(answer)) out.push('the answer must be True or False');
      if (q.text.includes('?'))
        out.push('a true or false item must be a statement, not a question');
      break;
    case 'mcq': {
      const options = (q.options ?? []).map((o) => norm(optionText(o)));
      if (options.length !== 4)
        out.push(`there must be 4 choices, but there are ${options.length}`);
      if (new Set(options).size !== options.length) out.push('two choices are the same');
      if (!/^\(?[A-D]\b/i.test(answer)) out.push('the answer must be the letter A, B, C or D');
      if (options.some((o) => /^(all|none|both|neither) of (the above|these|them)$/.test(o)))
        out.push('"all of the above" and "none of the above" are not allowed');
      break;
    }
    case 'match': {
      const pairs = (q.items ?? []).map(splitPair);
      if (pairs.some(([a, b]) => !a || !b))
        out.push('every item must be written as "Term - Description"');
      if (
        new Set(pairs.map(([a]) => norm(a))).size !== pairs.length ||
        new Set(pairs.map(([, b]) => norm(b))).size !== pairs.length
      )
        out.push('two pairs share a term or a description');
      if (
        pairs.some(([a, b]) => a && norm(a).length > 3 && ` ${norm(b)} `.includes(` ${norm(a)} `))
      )
        out.push('a description contains its own term');
      break;
    }
    case 'classify': {
      if ((q.categories?.length ?? 0) < 2) out.push('there must be at least 2 groups');
      if ((q.items?.length ?? 0) < 3) out.push('there must be at least 3 things to sort');
      const key = norm(answer);
      const lost = (q.items ?? []).filter((i) => !` ${key} `.includes(` ${norm(i)} `));
      if (lost.length) out.push(`the answer does not say where ${lost.join(', ')} belongs`);
      break;
    }
    case 'comparison_table': {
      const cells = (q.tableRows ?? []).flat();
      if (!q.tableHeaders?.length || !cells.length) out.push('the table is missing');
      else if (
        !cells.some(
          (c) =>
            !String(c ?? '')
              .replace(/_/g, '')
              .trim()
        )
      )
        out.push('the table has no empty cells for the child to fill');
      break;
    }
  }
  return out;
}

function languageProblems(q: FlexibleQuestion, grade: string): string[] {
  const out: string[] = [];
  const level = gradeLevel(grade);
  const longest = Math.max(0, ...q.text.split(/[.!?:\n]+|\([a-h]\)/).map((s) => words(s).length));
  // A little room: the limit guides the writer, the check catches real trouble.
  if (longest > level.maxSentenceWords + 5)
    out.push(
      `a sentence has ${longest} words; the limit for this class is ${level.maxSentenceWords}`
    );
  if (BOOK_WORDS.test(q.text)) out.push('it sends the child to the book');
  return out;
}

export function pictureProblems(q: FlexibleQuestion): string[] {
  if (!q.image) {
    if (IMAGE_QUESTION_TYPES.includes(q.type))
      return ['this type needs a picture, and there is none'];
    if (
      /\b(look at|study|use) (the|this|these) (picture|image|diagram|chart|graph|pictogram|flowchart|grid|clock|thermometer|network|devices|drawing|form)\b|\b(picture|diagram|chart|image) (shows|below|above)\b/i.test(
        q.text
      )
    ) {
      return ['it sends the child to a picture, but there is no picture'];
    }
    return [];
  }
  const out: string[] = [];
  if (!PICTURE_WORDS.test(q.text))
    out.push('the question never uses its picture; mention the picture or leave it out');
  if (
    /labels\s*:\s*names/i.test(q.image.prompt) &&
    /\b(name|identify|label|what is) (the|each|this|these|device)/i.test(q.text)
  ) {
    out.push('the picture prints the names the child has to give');
  }
  if (
    q.image.kind === 'tally_chart' &&
    !/totals\s*:\s*(blank|hide|no)/i.test(q.image.prompt) &&
    /\b(how many|total)\b/i.test(q.text)
  ) {
    out.push('the picture prints the totals the child has to count; use "totals: blank"');
  }
  return out;
}

/** Word bank of the section a question belongs to (kept on its first question). */
export function wordBank(section: Pick<PaperSection, 'questions'>): string[] {
  return section.questions.find((q) => q.options?.length)?.options ?? [];
}

export interface Checker {
  /** Problems by question; the later of two repeated questions is the one reported. */
  check(sections: PaperSection[]): Problem[];
}

export function createChecker(context: CheckContext): Checker {
  // Building the index once keeps later rounds instant.
  const runs = buildRunIndex(
    context.sources.flatMap((s) => [...s.pages, ...s.bookQuestions]).join('\n')
  );
  const bookQuestions = context.sources.flatMap((s) => s.bookQuestions);

  return {
    check(sections) {
      const problems: Problem[] = [];
      const seen: { id: string; q: FlexibleQuestion }[] = [];

      sections.forEach((section, si) => {
        const config = context.sections[si];
        const need = questionsNeeded(config);
        const bank = wordBank(section);

        section.questions.forEach((q) => {
          const id = `${sectionLetter(si)}${q.number}`;
          const add = (reason: string) => problems.push({ id, reason });

          const count = pairCountProblem(q, need.marks);
          if (count) problems.push({ id, ...count });
          typeProblems(q, need.marks, bank).forEach(add);
          languageProblems(q, context.grade).forEach(add);
          pictureProblems(q).forEach(add);

          if (q.type !== 'define') {
            if (copiesBook(q, runs))
              add('it copies a sentence from the book; write it in a new situation');
            else if (bookQuestions.some((line) => isSameAsLine(q, line)))
              add(
                "it is one of the book's own exercises in other words; test the idea in a new way"
              );
          }
          if (context.earlier.some((old) => isRepeat(q, old)))
            add(
              'these children have had this question in an earlier paper; ask something different'
            );
          const twin = seen.find((s) => isRepeat(q, s.q));
          if (twin) add(`it repeats question ${twin.id} of this paper; test a different idea`);
          seen.push({ id, q });
        });

        if (config.questionType === 'true_false' && section.questions.length >= 3) {
          const answers = section.questions.map((q) => /^true/i.test(answerText(q.answer)));
          if (answers.every((a) => a === answers[0])) {
            problems.push({
              id: `${sectionLetter(si)}${section.questions.at(-1)!.number}`,
              reason: `every answer in this section is ${answers[0] ? 'True' : 'False'}; write one that is ${answers[0] ? 'False' : 'True'}`,
            });
          }
        }
        if (config.questionType === 'fill_blank_word_bank') {
          const used = new Map<string, string>();
          section.questions.forEach((q) => {
            const a = norm(answerText(q.answer));
            const id = `${sectionLetter(si)}${q.number}`;
            if (used.has(a))
              problems.push({
                id,
                reason: `the answer is the same as in ${used.get(a)}; use another word from the bank`,
              });
            else used.set(a, id);
          });
        }
      });
      return problems;
    },
  };
}
