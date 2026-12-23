// ---------------------------------------------------------------------------
// Paper layout facts shared by the prompt, the checks and every renderer.
// ---------------------------------------------------------------------------

import type {
  FlexibleQuestion,
  PaperSection,
  SectionConfig,
} from '@/lib/prompts/question-paper-prompt';
import { matchColumns } from './match-columns';
import { answerText } from './similarity';

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
export const sectionLetter = (i: number) => LETTERS[i] ?? `S${i + 1}`;

/**
 * Some types are one question worth all the section's marks ("match" 5 x 1 is
 * one table with five pairs), whatever way the teacher entered the count.
 */
export function questionsNeeded(s: Pick<SectionConfig, 'questionType' | 'count' | 'marksEach'>): {
  questions: number;
  marks: number;
} {
  const total = s.count * s.marksEach;
  const alwaysOne = s.questionType === 'match' || s.questionType === 'complete_paragraph';
  const oneTable =
    s.marksEach === 1 && (s.questionType === 'classify' || s.questionType === 'comparison_table');
  return alwaysOne || oneTable
    ? { questions: 1, marks: total }
    : { questions: s.count, marks: s.marksEach };
}

/** "A) RAM" and "(a) RAM" become "RAM"; the page prints its own letters. */
export function optionText(option: string): string {
  return option.replace(/^\s*(?:\(?[A-Da-d][.)]\)?|\([A-Da-d]\))\s+/, '').trim();
}

export function printedAnswer(q: FlexibleQuestion): string {
  if (q.type === 'match' && q.items?.length) return matchColumns(q.items).key;
  if (q.type === 'mcq') {
    const given = answerText(q.answer).trim();
    const letter = given.match(/^\(?([A-Da-d])\b/)?.[1].toUpperCase();
    // "A keyboard" may be the choice itself, not the letter A.
    const byText = (q.options ?? []).findIndex(
      (o) => optionText(o).toLowerCase() === given.toLowerCase()
    );
    const at = byText >= 0 ? byText : letter ? 'ABCD'.indexOf(letter) : -1;
    if (at >= 0 && q.options?.[at]) return `(${'abcd'[at]}) ${optionText(q.options[at])}`;
  }
  return answerText(q.answer);
}

/** The key is always worked out from the questions, so the two cannot disagree. */
export function buildAnswerKey(
  sections: PaperSection[],
  saved: Array<{ questionNumber: string; answer: string }> = []
): Array<{ questionNumber: string; answer: string }> {
  const old = new Map(saved.map((a) => [a.questionNumber, a.answer]));
  return sections.flatMap((s, i) =>
    s.questions.map((q) => {
      const questionNumber = `${sectionLetter(i)}${q.number}`;
      return { questionNumber, answer: printedAnswer(q) || old.get(questionNumber) || '' };
    })
  );
}
