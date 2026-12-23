// The model is asked for text and sometimes sends a number, a list, an object
// or nothing. Whatever comes, the teacher gets a paper that opens and prints.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import type { PaperSection, QuestionType } from '@/lib/prompts/question-paper-prompt';
import { QUESTION_TYPE_LABELS } from '@/lib/prompts/question-paper-prompt';
import { buildRepairPrompt, buildReviewPrompt } from '@/lib/prompts/question-paper-review-prompt';
import { QuestionPaperPreview } from '@/components/generation/question-paper-preview';
import { PrintablePaper } from '@/components/generation/printable-paper';
import { exportToDocx } from '@/lib/docx-export';
import { formatQuestionPaperForPrint } from '@/lib/pdf-export';
import { questionPaperService } from '@/services/question-paper-service';
import type { QuestionPaper } from '@/lib/db/schema';
import { cleanQuestion, cleanSections, toPairs } from './clean-reply';
import { questionsNeeded } from './layout';
import { makeQuestionPaper, PaperError, type PipelineInput, type PipelineSteps } from './pipeline';

const TYPES = Object.keys(QUESTION_TYPE_LABELS) as QuestionType[];
const MISSING = Symbol('missing');
const ODD: [string, unknown][] = [
  ['a number', 7],
  ['zero', 0],
  ['true', true],
  ['false', false],
  ['null', null],
  ['a missing field', MISSING],
  ['empty text', ''],
  ['a line of text', 'mouse - moves the pointer, keyboard - types letters'],
  ['an empty list', []],
  ['a list of numbers', [1, 2, 3]],
  ['a list with holes', [null, 'mouse', undefined, 4, false]],
  ['a list of lists', [['mouse', 'moves the pointer'], ['keyboard', 'types letters']]],
  ['a list of objects', [{ term: 'mouse', description: 'moves the pointer' }, { a: 'key', b: 2 }]],
  ['an empty object', {}],
  ['an object of texts', { mouse: 'moves the pointer', keyboard: 'types letters' }],
  ['an object of lists', { Input: ['mouse'], Output: ['printer', 3] }],
  ['a deep object', { x: { y: [{ z: null }, { z: 'deep' }] } }],
];
const FIELDS = [
  'number', 'type', 'idea', 'level', 'text', 'marks', 'answer', 'answerLines',
  'options', 'items', 'categories', 'tableHeaders', 'tableRows', 'image',
];

/** A sound question of each type, before a field goes wrong. */
function good(type: QuestionType): Record<string, unknown> {
  const base = { number: 1, type, idea: 'devices', level: 'apply', marks: 1, answerLines: 2 };
  switch (type) {
    case 'fill_blank':
    case 'fill_blank_word_bank':
      return { ...base, text: 'Asha speaks into a ______ to sing.', options: ['microphone', 'mouse'], answer: 'microphone' };
    case 'complete_paragraph':
      return { ...base, text: 'Ravi types on a ______.', options: ['keyboard', 'mouse'], answer: ['keyboard'] };
    case 'true_false':
      return { ...base, text: 'A printer puts words on paper.', answer: 'True' };
    case 'mcq':
      return { ...base, text: 'Which one plays sound?', options: ['speaker', 'mouse', 'scanner', 'webcam'], answer: 'A' };
    case 'match':
      return { ...base, text: 'Match each word.', items: ['mouse - moves the pointer'], answer: '' };
    case 'classify':
      return { ...base, text: 'Sort these.', categories: ['Input', 'Output'], items: ['mouse', 'printer', 'webcam'], answer: ['mouse: Input'] };
    case 'comparison_table':
    case 'advantages_disadvantages':
      return { ...base, text: 'Fill the table.', tableHeaders: ['Tool', 'Use'], tableRows: [['mouse', '']], answer: ['pointing'] };
    case 'read_chart':
      return { ...base, text: 'Look at the bar chart. Which is most?', answer: 'Dog', image: { kind: 'bar_chart', prompt: 'title: Pets; data: Dog=8, Cat=6', alt: 'chart' } };
    default:
      return { ...base, text: 'Why did the lamp go off?', answer: 'The plug was out.' };
  }
}

function withOdd(type: QuestionType, field: string, value: unknown) {
  const question = good(type);
  if (value === MISSING) delete question[field];
  else question[field] = value;
  return question;
}

const input = (type: QuestionType): PipelineInput => ({
  chaptersContent: [{ name: 'Chapter 1', content: 'We use a mouse to point.\n\n[Activities]\n1. Name a device.' }],
  subjectName: 'ICT',
  grade: 'Grade 1',
  totalMarks: 1,
  duration: 30,
  difficulty: 'hard',
  paperFormat: 'ct',
  sections: [{ questionType: type, count: 1, marksEach: 1 }],
  earlier: [],
});
const reply = (question: unknown) =>
  JSON.stringify({ name: 'Test', sections: [{ instructions: 'Answer.', questions: [question] }] });
const steps = (over: Partial<PipelineSteps>): PipelineSteps => ({
  write: async () => reply(good('match')),
  review: async () => '{"questions":[]}',
  repair: async () => '{"questions":{}}',
  illustrate: async () => null,
  ...over,
});

/** Everything the rest of the app takes for granted. */
function expectRightTypes(sections: PaperSection[]) {
  const texts = (list: unknown) =>
    expect(Array.isArray(list) && list.every((x) => typeof x === 'string')).toBe(true);
  for (const section of sections) {
    expect(typeof section.instructions).toBe('string');
    for (const q of section.questions) {
      expect(typeof q.text).toBe('string');
      expect(typeof q.number).toBe('number');
      expect(typeof q.marks).toBe('number');
      if (typeof q.answer !== 'string') texts(q.answer);
      if (q.options) texts(q.options);
      if (q.items) texts(q.items);
      if (q.categories) texts(q.categories);
      if (q.tableHeaders) texts(q.tableHeaders);
      q.tableRows?.forEach(texts);
      if (q.answerLines !== undefined) expect(q.answerLines).toBeLessThanOrEqual(15);
      if (q.image) expect([typeof q.image.kind, typeof q.image.prompt, typeof q.image.alt]).toEqual(['string', 'string', 'string']);
    }
  }
  expect(JSON.stringify(sections)).not.toMatch(/\[object Object\]|\bundefined\b|\bNaN\b/);
}

describe('the live error of 23 December', () => {
  it('makes the paper when match pairs come as objects', async () => {
    const question = {
      ...good('match'),
      text: 'Match each tool with its job.',
      items: [
        { term: 'Mouse', description: 'points at things on the screen' },
        { term: 'Keyboard', description: 'puts letters into the computer' },
      ],
    };
    const { paper } = await makeQuestionPaper(
      { ...input('match'), sections: [{ questionType: 'match', count: 2, marksEach: 1 }] },
      steps({ write: async () => reply(question) })
    );
    expect(paper.sections[0].questions[0].items).toEqual([
      'Mouse - points at things on the screen',
      'Keyboard - puts letters into the computer',
    ]);
    expect(paper.answerKey[0].answer).toBe('1-b, 2-a');
  });
});

describe('match pairs in every form', () => {
  const expected = ['CPU - runs programs', 'RAM - keeps work open'];
  it.each([
    ['texts', ['CPU - runs programs', 'RAM - keeps work open']],
    ['lists', [['CPU', 'runs programs'], ['RAM', 'keeps work open']]],
    ['left and right', [{ left: 'CPU', right: 'runs programs' }, { left: 'RAM', right: 'keeps work open' }]],
    ['numbered columns', [{ id: 1, 'Column A': 'CPU', 'Column B': 'runs programs' }, { id: 2, 'Column A': 'RAM', 'Column B': 'keeps work open' }]],
    ['one key each', [{ CPU: 'runs programs' }, { RAM: 'keeps work open' }]],
    ['one object', { CPU: 'runs programs', RAM: 'keeps work open' }],
    ['two columns', { columnA: ['CPU', 'RAM'], columnB: ['runs programs', 'keeps work open'] }],
    ['a wrapped list', { pairs: [{ a: 'CPU', b: 'runs programs' }, { a: 'RAM', b: 'keeps work open' }] }],
    ['lines of text', 'CPU - runs programs\nRAM - keeps work open'],
  ])('%s', (_, given) => {
    expect(toPairs(given)).toEqual(expected);
  });
});

describe('meaning is kept, not only the type', () => {
  it('reads choices, bank words and answers sent as objects', () => {
    const mcq = cleanQuestion({ text: 'Which?', options: { A: 'speaker', B: 'mouse' }, answer: { letter: 'B', text: 'mouse' } }, 'mcq');
    expect([mcq.options, mcq.answer]).toEqual([['speaker', 'mouse'], 'B']);
    const labelled = cleanQuestion({ text: 'Which?', options: [{ label: 'A', text: 'speaker' }, { label: 'B', value: 'mouse' }] }, 'mcq');
    expect(labelled.options).toEqual(['speaker', 'mouse']);
    expect(cleanQuestion({ text: 'x', answer: false }, 'true_false').answer).toBe('False');
    expect(cleanQuestion({ text: '2 + 5 = ______', answer: 7 }, 'fill_blank').answer).toBe('7');
    expect(cleanQuestion({ text: 'x', answer: { a: 'It is dark', b: 'Use a lamp', c: 'Safe' } }, 'long_answer').answer).toEqual(['a: It is dark', 'b: Use a lamp', 'c: Safe']);
  });
  it('reads things to sort with their groups', () => {
    const byGroup = cleanQuestion({ text: 'Sort.', items: { Input: ['mouse'], Output: ['printer'] } }, 'classify');
    expect(byGroup).toMatchObject({ items: ['mouse', 'printer'], categories: ['Input', 'Output'], answer: ['mouse: Input', 'printer: Output'] });
    const each = cleanQuestion({ text: 'Sort.', items: [{ item: 'mouse', category: 'Input' }], categories: ['Input', 'Output'] }, 'classify');
    expect(each).toMatchObject({ items: ['mouse'], answer: ['mouse: Input'] });
  });
  it('reads picture fields sent as an object', async () => {
    const image = { kind: 'bar_chart', prompt: { title: 'Pets', data: [{ label: 'Dog', value: 8 }, { label: 'Cat', value: 6 }] } };
    expect(cleanQuestion({ text: 'x', image }, 'read_chart').image?.prompt).toBe('title: Pets; data: Dog=8, Cat=6');
  });
  it('leaves a sound question as it is', () => {
    for (const type of TYPES) {
      const { options, ...sound } = good(type);
      expect(cleanQuestion({ ...sound, ...(options ? { options } : {}) }, type)).toMatchObject(sound);
    }
  });
});

describe.each(TYPES)('%s with odd values', (type) => {
  const cases = FIELDS.flatMap((field) => ODD.map(([name, value]) => ({ field, name, value })));

  it('makes a paper from the first reply', async () => {
    for (const { field, value } of cases) {
      const { paper } = await makeQuestionPaper(
        input(type),
        steps({ write: async () => reply(withOdd(type, field, value)) })
      );
      expectRightTypes(paper.sections);
      expect(paper.sections[0].questions).toHaveLength(questionsNeeded(input(type).sections[0]).questions);
    }
  });

  it('makes a paper when a replacement is odd', async () => {
    for (const { field, value } of cases) {
      const { paper } = await makeQuestionPaper(
        input(type),
        steps({
          write: async () => reply({ ...good(type), text: '' }),
          review: async (r) => (buildReviewPrompt(r), '{"questions":[]}'),
          repair: async (r) => {
            buildRepairPrompt(r);
            return JSON.stringify({ questions: { A1: withOdd(type, field, value) } });
          },
        })
      );
      expectRightTypes(paper.sections);
    }
  });

  it('makes a paper when the second examiner answers oddly', async () => {
    for (const field of ['id', 'answers', 'answerWrong', 'level', 'suits', 'problem']) {
      for (const [, value] of ODD) {
        const verdict: Record<string, unknown> = { id: 'A1', answers: ['x'], level: 'apply', suits: 'yes', problem: '' };
        if (value === MISSING) delete verdict[field];
        else verdict[field] = value;
        const { paper } = await makeQuestionPaper(
          input(type),
          steps({
            write: async () => reply(good(type)),
            review: async () => JSON.stringify({ questions: [null, verdict] }),
          })
        );
        expectRightTypes(paper.sections);
      }
    }
  });

  describe('a saved paper', () => {
    beforeEach(() => {
      vi.stubGlobal('fetch', vi.fn(async () => new Response(new Uint8Array(32).fill(1))));
      URL.createObjectURL = vi.fn(() => 'blob:x');
      URL.revokeObjectURL = vi.fn();
      vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    });
    afterEach(() => {
      cleanup();
      vi.unstubAllGlobals();
      vi.restoreAllMocks();
    });

    it('opens, prints and exports', async () => {
      const questions = cases
        .filter(({ field }) => field !== 'number')
        .map(({ field, value }, i) => ({ ...withOdd(type, field, value), number: i + 1 }));
      const row = {
        id: '1', subjectId: 's', chapterIds: '["c"]', name: 'Old paper', totalMarks: 15, duration: 30,
        difficulty: 'medium', template: 'ct', createdAt: '', updatedAt: '',
        sections: JSON.stringify([{ name: 'Section A', questionType: type, count: 5, marksEach: 1, totalMarks: 5, questions }]),
        answerKey: JSON.stringify([{ questionNumber: 'A1', answer: 3 }, null]),
      } as QuestionPaper;
      const paper = questionPaperService.parsePaper(row);
      expectRightTypes(paper.parsedSections);

      const screen = render(<QuestionPaperPreview paper={paper} />).container.innerHTML;
      const printed = render(<PrintablePaper paper={paper} subjectName="ICT" className="1A" />).container.innerHTML;
      const pdf = formatQuestionPaperForPrint(
        { ...row, sections: paper.parsedSections }, true, paper.parsedAnswerKey
      );
      for (const html of [screen, printed, pdf]) expect(html).not.toMatch(/\[object Object\]|>undefined<|NaN/);

      const noPictures = paper.parsedSections.map((s) => ({ ...s, questions: s.questions.map((q) => ({ ...q, image: undefined })) }));
      await exportToDocx({ ...paper, sections: noPictures, answerKey: paper.parsedAnswerKey } as unknown as Parameters<typeof exportToDocx>[0]);
      expect(URL.createObjectURL).toHaveBeenCalled();
    });
  });
});

describe('a reply with the wrong outline', () => {
  const run = (text: string) => makeQuestionPaper(input('short_answer'), steps({ write: async () => text }));
  it.each([
    ['sections by letter', { name: 'T', sections: { A: { questions: { A1: good('short_answer') } } } }],
    ['one more wrapper', { paper: { name: 'T', sections: [{ questions: [good('short_answer')] }] } }],
    ['a null section', { name: 'T', sections: [null] }],
    ['questions as texts', { name: 'T', sections: [{ questions: ['Why is it dark?'] }] }],
    ['a list as the title', { name: ['T', 1], sections: [{ instructions: { x: 1 }, questions: [null, good('short_answer')] }] }],
  ])('%s', async (_, outline) => {
    const { paper } = await run(JSON.stringify(outline));
    expect(typeof paper.name).toBe('string');
    expectRightTypes(paper.sections);
  });
  it.each(['', 'null', '[]', '{}', '{"sections": 5}', 'I cannot do that.', '{"name": "T", "sections": ['])(
    'says so in plain words for %j',
    async (text) => {
      await expect(run(text)).rejects.toBeInstanceOf(PaperError);
    }
  );
  it('opens a saved paper that holds no list at all', () => {
    for (const [, saved] of ODD) expect(() => cleanSections(saved)).not.toThrow();
  });
});
