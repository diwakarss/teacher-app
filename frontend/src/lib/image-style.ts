// ---------------------------------------------------------------------------
// Style of the drawings made by the image model
// ---------------------------------------------------------------------------
// Only free drawings ("illustration") come from the image model. Anything with
// words, numbers or exact parts is drawn by our own code (lib/svg), because an
// image model misspells labels and miscounts.
// ---------------------------------------------------------------------------

export const STYLE_DNA = `One line drawing for a primary school test paper (ages 6-11).
Style: pure WHITE background, bold clean BLACK outlines, no grey shading, no colour, no gradients, no shadows, no texture. It must survive a black-and-white photocopier.
Layout: one clear subject, large and centred, at least a quarter of the image left white. It will be printed 7 cm wide, so leave out small detail.
Accuracy matters more than charm: draw the right number of each thing, with every part in its true place.
Absolutely NO letters, words, numbers, labels, arrows, signatures, borders or frames anywhere.`;

export const COMPOSITIONS: Record<string, string> = {
  illustration: `Draw exactly this, and nothing else: [SCENE]
[FIX]`,
};

/**
 * Build the full image brief from the composition key and substitutions.
 * @param compositionKey  Key from COMPOSITIONS above
 * @param substitutions   Map of [PLACEHOLDER] → replacement value
 */
export function buildImageBrief(
  compositionKey: string,
  substitutions: Record<string, string> = {},
): string {
  let resolved = COMPOSITIONS[compositionKey] ?? compositionKey
  for (const [key, value] of Object.entries(substitutions)) {
    resolved = resolved.replaceAll(`[${key}]`, value)
  }
  return `${STYLE_DNA}\n\n${resolved.trim()}`
}
