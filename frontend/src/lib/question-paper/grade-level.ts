// ---------------------------------------------------------------------------
// What "right for this age" and "challenging" mean, as numbers the code can
// check. Cambridge Primary Stage N is roughly ages N+4 to N+5.
// ---------------------------------------------------------------------------

export type ThinkingLevel = 'recall' | 'apply' | 'reason';
export type Difficulty = 'easy' | 'medium' | 'hard' | 'mixed';

export interface GradeLevel {
  grade: number;
  ages: string;
  maxSentenceWords: number;
  language: string;
  numbers: string;
}

const LEVELS: Record<number, Omit<GradeLevel, 'grade'>> = {
  1: {
    ages: '5-6',
    maxSentenceWords: 10,
    language: 'very short everyday sentences, one idea each',
    numbers: 'whole numbers to 20',
  },
  2: {
    ages: '6-7',
    maxSentenceWords: 12,
    language: 'short everyday sentences, one idea each',
    numbers: 'whole numbers to 100',
  },
  3: {
    ages: '7-8',
    maxSentenceWords: 15,
    language: 'simple sentences; subject words only from the chapter',
    numbers: 'whole numbers to 1000, simple fractions',
  },
  4: {
    ages: '8-9',
    maxSentenceWords: 18,
    language: 'clear sentences, up to two linked ideas; subject words from the chapter',
    numbers: 'whole numbers to 10 000, fractions, tenths',
  },
  5: {
    ages: '9-10',
    maxSentenceWords: 20,
    language: 'clear sentences with linked ideas; subject words from the chapter',
    numbers: 'large whole numbers, decimals to two places, percentages',
  },
  6: {
    ages: '10-11',
    maxSentenceWords: 22,
    language: 'precise sentences; subject words from the chapter',
    numbers: 'large whole numbers, decimals, fractions, percentages, ratio',
  },
};

export function gradeLevel(gradeText: string): GradeLevel {
  const found = parseInt(gradeText.match(/\d+/)?.[0] ?? '3', 10);
  const grade = Math.min(6, Math.max(1, found || 3));
  return { grade, ...LEVELS[grade] };
}

/** Share of the paper at each thinking level: at most this much recall, at least this much reasoning. */
const MIX: Record<Difficulty, { recall: number; reason: number }> = {
  easy: { recall: 0.5, reason: 0.1 },
  medium: { recall: 0.3, reason: 0.25 },
  hard: { recall: 0.1, reason: 0.45 },
  mixed: { recall: 0.35, reason: 0.25 },
};

export function thinkingMix(
  difficulty: Difficulty,
  questionCount: number
): { maxRecall: number; minReason: number } {
  const mix = MIX[difficulty] ?? MIX.mixed;
  return {
    maxRecall: Math.ceil(questionCount * mix.recall),
    minReason: Math.floor(questionCount * mix.reason),
  };
}
