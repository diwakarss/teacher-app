// ---------------------------------------------------------------------------
// Computing Education Image Style — analogous to takshashila's style.ts
// ---------------------------------------------------------------------------
// The STYLE_DNA drives consistent, print-ready images for Cambridge Primary
// Computing test papers. Every generated image prepends this so the caller
// only supplies the concept-specific composition.
//
// Design goals:
//   • Black-and-white only — survives photocopying at 300 DPI
//   • Simple, bold outlines — legible at 6-8 cm wide on A4
//   • Cambridge exam aesthetic — clean, educational, uncluttered
//   • No decorative noise — borders, gradients, color fills all removed
// ---------------------------------------------------------------------------

export const STYLE_DNA = `One standalone educational diagram for a Cambridge Primary Computing examination paper (ages 6–11).
Visual style: pure WHITE background, bold clean BLACK line art. Thick-enough outlines (2-3px equivalent) to survive black-and-white photocopying at 300 DPI. Absolutely NO colour fills, NO gradients, NO drop-shadows, NO photorealistic shading, NO decorative borders or frames, NO watermarks.
Composition: simple and uncluttered — at least 30% white space. One clear concept per image. Shapes are large enough to annotate by hand.
Labels: clear, legible printed text (sans-serif, not cursive). Maximum 6 labels. Every word spelled correctly. Labels positioned outside shapes, connected by thin leader lines if needed.
Printing constraint: the image will be printed at approximately 6–8 cm wide on A4 paper. All details must remain clearly legible at that size — avoid small decorative detail.
Do NOT include: page borders, decorative boxes around the whole image, title text at the top or bottom, company logos, watermarks, colour tints.
Do include: clear shapes with bold black outlines, straight connecting lines or arrows where relationships exist, concise labels.
Context: Cambridge Assessment International Education — Cambridge Primary Computing curriculum. The diagram assists a child in identifying, labelling, or understanding a computing concept.`

// ── Type-specific composition templates ─────────────────────────────────────
// The caller substitutes [PLACEHOLDERS] with question-specific values before
// appending to STYLE_DNA.

export const COMPOSITIONS: Record<string, string> = {
  network_diagram: `Composition: a wired computer network diagram.
Show [DEVICE_COUNT] devices connected by straight black lines (cables).
Devices to draw: [DEVICE_LIST].
Draw each device as a simple labelled icon — desktop computer as a monitor+keyboard unit, laptop as an angled open screen, printer as a rectangular box with a paper slot at the front, router as a small cylinder or box with antenna.
Connect all devices with straight bold black lines representing cables. Devices arranged in a clear layout (star or bus topology).
Below each device, leave a blank rectangular box (approximately 2×0.6 cm) for the student to write the device name.
Do NOT label the devices with their names — the student must fill those in.`,

  network_diagram_labeled: `Composition: a wired computer network diagram with labels.
Show [DEVICE_COUNT] devices connected by straight black lines (cables).
Devices to draw: [DEVICE_LIST].
Draw each device as a simple labelled icon — desktop computer as a monitor+keyboard unit, laptop as an angled open screen, printer as a rectangular box with a paper slot, router as a cylinder or box with antenna.
Connect all devices with straight bold black lines. Label each device clearly below its icon.`,

  microbit_device: `Composition: a BBC micro:bit microcontroller board, front view.
Draw the board as a rounded rectangle. On the board show: a 5×5 grid of small LED dots centred on the board; a circular button labelled 'A' on the left edge; a circular button labelled 'B' on the right edge; a row of edge-connector pins along the bottom edge (show at least pins 0, 1, 2, 3V, GND as small rectangles).
Draw a bold black arrow pointing to [TARGET_COMPONENT]. Beside the arrowhead, leave a blank rectangular box (approximately 3×0.6 cm) for the student to write the component name.
Do NOT write the component name on the image.`,

  device_identification: `Composition: [DEVICE_COUNT] computing devices shown side-by-side, each inside a lightly outlined panel.
Devices to draw: [DEVICE_DESCRIPTIONS].
Draw each device as a simple clean line-art illustration without labels or names.
Below each device, draw a blank rectangular box (approximately 3×0.6 cm) for the student to write the device name.
Arrange panels evenly across the image with clear separation.`,

  standalone_vs_networked: `Composition: three computing setups shown side-by-side, each in its own panel labelled 'a.', 'b.', 'c.'.
Panel a: a single standalone desktop computer (monitor + keyboard), nothing else connected.
Panel b: a desktop computer connected by a cable to a printer (two devices linked).
Panel c: a laptop connected by a wireless signal icon to a cloud/internet symbol and another device.
Below each panel, a blank tick-box square (about 0.8×0.8 cm) for the student to tick the standalone device.
Do NOT label which is standalone.`,

  electronic_form: `Composition: a simple digital form on a white screen.
Show: a question label at the top ('[QUESTION_TEXT]'), followed by [OPTION_COUNT] checkbox options each on its own line ('[OPTION_LIST]'). Below the checkboxes, a short-answer text field with label '[FIELD_LABEL]' and a blank input line.
Style: clean UI line-art — rectangles for checkboxes and the input field, thin ruled line inside the input field. No colour, no background tint.`,

  scratch_blocks_ai: `Composition: Scratch programming blocks in the style of MIT Scratch 3.0 block coding.
Show the following sequence of blocks, stacked vertically:
[BLOCK_SEQUENCE]
Each block is a rounded rectangle with a jigsaw notch at the top and a matching bump at the bottom (so they interlock). Control blocks (repeat, if) are C-shaped (open bracket shape). Motion blocks are slightly wider. All blocks labelled with their instruction text in bold.
Black outlines only, no colour fills, clear legible text inside each block.
The last block in each stack ends cleanly — no trailing lines, no dangling connectors, no implied continuation below the final block.`,

  flowchart: `Composition: a programming flowchart using standard symbols.
Shape key (strictly follow):
  • Oval/stadium shape = START or END (terminal)
  • Rectangle = Process or action step
  • Diamond = Decision (has two exit arrows labelled 'Yes' and 'No')
  • Arrows = flow direction, with arrowheads
Flowchart to draw:
[FLOWCHART_STEPS]
Layout: top-to-bottom flow. Decision diamonds have 'Yes' exiting downward and 'No' exiting to the right (or left). All branches reconnect before END.
Text inside each shape must be legible and concise. Arrowheads on all connecting lines. No colour fills — white shapes with bold black outlines.
Do NOT add a title or legend.`,

  wired_vs_wireless: `Composition: two side-by-side panels comparing wired and wireless connections.
Left panel labelled 'Wired': a desktop computer connected by a straight bold cable line to a router box. The cable is clearly visible and solid.
Right panel labelled 'Wireless': a laptop and a router box with no cable between them — instead show three curved arc lines (WiFi signal waves) radiating from the router toward the laptop.
Below each panel, a blank rectangular answer box (approximately 3×0.6 cm) for the student to write the connection type.
Label each panel with 'a.' and 'b.' in the top-left corner. Do NOT write 'wired' or 'wireless' anywhere in the image — the student must identify them.`,

  makecode_blocks_ai: `Composition: Microsoft MakeCode block coding diagram in the style of MakCode for micro:bit.
Show the following sequence of blocks, stacked vertically and indented where nested:
[BLOCK_SEQUENCE]
Each block is a rounded rectangle. Container blocks (on button pressed, repeat) wrap around nested blocks visually. Labels inside each block in bold clear text.
Black outlines only, no colour fills. Show the 'on button A pressed' event block at the top if present.`,
}

/**
 * Build the full image brief from the composition key and substitutions.
 * @param compositionKey  Key from COMPOSITIONS above
 * @param substitutions   Map of [PLACEHOLDER] → replacement value
 */
export function buildImageBrief(
  compositionKey: string,
  substitutions: Record<string, string> = {},
): string {
  const composition = COMPOSITIONS[compositionKey] ?? compositionKey
  let resolved = composition
  for (const [key, value] of Object.entries(substitutions)) {
    resolved = resolved.replaceAll(`[${key}]`, value)
  }
  return `${STYLE_DNA}\n\nComposition:\n${resolved}`
}
