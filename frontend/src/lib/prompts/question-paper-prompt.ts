// ---------------------------------------------------------------------------
// Question Paper Generation — Flexible Section Builder
// ---------------------------------------------------------------------------
// Supports CT (Cycle Test), MTPT (Mid-Term Progression Test), and
// FTPT (Final Term Progression Test) formats used at DPS Bangalore East
// (Cambridge curriculum, Grades 2-4).
// ---------------------------------------------------------------------------

import { toQuestionList, toText } from '@/lib/question-paper/clean-reply';
import { PICTURE_GUIDE } from '@/lib/question-paper/picture-guide';
import { readChapter, teachingText } from '@/lib/question-paper/chapter-source';
import { questionsNeeded } from '@/lib/question-paper/layout';
import { gradeLevel, thinkingMix, type ThinkingLevel } from '@/lib/question-paper/grade-level';

// ── Question types derived from real sample papers ──────────────────────────

export type QuestionType =
  | 'define'                    // "Define the following"
  | 'fill_blank'               // "Fill in the blanks"
  | 'fill_blank_word_bank'     // "Fill in the blanks using the word bank"
  | 'true_false'               // "Write True or False"
  | 'complete_paragraph'       // "Complete the paragraph using the word bank"
  | 'classify'                 // "Classify / Sort into categories"
  | 'comparison_table'         // "Complete the comparison table"
  | 'match'                    // "Match the following"
  | 'short_answer'             // 2-3 sentence answers
  | 'long_answer'              // Paragraph / multi-part answers
  | 'advantages_disadvantages' // "Write advantages and disadvantages"
  | 'mcq'                      // Multiple choice (kept for backward compat)
  // Image-dependent question types (Phase 2)
  | 'read_pictogram'           // "Read the pictogram and answer"
  | 'read_chart'               // "Read the bar chart and answer"
  | 'read_scratch'             // "Look at the Scratch code and answer"
  | 'debug_scratch'            // "Find the bug in the Scratch code"
  | 'grid_trace';              // "Trace the algorithm on the grid"

export const QUESTION_TYPE_LABELS: Record<QuestionType, string> = {
  define: 'Define',
  fill_blank: 'Fill in the Blanks',
  fill_blank_word_bank: 'Fill in the Blanks (Word Bank)',
  true_false: 'True or False',
  complete_paragraph: 'Complete the Paragraph',
  classify: 'Classify / Sort',
  comparison_table: 'Comparison Table',
  match: 'Match the Following',
  short_answer: 'Short Answer',
  long_answer: 'Long Answer',
  advantages_disadvantages: 'Advantages & Disadvantages',
  mcq: 'Multiple Choice',
  read_pictogram: 'Read the Pictogram',
  read_chart: 'Read the Chart',
  read_scratch: 'Read Scratch Code',
  debug_scratch: 'Debug Scratch Code',
  grid_trace: 'Grid Trace',
};

// ── Image support ───────────────────────────────────────────────────────────

export type ImageKind =
  // Drawn by our own code from the values in the prompt
  | 'pictogram'
  | 'bar_chart'
  | 'number_line'
  | 'tally_chart'
  | 'scale'                   // Thermometer
  | 'clock'
  | 'fraction'
  | 'scratch_blocks'
  | 'grid_path'
  | 'flowchart'
  | 'chain'                   // Food chain, life cycle, water cycle...
  | 'network_diagram'
  | 'microbit_device'
  | 'device_identification'
  | 'standalone_vs_networked' // Two to four set-ups side by side
  | 'electronic_form'
  // Older kinds, still found in saved papers; drawn by the same code
  | 'network_diagram_labeled'
  | 'wired_vs_wireless'
  | 'makecode_blocks_ai'
  | 'scratch_blocks_ai'
  // Made by the image model, then looked at before use
  | 'illustration';

export interface QuestionImage {
  kind: ImageKind;
  prompt: string;             // What to generate (data spec for SVG, text prompt for AI)
  svgData?: string;           // Filled client-side for kinds our code draws
  base64Data?: string;        // Filled by the image model (illustration)
  alt: string;                // Accessibility / print alt text
}

/** Question types that always require an image */
export const IMAGE_QUESTION_TYPES: QuestionType[] = [
  'read_pictogram', 'read_chart', 'read_scratch', 'debug_scratch', 'grid_trace',
];

// ── Flexible question shape ─────────────────────────────────────────────────

export interface FlexibleQuestion {
  number: number;
  type: QuestionType;
  text: string;
  marks: number;
  // Type-specific optional fields
  options?: string[];         // MCQ choices OR word bank words
  items?: string[];           // Match pairs, classify items
  categories?: string[];      // Column headers for classify
  tableHeaders?: string[];    // For comparison / T-F / advantages tables
  tableRows?: string[][];     // Table body rows
  answerLines?: number;       // Blank lines to leave for student answer
  answer: string | string[];  // Answer key (string or array for tables)
  // Image support (Phase 2)
  image?: QuestionImage;      // Optional image for this question
  // Set while the paper is made and checked
  idea?: string;              // The one chapter idea this question tests
  level?: ThinkingLevel;      // recall / apply / reason
  needsCheck?: string;        // Shown to the teacher, never printed
}

// ── Section model ───────────────────────────────────────────────────────────

export interface PaperSection {
  name: string;               // "Section A" or custom label
  instructions: string;
  questionType: QuestionType;
  count: number;
  marksEach: number;
  totalMarks: number;         // count * marksEach
  questions: FlexibleQuestion[];
}

// ── Paper output ────────────────────────────────────────────────────────────

export interface QuestionPaperOutput {
  name: string;
  header: {
    schoolName: string;
    examType: string;         // CT / MTPT / FTPT
    grade: string;
    subject: string;
    duration: string;
    maxMarks: number;
    instructions: string[];
  };
  sections: PaperSection[];
  answerKey: Array<{
    questionNumber: string;   // "A1", "B2", etc.
    answer: string;
  }>;
}

// ── Paper format presets ────────────────────────────────────────────────────

export type PaperFormat = 'ct' | 'mtpt' | 'ftpt' | 'custom';

export interface PaperFormatPreset {
  label: string;
  description: string;
  defaultMarks: number;
  defaultDuration: number;    // minutes
  suggestedSections: Array<{
    questionType: QuestionType;
    count: number;
    marksEach: number;
  }>;
}

export const PAPER_FORMAT_PRESETS: Record<PaperFormat, PaperFormatPreset> = {
  ct: {
    label: 'Cycle Test (CT)',
    description: '10-20 marks, 25-45 min — short periodic assessment',
    defaultMarks: 15,
    defaultDuration: 30,
    suggestedSections: [
      { questionType: 'fill_blank', count: 5, marksEach: 1 },
      { questionType: 'true_false', count: 5, marksEach: 1 },
      { questionType: 'short_answer', count: 5, marksEach: 1 },
    ],
  },
  mtpt: {
    label: 'Mid-Term Progression Test (MTPT)',
    description: '20-30 marks, 45-60 min — mid-term assessment',
    defaultMarks: 25,
    defaultDuration: 45,
    suggestedSections: [
      { questionType: 'fill_blank_word_bank', count: 5, marksEach: 1 },
      { questionType: 'true_false', count: 5, marksEach: 1 },
      { questionType: 'match', count: 5, marksEach: 1 },
      { questionType: 'short_answer', count: 5, marksEach: 1 },
      { questionType: 'define', count: 5, marksEach: 1 },
    ],
  },
  ftpt: {
    label: 'Final Term Progression Test (FTPT)',
    description: '15-20 marks, 30 min — Cambridge end-of-term format',
    defaultMarks: 20,
    defaultDuration: 30,
    suggestedSections: [
      { questionType: 'fill_blank_word_bank', count: 5, marksEach: 1 },
      { questionType: 'true_false', count: 5, marksEach: 1 },
      { questionType: 'classify', count: 1, marksEach: 5 },
      { questionType: 'short_answer', count: 5, marksEach: 1 },
    ],
  },
  custom: {
    label: 'Custom',
    description: 'Build your own paper from scratch',
    defaultMarks: 20,
    defaultDuration: 30,
    suggestedSections: [
      { questionType: 'short_answer', count: 5, marksEach: 1 },
    ],
  },
};

// ── Section builder input (what the teacher configures) ─────────────────────

export interface SectionConfig {
  questionType: QuestionType;
  count: number;
  marksEach: number;
  customName?: string;        // Override "Section A" etc.
}

export interface QuestionPaperPromptInput {
  chaptersContent: { name: string; content: string }[];
  subjectName: string;
  grade: string;
  totalMarks: number;
  duration: number;           // minutes
  difficulty: 'easy' | 'medium' | 'hard' | 'mixed';
  paperFormat: PaperFormat;
  sections: SectionConfig[];
  schoolName?: string;
  /** Questions from earlier papers of this subject, newest first. */
  earlierQuestions?: string[];
}

// ── Prompt builder ──────────────────────────────────────────────────────────

const SECTION_LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

export function questionTypeExamples(type: QuestionType): string {
  switch (type) {
    case 'define':
      return `"Define [term]." Choose the terms that matter most in the chapter. Answer: a 1-2 sentence definition in a child's words. "answerLines": 2.`;
    case 'fill_blank':
      return `One sentence with exactly one blank written "______". The sentence describes a new situation, and only one word can fill the blank. If two words could fit, change the sentence. Answer: that word.`;
    case 'fill_blank_word_bank':
      return `Exactly one blank "______" in each question. Put the same word bank in "options" of the FIRST question: every answer once, plus 1-2 wrong words that a careless child would choose. No answer is used twice. Answer: the word from the bank.`;
    case 'true_false':
      return `A statement about a new situation that is clearly true or clearly false. Build false ones from mistakes children really make, never by just adding "not". Use both True and False across the section, in no pattern. "answerLines": 0. Answer: "True" or "False".`;
    case 'complete_paragraph':
      return `One short new story or report with several blanks "______" (one for each mark). "options" has the word bank with 1-2 extra words. Answer: array of words in order.`;
    case 'classify':
      return `"categories" lists 2-3 group names. "items" lists the things to sort, one for each mark, with at least one that makes the child think. Each item belongs to one group only. "answer" is an array of "item: category".`;
    case 'comparison_table':
      return `"tableHeaders" lists the column names. "tableRows" has the rows with "" in each cell the child fills in (one for each mark). Answer: array of the missing cells, in reading order.`;
    case 'match':
      return `ONE question for the whole section. "items" is an array of right pairs "Term - Description" (one for each mark). Our program mixes Column B and makes the key, so write the pairs in the right order. No description may fit two terms. Write descriptions in new words, or as short situations. If the chapter has few key words, make the other pairs from its actions, examples, steps or rules. "answer": "".`;
    case 'short_answer':
      return `Needs 1-3 sentences, or a short worked answer. Give the child a situation, a mistake to put right, a choice to explain or something to work out. Avoid "What is...?". "answerLines": 2-3. The answer says what earns each mark.`;
    case 'long_answer':
      return `A situation with parts (a), (b), (c) that get harder. Show marks for each part in the text. "answerLines": 6. The answer says what earns each mark.`;
    case 'advantages_disadvantages':
      return `About one choice in a real situation. "tableHeaders": ["Advantages", "Disadvantages"], "tableRows": blank rows. Answer: array of points that earn marks.`;
    case 'mcq':
      return `"options" is 4 choices without letters in front. Exactly one is right. The wrong ones come from real mistakes and are about as long as the right one. Answer: the letter A, B, C or D.`;
    case 'read_pictogram':
      return `Carries a "pictogram" picture with new data. Ask 2-3 parts that use the key: compare, find a total or a difference, or decide if a claim is right. "answerLines": 4.`;
    case 'read_chart':
      return `Carries a "bar_chart" picture with new data. Ask 2-3 parts: read the scale, compare, combine bars, or judge a claim. "answerLines": 4.`;
    case 'read_scratch':
      return `Carries a "scratch_blocks" picture. Ask what the code does, what changes if one number changes, or how many times something happens. "answerLines": 3.`;
    case 'debug_scratch':
      return `Carries a "scratch_blocks" picture with exactly one mistake. The text says what the program should do. The child finds the mistake and corrects it. Do not say where it is. "answerLines": 2.`;
    case 'grid_trace':
      return `Carries a "grid_path" picture. The child writes, follows or corrects steps on the grid. "answerLines": 4.`;
  }
}

export const QUESTION_SHAPE = `{
  "number": 1,
  "type": "the section's type",
  "idea": "the one chapter idea it tests, 2-6 words",
  "level": "recall" | "apply" | "reason",
  "text": "Question text",
  "marks": 1,
  "answer": "The answer",
  "answerLines": 2,
  "options": [], "items": [], "categories": [], "tableHeaders": [], "tableRows": [[]],
  "image": { "kind": "", "prompt": "", "alt": "" }
}
Always give number, type, idea, level, text, marks and answer. Leave out every other field the type does not need.`;

const LEVEL_GUIDE = `- recall: say a fact or word from the chapter.
- apply: use an idea in a situation the book does not show.
- reason: explain why, compare, predict, find and fix a mistake, use two ideas together, or judge if someone is right.`;

export const FRESHNESS_RULES = `## New questions, not the book's
- Read the chapter for its IDEAS. Then put the book aside and write each question yourself.
- Never copy or lightly change a sentence, example, name or exercise from the chapter. Six or more words in a row from the book is a copy.
- Give each question its own fresh setting a child of this age knows (home, market, sport, school event, journey, garden, a friend's mistake). Do not reuse a setting inside the paper.
- Each question tests a different idea, or the same idea in a clearly different way. Two questions must never have the same point.
- Cover the whole chapter from first page to last, not only the beginning.
- Everything needed to answer must come from the chapter's ideas or from the question itself. New situation, no new facts.`;

/** Questions the paper must stay away from, cut to a size that fits. */
function avoidList(title: string, questions: string[], limit: number): string {
  if (questions.length === 0) return '';
  const lines = questions.slice(0, limit).map((q) => `- ${q.replace(/\s+/g, ' ').slice(0, 180)}`);
  return `### ${title}\n${lines.join('\n')}`;
}

const DIFFICULTY_GUIDE: Record<QuestionPaperPromptInput['difficulty'], string> = {
  easy: 'Mostly basic recall and simple use of ideas, with a few questions that stretch.',
  medium: 'A challenging class test for an international school: more use of ideas than recall.',
  hard: 'A stretching paper: emphasise application, analysis and reasoning. Very little recall.',
  mixed: 'Start each section with an easier question and end it with one that stretches the strongest children.',
};

export function buildQuestionPaperPrompt(input: QuestionPaperPromptInput): string {
  const sources = input.chaptersContent.map(readChapter);
  const grade = gradeLevel(input.grade);
  const questionCount = input.sections.reduce((n, s) => n + questionsNeeded(s).questions, 0);
  const mix = thinkingMix(input.difficulty, questionCount);

  const sectionsSpec = input.sections
    .map((s, i) => {
      const letter = SECTION_LETTERS[i] || `S${i + 1}`;
      const total = s.count * s.marksEach;
      const amount =
        questionsNeeded(s).questions === 1
          ? `- ONE question, worth ${total} mark(s)`
          : `- Questions: ${s.count}, ${s.marksEach} mark(s) each`;
      const pairs =
        s.questionType === 'match'
          ? `\n- "items" has EXACTLY ${total} pairs, one for each mark. Not fewer, even if the chapter is short. Count them.`
          : '';
      return `### ${s.customName || `Section ${letter}`} — ${QUESTION_TYPE_LABELS[s.questionType]}
- "questionType": "${s.questionType}"
${amount}${pairs}
- Section total: [${s.count} x ${s.marksEach} = ${total}]
- Format: ${questionTypeExamples(s.questionType)}`;
    })
    .join('\n\n');

  const avoid = [
    avoidList("The book's own exercises", sources.flatMap((s) => s.bookQuestions), 60),
    avoidList('Questions these children have already had', input.earlierQuestions ?? [], 80),
  ].filter(Boolean);

  return `You are an experienced Cambridge Primary examiner. You write original test papers for a demanding international school. The teacher's complaint about the last papers: "the same book questions again and again". Do not let that happen.

## Paper
- Exam: ${PAPER_FORMAT_PRESETS[input.paperFormat]?.label || input.paperFormat.toUpperCase()}
- Subject: ${input.subjectName}
- Class: ${input.grade} (ages ${grade.ages})
- Total: ${input.totalMarks} marks in ${input.duration} minutes
- Difficulty: ${input.difficulty}. ${DIFFICULTY_GUIDE[input.difficulty] ?? DIFFICULTY_GUIDE.mixed}

## Chapter text (teaching material, for ideas only)
${teachingText(sources)}

${FRESHNESS_RULES}
${avoid.length > 0 ? `\n## Do NOT reuse these questions, in any wording\n${avoid.join('\n\n')}\n` : ''}
## Right for ages ${grade.ages}
- Language: ${grade.language}. No sentence longer than ${grade.maxSentenceWords} words.
- Numbers: ${grade.numbers}, unless the chapter goes further.
- Hard means more thinking, never harder English, trick wording or facts from outside the chapter.

## Thinking level
${LEVEL_GUIDE}
Of the ${questionCount} questions, at most ${mix.maxRecall} may be recall and at least ${mix.minReason} must be reason. Label each one honestly.

## Sections
${sectionsSpec}

${PICTURE_GUIDE}

## Before you answer, check each question
1. Solve it as the child. Is there exactly one right answer (or a clear mark scheme)?
2. Is the answer hidden in this question, in another question or in the picture? If so, change it.
3. Would a teacher holding the book say "this is from the book"? If so, write a new one.

## Output
Return ONLY one JSON object. No markdown fences, no comments.
{
  "name": "Short paper title",
  "sections": [
    { "name": "Section A", "instructions": "One short line telling the child what to do", "questionType": "...", "questions": [ ... ] }
  ]
}
Keep the sections in the order given, each with EXACTLY the number of questions asked for. Numbers restart at 1 in every section.
Each question:
${QUESTION_SHAPE}`;
}

// ── Response parser ─────────────────────────────────────────────────────────

export function parseQuestionPaperResponse(response: string): QuestionPaperOutput | null {
  try {
    // Strip markdown code fences if present
    let jsonText = response;
    const fenceMatch = jsonText.match(/```(?:json)?\s*([\s\S]*?)```/);
    if (fenceMatch) {
      jsonText = fenceMatch[1].trim();
    }

    // Try to extract JSON object
    const jsonMatch = jsonText.match(/\{[\s\S]*\}/);
    if (!jsonMatch) return null;

    const parsed = JSON.parse(jsonMatch[0]) as QuestionPaperOutput;
    // Some replies wrap the paper once more, or give sections by letter
    if (!parsed.sections) Object.assign(parsed, (parsed as { paper?: object }).paper);
    if (parsed.sections && !Array.isArray(parsed.sections)) {
      parsed.sections = Object.values(parsed.sections);
    }
    parsed.name = toText(parsed.name);

    // Validate required fields
    if (!parsed.name || !Array.isArray(parsed.sections)) {
      return null;
    }

    // Ensure answerKey exists (some models skip it)
    if (!Array.isArray(parsed.answerKey)) {
      parsed.answerKey = [];
    }
    parsed.sections = parsed.sections.map((s) => (s && typeof s === 'object' ? s : ({} as PaperSection)));

    // Normalize sections: ensure totalMarks is computed
    for (const section of parsed.sections) {
      if (!section.totalMarks && section.count && section.marksEach) {
        section.totalMarks = section.count * section.marksEach;
      }
      section.instructions = toText(section.instructions);
      // One entry per question; the pipeline gives every field its right type
      section.questions = toQuestionList(section.questions) as FlexibleQuestion[];
      // Normalize image fields on questions
      for (const q of section.questions) {
        if (q.image && typeof q.image === 'object') {
          // Ensure required image fields exist
          if (!q.image.kind || !q.image.prompt) {
            delete (q as unknown as Record<string, unknown>).image;
          } else if (!q.image.alt) {
            q.image.alt = toText(q.image.prompt).slice(0, 100);
          }
        }
      }
    }

    return parsed;
  } catch {
    console.error('Failed to parse question paper response');
    return null;
  }
}

// ── Helpers ─────────────────────────────────────────────────────────────────

/** Build default sections from a paper format preset */
export function getDefaultSections(format: PaperFormat): SectionConfig[] {
  const preset = PAPER_FORMAT_PRESETS[format];
  return preset.suggestedSections.map((s) => ({
    questionType: s.questionType,
    count: s.count,
    marksEach: s.marksEach,
  }));
}

/** Calculate total marks from sections */
export function calculateTotalMarks(sections: SectionConfig[]): number {
  return sections.reduce((sum, s) => sum + s.count * s.marksEach, 0);
}

/** Validate that sections add up to totalMarks */
export function validateSections(
  sections: SectionConfig[],
  totalMarks: number
): { valid: boolean; calculated: number } {
  const calculated = calculateTotalMarks(sections);
  return { valid: calculated === totalMarks, calculated };
}
