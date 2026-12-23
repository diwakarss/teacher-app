import { describe, it, expect, vi } from 'vitest';
import type {
  FlexibleQuestion,
  PaperSection,
  SectionConfig,
} from '@/lib/prompts/question-paper-prompt';
import { buildQuestionPaperPrompt } from '@/lib/prompts/question-paper-prompt';
import {
  buildRepairPrompt,
  buildReviewPrompt,
  reviewItems,
  type RepairPromptInput,
  type ReviewPromptInput,
} from '@/lib/prompts/question-paper-review-prompt';
import { readChapter, teachingText } from './chapter-source';
import { createChecker } from './checks';
import { thinkingMix } from './grade-level';
import { buildAnswerKey, questionsNeeded } from './layout';
import { matchColumns, splitPair } from './match-columns';
import { makeQuestionPaper, type PipelineInput, type PipelineSteps } from './pipeline';
import { isRepeat } from './similarity';

const CHAPTER = `A router passes information between the devices in a network and connects it to the internet.
A printer can be shared by many people.

[Visual Elements]
A router with three devices around it

[Key Facts]
A server stores files and shares them with other computers.

[Activities]
1. What is the job of a router?
2. Name three devices in your school network.

[Question Seeds]
Which device stores files for everyone?

---

Wi-Fi gets weaker when you are far from the router.`;

const q = (over: Partial<FlexibleQuestion>): FlexibleQuestion => ({
  number: 1,
  type: 'short_answer',
  text: 'Why did the lights in the hall go off?',
  marks: 1,
  answer: 'A fuse broke',
  level: 'reason',
  ...over,
});
const section = (config: SectionConfig, questions: FlexibleQuestion[]): PaperSection => ({
  name: 'Section A',
  instructions: '',
  questionType: config.questionType,
  count: config.count,
  marksEach: config.marksEach,
  totalMarks: config.count * config.marksEach,
  questions,
});
const SHORT: SectionConfig = { questionType: 'short_answer', count: 1, marksEach: 1 };
const reasons = (
  config: SectionConfig,
  questions: FlexibleQuestion[],
  earlier: FlexibleQuestion[] = []
) =>
  createChecker({
    grade: 'Grade 4',
    sections: [config],
    sources: [readChapter({ name: 'Networks', content: CHAPTER })],
    earlier,
  })
    .check([section(config, questions)])
    .map((p) => `${p.id}: ${p.reason}`)
    .join('\n');

describe('chapter source', () => {
  it("takes the book's exercises and the question seeds out of the teaching text", () => {
    const source = readChapter({ name: 'Networks', content: CHAPTER });
    const text = teachingText([source]);
    expect(source.pages).toHaveLength(2);
    expect(source.bookQuestions).toContain('What is the job of a router?');
    expect(source.bookQuestions).toContain('Which device stores files for everyone?');
    expect(text).toContain('A server stores files');
    expect(text).not.toContain('What is the job of a router?');
    expect(text).not.toContain('Which device stores files');
  });

  it('keeps every page of a long chapter, to the last one', () => {
    const content = Array.from(
      { length: 30 },
      (_, i) => `PAGE-${i + 1}. ${'Plants need water. '.repeat(400)}`
    ).join('\n\n---\n\n');
    const text = teachingText([readChapter({ name: 'Long', content })], 60_000);
    expect(new Set(text.match(/PAGE-\d+/g)).size).toBe(30);
    expect(text.length).toBeLessThan(63_000);
  });

  it('does not let a long chapter push out a short one', () => {
    const long = readChapter({ name: 'Long', content: 'x '.repeat(50_000) });
    const short = readChapter({ name: 'Short', content: 'All of this stays.' });
    expect(teachingText([long, short], 10_000)).toContain('All of this stays.');
  });

  it('reads a page that was saved as cut-off JSON', () => {
    const source = readChapter({
      name: 'x',
      content:
        '{"summary":"s","text_content":"Roots take in water.","key_facts":["Leaves make food."],"activities":["What do roots do?"],"question_seeds":["Name a part',
    });
    expect(source.pages[0]).toBe('Roots take in water.\nLeaves make food.');
    expect(source.bookQuestions).toEqual(['What do roots do?']);
  });
});

describe('repeats and copies', () => {
  it('finds the same question in other words', () => {
    expect(
      isRepeat(
        q({ text: 'What does a router do in a network?' }),
        q({ text: 'Write what a router does in a network.' })
      )
    ).toBe(true);
  });

  it('lets two different questions about one idea stand', () => {
    expect(
      isRepeat(
        q({
          text: 'The cafe is far from the router. Predict what happens to its Wi-Fi.',
          answer: 'It is weak',
        }),
        q({
          text: 'Dad moves the router behind a thick wall. Which room loses signal first?',
          answer: 'The study',
        })
      )
    ).toBe(false);
  });

  it('reads a blank with its answer when it compares', () => {
    const a = q({
      type: 'fill_blank',
      text: 'A ______ stores the files of the whole school.',
      answer: 'server',
    });
    const b = q({
      type: 'fill_blank',
      text: 'A server stores the ______ of the whole school.',
      answer: 'files',
    });
    expect(isRepeat(a, b)).toBe(true);
  });

  it("reports the book's own exercise, a lifted sentence and an earlier paper", () => {
    expect(reasons(SHORT, [q({ text: 'What is the job of the router?', answer: 'x' })])).toContain(
      "book's own exercises"
    );
    const lifted = q({
      type: 'fill_blank',
      text: 'A ______ stores files and shares them with other computers.',
      answer: 'server',
    });
    expect(reasons({ ...SHORT, questionType: 'fill_blank' }, [lifted])).toContain(
      'copies a sentence from the book'
    );
    const old = q({ text: 'Two laptops lose Wi-Fi at the far end of a train. Explain why.' });
    expect(
      reasons(
        SHORT,
        [q({ text: 'Explain why two laptops lose Wi-Fi at the far end of the train.' })],
        [old]
      )
    ).toContain('earlier paper');
  });

  it('reports the second of two repeated questions in one paper', () => {
    const text = 'A gardener waters a cactus every day and it dies. Explain why.';
    const out = reasons({ ...SHORT, count: 2 }, [
      q({ text }),
      q({ number: 2, text: 'Explain why a cactus dies when a gardener waters it every day.' }),
    ]);
    expect(out).toContain('A2: it repeats question A1');
    expect(out).not.toContain('A1:');
  });

  it('passes a fresh question', () => {
    expect(
      reasons(SHORT, [
        q({
          text: 'A hotel guest gets good Wi-Fi in the lobby but none in the garden. Suggest a reason.',
        }),
      ])
    ).toBe('');
  });
});

describe('answer checks', () => {
  it('needs one blank, and an answer that is not already in the sentence', () => {
    const type = { ...SHORT, questionType: 'fill_blank' as const };
    expect(
      reasons(type, [
        q({ type: 'fill_blank', text: 'The ______ joined the ______.', answer: 'cable' }),
      ])
    ).toContain('exactly one blank');
    expect(
      reasons(type, [
        q({
          type: 'fill_blank',
          text: 'Ravi plugs the cable in, so the ______ works.',
          answer: 'cable',
        }),
      ])
    ).toContain('already written');
  });

  it('needs the answer in the word bank, once', () => {
    const type: SectionConfig = { questionType: 'fill_blank_word_bank', count: 2, marksEach: 1 };
    const out = reasons(type, [
      q({
        type: 'fill_blank_word_bank',
        text: 'Maya speaks into a ______.',
        answer: 'microphone',
        options: ['microphone', 'speaker'],
      }),
      q({
        number: 2,
        type: 'fill_blank_word_bank',
        text: 'Grandpa turns a torch on with a ______.',
        answer: 'switch',
      }),
    ]);
    expect(out).toContain('A2: the answer "switch" is not in the word bank');
  });

  it('needs four different choices and a letter', () => {
    const type = { ...SHORT, questionType: 'mcq' as const };
    expect(
      reasons(type, [q({ type: 'mcq', options: ['A) one', 'B) one', 'C) two'], answer: 'one' })])
    ).toMatch(/4 choices[\s\S]*choices are the same[\s\S]*letter A, B, C or D/);
    expect(
      reasons(type, [
        q({
          type: 'mcq',
          options: ['None of the four lamps', 'Lamp one', 'Lamp two', 'Lamp three'],
          answer: 'A',
        }),
      ])
    ).toBe('');
    expect(
      reasons(type, [
        q({
          type: 'mcq',
          options: ['All of the above', 'Lamp one', 'Lamp two', 'Lamp three'],
          answer: 'A',
        }),
      ])
    ).toContain('not allowed');
  });

  it('does not accept a true or false section with one answer throughout', () => {
    const type: SectionConfig = { questionType: 'true_false', count: 3, marksEach: 1 };
    const items = [
      'A kite needs petrol to fly.',
      'Ice is hotter than steam.',
      'A snail runs faster than a horse.',
    ];
    expect(
      reasons(
        type,
        items.map((text, i) => q({ number: i + 1, type: 'true_false', text, answer: 'False' }))
      )
    ).toContain('every answer in this section is False');
  });

  it('catches a missing picture, an unused one and one that gives the answer', () => {
    expect(reasons(SHORT, [q({ text: 'Look at the diagram. Which lamp is on?' })])).toContain(
      'no picture'
    );
    const image = {
      kind: 'device_identification' as const,
      prompt: 'devices: printer, mouse; labels: names',
      alt: 'x',
    };
    expect(reasons(SHORT, [q({ text: 'Why do owls hunt after dark?', image })])).toContain(
      'never uses its picture'
    );
    expect(
      reasons(SHORT, [q({ text: 'Look at the picture. Name each device.', image })])
    ).toContain('prints the names');
  });
});

describe('match the following', () => {
  const items = [
    'CPU - runs programs',
    'RAM - holds work for now',
    'Wi-Fi - joins without a cable',
    'USB: joins with a cable',
  ];

  it('never prints an answer beside its question', () => {
    for (let n = 2; n <= 8; n++) {
      const pairs = Array.from({ length: n }, (_, i) => `term${i} - meaning${i}`);
      const { right } = matchColumns(pairs);
      expect(right.some((r, i) => r === `meaning${i}`)).toBe(false);
      expect([...right].sort()).toEqual(pairs.map((_, i) => `meaning${i}`));
    }
  });

  it('gives a key that leads from each term to its own meaning', () => {
    const { left, right, key } = matchColumns(items);
    key.split(', ').forEach((entry) => {
      const [n, letter] = entry.split('-');
      const [term, meaning] = splitPair(items[+n - 1]);
      expect(left[+n - 1]).toBe(term);
      expect(right[letter.charCodeAt(0) - 97]).toBe(meaning);
    });
  });

  it('splits at the dash between term and meaning, not inside a word', () => {
    expect(splitPair('Wi-Fi - radio signals')).toEqual(['Wi-Fi', 'radio signals']);
  });

  it('corrects the key of an older paper', () => {
    const config: SectionConfig = { questionType: 'match', count: 4, marksEach: 1 };
    const key = buildAnswerKey(
      [section(config, [q({ type: 'match', items, answer: '1-a, 2-b, 3-c, 4-d' })])],
      [{ questionNumber: 'A1', answer: '1-a, 2-b, 3-c, 4-d' }]
    );
    expect(key[0].answer).toBe(matchColumns(items).key);
  });
});

describe('prompts', () => {
  const input = {
    chaptersContent: [{ name: 'Networks', content: CHAPTER }],
    subjectName: 'Computing',
    grade: 'Grade 4',
    totalMarks: 10,
    duration: 30,
    difficulty: 'hard' as const,
    paperFormat: 'ct' as const,
    sections: [{ questionType: 'short_answer' as const, count: 10, marksEach: 1 }],
  };

  it('lists book exercises and earlier questions as things to avoid', () => {
    const prompt = buildQuestionPaperPrompt({
      ...input,
      earlierQuestions: ['Why is the lobby signal strong?'],
    });
    const avoid = prompt.slice(prompt.indexOf('Do NOT reuse'));
    expect(avoid).toContain('What is the job of a router?');
    expect(avoid).toContain('Why is the lobby signal strong?');
  });

  it('asks for more thinking when the paper is harder', () => {
    expect(thinkingMix('hard', 20).minReason).toBeGreaterThan(thinkingMix('medium', 20).minReason);
    expect(thinkingMix('hard', 20).maxRecall).toBeLessThan(thinkingMix('easy', 20).maxRecall);
    expect(buildQuestionPaperPrompt(input)).toContain('at least 4 must be reason');
  });

  it('hides closed answers from the reviewer', () => {
    const items = reviewItems([
      section({ questionType: 'mcq', count: 1, marksEach: 1 }, [
        q({ type: 'mcq', options: ['w', 'x', 'y', 'z'], answer: 'C' }),
      ]),
      section(SHORT, [q({ answer: 'OPEN-KEY' })]),
    ]);
    expect(items[0].setterAnswer).toBeUndefined();
    const prompt = buildReviewPrompt({ ...input, items });
    expect(prompt).toContain('B1: OPEN-KEY');
    expect(prompt).not.toMatch(/A1: C/);
  });

  it('counts one table as one question', () => {
    expect(questionsNeeded({ questionType: 'match', count: 5, marksEach: 1 })).toEqual({
      questions: 1,
      marks: 5,
    });
    expect(questionsNeeded({ questionType: 'classify', count: 5, marksEach: 1 })).toEqual({
      questions: 1,
      marks: 5,
    });
    expect(questionsNeeded({ questionType: 'short_answer', count: 5, marksEach: 2 })).toEqual({
      questions: 5,
      marks: 2,
    });
  });
});

describe('makeQuestionPaper', () => {
  const sections: SectionConfig[] = [
    { questionType: 'mcq', count: 1, marksEach: 1 },
    { questionType: 'short_answer', count: 2, marksEach: 1 },
  ];
  const input: PipelineInput = {
    chaptersContent: [{ name: 'Networks', content: CHAPTER }],
    subjectName: 'Computing',
    grade: 'Grade 4',
    totalMarks: 3,
    duration: 10,
    difficulty: 'easy',
    paperFormat: 'ct',
    sections,
    schoolName: 'PRIVATE SCHOOL',
    earlier: [],
  };
  const mcq = q({
    type: 'mcq',
    text: 'A baker prints a cake menu. Which device does she need?',
    options: ['printer', 'webcam', 'mouse', 'microphone'],
    answer: 'A',
  });
  const fresh = q({
    text: 'A zoo keeper cannot open the feeding list when one computer is off. Suggest a reason.',
  });
  const copied = q({
    number: 2,
    text: 'What is the job of the router?',
    answer: 'It joins devices',
  });
  const better = q({
    number: 2,
    text: 'A ferry has one router, and it falls into the sea. Describe what the passengers notice.',
    answer: 'No internet',
  });
  const paper = (second: FlexibleQuestion) =>
    JSON.stringify({
      name: 'Test',
      sections: [
        { instructions: 'Choose', questions: [mcq] },
        { instructions: 'Explain', questions: [fresh, second] },
      ],
    });
  const agree = async (r: ReviewPromptInput) =>
    JSON.stringify({
      questions: r.items.map((i) => ({
        id: i.id,
        answers: i.type === 'mcq' ? ['A'] : [],
        level: 'reason',
        suits: 'yes',
        problem: '',
      })),
    });
  const steps = (over: Partial<PipelineSteps>): PipelineSteps => ({
    write: vi.fn(async () => paper(better)),
    review: vi.fn(agree),
    repair: vi.fn(async () => '{"questions":{}}'),
    ...over,
  });

  it('returns a clean paper without a repair', async () => {
    const s = steps({});
    const { paper: out, report } = await makeQuestionPaper(input, s);
    expect(report).toEqual({ replaced: 0, reviewed: true, open: [] });
    expect(s.repair).not.toHaveBeenCalled();
    expect(out.answerKey.map((a) => a.answer)).toEqual([
      '(a) printer',
      'A fuse broke',
      'No internet',
    ]);
    expect(out.header.maxMarks).toBe(3);
    expect(out.header.schoolName).toBe('PRIVATE SCHOOL');
    expect(JSON.stringify(vi.mocked(s.write).mock.calls[0][0])).not.toContain('PRIVATE');
  });

  it('replaces only the copied question and has the new one solved again', async () => {
    const repair = vi.fn(async (r: RepairPromptInput) => {
      expect(r.broken.map((b) => b.id)).toEqual(['B2']);
      expect(buildRepairPrompt(r)).toContain("book's own exercises");
      return JSON.stringify({ questions: { B2: better } });
    });
    const s = steps({ write: vi.fn(async () => paper(copied)), repair });
    const { paper: out, report } = await makeQuestionPaper(input, s);
    expect(report.replaced).toBe(1);
    expect(report.open).toEqual([]);
    expect(out.sections[1].questions[1].text).toBe(better.text);
    expect(out.sections[0].questions[0].text).toBe(mcq.text);
    expect(vi.mocked(s.review).mock.calls[1][0].items.map((i) => i.id)).toEqual(['B2']);
  });

  it('catches a wrong key by solving the question', async () => {
    const review = vi.fn(async (r: ReviewPromptInput) =>
      (await agree(r)).replace('"answers":["A"]', '"answers":["B"]')
    );
    const { report, paper: out } = await makeQuestionPaper(input, steps({ review }));
    expect(report.open[0].reason).toContain('solving it gives "B"');
    expect(out.sections[0].questions[0].needsCheck).toContain('solving it gives');
  });

  it('marks what it cannot repair instead of hiding it', async () => {
    const s = steps({
      write: vi.fn(async () => paper(copied)),
      repair: vi.fn(async () => JSON.stringify({ questions: { B2: copied } })),
    });
    const { report, paper: out } = await makeQuestionPaper(input, s);
    expect(s.repair).toHaveBeenCalledTimes(2);
    expect(report.open.map((p) => p.id)).toEqual(['B2']);
    expect(out.sections[1].questions[1].needsCheck).toContain("book's own exercises");
  });

  describe('match the following has one pair for each mark', () => {
    const PAIRS = [
      'algorithm - the list of steps for making a sandwich',
      'program - what a toy robot follows after you load it',
      'precise - telling a friend exactly how many hops to take',
      'bug - the robot turns the wrong way at the tree',
      'loop - clapping your hands again and again',
    ];
    const match = (items: unknown, over = {}) => ({ type: 'match', text: 'Match each word.', items, answer: '', ...over });
    const make = (questions: unknown[], repairs: unknown[], marks = 5) => {
      const repair = vi.fn(async (r: RepairPromptInput) => {
        buildRepairPrompt(r);
        const next = repairs.shift();
        if (next === undefined) throw new Error('504');
        return JSON.stringify({ questions: { A1: next } });
      });
      const review = vi.fn(async (r: ReviewPromptInput) => (buildReviewPrompt(r), '{"questions":[]}'));
      const write = vi.fn(async () => JSON.stringify({ name: 'T', sections: [{ questions }] }));
      return makeQuestionPaper(
        { ...input, sections: [{ questionType: 'match', count: marks, marksEach: 1 }] },
        steps({ write, review, repair })
      ).then((r) => ({ ...r, repair, q: r.paper.sections[0].questions[0], n: r.paper.sections[0].questions[0].items?.length }));
    };

    it('asks for the exact number', () => {
      const prompt = buildQuestionPaperPrompt({ ...input, sections: [{ questionType: 'match', count: 5, marksEach: 1 }] });
      expect(prompt).toContain('EXACTLY 5 pairs');
    });
    it('puts pairs together that came as several questions', async () => {
      const split = await make([match(PAIRS.slice(0, 3)), match(PAIRS.slice(3))], []);
      expect([split.n, split.report.open]).toEqual([5, []]);
      const oneEach = await make(PAIRS.map((p) => ({ text: splitPair(p)[0], answer: splitPair(p)[1] })), []);
      expect(oneEach.q.items).toEqual(PAIRS);
    });
    it('reads pairs that sit in another field', async () => {
      const [left, right] = [0, 1].map((side) => PAIRS.map((p) => splitPair(p)[side]));
      for (const over of [{ pairs: PAIRS }, { columnA: left, columnB: right }, { tableRows: PAIRS.map(splitPair) }])
        expect((await make([match([], over)], [])).q.items).toEqual(PAIRS);
    });
    it('gets the missing pairs and keeps the good ones', async () => {
      for (const reply of [PAIRS.slice(3), PAIRS]) {
        const r = await make([match(PAIRS.slice(0, 3))], [match(reply)]);
        expect([...r.q.items!].sort()).toEqual([...PAIRS].sort());
        expect(r.report.open).toEqual([]);
        expect(r.repair.mock.calls[0][0].problems[0].reason).toContain('add 2 more');
      }
    });
    it('goes on asking when a try brings too few', async () => {
      const r = await make([match(PAIRS.slice(0, 3))], [match(PAIRS.slice(0, 3)), match([PAIRS[3]]), match(PAIRS.slice(0, 2)), match([PAIRS[4]])]);
      expect([r.n, r.report.open, r.repair.mock.calls.length]).toEqual([5, [], 4]);
    });
    it('never shows a short question as complete', async () => {
      const r = await make([match(PAIRS.slice(0, 3))], []);
      expect(r.repair).toHaveBeenCalledTimes(4);
      expect(r.report.open).toContainEqual(expect.objectContaining({ id: 'A1', missing: { have: 3, need: 5 } }));
      expect(r.q.needsCheck).toContain('only 3 of 5 pairs');
    });
    it('leaves out a term without a meaning and a pair too many', async () => {
      const r = await make([match([...PAIRS.slice(0, 2), 'robot', PAIRS[2], PAIRS[3]])], [], 3);
      expect(r.q.items).toEqual(PAIRS.slice(0, 3));
    });
  });

  it('does not repeat a question from an earlier paper', async () => {
    const s = steps({
      repair: vi.fn(async () =>
        JSON.stringify({
          questions: {
            B1: q({
              text: 'Predict what a farmer sees when a scarecrow loses its hat in the wind.',
            }),
          },
        })
      ),
    });
    const { paper: out } = await makeQuestionPaper({ ...input, earlier: [fresh] }, s);
    expect(vi.mocked(s.write).mock.calls[0][0].earlierQuestions).toEqual([fresh.text]);
    expect(out.sections[1].questions[0].text).toContain('scarecrow');
  });

  it('never prints a picture that cannot be drawn', async () => {
    const image = { kind: 'bar_chart' as const, prompt: 'title: T; data: A=many', alt: 'x' };
    const s = steps({
      write: vi.fn(async () =>
        paper({ ...better, text: 'Look at the bar chart. Which ferry is fullest?', image })
      ),
    });
    const { paper: out } = await makeQuestionPaper(input, s);
    expect(out.sections[1].questions[1].image).toBeUndefined();
    expect(out.sections[1].questions[1].needsCheck).toContain('cannot be drawn');
  });

  it('drops a free drawing that failed its check', async () => {
    const image = { kind: 'illustration' as const, prompt: 'scene: a ferry', alt: 'x' };
    const illustrate = vi.fn(async () => null);
    const s = steps({
      write: vi.fn(async () =>
        paper({ ...better, text: 'Look at the picture. What is missing from the ferry?', image })
      ),
      illustrate,
    });
    const { paper: out } = await makeQuestionPaper(input, s);
    expect(illustrate).toHaveBeenCalled();
    expect(out.sections[1].questions[1].image).toBeUndefined();
    expect(out.sections[1].questions[1].needsCheck).toBeTruthy();
  });

  it('says so when the answers were not solved a second time', async () => {
    const { report } = await makeQuestionPaper(
      input,
      steps({
        review: vi.fn(async () => {
          throw new Error('offline');
        }),
      })
    );
    expect(report.reviewed).toBe(false);
  });

  it('tries once more when the first reply is cut off', async () => {
    const write = vi
      .fn()
      .mockResolvedValueOnce('{"name": "Te')
      .mockResolvedValueOnce(paper(better));
    await makeQuestionPaper(input, steps({ write }));
    expect(write).toHaveBeenCalledTimes(2);
  });

  it('always has the number of questions and marks the teacher asked for', async () => {
    const short = JSON.stringify({
      name: 'Test',
      sections: [{ questions: [mcq, mcq, mcq] }, { questions: [fresh] }],
    });
    const { paper: out, report } = await makeQuestionPaper(
      input,
      steps({ write: vi.fn(async () => short) })
    );
    expect(out.sections.map((x) => x.questions.length)).toEqual([1, 2]);
    expect(report.open.map((p) => p.id)).toContain('B2');
  });
});
