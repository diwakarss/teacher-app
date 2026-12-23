// ---------------------------------------------------------------------------
// Makes a question paper: write → check in code → second examiner solves it →
// replace what failed → check again. What still fails is marked for the teacher.
// ---------------------------------------------------------------------------
// No browser or network code here. The caller passes in how to ask the model,
// so the same steps run in the app and in tests.
// ---------------------------------------------------------------------------

import type {
  FlexibleQuestion,
  PaperSection,
  QuestionImage,
  QuestionPaperOutput,
  QuestionPaperPromptInput,
} from '@/lib/prompts/question-paper-prompt';
import { parseQuestionPaperResponse } from '@/lib/prompts/question-paper-prompt';
import {
  CLOSED_TYPES,
  parseRepair,
  parseReview,
  reviewItems,
  type RepairPromptInput,
  type ReviewPromptInput,
  type ReviewVerdict,
} from '@/lib/prompts/question-paper-review-prompt';
import { PictureError, generateSvgFromPrompt } from '@/lib/svg-generators';
import { readChapter } from './chapter-source';
import { createChecker, wordBank, type Problem } from './checks';
import { thinkingMix, type ThinkingLevel } from './grade-level';
import { buildAnswerKey, printedAnswer, questionsNeeded, sectionLetter } from './layout';
import { answerText, filledText, words } from './similarity';

export type Stage = 'writing' | 'checking' | 'improving';

export interface PipelineSteps {
  write(input: Omit<QuestionPaperPromptInput, 'schoolName'>): Promise<string>;
  review(input: ReviewPromptInput): Promise<string>;
  repair(input: RepairPromptInput): Promise<string>;
  /** Makes and looks at a free drawing. Resolves to null when no good one could be made. */
  illustrate?(image: QuestionImage, question: string): Promise<QuestionImage | null>;
  onStage?(stage: Stage): void;
}

export interface PipelineInput extends Omit<QuestionPaperPromptInput, 'earlierQuestions'> {
  earlier: FlexibleQuestion[];
}

export interface PaperReport {
  /** Questions replaced because a check failed. */
  replaced: number;
  /** false when the second examiner could not be reached. */
  reviewed: boolean;
  /** What the teacher must look at. */
  open: Problem[];
}

const MAX_REPAIR_ROUNDS = 2;
const MAX_ILLUSTRATIONS = 2;

/** One line that tells the model what a question was about. */
export function questionLine(q: FlexibleQuestion): string {
  if (q.type === 'match') return `Match: ${(q.items ?? []).join('; ')}`;
  if (q.type === 'classify') return `${q.text} (${(q.items ?? []).join(', ')})`;
  return filledText(q).replace(/\s+/g, ' ').trim();
}

function emptyQuestion(section: PaperSection, number: number, marks: number): FlexibleQuestion {
  return { number, type: section.questionType, text: '', marks, answer: '' };
}

/** Bring the model's reply to the exact shape the teacher asked for. */
function shapeSections(output: QuestionPaperOutput, input: PipelineInput): PaperSection[] {
  return input.sections.map((config, i) => {
    const given = output.sections[i];
    const need = questionsNeeded(config);
    const section: PaperSection = {
      name: config.customName || `Section ${sectionLetter(i)}`,
      instructions: given?.instructions ?? '',
      questionType: config.questionType,
      count: config.count,
      marksEach: config.marksEach,
      totalMarks: config.count * config.marksEach,
      questions: [],
    };
    section.questions = Array.from({ length: need.questions }, (_, k) => {
      const q = given?.questions?.[k];
      return q ? tidy(q, section, k + 1, need.marks) : emptyQuestion(section, k + 1, need.marks);
    });
    return section;
  });
}

function tidy(
  q: FlexibleQuestion,
  section: PaperSection,
  number: number,
  marks: number
): FlexibleQuestion {
  const out: FlexibleQuestion = {
    ...q,
    number,
    marks,
    type: section.questionType,
    text: String(q.text ?? '').trim(),
  };
  delete out.needsCheck;
  for (const key of ['options', 'items', 'categories', 'tableHeaders', 'tableRows'] as const) {
    if (!Array.isArray(out[key]) || out[key]!.length === 0) delete out[key];
  }
  if (!out.image?.kind || !(out.image.prompt || out.image.kind === 'wired_vs_wireless'))
    delete out.image;
  else
    out.image = {
      kind: out.image.kind,
      prompt: String(out.image.prompt ?? ''),
      alt: out.image.alt || 'Picture for this question',
    };
  return out;
}

/** The second examiner's findings, as problems the repair step can act on. */
function reviewProblems(sections: PaperSection[], verdicts: ReviewVerdict[]): Problem[] {
  const out: Problem[] = [];
  const byId = new Map(verdicts.map((v) => [v.id, v]));
  const same = (a: string, b: string) => words(a).join(' ') === words(b).join(' ');

  sections.forEach((section, si) =>
    section.questions.forEach((q) => {
      const id = `${sectionLetter(si)}${q.number}`;
      const v = byId.get(id);
      if (!v) return;
      if (v.level) q.level = v.level;
      if (v.problem) out.push({ id, reason: v.problem });
      if (v.answerWrong)
        out.push({ id, reason: 'the answer given is wrong or incomplete; work it out again' });
      if (v.suits === 'too hard')
        out.push({
          id,
          reason:
            'it is too hard for this class; keep the thinking, make the words or numbers simpler',
        });

      if (!CLOSED_TYPES.includes(q.type) || v.answers.length === 0) return;
      const ours = q.type === 'match' ? printedAnswer(q) : answerText(q.answer);
      if (q.type === 'mcq' || q.type === 'true_false') {
        const first = (s: string) =>
          s
            .trim()
            .replace(/^\(/, '')
            .match(q.type === 'mcq' ? /^[a-d]/i : /^\w+/)?.[0]
            .toLowerCase();
        if (v.answers.length > 1 && q.type === 'mcq')
          out.push({ id, reason: `more than one choice is right (${v.answers.join(', ')})` });
        else if (first(v.answers[0]) !== first(ours))
          out.push({
            id,
            reason: `the key says "${ours}", but solving it gives "${v.answers[0]}"`,
          });
      } else if (q.type === 'complete_paragraph' || q.type === 'match') {
        if (!same(v.answers.join(', '), ours))
          out.push({
            id,
            reason: `the key says "${ours}", but solving it gives "${v.answers.join(', ')}"`,
          });
      } else {
        // "store of food" is our "food" with more words, not a second answer.
        const holdsOurs = (a: string) =>
          ` ${words(a).join(' ')} `.includes(` ${words(ours).join(' ')} `);
        const others = v.answers.filter((a) => !same(a, ours) && !holdsOurs(a));
        if (!v.answers.some((a) => same(a, ours) || holdsOurs(a)))
          out.push({
            id,
            reason: `the key says "${ours}", but solving it gives "${v.answers.join(', ')}"`,
          });
        else if (others.length && !v.problem)
          out.push({
            id,
            reason: `"${others.join(', ')}" would also be right; change the sentence so that only "${ours}" fits`,
          });
      }
    })
  );
  return out;
}

/** Enough thinking in the paper? Picks recall questions to turn into harder ones. */
function levelProblems(
  sections: PaperSection[],
  difficulty: PipelineInput['difficulty'],
  alreadyBroken: Set<string>
): Problem[] {
  const all = sections.flatMap((s, si) =>
    s.questions.map((q) => ({ q, id: `${sectionLetter(si)}${q.number}` }))
  );
  const { maxRecall, minReason } = thinkingMix(difficulty, all.length);
  const at = (l: ThinkingLevel) => all.filter(({ q }) => q.level === l);
  const canChange = ({ q, id }: { q: FlexibleQuestion; id: string }) =>
    q.type !== 'define' && !alreadyBroken.has(id);

  const tooMuchRecall = Math.max(
    0,
    at('recall').filter(({ q }) => q.type !== 'define').length - maxRecall
  );
  const tooLittleReason = Math.max(0, minReason - at('reason').length);
  const candidates = [...at('recall').filter(canChange), ...at('apply').filter(canChange)];
  return candidates.slice(0, Math.max(tooMuchRecall, tooLittleReason)).map(({ id }, i) => ({
    id,
    reason:
      i < tooLittleReason
        ? 'the paper needs more reasoning; write one where the child explains, compares, predicts, or finds a mistake (a closed answer is fine)'
        : 'it only asks the child to remember a fact; make the child use the idea in a new situation',
  }));
}

/** Draws every picture that is not drawn yet; what cannot be drawn is a problem. */
async function drawPictures(sections: PaperSection[], steps: PipelineSteps): Promise<Problem[]> {
  const problems: Problem[] = [];
  let illustrations = 0;
  for (const [si, section] of sections.entries()) {
    for (const q of section.questions) {
      if (!q.image) continue;
      const id = `${sectionLetter(si)}${q.number}`;
      if (q.image.kind === 'illustration') {
        illustrations++;
        if (q.image.base64Data) continue;
        const made =
          illustrations <= MAX_ILLUSTRATIONS && steps.illustrate
            ? await steps.illustrate(q.image, q.text).catch(() => null)
            : null;
        if (made) q.image = made;
        else
          problems.push({
            id,
            reason:
              'no good drawing could be made for it; use another picture kind, or a question with no picture',
          });
        continue;
      }
      if (q.image.svgData) continue;
      try {
        q.image.svgData = generateSvgFromPrompt(q.image.kind, q.image.prompt);
      } catch (e) {
        if (!(e instanceof PictureError)) throw e;
        problems.push({ id, reason: `its picture cannot be drawn: ${e.message}` });
      }
    }
  }
  return problems;
}

export async function makeQuestionPaper(
  input: PipelineInput,
  steps: PipelineSteps
): Promise<{ paper: QuestionPaperOutput; report: PaperReport }> {
  // The school's name is printed by the app; the model never needs it.
  const { earlier, schoolName = '', ...promptInput } = input;
  const earlierQuestions = earlier.map(questionLine).filter(Boolean);

  steps.onStage?.('writing');
  const ask = async () =>
    parseQuestionPaperResponse(await steps.write({ ...promptInput, earlierQuestions }));
  // A reply that is cut off or badly formed gets one more try.
  const output = (await ask()) ?? (await ask());
  if (!output)
    throw new Error('The paper could not be read. Please try again, or ask for fewer questions.');

  const sections = shapeSections(output, input);
  const checker = createChecker({
    grade: input.grade,
    sections: input.sections,
    sources: input.chaptersContent.map(readChapter),
    earlier,
  });

  const report: PaperReport = { replaced: 0, reviewed: true, open: [] };
  // Findings of the second examiner stay until that question is replaced.
  let fromReview: Problem[] = [];
  let toReview: Set<string> | undefined;

  for (let round = 0; ; round++) {
    steps.onStage?.('checking');
    const problems = checker.check(sections);
    problems.push(...(await drawPictures(sections, steps)));

    // Solving a question we already know we must replace is wasted work.
    const broken = new Set(problems.map((p) => p.id));
    const items = reviewItems(sections, toReview).filter((i) => !broken.has(i.id));
    if (items.length > 0) {
      const verdicts = await steps
        .review({
          chaptersContent: input.chaptersContent,
          subjectName: input.subjectName,
          grade: input.grade,
          items,
        })
        .then(parseReview)
        .catch(() => null);
      if (verdicts) fromReview.push(...reviewProblems(sections, verdicts));
      else report.reviewed = false;
    }
    problems.push(...fromReview);
    if (round === 0)
      problems.push(
        ...levelProblems(sections, input.difficulty, new Set(problems.map((p) => p.id)))
      );

    const ids = [...new Set(problems.map((p) => p.id))];
    if (ids.length === 0 || round === MAX_REPAIR_ROUNDS) {
      report.open = problems;
      break;
    }

    steps.onStage?.('improving');
    const all = sections.flatMap((s, si) =>
      s.questions.map((q) => ({ id: `${sectionLetter(si)}${q.number}`, question: q }))
    );
    const wordBanks = Object.fromEntries(
      sections.flatMap((s, si) =>
        s.questionType === 'fill_blank_word_bank' && wordBank(s).length
          ? [[sectionLetter(si), wordBank(s)]]
          : []
      )
    );
    const fixes = await steps
      .repair({
        chaptersContent: input.chaptersContent,
        subjectName: input.subjectName,
        grade: input.grade,
        problems,
        broken: all.filter(({ id }) => ids.includes(id)),
        kept: all
          .filter(({ id }) => !ids.includes(id))
          .map(({ id, question }) => `${id}: ${questionLine(question)}`),
        earlierQuestions,
        wordBanks,
      })
      .then(parseRepair)
      .catch(() => null);
    if (!fixes) {
      report.open = problems;
      break;
    }

    toReview = new Set();
    for (const [si, section] of sections.entries()) {
      const bank = wordBank(section);
      section.questions = section.questions.map((old) => {
        const id = `${sectionLetter(si)}${old.number}`;
        if (!ids.includes(id) || !fixes[id]?.text) return old;
        toReview!.add(id);
        report.replaced++;
        const next = tidy(fixes[id], section, old.number, old.marks);
        // The bank belongs to the section; a replacement must not lose or change it.
        if (section.questionType === 'fill_blank_word_bank' && bank.length) {
          delete next.options;
          if (old.options?.length) next.options = bank;
        }
        return next;
      });
    }
    fromReview = fromReview.filter((p) => !toReview!.has(p.id));
  }

  // Last word: a wrong or missing picture is never printed, and every open point is shown.
  for (const [si, section] of sections.entries()) {
    for (const q of section.questions) {
      const id = `${sectionLetter(si)}${q.number}`;
      if (q.image && !q.image.svgData && !q.image.base64Data) delete q.image;
      const reasons = [...new Set(report.open.filter((p) => p.id === id).map((p) => p.reason))];
      if (reasons.length) q.needsCheck = reasons.join('; ');
    }
  }

  return {
    paper: {
      name: output.name,
      header: {
        schoolName,
        examType: input.paperFormat.toUpperCase(),
        grade: input.grade,
        subject: input.subjectName,
        duration: `${input.duration} minutes`,
        maxMarks: input.totalMarks,
        instructions: output.header?.instructions ?? [],
      },
      sections,
      answerKey: buildAnswerKey(sections),
    },
    report,
  };
}
