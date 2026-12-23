import { NextRequest, NextResponse } from 'next/server';
import { ConverseCommand } from '@aws-sdk/client-bedrock-runtime';
import { createBedrockClient, SONNET_MODEL_ID } from '@/lib/bedrock-client';

export const maxDuration = 60;

interface CheckImageRequest {
  image: string; // raw base64 PNG, no data: prefix
  scene: string;
  question: string;
}

interface CheckImageResponse {
  success: boolean;
  good?: boolean;
  problem?: string;
  error?: string;
}

/** Looks at a finished drawing before it may go on a question paper. */
export async function POST(request: NextRequest): Promise<NextResponse<CheckImageResponse>> {
  try {
    const { image, scene, question }: CheckImageRequest = await request.json();
    if (!image || !scene || !question) {
      return NextResponse.json(
        { success: false, error: 'image, scene and question are required' },
        { status: 400 }
      );
    }

    const response = await createBedrockClient().send(
      new ConverseCommand({
        modelId: SONNET_MODEL_ID,
        messages: [
          {
            role: 'user',
            content: [
              { image: { format: 'png', source: { bytes: Buffer.from(image, 'base64') } } },
              {
                text: `This drawing is meant for a primary school test paper, printed small in black and white.

It must show: ${scene}
The question next to it: ${question}

First list what you really see: each object, how many, and where. Then decide. The drawing is good only if ALL of these are true:
- it shows everything asked for, in the right number and the right place, and nothing that misleads
- it has no letters, words or numbers
- a child can answer the question from it, and it does not give the answer away
- its lines are clear enough for a small black-and-white print

Reply with ONLY a JSON object: {"seen": "...", "good": true or false, "problem": "one short sentence, or empty"}`,
              },
            ],
          },
        ],
        inferenceConfig: { maxTokens: 500, temperature: 0 },
      })
    );

    const block = response.output?.message?.content?.[0];
    const json = block && 'text' in block ? block.text?.match(/\{[\s\S]*\}/)?.[0] : undefined;
    if (!json) throw new Error('No verdict in response');
    const verdict = JSON.parse(json) as { good?: unknown; problem?: unknown };
    return NextResponse.json({
      success: true,
      good: verdict.good === true,
      problem: String(verdict.problem ?? ''),
    });
  } catch (error) {
    console.error('Image check error:', error);
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    return NextResponse.json({ success: false, error: errorMessage }, { status: 500 });
  }
}
