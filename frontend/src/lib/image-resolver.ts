// ---------------------------------------------------------------------------
// Image Resolver — resolves QuestionImage specs into rendered image data
// ---------------------------------------------------------------------------
// SVG kinds: resolved instantly client-side (no network call).
// AI kinds:  resolved via /api/generate-image-openai (OpenAI gpt-image-1).
// ---------------------------------------------------------------------------

import type { QuestionImage, ImageKind, PaperSection } from './prompts/question-paper-prompt';
import { generateSvgFromPrompt } from './svg-generators';

const SVG_KINDS: ImageKind[] = [
  'pictogram', 'bar_chart', 'number_line', 'tally_chart', 'scratch_blocks', 'grid_path',
];

const AI_KINDS: ImageKind[] = [
  'network_diagram',
  'network_diagram_labeled',
  'microbit_device',
  'device_identification',
  'standalone_vs_networked',
  'electronic_form',
  'makecode_blocks_ai',
  'scratch_blocks_ai',
  'flowchart',
  'wired_vs_wireless',
];

export interface ResolveProgress {
  total: number;
  completed: number;
  current: string;
}

// ── Prompt parser for AI image kinds ─────────────────────────────────────────
// The image.prompt field for AI kinds encodes substitutions as key=value pairs
// separated by semicolons. Example:
//   "DEVICE_COUNT=3; DEVICE_LIST=desktop computer, printer, laptop"

function parseSubstitutions(prompt: string): Record<string, string> {
  const subs: Record<string, string> = {};
  for (const part of prompt.split(';')) {
    const eq = part.indexOf('=');
    if (eq < 0) continue;
    const key = part.slice(0, eq).trim();
    const val = part.slice(eq + 1).trim();
    if (key) subs[key] = val;
  }
  return subs;
}

// ── AI image resolution ───────────────────────────────────────────────────────

async function resolveAiImage(image: QuestionImage): Promise<QuestionImage> {
  const substitutions = parseSubstitutions(image.prompt);

  const res = await fetch('/api/generate-image-openai', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      compositionKey: image.kind,
      substitutions,
      aspect: (
        ['network_diagram', 'network_diagram_labeled', 'device_identification',
         'standalone_vs_networked', 'wired_vs_wireless'].includes(image.kind)
          ? 'landscape'
          : ['microbit_device', 'scratch_blocks_ai', 'makecode_blocks_ai',
             'flowchart', 'electronic_form'].includes(image.kind)
            ? 'portrait'
            : 'square'
      ),
    }),
  });

  if (!res.ok) {
    let errorMsg = `Image generation failed (${res.status})`;
    try {
      const err = await res.json() as { error?: string };
      errorMsg = err.error ?? errorMsg;
    } catch { /* not JSON */ }
    console.error('AI image error:', errorMsg);
    return image; // leave unresolved rather than throw
  }

  const data = await res.json() as { success: boolean; base64Image?: string };
  if (!data.success || !data.base64Image) return image;

  return { ...image, base64Data: data.base64Image };
}

// ── Public API ────────────────────────────────────────────────────────────────

/**
 * Resolve a single QuestionImage synchronously (SVG kinds only).
 * For AI kinds use resolveAllImages which is async.
 */
export function resolveImage(image: QuestionImage): QuestionImage {
  if (SVG_KINDS.includes(image.kind)) {
    type SvgKind = Parameters<typeof generateSvgFromPrompt>[0];
    const svgData = generateSvgFromPrompt(image.kind as SvgKind, image.prompt);
    return { ...image, svgData };
  }
  return image;
}

/**
 * Resolve all images in a question paper's sections.
 * SVG kinds resolve instantly. AI kinds call the OpenAI API sequentially
 * (to avoid hammering the API) and report progress via onProgress.
 */
export async function resolveAllImages(
  sections: PaperSection[],
  onProgress?: (progress: ResolveProgress) => void,
): Promise<PaperSection[]> {
  // Collect all unresolved images
  const allImages: { sIdx: number; qIdx: number; image: QuestionImage }[] = [];
  for (let sIdx = 0; sIdx < sections.length; sIdx++) {
    for (let qIdx = 0; qIdx < sections[sIdx].questions.length; qIdx++) {
      const q = sections[sIdx].questions[qIdx];
      if (q.image && !q.image.svgData && !q.image.base64Data) {
        allImages.push({ sIdx, qIdx, image: q.image });
      }
    }
  }

  if (allImages.length === 0) return sections;

  const resolved = JSON.parse(JSON.stringify(sections)) as PaperSection[];
  let completed = 0;

  for (const { sIdx, qIdx, image } of allImages) {
    onProgress?.({
      total: allImages.length,
      completed,
      current: `Generating ${image.kind}: ${image.alt}`,
    });

    if (SVG_KINDS.includes(image.kind)) {
      resolved[sIdx].questions[qIdx].image = resolveImage(image);
    } else if (AI_KINDS.includes(image.kind)) {
      resolved[sIdx].questions[qIdx].image = await resolveAiImage(image);
    }

    completed++;
  }

  onProgress?.({
    total: allImages.length,
    completed: allImages.length,
    current: 'Done',
  });

  return resolved;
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
