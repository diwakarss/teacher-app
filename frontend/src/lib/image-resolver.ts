// ---------------------------------------------------------------------------
// Image Resolver — turns QuestionImage specs into picture data
// ---------------------------------------------------------------------------
// Every kind except "illustration" is drawn here, at once, by our own code.
// An illustration is made by the image model, then looked at by a second model;
// a drawing that does not show what the question needs is thrown away.
// ---------------------------------------------------------------------------

import type { QuestionImage, PaperSection } from './prompts/question-paper-prompt';
import { PictureError, generateSvgFromPrompt } from './svg-generators';

/** Draw one picture. A spec that cannot be drawn truthfully stays without one. */
export function resolveImage(image: QuestionImage): QuestionImage {
  if (image.kind === 'illustration' || isImageResolved(image)) return image;
  try {
    return { ...image, svgData: generateSvgFromPrompt(image.kind, image.prompt) };
  } catch (e) {
    if (!(e instanceof PictureError)) throw e;
    console.warn(`Picture "${image.kind}" could not be drawn: ${e.message}`);
    return image;
  }
}

/** Draws the pictures of a saved paper that has none yet. */
export function resolveAllImages(sections: PaperSection[]): PaperSection[] {
  return sections.map((s) => ({
    ...s,
    questions: s.questions.map((q) => (q.image ? { ...q, image: resolveImage(q.image) } : q)),
  }));
}

const ILLUSTRATION_TRIES = 2;

/** null when no drawing passed the check. */
export async function makeIllustration(
  image: QuestionImage,
  question: string
): Promise<QuestionImage | null> {
  const scene = image.prompt.replace(/^\s*scene\s*:\s*/i, '');
  let fix = '';

  for (let i = 0; i < ILLUSTRATION_TRIES; i++) {
    const made = await fetch('/api/generate-image-openai', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        compositionKey: 'illustration',
        substitutions: { SCENE: scene, FIX: fix },
        aspect: 'square',
      }),
    });
    const { base64Image } = (made.ok ? await made.json() : {}) as { base64Image?: string };
    if (!base64Image) return null;

    const checked = await fetch('/api/check-image', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ image: base64Image, scene, question }),
    });
    // Not checked means not used.
    if (!checked.ok) return null;
    const verdict = (await checked.json()) as { good?: boolean; problem?: string };
    if (verdict.good) return { ...image, base64Data: base64Image };
    fix = verdict.problem ? `The last try was wrong: ${verdict.problem} Avoid that.` : '';
  }
  return null;
}

/**
 * Check if a question image has been resolved (has SVG or base64 data).
 */
export function isImageResolved(image: QuestionImage): boolean {
  return !!(image.svgData || image.base64Data);
}

/**
 * Get a data URL for a resolved image (for use in <img> src).
 */
export function getImageDataUrl(image: QuestionImage): string | null {
  if (image.svgData) {
    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(image.svgData)}`;
  }
  if (image.base64Data) {
    return `data:image/png;base64,${image.base64Data}`;
  }
  return null;
}
