// ---------------------------------------------------------------------------
// Second look at a finished paper. The reviewer solves the paper like a child,
// without seeing the closed answers; the code then compares.
// ---------------------------------------------------------------------------

import type { FlexibleQuestion, PaperSection } from './question-paper-prompt';
import {
  FRESHNESS_RULES,
  QUESTION_SHAPE,
  QUESTION_TYPE_LABELS,
  questionTypeExamples,
} from './question-paper-prompt';
import { PICTURE_GUIDE } from '@/lib/question-paper/picture-guide';
import { readChapter, teachingText, type ChapterInput } from '@/lib/question-paper/chapter-source';
import { toText } from '@/lib/question-paper/clean-reply';
import { gradeLevel, type ThinkingLevel } from '@/lib/question-paper/grade-level';
import { optionText, sectionLetter } from '@/lib/question-paper/layout';
import { matchColumns } from '@/lib/question-paper/match-columns';
import { answerText } from '@/lib/question-paper/similarity';
import type { Problem } from '@/lib/question-paper/checks';

export interface ReviewItem {
  id: string;
  type: FlexibleQuestion['type'];
  marks: number;
  question: string;
  picture?: string;
  /** Only for open questions, where the reviewer judges the setter's answer. */
  setterAnswer?: string;
}

/** Types with one right answer the code can compare by itself. */
export const CLOSED_TYPES: FlexibleQuestion['type'][] = [
  'fill_blank',
  'fill_blank_word_bank',
  'true_false',
  'mcq',
  'match',
  'complete_paragraph',
];

/** Exactly what the child sees, as text. */
export function reviewItems(sections: PaperSection[], only?: Set<string>): ReviewItem[] {
  return sections.flatMap((section, si) => {
    const bank = section.questions.find((q) => q.options?.length)?.options ?? [];
    return section.questions
      .map((q) => ({ q, id: `${sectionLetter(si)}${q.number}` }))
      .filter(({ id }) => !only || only.has(id))
      .map(({ q, id }): ReviewItem => {
        const parts = [q.text];
        if (q.type === 'mcq')
          parts.push((q.options ?? []).map((o, i) => `${'ABCD'[i]}) ${optionText(o)}`).join('\n'));
        if (q.type === 'fill_blank_word_bank' || q.type === 'complete_paragraph')
          parts.push(`Word bank: ${bank.join(', ')}`);
        if (q.type === 'match' && q.items?.length) {
          const { left, right } = matchColumns(q.items);
          parts.push(
            left.map((t, i) => `${i + 1}. ${t}`).join('\n'),
            right.map((t, i) => `${'abcdefghijklmnopqrstuvwxyz'[i]}. ${t}`).join('\n')
          );
        }
        if (q.type === 'classify')
          parts.push(
            `Groups: ${(q.categories ?? []).join(' | ')}`,
            `Sort: ${(q.items ?? []).join(', ')}`
          );
        if (q.tableHeaders?.length)
          parts.push(
            q.tableHeaders.join(' | '),
            ...(q.tableRows ?? []).map((r) =>
              (Array.isArray(r) ? r : Object.values(r))
                .map((c) => String(c ?? '') || '____')
                .join(' | ')
            )
          );
        return {
          id,
          type: q.type,
          marks: q.marks,
          question: parts.join('\n'),
          ...(q.image ? { picture: `${q.image.kind}: ${q.image.prompt}` } : {}),
          ...(CLOSED_TYPES.includes(q.type) ? {} : { setterAnswer: answerText(q.answer) }),
        };
      });
  });
}

export interface ReviewPromptInput {
  chaptersContent: ChapterInput[];
  subjectName: string;
  grade: string;
  items: ReviewItem[];
}

export function buildReviewPrompt(input: ReviewPromptInput): string {
  const grade = gradeLevel(input.grade);
  return `You check a ${input.subjectName} test paper for ${input.grade} (ages ${grade.ages}) before it is printed. Another examiner wrote it. Your job is to find mistakes, not to be kind.

## What the class was taught
${teachingText(input.chaptersContent.map(readChapter))}

## The paper
${input.items
  .map(
    (i) =>
      `### ${i.id} (${QUESTION_TYPE_LABELS[i.type]}, ${i.marks} mark${i.marks === 1 ? '' : 's'})\n${i.question}${i.picture ? `\n[Picture on the paper — ${i.picture}]` : ''}`
  )
  .join('\n\n')}

## The other examiner's answers to the open questions
${
  input.items
    .filter((i) => i.setterAnswer)
    .map((i) => `${i.id}: ${i.setterAnswer}`)
    .join('\n') || '(none)'
}

## Do this for every question
1. Solve it yourself first, using only what is taught and what is on the paper. For a picture, work from the fields given; the printed picture shows exactly those. Fields such as marker values, "reading", "times" and data values are NOT printed as numbers, except where the picture kind prints them.
2. Look for a second answer that a careful teacher would also have to accept.
3. For an open question, compare your answer with the other examiner's. Work out every number again.
4. Judge the level: is it recall (say a fact), apply (use an idea in a new situation) or reason (explain, compare, predict, find a mistake, combine ideas)?
5. Judge if it suits ages ${grade.ages}: the words, the numbers and the amount of work for the marks.

Return ONLY a JSON object, no markdown fences:
{ "questions": [ {
  "id": "A1",
  "answers": ["every answer a teacher must accept; for multiple choice the letter; for True or False the word; for matching one string like \\"1-c, 2-a\\"; for a paragraph the words in order"],
  "answerWrong": false,
  "level": "recall" | "apply" | "reason",
  "suits": "yes" | "too easy" | "too hard",
  "problem": ""
} ] }
- "answers": for an open question leave it as [].
- "answerWrong": true only if the other examiner's answer to an open question is wrong or incomplete.
- "problem": one short sentence if the question has a second right answer, cannot be answered from what was taught, gives its answer away, does not agree with its picture, or is unclear. Otherwise "". Do not report matters of taste.
Include every question, in order.`;
}

export interface ReviewVerdict {
  id: string;
  answers: string[];
  answerWrong: boolean;
  level?: ThinkingLevel;
  suits: string;
  problem: string;
}

/** The reviewer may say "no problem" with a word, null or false. */
const noProblem = (said: unknown) =>
  typeof said === 'boolean' || /^(none|no|nil|n\/?a|no problems?|ok|-)?\.?$/i.test(toText(said));

export function parseReview(response: string): ReviewVerdict[] | null {
  try {
    const json = response.match(/\{[\s\S]*\}/)?.[0];
    if (!json) return null;
    const found = (JSON.parse(json) as { questions?: unknown } | null)?.questions;
    if (!found || typeof found !== 'object') return null;
    // Sometimes sent as { "A1": {...} } in place of a list
    const list = (
      Array.isArray(found)
        ? found
        : Object.entries(found).map(([id, v]) => ({ id, ...(v as Record<string, unknown>) }))
    ) as Record<keyof ReviewVerdict, unknown>[];
    return list
      .filter((v) => v && typeof v === 'object' && toText(v.id))
      .map((v) => ({
        id: toText(v.id).toUpperCase(),
        answers: (Array.isArray(v.answers) ? v.answers : [v.answers]).map(toText).filter(Boolean),
        answerWrong: /^true$/i.test(toText(v.answerWrong)),
        level: (['recall', 'apply', 'reason'] as const).find(
          (l) => l === toText(v.level).toLowerCase()
        ),
        suits: toText(v.suits).toLowerCase() || 'yes',
        problem: noProblem(v.problem) ? '' : toText(v.problem),
      }));
  } catch {
    return null;
  }
}

export interface RepairPromptInput {
  chaptersContent: ChapterInput[];
  subjectName: string;
  grade: string;
  problems: Problem[];
  /** The questions to replace, as they stand. */
  broken: { id: string; question: FlexibleQuestion }[];
  /** One line for each question that stays. */
  kept: string[];
  earlierQuestions: string[];
  /** Word bank by section letter, where a section has one. */
  wordBanks: Record<string, string[]>;
}

export function buildRepairPrompt(input: RepairPromptInput): string {
  const grade = gradeLevel(input.grade);
  const types = [...new Set(input.broken.map((b) => b.question.type))];
  return `You are an experienced Cambridge Primary examiner. Some questions in a ${input.subjectName} test for ${input.grade} (ages ${grade.ages}) failed a check. Write a replacement for each one.

## Chapter text (teaching material, for ideas only)
${teachingText(input.chaptersContent.map(readChapter))}

${FRESHNESS_RULES}
- Language: ${grade.language}. No sentence longer than ${grade.maxSentenceWords} words. Numbers: ${grade.numbers}.

## Replace these
${input.broken
  .map(({ id, question }) => {
    const reasons = input.problems.filter((p) => p.id === id).map((p) => `  - ${p.reason}`);
    const bank = input.wordBanks[id.replace(/\d+$/, '')];
    const size =
      question.type === 'match'
        ? `\n"items" must have EXACTLY ${question.marks} pairs, one for each mark.`
        : '';
    return `### ${id}${size}\nWrong with it:\n${reasons.join('\n')}${bank ? `\nWord bank of the section: ${bank.join(', ')}. Use one of these words as the answer, one that no other question uses.` : ''}\n${JSON.stringify({ ...question, image: question.image ? { kind: question.image.kind, prompt: question.image.prompt, alt: question.image.alt } : undefined, needsCheck: undefined })}`;
  })
  .join('\n\n')}

## Questions that stay in the paper (do not repeat them)
${input.kept.map((k) => `- ${k}`).join('\n') || '(none)'}
${
  input.earlierQuestions.length
    ? `\n## Questions these children have already had (do not repeat them)\n${input.earlierQuestions
        .slice(0, 80)
        .map((q) => `- ${q.slice(0, 180)}`)
        .join('\n')}\n`
    : ''
}
## Format of each type
${types.map((t) => `- ${t}: ${questionTypeExamples(t)}`).join('\n')}

${PICTURE_GUIDE}

Keep the type, marks and number of each question. If only the answer was wrong, keep the question and correct the answer. If the same idea keeps failing, choose another idea from the chapter.

Return ONLY a JSON object, no markdown fences: { "questions": { "${input.broken[0]?.id ?? 'A1'}": <question>, ... } }
Each question:
${QUESTION_SHAPE}`;
}

/** New questions by id, still as the model sent them; the caller cleans each one. */
export function parseRepair(response: string): Record<string, unknown> | null {
  try {
    const json = response.match(/\{[\s\S]*\}/)?.[0];
    if (!json) return null;
    const found = (JSON.parse(json) as { questions?: unknown } | null)?.questions;
    if (!found || typeof found !== 'object') return null;
    const entries = Array.isArray(found)
      ? found.map((q) => [toText((q as { id?: unknown } | null)?.id), q] as const)
      : Object.entries(found);
    return Object.fromEntries(entries.map(([id, q]) => [id.toUpperCase(), q]));
  } catch {
    return null;
  }
}
