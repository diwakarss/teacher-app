import { getDb, persistDb } from '@/lib/db/database';
import type { QuestionPaper, NewQuestionPaper } from '@/lib/db/schema';
import type {
  FlexibleQuestion,
  QuestionPaperOutput,
  PaperSection,
  PaperFormat,
  SectionConfig,
} from '@/lib/prompts/question-paper-prompt';
import {
  getDefaultSections,
  PAPER_FORMAT_PRESETS,
} from '@/lib/prompts/question-paper-prompt';
import { makeIllustration } from '@/lib/image-resolver';
import { cleanSections, toText } from '@/lib/question-paper/clean-reply';
import { buildAnswerKey } from '@/lib/question-paper/layout';
import {
  makeQuestionPaper,
  PaperError,
  type PaperReport,
  type Stage,
} from '@/lib/question-paper/pipeline';
import type { GenerateRequest } from '@/app/api/generate/route';
import { v4 as uuid } from 'uuid';

export type QuestionPaperDifficulty = 'easy' | 'medium' | 'hard' | 'mixed';
export type { PaperFormat, SectionConfig };

export interface GenerateQuestionPaperParams {
  subjectId: string;
  subjectName: string;
  grade: string;
  chapterIds: string[];
  chaptersContent: { name: string; content: string }[];
  totalMarks: number;
  duration: number;
  difficulty: QuestionPaperDifficulty;
  paperFormat: PaperFormat;
  sections: SectionConfig[];
  schoolName?: string;
}

export interface QuestionPaperWithParsed extends QuestionPaper {
  parsedChapterIds: string[];
  parsedSections: PaperSection[];
  parsedAnswerKey: Array<{ questionNumber: string; answer: string }>;
}

/** Enough to cover years of papers, small enough to compare in an instant. */
const EARLIER_QUESTION_LIMIT = 600;
// Printed on the paper by the app; never sent to the model.
const DEFAULT_SCHOOL_NAME = 'Delhi Public School Bangalore East';

async function askModel(body: GenerateRequest): Promise<string> {
  const response = await fetch('/api/generate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    // The server's own words are for us, not for the teacher
    console.error(`Question paper step failed (${response.status})`, await response.text());
    throw new PaperError(
      response.status === 504
        ? 'This took too long. Please try again, or ask for fewer questions.'
        : 'The app could not write the paper just now. Please try again in a minute.'
    );
  }

  const data = await response.json();
  if (typeof data.content !== 'string' || !data.content) {
    throw new PaperError('The paper came back empty. Please try again.');
  }
  return data.content;
}

// ── Row mapper ──────────────────────────────────────────────────────────────

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function rowToQuestionPaper(row: any[]): QuestionPaper {
  return {
    id: row[0] as string,
    subjectId: row[1] as string,
    chapterIds: row[2] as string,
    name: row[3] as string,
    totalMarks: row[4] as number,
    duration: row[5] as number,
    difficulty: row[6] as string,
    template: row[7] as string,
    sections: row[8] as string,
    answerKey: row[9] as string,
    createdAt: row[10] as string,
    updatedAt: row[11] as string,
  };
}

const SELECT_COLS = `id, subject_id, chapter_ids, name, total_marks, duration, difficulty, template, sections, answer_key, created_at, updated_at`;

export const questionPaperService = {
  async getBySubjectId(subjectId: string): Promise<QuestionPaper[]> {
    const db = await getDb();
    const stmt = db.prepare(
      `SELECT ${SELECT_COLS} FROM question_papers WHERE subject_id = ? ORDER BY created_at DESC`
    );
    stmt.bind([subjectId]);

    const papers: QuestionPaper[] = [];
    while (stmt.step()) {
      papers.push(rowToQuestionPaper(stmt.get()));
    }
    stmt.free();
    return papers;
  },

  async getById(id: string): Promise<QuestionPaper | null> {
    const db = await getDb();
    const stmt = db.prepare(
      `SELECT ${SELECT_COLS} FROM question_papers WHERE id = ?`
    );
    stmt.bind([id]);

    if (!stmt.step()) {
      stmt.free();
      return null;
    }

    const paper = rowToQuestionPaper(stmt.get());
    stmt.free();
    return paper;
  },

  async getAll(): Promise<QuestionPaper[]> {
    const db = await getDb();
    const stmt = db.prepare(
      `SELECT ${SELECT_COLS} FROM question_papers ORDER BY created_at DESC`
    );

    const papers: QuestionPaper[] = [];
    while (stmt.step()) {
      papers.push(rowToQuestionPaper(stmt.get()));
    }
    stmt.free();
    return papers;
  },

  async create(
    data: Omit<NewQuestionPaper, 'id' | 'createdAt' | 'updatedAt'>
  ): Promise<QuestionPaper> {
    const db = await getDb();
    const now = new Date().toISOString();
    const id = uuid();

    const stmt = db.prepare(
      `INSERT INTO question_papers (id, subject_id, chapter_ids, name, total_marks, duration, difficulty, template, sections, answer_key, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    stmt.run([
      id,
      data.subjectId,
      data.chapterIds,
      data.name,
      data.totalMarks,
      data.duration,
      data.difficulty,
      data.template,
      data.sections,
      data.answerKey,
      now,
      now,
    ]);
    stmt.free();

    await persistDb();

    return {
      id,
      subjectId: data.subjectId,
      chapterIds: data.chapterIds,
      name: data.name,
      totalMarks: data.totalMarks,
      duration: data.duration,
      difficulty: data.difficulty,
      template: data.template,
      sections: data.sections,
      answerKey: data.answerKey,
      createdAt: now,
      updatedAt: now,
    };
  },

  async update(
    id: string,
    data: Partial<Omit<QuestionPaper, 'id' | 'subjectId' | 'createdAt'>>
  ): Promise<QuestionPaper> {
    const db = await getDb();
    const now = new Date().toISOString();

    const existing = await this.getById(id);
    if (!existing) {
      throw new Error(`Question paper with id ${id} not found`);
    }

    const updated = { ...existing, ...data, updatedAt: now };

    const stmt = db.prepare(
      `UPDATE question_papers SET chapter_ids = ?, name = ?, total_marks = ?, duration = ?, difficulty = ?, template = ?, sections = ?, answer_key = ?, updated_at = ? WHERE id = ?`
    );
    stmt.run([
      updated.chapterIds,
      updated.name,
      updated.totalMarks,
      updated.duration,
      updated.difficulty,
      updated.template,
      updated.sections,
      updated.answerKey,
      now,
      id,
    ]);
    stmt.free();

    await persistDb();
    return updated;
  },

  async delete(id: string): Promise<void> {
    const db = await getDb();
    const stmt = db.prepare('DELETE FROM question_papers WHERE id = ?');
    stmt.run([id]);
    stmt.free();
    await persistDb();
  },

  /** Questions from every saved paper of this subject, newest first. */
  async getEarlierQuestions(subjectId: string): Promise<FlexibleQuestion[]> {
    const papers = await this.getBySubjectId(subjectId);
    return papers.flatMap((paper) => {
      try {
        return cleanSections(JSON.parse(paper.sections))
          .flatMap((s) => s.questions)
          .filter((q) => q.text);
      } catch {
        return []; // one unreadable old paper must not stop a new one
      }
    });
  },

  /**
   * Write, check, have a second examiner solve it, and replace what failed.
   * `alreadyShown` holds papers made in this visit but not saved, so that
   * "Regenerate" gives new questions too.
   */
  async generate(
    params: GenerateQuestionPaperParams,
    options: { alreadyShown?: FlexibleQuestion[]; onStage?: (stage: Stage) => void } = {}
  ): Promise<{ paper: QuestionPaperOutput; report: PaperReport }> {
    const earlier = [
      ...(options.alreadyShown ?? []),
      ...(await this.getEarlierQuestions(params.subjectId)),
    ].slice(0, EARLIER_QUESTION_LIMIT);

    return makeQuestionPaper(
      {
        chaptersContent: params.chaptersContent,
        subjectName: params.subjectName,
        grade: params.grade,
        totalMarks: params.totalMarks,
        duration: params.duration,
        difficulty: params.difficulty,
        paperFormat: params.paperFormat,
        sections: params.sections,
        schoolName: params.schoolName ?? DEFAULT_SCHOOL_NAME,
        earlier,
      },
      {
        write: (input) => askModel({ type: 'question_paper', ...input }),
        review: (input) => askModel({ type: 'question_paper_review', ...input }),
        repair: (input) => askModel({ type: 'question_paper_repair', ...input }),
        illustrate: makeIllustration,
        onStage: options.onStage,
      }
    );
  },

  async saveGenerated(
    params: GenerateQuestionPaperParams,
    output: QuestionPaperOutput
  ): Promise<QuestionPaper> {
    return this.create({
      subjectId: params.subjectId,
      chapterIds: JSON.stringify(params.chapterIds),
      name: output.name,
      totalMarks: params.totalMarks,
      duration: params.duration,
      difficulty: params.difficulty,
      template: params.paperFormat,
      sections: JSON.stringify(output.sections),
      answerKey: JSON.stringify(output.answerKey),
    });
  },

  parsePaper(paper: QuestionPaper): QuestionPaperWithParsed {
    const sections = cleanSections(JSON.parse(paper.sections));
    const key = JSON.parse(paper.answerKey) as unknown;
    return {
      ...paper,
      parsedChapterIds: JSON.parse(paper.chapterIds) as string[],
      parsedSections: sections,
      // Worked out from the questions, so papers saved with a wrong key are right too.
      parsedAnswerKey: buildAnswerKey(
        sections,
        (Array.isArray(key) ? key : []).map((a) => ({
          questionNumber: toText(a?.questionNumber),
          answer: toText(a?.answer),
        }))
      ),
    };
  },

  getDefaultSections,

  getFormatInfo(
    format: PaperFormat
  ): { totalMarks: number; duration: number } {
    const preset = PAPER_FORMAT_PRESETS[format];
    return { totalMarks: preset.defaultMarks, duration: preset.defaultDuration };
  },

  async getCount(): Promise<number> {
    const db = await getDb();
    const stmt = db.prepare('SELECT COUNT(*) FROM question_papers');
    stmt.step();
    const row = stmt.get();
    stmt.free();
    return row[0] as number;
  },

  async getRecent(limit: number = 5): Promise<QuestionPaper[]> {
    const db = await getDb();
    const stmt = db.prepare(
      `SELECT ${SELECT_COLS} FROM question_papers ORDER BY created_at DESC LIMIT ?`
    );
    stmt.bind([limit]);

    const papers: QuestionPaper[] = [];
    while (stmt.step()) {
      papers.push(rowToQuestionPaper(stmt.get()));
    }
    stmt.free();
    return papers;
  },
};
