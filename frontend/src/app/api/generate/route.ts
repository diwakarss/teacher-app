import { NextRequest, NextResponse } from 'next/server';
import { ConverseCommand } from '@aws-sdk/client-bedrock-runtime';
import { createBedrockClient, MODEL_ID, SONNET_MODEL_ID } from '@/lib/bedrock-client';
import { buildLessonPlanPrompt } from '@/lib/prompts/lesson-plan-prompt';
import { buildQuestionPaperPrompt } from '@/lib/prompts/question-paper-prompt';
import type { QuestionPaperPromptInput } from '@/lib/prompts/question-paper-prompt';
import {
  buildRepairPrompt,
  buildReviewPrompt,
  type RepairPromptInput,
  type ReviewPromptInput,
} from '@/lib/prompts/question-paper-review-prompt';
import { buildFeedbackPrompt, type FeedbackRequest } from '@/lib/prompts/feedback-prompt';

export const maxDuration = 60;

export type GenerationType =
  | 'lesson_plan'
  | 'question_paper'
  | 'question_paper_review'
  | 'question_paper_repair'
  | 'feedback';

export type { FeedbackRequest };

export interface LessonPlanRequest {
  type: 'lesson_plan';
  chapterContent: string;
  chapterName: string;
  subjectName: string;
  duration: number;
  customObjectives?: string[];
}

export type QuestionPaperRequest = { type: 'question_paper' } & Omit<QuestionPaperPromptInput, 'schoolName'>;
/** A second examiner solves the paper without seeing the closed answers. */
export type QuestionPaperReviewRequest = { type: 'question_paper_review' } & ReviewPromptInput;
/** Replaces only the questions that failed a check. */
export type QuestionPaperRepairRequest = { type: 'question_paper_repair' } & RepairPromptInput;

export type GenerateRequest =
  | LessonPlanRequest
  | QuestionPaperRequest
  | QuestionPaperReviewRequest
  | QuestionPaperRepairRequest
  | FeedbackRequest;

/** Writing needs variety; checking needs the same careful answer every time. */
const PAPER_TEMPERATURE: Record<string, number> = {
  question_paper: 0.8,
  question_paper_repair: 0.8,
  question_paper_review: 0,
};

export interface GenerateResponse {
  success: boolean;
  content?: string;
  error?: string;
  tokensUsed?: {
    input: number;
    output: number;
  };
}

export async function POST(request: NextRequest): Promise<NextResponse<GenerateResponse>> {
  try {
    const body: GenerateRequest = await request.json();

    const client = createBedrockClient();
    let prompt: string;

    if (body.type === 'feedback') {
      prompt = buildFeedbackPrompt(body);
    } else if (body.type === 'lesson_plan') {
      prompt = buildLessonPlanPrompt({
        chapterContent: body.chapterContent,
        chapterName: body.chapterName,
        subjectName: body.subjectName,
        duration: body.duration,
        customObjectives: body.customObjectives,
      });
    } else if (body.type === 'question_paper') {
      prompt = buildQuestionPaperPrompt({
        chaptersContent: body.chaptersContent,
        subjectName: body.subjectName,
        grade: body.grade,
        totalMarks: body.totalMarks,
        duration: body.duration,
        difficulty: body.difficulty,
        paperFormat: body.paperFormat,
        sections: body.sections,
        earlierQuestions: body.earlierQuestions,
      });
    } else if (body.type === 'question_paper_review') {
      prompt = buildReviewPrompt(body);
    } else if (body.type === 'question_paper_repair') {
      prompt = buildRepairPrompt(body);
    } else {
      return NextResponse.json(
        { success: false, error: 'Invalid generation type' },
        { status: 400 }
      );
    }

    // Use Sonnet for question papers (complex structured output), Haiku for others
    const isQuestionPaper = body.type in PAPER_TEMPERATURE;
    const command = new ConverseCommand({
      modelId: isQuestionPaper ? SONNET_MODEL_ID : MODEL_ID,
      messages: [
        {
          role: 'user',
          content: [{ text: prompt }],
        },
      ],
      inferenceConfig: {
        maxTokens: isQuestionPaper ? 8192 : 4096,
        temperature: PAPER_TEMPERATURE[body.type] ?? 0.7,
      },
    });

    const MAX_RETRIES = 4;
    let response;
    for (let attempt = 0; attempt < MAX_RETRIES; attempt++) {
      try {
        response = await client.send(command);
        break;
      } catch (err: unknown) {
        const errName = (err as { name?: string })?.name || '';
        const httpStatus = (err as { $metadata?: { httpStatusCode?: number } })?.$metadata?.httpStatusCode;
        const errMsg = (err as { message?: string })?.message || '';
        const isRetryable =
          errName === 'ThrottlingException' ||
          errName === 'ServiceUnavailableException' ||
          httpStatus === 429 ||
          httpStatus === 529 ||
          /too many connections/i.test(errMsg) ||
          /rate exceeded/i.test(errMsg);
        if (isRetryable && attempt < MAX_RETRIES - 1) {
          await new Promise((r) => setTimeout(r, 3000 * Math.pow(2, attempt)));
          continue;
        }
        throw err;
      }
    }

    const content = response!.output?.message?.content?.[0];
    if (!content || !('text' in content)) {
      return NextResponse.json(
        { success: false, error: 'No content in response' },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      content: content.text,
      tokensUsed: {
        input: response!.usage?.inputTokens || 0,
        output: response!.usage?.outputTokens || 0,
      },
    });
  } catch (error) {
    console.error('Generation error:', error);

    const errorMessage =
      error instanceof Error ? error.message : 'Unknown error occurred';

    return NextResponse.json(
      { success: false, error: errorMessage },
      { status: 500 }
    );
  }
}
