/**
 * PDF Export Utility
 *
 * Uses browser print functionality with a dedicated print window.
 * This approach is simpler and produces better formatted PDFs than
 * client-side PDF libraries for document-style content.
 */

import { optionText } from './question-paper/layout';
import { matchColumns } from './question-paper/match-columns';
import { escapeXml } from './svg/shared';

const esc = (value: unknown) => escapeXml(value == null ? '' : String(value));

export interface PrintOptions {
  title: string;
  filename?: string;
}

/**
 * Opens a print dialog for the given HTML content
 */
export function printContent(html: string, options: PrintOptions): void {
  const printWindow = window.open('', '_blank');
  if (!printWindow) {
    alert('Please allow popups to export PDF');
    return;
  }

  const fullHtml = `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="utf-8">
      <title>${options.title}</title>
      <style>
        * {
          box-sizing: border-box;
          margin: 0;
          padding: 0;
        }

        body {
          font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
          font-size: 12pt;
          line-height: 1.5;
          color: #1a1a1a;
          padding: 20mm;
          max-width: 210mm;
          margin: 0 auto;
        }

        h1 {
          font-size: 18pt;
          margin-bottom: 16pt;
          color: #111;
          border-bottom: 2px solid #333;
          padding-bottom: 8pt;
        }

        h2 {
          font-size: 14pt;
          margin-top: 16pt;
          margin-bottom: 8pt;
          color: #222;
        }

        h3 {
          font-size: 12pt;
          margin-top: 12pt;
          margin-bottom: 6pt;
          color: #333;
        }

        h4 {
          font-size: 11pt;
          margin-top: 10pt;
          margin-bottom: 4pt;
          color: #444;
        }

        p {
          margin-bottom: 8pt;
        }

        ul, ol {
          margin-left: 20pt;
          margin-bottom: 8pt;
        }

        li {
          margin-bottom: 4pt;
        }

        .header {
          text-align: center;
          margin-bottom: 20pt;
          padding-bottom: 12pt;
          border-bottom: 1px solid #ccc;
        }

        .header h1 {
          border-bottom: none;
          margin-bottom: 8pt;
        }

        .header-info {
          display: flex;
          justify-content: space-between;
          font-size: 10pt;
          color: #666;
        }

        .section {
          margin-bottom: 16pt;
        }

        .section-title {
          page-break-after: avoid;
          background: #f5f5f5;
          padding: 8pt 12pt;
          margin-bottom: 8pt;
          border-left: 4px solid #333;
        }

        .question {
          margin-bottom: 12pt;
          padding: 8pt;
          border: 1px solid #ddd;
          border-radius: 4pt;
          page-break-inside: avoid;
        }

        .question-number {
          font-weight: bold;
          color: #333;
        }

        .question-marks {
          float: right;
          padding-left: 10pt;
          font-size: 10pt;
          color: #666;
        }

        .options {
          margin-left: 16pt;
          margin-top: 8pt;
        }

        .options li {
          list-style: none;
        }

        .question-text { white-space: pre-line; }
        .grid { width: 100%; border-collapse: collapse; margin: 8pt 0; }
        .grid th, .grid td { border: 1px solid #000; padding: 4pt 6pt; text-align: left; }
        .grid.sort td { height: 70pt; }
        .chips span { display: inline-block; border: 1px solid #555; padding: 1pt 8pt; margin: 2pt; }
        .write-line { border-bottom: 1px solid #777; height: 22pt; }

        .answer-key {
          margin-top: 24pt;
          padding-top: 12pt;
          border-top: 2px solid #333;
        }

        .answer-grid {
          display: grid;
          grid-template-columns: repeat(2, 1fr);
          gap: 4pt;
          font-size: 10pt;
        }

        .answer-item {
          padding: 4pt;
          background: #f9f9f9;
        }

        .objectives {
          background: #f0f7ff;
          padding: 12pt;
          border-radius: 4pt;
          margin-bottom: 16pt;
        }

        .activity {
          background: #fff8f0;
          padding: 8pt;
          border-radius: 4pt;
          margin-bottom: 8pt;
        }

        .materials {
          background: #f0fff4;
          padding: 8pt;
          border-radius: 4pt;
        }

        .badge {
          display: inline-block;
          padding: 2pt 6pt;
          background: #e0e0e0;
          border-radius: 2pt;
          font-size: 9pt;
          margin-right: 4pt;
        }

        .instructions {
          font-style: italic;
          color: #555;
          margin-bottom: 12pt;
          padding: 8pt;
          background: #fafafa;
          border-left: 3px solid #999;
        }

        /* A heading never stays behind on the page before its first question */
        .section > .instructions,
        .section > .chips {
          page-break-after: avoid;
        }

        .question-image {
          margin: 8pt 0;
          text-align: center;
        }

        .question-image svg {
          max-width: 100%;
          height: auto;
        }

        .question-image img {
          max-width: 400px;
          max-height: 300px;
        }

        @media print {
          body {
            padding: 0;
          }

          .no-print {
            display: none;
          }

          .page-break {
            page-break-before: always;
          }
        }
      </style>
    </head>
    <body>
      ${html}
    </body>
    </html>
  `;

  printWindow.document.write(fullHtml);
  printWindow.document.close();

  // Wait for content to load, then trigger print
  printWindow.onload = () => {
    printWindow.focus();
    printWindow.print();
  };
}

/**
 * Formats a lesson plan as printable HTML
 */
export function formatLessonPlanForPrint(plan: {
  name: string;
  duration: number;
  objectives: string[];
  sections: {
    introduction: { duration: number; content: string; hook: string };
    mainContent: { duration: number; topics: string[]; teachingStrategies: string[] };
    activities: { duration: number; activities: Array<{ name: string; description: string; materials?: string[] }> };
    assessment: { duration: number; methods: string[]; questions: string[] };
    differentiation: { advanced: string[]; struggling: string[] };
  };
  materials: string[];
}): string {
  return `
    <div class="header">
      <h1>${plan.name}</h1>
      <div class="header-info">
        <span>Duration: ${plan.duration} minutes</span>
        <span>Generated: ${new Date().toLocaleDateString()}</span>
      </div>
    </div>

    <div class="objectives">
      <h2>Learning Objectives</h2>
      <ol>
        ${plan.objectives.map((obj) => `<li>${obj}</li>`).join('')}
      </ol>
    </div>

    <div class="section">
      <div class="section-title">
        <h2>Introduction <span class="badge">${plan.sections.introduction.duration} min</span></h2>
      </div>
      <p>${plan.sections.introduction.content}</p>
      <p><strong>Hook:</strong> ${plan.sections.introduction.hook}</p>
    </div>

    <div class="section">
      <div class="section-title">
        <h2>Main Content <span class="badge">${plan.sections.mainContent.duration} min</span></h2>
      </div>
      <h4>Topics</h4>
      <ul>
        ${plan.sections.mainContent.topics.map((t) => `<li>${t}</li>`).join('')}
      </ul>
      <h4>Teaching Strategies</h4>
      <ul>
        ${plan.sections.mainContent.teachingStrategies.map((s) => `<li>${s}</li>`).join('')}
      </ul>
    </div>

    <div class="section">
      <div class="section-title">
        <h2>Activities <span class="badge">${plan.sections.activities.duration} min</span></h2>
      </div>
      ${plan.sections.activities.activities
        .map(
          (a) => `
        <div class="activity">
          <h4>${a.name}</h4>
          <p>${a.description}</p>
          ${a.materials?.length ? `<p><strong>Materials:</strong> ${a.materials.join(', ')}</p>` : ''}
        </div>
      `
        )
        .join('')}
    </div>

    <div class="section">
      <div class="section-title">
        <h2>Assessment <span class="badge">${plan.sections.assessment.duration} min</span></h2>
      </div>
      <h4>Methods</h4>
      <ul>
        ${plan.sections.assessment.methods.map((m) => `<li>${m}</li>`).join('')}
      </ul>
      <h4>Questions</h4>
      <ol>
        ${plan.sections.assessment.questions.map((q) => `<li>${q}</li>`).join('')}
      </ol>
    </div>

    <div class="section">
      <div class="section-title">
        <h2>Differentiation</h2>
      </div>
      <h4>For Advanced Students</h4>
      <ul>
        ${plan.sections.differentiation.advanced.map((a) => `<li>${a}</li>`).join('')}
      </ul>
      <h4>For Struggling Students</h4>
      <ul>
        ${plan.sections.differentiation.struggling.map((s) => `<li>${s}</li>`).join('')}
      </ul>
    </div>

    ${
      plan.materials.length > 0
        ? `
    <div class="materials">
      <h2>Materials Needed</h2>
      <ul>
        ${plan.materials.map((m) => `<li>${m}</li>`).join('')}
      </ul>
    </div>
    `
        : ''
    }
  `;
}

/**
 * Formats a question paper as printable HTML
 */
export function formatQuestionPaperForPrint(
  paper: {
    name: string;
    totalMarks: number;
    duration: number;
    sections: Array<{
      name: string;
      instructions: string;
      totalMarks: number;
      questions: Array<{
        number: number;
        text: string;
        marks: number;
        type: string;
        options?: string[];
        items?: string[];
        categories?: string[];
        tableHeaders?: string[];
        tableRows?: unknown[];
        answerLines?: number;
        image?: {
          kind: string;
          svgData?: string;
          base64Data?: string;
          alt: string;
        };
      }>;
    }>;
  },
  includeAnswers: boolean = false,
  answerKey?: Array<{ questionNumber: string; answer: string }>
): string {
  const sectionPrefixes = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];

  function renderQuestionImage(q: { image?: { kind: string; svgData?: string; base64Data?: string; alt: string } }): string {
    if (!q.image) return '';
    if (q.image.svgData) {
      return `<div class="question-image">${q.image.svgData}</div>`;
    }
    if (q.image.base64Data) {
      return `<div class="question-image"><img src="data:image/png;base64,${q.image.base64Data}" alt="${q.image.alt}" style="max-width: 400px; max-height: 300px;" /></div>`;
    }
    return '';
  }

  const table = (head: string[], rows: unknown[][]) =>
    `<table class="grid"><tr>${head.map((h) => `<th>${esc(h)}</th>`).join('')}</tr>${rows
      .map((r) => `<tr>${r.map((c) => `<td>${esc(c) || '&nbsp;'}</td>`).join('')}</tr>`)
      .join('')}</table>`;
  const hasBank = (type: string) => type === 'fill_blank_word_bank' || type === 'complete_paragraph';

  /** Everything under the question text: choices, tables, things to sort, lines to write on. */
  function renderParts(q: (typeof paper.sections)[number]['questions'][number]): string {
    const parts: string[] = [];
    if (q.type === 'match' && q.items?.length) {
      const { left, right } = matchColumns(q.items);
      parts.push(table(['Column A', 'Column B'], left.map((t, i) => [`${i + 1}. ${t}`, `${'abcdefghijklmnopqrstuvwxyz'[i]}. ${right[i]}`])));
    } else {
      if (q.items?.length) parts.push(`<p class="chips">${q.items.map((i) => `<span>${esc(i)}</span>`).join(' ')}</p>`);
      if (q.categories?.length) parts.push(table(q.categories, [q.categories.map(() => '')]).replace('class="grid"', 'class="grid sort"'));
    }
    if (q.options?.length && !hasBank(q.type)) {
      parts.push(`<ul class="options">${q.options.map((o, i) => `<li>${'ABCDEF'[i]}) ${esc(optionText(o))}</li>`).join('')}</ul>`);
    }
    if (q.type === 'true_false') parts.push('<p class="chips"><span>True</span> <span>False</span></p>');
    if (q.tableHeaders?.length) {
      const rows = (q.tableRows ?? []).map((r) => (Array.isArray(r) ? r : r && typeof r === 'object' ? Object.values(r) : [r]));
      parts.push(table(q.tableHeaders, rows));
    }
    if (q.type !== 'true_false') parts.push('<div class="write-line"></div>'.repeat(Math.min(12, q.answerLines ?? 0)));
    return parts.join('');
  }

  return `
    <div class="header">
      <h1>${paper.name}</h1>
      <div class="header-info">
        <span>Total Marks: ${paper.totalMarks}</span>
        <span>Duration: ${paper.duration} minutes</span>
      </div>
    </div>

    <div class="instructions">
      <strong>General Instructions:</strong>
      <ul>
        <li>Answer all questions.</li>
        <li>Write clearly and legibly.</li>
        <li>Show all working where applicable.</li>
      </ul>
    </div>

    ${paper.sections
      .map(
        (section, sIdx) => `
      <div class="section">
        <div class="section-title">
          <h2>${section.name} <span class="badge">${section.totalMarks} marks</span></h2>
        </div>
        <p class="instructions">${esc(section.instructions)}</p>

        ${
          hasBank(section.questions[0]?.type ?? '') && section.questions[0].options?.length
            ? `<p class="chips"><strong>Word bank:</strong> ${section.questions[0].options.map((w) => `<span>${esc(w)}</span>`).join(' ')}</p>`
            : ''
        }
        ${section.questions
          .map(
            (q) => `
          <div class="question">
            <span class="question-marks">[${q.marks} ${q.marks === 1 ? 'mark' : 'marks'}]</span>
            <span class="question-number">${sectionPrefixes[sIdx] || 'Q'}${q.number}.</span>
            <span class="question-text">${esc(q.text)}</span>
            ${renderQuestionImage(q)}
            ${renderParts(q)}
          </div>
        `
          )
          .join('')}
      </div>
    `
      )
      .join('')}

    ${
      includeAnswers && answerKey
        ? `
      <div class="answer-key page-break">
        <h2>Answer Key</h2>
        <div class="answer-grid">
          ${answerKey.map((item) => `<div class="answer-item"><strong>${esc(item.questionNumber)}:</strong> ${esc(item.answer)}</div>`).join('')}
        </div>
      </div>
    `
        : ''
    }
  `;
}

/**
 * Export lesson plan as PDF
 */
export function exportLessonPlanPdf(plan: Parameters<typeof formatLessonPlanForPrint>[0]): void {
  const html = formatLessonPlanForPrint(plan);
  printContent(html, { title: plan.name });
}

/**
 * Export question paper as PDF
 */
export function exportQuestionPaperPdf(
  paper: Parameters<typeof formatQuestionPaperForPrint>[0],
  includeAnswers: boolean = false,
  answerKey?: Array<{ questionNumber: string; answer: string }>
): void {
  const html = formatQuestionPaperForPrint(paper, includeAnswers, answerKey);
  printContent(html, { title: paper.name });
}
