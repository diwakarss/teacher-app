import {
  Document,
  Packer,
  Paragraph,
  TextRun,
  Table,
  TableRow,
  TableCell,
  ImageRun,
  HeadingLevel,
  AlignmentType,
  BorderStyle,
  WidthType,
  ShadingType,
  convertInchesToTwip,
  LevelFormat,
} from 'docx';
import type {
  IBorderOptions,
  ITableBordersOptions,
  ITableCellBorders,
} from 'docx';
import type { PaperSection, FlexibleQuestion } from './prompts/question-paper-prompt';
import { resolveImage } from './image-resolver';
import { optionText } from './question-paper/layout';
import { matchColumns } from './question-paper/match-columns';

interface ExportPaperInput {
  name: string;
  subjectName: string;
  className: string;
  duration: number;
  totalMarks: number;
  template: string;
  sections: PaperSection[];
  answerKey: Array<{ questionNumber: string; answer: string }>;
}

// ── Border helpers ───────────────────────────────────────────────────────────

const BORDER_SOLID: IBorderOptions = { style: BorderStyle.SINGLE, size: 4, color: '000000' };
const BORDER_NONE: IBorderOptions = { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' };

const TABLE_BORDERS_SOLID: ITableBordersOptions = {
  top: BORDER_SOLID, bottom: BORDER_SOLID, left: BORDER_SOLID, right: BORDER_SOLID,
  insideHorizontal: BORDER_SOLID, insideVertical: BORDER_SOLID,
};
const TABLE_BORDERS_NONE: ITableBordersOptions = {
  top: BORDER_NONE, bottom: BORDER_NONE, left: BORDER_NONE, right: BORDER_NONE,
  insideHorizontal: BORDER_NONE, insideVertical: BORDER_NONE,
};
const CELL_BORDERS_NONE: ITableCellBorders = {
  top: BORDER_NONE, bottom: BORDER_NONE, left: BORDER_NONE, right: BORDER_NONE,
};
const CELL_BORDERS_SOLID: ITableCellBorders = {
  top: BORDER_SOLID, bottom: BORDER_SOLID, left: BORDER_SOLID, right: BORDER_SOLID,
};

// ── Text helpers ─────────────────────────────────────────────────────────────

const SECTION_LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const OPT_LETTERS = ['a', 'b', 'c', 'd', 'e', 'f'];

function t(text: string, bold = false, size = 22, color?: string, italics = false): TextRun {
  return new TextRun({ text, bold, size, color, italics });
}

function spacer(after = 80): Paragraph {
  return new Paragraph({ spacing: { after }, children: [] });
}

function hr(): Paragraph {
  return new Paragraph({
    border: { bottom: { style: BorderStyle.SINGLE, size: 12, color: '000000', space: 4 } },
    spacing: { after: 80 },
    children: [],
  });
}

// ── Image helpers ────────────────────────────────────────────────────────────

function b64ToUint8Array(b64: string): Uint8Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

async function fetchBytes(path: string): Promise<Uint8Array | null> {
  try {
    const res = await fetch(path);
    if (!res.ok) return null;
    return new Uint8Array(await res.arrayBuffer());
  } catch { return null; }
}

function pngSize(bytes: Uint8Array): { w: number; h: number } {
  const v = new DataView(bytes.buffer);
  return { w: v.getUint32(16, false), h: v.getUint32(20, false) };
}

function imageRun(bytes: Uint8Array, widthPx: number): ImageRun {
  const { w, h } = pngSize(bytes);
  return new ImageRun({
    data: bytes,
    transformation: { width: widthPx, height: Math.round(widthPx * h / w) },
    type: 'png',
  });
}

/** Word cannot show our SVG pictures everywhere, so they go in as sharp PNGs. */
async function svgToPng(svg: string): Promise<{ bytes: Uint8Array; width: number } | null> {
  const width = Number(svg.match(/<svg[^>]*\swidth="([\d.]+)"/)?.[1]);
  const height = Number(svg.match(/<svg[^>]*\sheight="([\d.]+)"/)?.[1]);
  if (!width || !height) return null;
  const img = new Image();
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  await img.decode();
  const canvas = document.createElement('canvas');
  const SCALE = 3; // about 300 dots per inch on paper
  canvas.width = width * SCALE;
  canvas.height = height * SCALE;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  return { bytes: b64ToUint8Array(canvas.toDataURL('image/png').split(',')[1]), width };
}

interface PaperImage {
  bytes: Uint8Array;
  width: number;
}

// ── Question renderer ────────────────────────────────────────────────────────

type DocChild = Paragraph | Table;

function renderQuestion(
  q: FlexibleQuestion,
  letter: string,
  qType: string,
  imageMap: Map<string, PaperImage>,
): DocChild[] {
  const out: DocChild[] = [];
  const marksLabel = `  (${q.marks} mark${q.marks !== 1 ? 's' : ''})`;
  const picture = imageMap.get(`${letter}${q.number}`);

  // The question stays on one page with its picture, choices or table
  out.push(new Paragraph({
    keepNext: true,
    keepLines: true,
    spacing: { before: 100, after: 60 },
    children: [
      t(`${letter}${q.number}. `, true, 22),
      ...q.text.split('\n').map((l, i) => new TextRun({ text: l, size: 22, break: i ? 1 : 0 })),
      t(marksLabel, false, 20, '666666', true),
    ],
  }));

  // Image
  if (picture) {
    out.push(new Paragraph({
      alignment: AlignmentType.CENTER,
      keepNext: true,
      spacing: { before: 60, after: 60 },
      children: [imageRun(picture.bytes, Math.min(picture.width, 540))],
    }));
  }

  // MCQ options
  if (qType === 'mcq' && q.options?.length) {
    q.options.forEach((opt, i) => {
      out.push(new Paragraph({
        indent: { left: convertInchesToTwip(0.3) },
        keepNext: i < q.options!.length - 1,
        spacing: { after: 40 },
        children: [t(`(${OPT_LETTERS[i]}) ${optionText(opt)}`)],
      }));
    });
  }

  const cell = (text: string, head = false) => new TableCell({
    borders: CELL_BORDERS_SOLID,
    ...(head ? { shading: { type: ShadingType.SOLID, color: 'DDDDDD' } } : {}),
    children: [new Paragraph({ children: [t(text, head, head ? 20 : 22)] })],
  });
  const addTable = (head: string[], rows: string[][]) => {
    out.push(new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      borders: TABLE_BORDERS_SOLID,
      rows: [head, ...rows].map((r, i) => new TableRow({ children: r.map((c) => cell(c, i === 0)) })),
    }));
    out.push(spacer(60));
  };

  if (qType === 'match' && q.items?.length) {
    const { left, right } = matchColumns(q.items);
    addTable(['Column A', 'Column B'], left.map((term, i) => [`${i + 1}. ${term}`, `${'abcdefghijklmnopqrstuvwxyz'[i]}. ${right[i]}`]));
  } else if (q.items?.length) {
    out.push(new Paragraph({ spacing: { before: 40, after: 60 }, children: [t(q.items.join('     '))] }));
  }
  // One empty column for each group, tall enough to write in
  if (q.categories?.length) addTable(q.categories, Array.from({ length: 4 }, () => q.categories!.map(() => '')));

  if (qType === 'true_false') {
    out.push(new Paragraph({ indent: { left: convertInchesToTwip(0.3) }, spacing: { after: 60 }, children: [t('True   /   False')] }));
  }

  if (q.tableHeaders?.length) {
    addTable(q.tableHeaders, (q.tableRows ?? []).map((row: unknown) =>
      (Array.isArray(row) ? row : typeof row === 'object' && row !== null ? Object.values(row) : [row]).map((c) => String(c ?? ''))));
  }

  // Answer lines
  if (qType !== 'true_false' && q.answerLines && q.answerLines > 0) {
    // Word joins paragraphs with the same border into one box; "between" draws every line
    const rule = { style: BorderStyle.SINGLE, size: 4, color: '999999', space: 2 };
    for (let i = 0; i < q.answerLines; i++) {
      out.push(new Paragraph({
        border: { bottom: rule, between: rule },
        keepNext: i < q.answerLines - 1,
        spacing: { before: 120, after: 60 },
        children: [t('')],
      }));
    }
  }

  return out;
}

// ── Main export ──────────────────────────────────────────────────────────────

export async function exportToDocx(input: ExportPaperInput): Promise<void> {
  const templateLabel = (
    input.template === 'mtpt' ? 'Mid Term Progression Test (MTPT)' :
    input.template === 'final' ? 'Final Examination' :
    input.template === 'unit' ? 'Unit Test' :
    input.template.toUpperCase()
  );

  // Build image map
  const imageMap = new Map<string, PaperImage>();
  for (let si = 0; si < input.sections.length; si++) {
    const letter = SECTION_LETTERS[si] ?? `S${si + 1}`;
    for (const q of input.sections[si].questions) {
      if (!q.image) continue;
      const image = resolveImage(q.image);
      const picture = image.svgData
        ? await svgToPng(image.svgData)
        : image.base64Data ? { bytes: b64ToUint8Array(image.base64Data), width: 320 } : null;
      if (picture) imageMap.set(`${letter}${q.number}`, picture);
    }
  }

  const [dpsBytes, camBytes] = await Promise.all([
    fetchBytes('/logos/dps-logo.png'),
    fetchBytes('/logos/cambridge-logo.png'),
  ]);

  const children: DocChild[] = [];

  // ── Header: logos + school name ───────────────────────────────────────────
  const logoCells: TableCell[] = [];
  if (dpsBytes) {
    logoCells.push(new TableCell({
      borders: CELL_BORDERS_NONE,
      width: { size: 15, type: WidthType.PERCENTAGE },
      children: [new Paragraph({ children: [imageRun(dpsBytes, 65)] })],
    }));
  }
  logoCells.push(new TableCell({
    borders: CELL_BORDERS_NONE,
    children: [
      new Paragraph({ alignment: AlignmentType.CENTER, children: [t('Delhi Public School, Bangalore East', true, 28)] }),
      new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 0 }, children: [t('Cambridge Primary', false, 22)] }),
    ],
  }));
  if (camBytes) {
    logoCells.push(new TableCell({
      borders: CELL_BORDERS_NONE,
      width: { size: 20, type: WidthType.PERCENTAGE },
      children: [new Paragraph({ alignment: AlignmentType.RIGHT, children: [imageRun(camBytes, 100)] })],
    }));
  }

  children.push(new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, borders: TABLE_BORDERS_NONE, rows: [new TableRow({ children: logoCells })] }));
  children.push(hr());

  // ── Exam title ────────────────────────────────────────────────────────────
  children.push(new Paragraph({
    alignment: AlignmentType.CENTER,
    spacing: { before: 80, after: 80 },
    children: [t(templateLabel.toUpperCase(), true, 26)],
  }));

  // ── Meta row ──────────────────────────────────────────────────────────────
  children.push(new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: TABLE_BORDERS_SOLID,
    rows: [new TableRow({
      children: [
        new TableCell({ borders: CELL_BORDERS_SOLID, children: [new Paragraph({ children: [t('Subject: ', true), t(input.subjectName || '___________')] })] }),
        new TableCell({ borders: CELL_BORDERS_SOLID, children: [new Paragraph({ children: [t('Grade / Class: ', true), t(input.className || '___________')] })] }),
        new TableCell({ borders: CELL_BORDERS_SOLID, children: [new Paragraph({ children: [t('Duration: ', true), t(`${input.duration} minutes`)] })] }),
        new TableCell({ borders: CELL_BORDERS_SOLID, children: [new Paragraph({ children: [t('Max Marks: ', true), t(String(input.totalMarks))] })] }),
      ],
    })],
  }));
  children.push(spacer(80));

  // ── Candidate box ─────────────────────────────────────────────────────────
  children.push(new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: TABLE_BORDERS_SOLID,
    rows: [
      new TableRow({ children: [new TableCell({ borders: CELL_BORDERS_NONE, columnSpan: 3, children: [new Paragraph({ children: [t("Candidate's Name: ", true), t('_'.repeat(50))] })] })] }),
      new TableRow({ children: [
        new TableCell({ borders: CELL_BORDERS_NONE, children: [new Paragraph({ children: [t('Roll Number: ', true), t('_'.repeat(20))] })] }),
        new TableCell({ borders: CELL_BORDERS_NONE, children: [new Paragraph({ children: [t('Section: ', true), t('_'.repeat(15))] })] }),
        new TableCell({ borders: CELL_BORDERS_NONE, children: [new Paragraph({ children: [t('Date: ', true), t('_'.repeat(20))] })] }),
      ] }),
      new TableRow({ children: [new TableCell({ borders: CELL_BORDERS_NONE, columnSpan: 3, children: [new Paragraph({ children: [t("Invigilator's Signature: ", true), t('_'.repeat(40))] })] })] }),
    ],
  }));
  children.push(spacer(80));

  // ── Instructions ──────────────────────────────────────────────────────────
  children.push(new Paragraph({ spacing: { after: 40 }, children: [t('General Instructions:', true)] }));
  [
    'All questions are compulsory.',
    'Read each question carefully before answering.',
    'Write your answers neatly and clearly.',
    'Do not use correction fluid — strike out errors neatly.',
  ].forEach((inst, i) => {
    children.push(new Paragraph({
      indent: { left: convertInchesToTwip(0.3) },
      spacing: { after: 40 },
      children: [t(`${i + 1}. ${inst}`)],
    }));
  });
  children.push(spacer(120));

  // ── Sections ──────────────────────────────────────────────────────────────
  for (let si = 0; si < input.sections.length; si++) {
    const section = input.sections[si];
    const letter = SECTION_LETTERS[si] ?? `S${si + 1}`;
    const marksNote = `  (${section.count} × ${section.marksEach} = ${section.totalMarks} marks)`;
    const qType = section.questionType ?? 'short_answer';

    // Black header bar
    children.push(new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      borders: TABLE_BORDERS_NONE,
      rows: [new TableRow({ children: [new TableCell({
        shading: { type: ShadingType.SOLID, color: '1a1a1a' },
        borders: CELL_BORDERS_NONE,
        children: [new Paragraph({ keepNext: true, children: [t(section.name, true, 24, 'FFFFFF'), t(marksNote, false, 20, 'AAAAAA', true)] })],
      })] })],
    }));

    if (section.instructions) {
      children.push(new Paragraph({ keepNext: true, spacing: { before: 60, after: 60 }, children: [t(section.instructions, false, 20, undefined, true)] }));
    }

    // Word bank (once per section)
    if ((qType === 'fill_blank_word_bank' || qType === 'complete_paragraph') && section.questions[0]?.options?.length) {
      const words = section.questions[0].options;
      children.push(new Paragraph({
        border: { top: BORDER_SOLID, bottom: BORDER_SOLID, left: BORDER_SOLID, right: BORDER_SOLID },
        keepNext: true,
        spacing: { before: 60, after: 80 },
        children: [t('Word Bank: ', true, 20), t(words.join('    '), false, 20)],
      }));
    }

    for (const q of section.questions) {
      const qType2 = qType === 'fill_blank_word_bank' ? 'short_answer' : qType;
      children.push(...renderQuestion(q, letter, qType2, imageMap));
    }

    if (si < input.sections.length - 1) children.push(spacer(120));
  }

  // ── Answer Key ────────────────────────────────────────────────────────────
  // Its own page, so the paper can be handed out without it
  children.push(new Paragraph({ heading: HeadingLevel.HEADING_2, pageBreakBefore: true, spacing: { before: 120, after: 80 }, children: [t('Answer Key', true, 24)] }));
  children.push(new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: TABLE_BORDERS_SOLID,
    rows: [
      new TableRow({ children: [
        new TableCell({ borders: CELL_BORDERS_SOLID, shading: { type: ShadingType.SOLID, color: 'EEEEEE' }, children: [new Paragraph({ children: [t('Question', true, 20)] })] }),
        new TableCell({ borders: CELL_BORDERS_SOLID, shading: { type: ShadingType.SOLID, color: 'EEEEEE' }, children: [new Paragraph({ children: [t('Answer', true, 20)] })] }),
      ] }),
      ...input.answerKey.map(item => new TableRow({ children: [
        new TableCell({ borders: CELL_BORDERS_SOLID, children: [new Paragraph({ children: [t(item.questionNumber, true)] })] }),
        new TableCell({ borders: CELL_BORDERS_SOLID, children: [new Paragraph({ children: [t(item.answer)] })] }),
      ] })),
    ],
  }));

  // ── Build and download ────────────────────────────────────────────────────
  const doc = new Document({
    numbering: {
      config: [{
        reference: 'default-numbering',
        levels: [{
          level: 0,
          format: LevelFormat.DECIMAL,
          text: '%1.',
          alignment: AlignmentType.START,
          style: { paragraph: { indent: { left: convertInchesToTwip(0.5), hanging: convertInchesToTwip(0.25) } } },
        }],
      }],
    },
    sections: [{
      properties: {
        page: {
          margin: {
            top: convertInchesToTwip(1),
            bottom: convertInchesToTwip(1),
            left: convertInchesToTwip(1.2),
            right: convertInchesToTwip(1.2),
          },
        },
      },
      children: children as Paragraph[],
    }],
  });

  const blob = await Packer.toBlob(doc);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${input.name.replace(/[^a-z0-9]/gi, '_')}.docx`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
