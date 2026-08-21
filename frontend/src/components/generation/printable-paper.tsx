'use client';

import { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import type { QuestionPaperWithParsed } from '@/services/question-paper-service';
import type { FlexibleQuestion, QuestionImage, PaperSection } from '@/lib/prompts/question-paper-prompt';
import { resolveAllImages } from '@/lib/image-resolver';
import { getImageDataUrl, isImageResolved } from '@/lib/image-resolver';

interface Props {
  paper: QuestionPaperWithParsed;
  subjectName: string;
  className: string;
}

// ── Print styles injected into <head> ────────────────────────────────────────

const PRINT_CSS = `
  @import url('https://fonts.googleapis.com/css2?family=Times+New+Roman&display=swap');

  *, *::before, *::after { box-sizing: border-box; }

  body {
    margin: 0;
    padding: 0;
    background: #fff;
    font-family: 'Times New Roman', Times, serif;
    font-size: 11pt;
    color: #000;
  }

  .print-root {
    width: 210mm;
    margin: 0 auto;
    background: #fff;
  }

  .paper-page {
    width: 210mm;
    min-height: 297mm;
    padding: 15mm 20mm 20mm 20mm;
    position: relative;
    page-break-after: always;
  }

  .paper-page:last-child {
    page-break-after: avoid;
  }

  /* ── Cover / Header ───────────────────────────────── */

  .cover-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 6pt;
  }

  .cover-logo {
    height: 52px;
    width: auto;
    object-fit: contain;
  }

  .cover-title {
    text-align: center;
    flex: 1;
    padding: 0 12px;
  }

  .cover-school {
    font-size: 13pt;
    font-weight: bold;
    letter-spacing: 0.5px;
  }

  .cover-tagline {
    font-size: 9pt;
    letter-spacing: 0.3px;
    margin-top: 1pt;
  }

  .cover-divider {
    border: none;
    border-top: 2px solid #000;
    margin: 6pt 0;
  }

  .cover-exam-title {
    text-align: center;
    font-size: 12pt;
    font-weight: bold;
    letter-spacing: 1px;
    text-transform: uppercase;
    margin: 6pt 0 4pt;
  }

  .cover-meta {
    display: flex;
    justify-content: space-between;
    font-size: 10pt;
    border-top: 1px solid #000;
    border-bottom: 1px solid #000;
    padding: 4pt 0;
    margin-bottom: 8pt;
  }

  .cover-meta span {
    display: inline-block;
  }

  /* ── Candidate info box ───────────────────────────── */

  .candidate-box {
    border: 1.5px solid #000;
    padding: 6pt 8pt;
    margin-bottom: 8pt;
  }

  .candidate-row {
    display: flex;
    gap: 16pt;
    margin-bottom: 6pt;
  }

  .candidate-row:last-child {
    margin-bottom: 0;
  }

  .candidate-field {
    flex: 1;
    display: flex;
    align-items: baseline;
    gap: 4pt;
  }

  .candidate-label {
    font-size: 9.5pt;
    white-space: nowrap;
    font-weight: bold;
  }

  .candidate-line {
    flex: 1;
    border-bottom: 1px solid #000;
    min-width: 40px;
  }

  /* ── Instructions ────────────────────────────────── */

  .instructions-box {
    border: 1px solid #000;
    padding: 5pt 8pt;
    margin-bottom: 10pt;
    font-size: 9.5pt;
  }

  .instructions-title {
    font-weight: bold;
    margin-bottom: 3pt;
    font-size: 9.5pt;
  }

  .instructions-list {
    margin: 0;
    padding-left: 16pt;
  }

  .instructions-list li {
    margin-bottom: 1pt;
  }

  /* ── Sections & Questions ────────────────────────── */

  .section-header {
    background: #000;
    color: #fff;
    padding: 3pt 8pt;
    font-size: 10pt;
    font-weight: bold;
    margin-bottom: 2pt;
    display: flex;
    justify-content: space-between;
    align-items: center;
  }

  .section-instructions {
    font-size: 9pt;
    font-style: italic;
    margin-bottom: 6pt;
    padding-left: 2pt;
  }

  .section-marks-note {
    font-size: 9pt;
    margin-bottom: 6pt;
    font-style: italic;
  }

  .question {
    display: flex;
    gap: 6pt;
    margin-bottom: 8pt;
    page-break-inside: avoid;
  }

  .question-num {
    font-weight: bold;
    min-width: 22pt;
    flex-shrink: 0;
    font-size: 10.5pt;
  }

  .question-body {
    flex: 1;
  }

  .question-text {
    font-size: 10.5pt;
    margin-bottom: 4pt;
    line-height: 1.4;
  }

  .question-marks {
    float: right;
    font-size: 9pt;
    color: #444;
    font-style: italic;
  }

  /* ── Question sub-elements ───────────────────────── */

  .mcq-options {
    list-style: none;
    padding: 0;
    margin: 4pt 0 0 8pt;
  }

  .mcq-options li {
    margin-bottom: 2pt;
    font-size: 10.5pt;
  }

  .word-bank {
    border: 1px solid #888;
    padding: 4pt 6pt;
    margin: 4pt 0;
    font-size: 9.5pt;
  }

  .word-bank-title {
    font-weight: bold;
    margin-bottom: 2pt;
  }

  .word-bank-words {
    display: flex;
    flex-wrap: wrap;
    gap: 8pt;
  }

  .answer-lines {
    margin-top: 4pt;
  }

  .answer-line {
    border-bottom: 1px solid #555;
    height: 18pt;
    margin-bottom: 2pt;
  }

  .match-table {
    width: 100%;
    border-collapse: collapse;
    margin: 4pt 0;
    font-size: 10pt;
  }

  .match-table th, .match-table td {
    border: 1px solid #000;
    padding: 3pt 6pt;
    text-align: left;
  }

  .match-table th {
    background: #eee;
    font-size: 9pt;
  }

  .data-table {
    width: 100%;
    border-collapse: collapse;
    margin: 4pt 0;
    font-size: 10pt;
  }

  .data-table th, .data-table td {
    border: 1px solid #000;
    padding: 3pt 6pt;
    text-align: left;
  }

  .data-table th {
    background: #eee;
    font-weight: bold;
    font-size: 9pt;
  }

  .classify-categories {
    display: flex;
    gap: 10pt;
    margin: 4pt 0;
  }

  .classify-cat {
    border: 1px solid #000;
    padding: 3pt 8pt;
    font-size: 9pt;
    font-weight: bold;
  }

  .classify-items {
    display: flex;
    flex-wrap: wrap;
    gap: 6pt;
    margin: 3pt 0;
    font-size: 9.5pt;
  }

  .classify-item {
    border: 1px solid #888;
    padding: 1pt 5pt;
    border-radius: 2pt;
  }

  .question-image {
    margin: 6pt 0;
    text-align: center;
    page-break-inside: avoid;
  }

  .question-image img,
  .question-image svg {
    max-width: 120mm;
    max-height: 70mm;
    object-fit: contain;
  }

  /* ── Footer ─────────────────────────────────────── */

  .page-footer {
    position: absolute;
    bottom: 10mm;
    left: 20mm;
    right: 20mm;
    display: flex;
    justify-content: space-between;
    align-items: center;
    font-size: 8.5pt;
    border-top: 0.5px solid #888;
    padding-top: 3pt;
  }

  .turn-over {
    font-weight: bold;
    font-size: 9pt;
  }

  /* ── Screen-only chrome ──────────────────────────── */

  .screen-toolbar {
    position: fixed;
    top: 0;
    left: 0;
    right: 0;
    z-index: 100;
    background: #1e293b;
    color: #fff;
    padding: 8px 16px;
    display: flex;
    align-items: center;
    gap: 12px;
    font-family: sans-serif;
    font-size: 13px;
    box-shadow: 0 2px 8px rgba(0,0,0,0.3);
  }

  .screen-toolbar button {
    background: #3b82f6;
    color: #fff;
    border: none;
    padding: 6px 14px;
    border-radius: 4px;
    cursor: pointer;
    font-size: 13px;
    font-weight: 600;
  }

  .screen-toolbar button:hover {
    background: #2563eb;
  }

  .screen-toolbar .toolbar-label {
    color: #94a3b8;
    font-size: 12px;
  }

  .print-root-wrapper {
    margin-top: 48px;
  }

  /* ── @media print overrides ─────────────────────── */

  @media print {
    .screen-toolbar { display: none !important; }
    .print-root-wrapper { margin-top: 0; }

    @page {
      size: A4 portrait;
      margin: 0;
    }

    body { background: #fff; }
    .print-root { width: 100%; }

    .paper-page {
      width: 210mm;
      min-height: 297mm;
      padding: 15mm 20mm 20mm 20mm;
      page-break-after: always;
    }

    .paper-page:last-child {
      page-break-after: avoid;
    }
  }
`;

// ── Sub-renderers ────────────────────────────────────────────────────────────

function PrintImage({ image }: { image: QuestionImage }) {
  if (!isImageResolved(image)) {
    return (
      <div className="question-image" style={{
        border: '1.5px dashed #aaa',
        borderRadius: '4px',
        padding: '16px',
        textAlign: 'center',
        color: '#888',
        fontSize: '9pt',
        background: '#fafafa',
        minHeight: '60px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: '8px',
      }}>
        <span style={{ fontSize: '16px' }}>⏳</span>
        <span>Generating image: <em>{image.alt}</em></span>
      </div>
    );
  }

  if (image.svgData) {
    return (
      <div
        className="question-image"
        dangerouslySetInnerHTML={{ __html: image.svgData }}
      />
    );
  }

  const dataUrl = getImageDataUrl(image);
  if (!dataUrl) return null;

  return (
    <div className="question-image">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={dataUrl} alt={image.alt} />
    </div>
  );
}

function PrintQuestion({
  question,
  prefix,
}: {
  question: FlexibleQuestion;
  prefix: string;
}) {
  const isMcq = question.type === 'mcq';
  const isTrueFalse = question.type === 'true_false';
  const isMatch = question.type === 'match';

  const letters = ['a', 'b', 'c', 'd', 'e', 'f'];
  const matchItems = question.items ?? [];
  const matchRowCount = matchItems.length > 0 ? matchItems.length : question.marks;

  return (
    <div className="question">
      <div className="question-num">{prefix}{question.number}.</div>
      <div className="question-body">
        <div className="question-text">
          <span className="question-marks">({question.marks} {question.marks === 1 ? 'mark' : 'marks'})</span>
          {question.text}
        </div>

        {question.image && <PrintImage image={question.image} />}

        {isMcq && question.options && (
          <ul className="mcq-options">
            {question.options.map((opt, i) => (
              <li key={i}>({letters[i]}) {opt}</li>
            ))}
          </ul>
        )}

        {isTrueFalse && (
          <div style={{ display: 'flex', gap: '12pt', marginTop: '4pt' }}>
            <span style={{ border: '1px solid #000', padding: '1pt 8pt', fontSize: '10pt' }}>True</span>
            <span style={{ border: '1px solid #000', padding: '1pt 8pt', fontSize: '10pt' }}>False</span>
          </div>
        )}

        {isMatch && (
          <table className="match-table">
            <thead>
              <tr>
                <th style={{ width: '24pt' }}>#</th>
                <th>Column A</th>
                <th>Column B</th>
              </tr>
            </thead>
            <tbody>
              {Array.from({ length: matchRowCount }).map((_, i) => {
                const item = matchItems[i] ?? '';
                const parts = item.split(/\s*[-–—:]\s*/);
                return (
                  <tr key={i}>
                    <td style={{ textAlign: 'center', color: '#555' }}>{i + 1}.</td>
                    <td>{parts[0] || ''}</td>
                    <td>{parts[1] || ''}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}

        {!isMcq && !isMatch && question.items && question.items.length > 0 && (
          <div className="classify-items">
            {question.items.map((item, i) => (
              <span key={i} className="classify-item">{item}</span>
            ))}
          </div>
        )}

        {question.categories && question.categories.length > 0 && (
          <div className="classify-categories">
            {question.categories.map((cat, i) => (
              <span key={i} className="classify-cat">{cat}</span>
            ))}
          </div>
        )}

        {question.tableHeaders && question.tableHeaders.length > 0 && (
          <table className="data-table">
            <thead>
              <tr>
                {question.tableHeaders.map((h, i) => <th key={i}>{h}</th>)}
              </tr>
            </thead>
            <tbody>
              {(question.tableRows as unknown[] ?? []).map((rawRow, ri) => {
                const cells = Array.isArray(rawRow)
                  ? rawRow.map(String)
                  : typeof rawRow === 'object' && rawRow !== null
                    ? Object.values(rawRow as Record<string, unknown>).map(String)
                    : [String(rawRow)];
                return (
                  <tr key={ri}>
                    {cells.map((cell, ci) => (
                      <td key={ci}>{cell || '___________'}</td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}

        {!isTrueFalse && question.answerLines && question.answerLines > 0 && (
          <div className="answer-lines">
            {Array.from({ length: question.answerLines }).map((_, i) => (
              <div key={i} className="answer-line" />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function PrintSection({
  section,
  prefix,
  isLast,
}: {
  section: PaperSection;
  prefix: string;
  isLast: boolean;
}) {
  const marksNote = `(${section.count} × ${section.marksEach} = ${section.totalMarks} marks)`;
  const isWordBankSection =
    section.questionType === 'fill_blank_word_bank' ||
    section.questionType === 'complete_paragraph';
  const wordBankOptions = isWordBankSection
    ? (section.questions[0]?.options ?? [])
    : [];

  return (
    <div style={{ marginBottom: '12pt' }}>
      <div className="section-header">
        <span>{section.name}</span>
        <span style={{ fontSize: '9pt', fontWeight: 'normal' }}>{marksNote}</span>
      </div>
      {section.instructions && (
        <div className="section-instructions">{section.instructions}</div>
      )}
      {/* Word bank once per section */}
      {isWordBankSection && wordBankOptions.length > 0 && (
        <div className="word-bank">
          <div className="word-bank-title">Word Bank:</div>
          <div className="word-bank-words">
            {wordBankOptions.map((w, i) => <span key={i}>{w}</span>)}
          </div>
        </div>
      )}
      {section.questions.map(q => (
        <PrintQuestion key={q.number} question={q} prefix={prefix} />
      ))}
    </div>
  );
}

// ── Cover page ───────────────────────────────────────────────────────────────

function CoverPage({
  paper,
  subjectName,
  className,
}: {
  paper: QuestionPaperWithParsed;
  subjectName: string;
  className: string;
}) {
  const templateLabel = paper.template === 'mtpt'
    ? 'Mid Term Progression Test (MTPT)'
    : paper.template === 'final'
      ? 'Final Examination'
      : paper.template === 'unit'
        ? 'Unit Test'
        : paper.template.toUpperCase();

  const defaultInstructions = [
    'All questions are compulsory.',
    'Read each question carefully before answering.',
    'Write your answers neatly and clearly.',
    'Do not use correction fluid; strike out errors neatly.',
  ];

  return (
    <>
      {/* Logos + school name */}
      <div className="cover-header">
        <Image
          src="/logos/dps-logo.png"
          alt="Delhi Public School Bangalore East"
          className="cover-logo"
          width={80}
          height={52}
          style={{ objectFit: 'contain' }}
        />
        <div className="cover-title">
          <div className="cover-school">Delhi Public School, Bangalore East</div>
          <div className="cover-tagline">Cambridge Primary</div>
        </div>
        <Image
          src="/logos/cambridge-logo.png"
          alt="Cambridge Assessment International Education"
          className="cover-logo"
          width={120}
          height={52}
          style={{ objectFit: 'contain' }}
        />
      </div>

      <hr className="cover-divider" />

      <div className="cover-exam-title">{templateLabel}</div>

      {/* Exam meta row */}
      <div className="cover-meta">
        <span><b>Subject:</b> {subjectName || '___________'}</span>
        <span><b>Grade / Class:</b> {className || '___________'}</span>
        <span><b>Duration:</b> {paper.duration} minutes</span>
        <span><b>Maximum Marks:</b> {paper.totalMarks}</span>
      </div>

      {/* Candidate info */}
      <div className="candidate-box">
        <div className="candidate-row">
          <div className="candidate-field">
            <span className="candidate-label">Candidate's Name:</span>
            <span className="candidate-line" />
          </div>
        </div>
        <div className="candidate-row">
          <div className="candidate-field" style={{ flex: '0 0 auto', minWidth: '120pt' }}>
            <span className="candidate-label">Roll Number:</span>
            <span className="candidate-line" style={{ minWidth: '60pt' }} />
          </div>
          <div className="candidate-field" style={{ flex: '0 0 auto', minWidth: '100pt' }}>
            <span className="candidate-label">Section:</span>
            <span className="candidate-line" style={{ minWidth: '50pt' }} />
          </div>
          <div className="candidate-field">
            <span className="candidate-label">Date:</span>
            <span className="candidate-line" />
          </div>
        </div>
        <div className="candidate-row" style={{ marginBottom: 0 }}>
          <div className="candidate-field">
            <span className="candidate-label">Invigilator's Signature:</span>
            <span className="candidate-line" />
          </div>
        </div>
      </div>

      {/* Instructions */}
      <div className="instructions-box">
        <div className="instructions-title">General Instructions:</div>
        <ol className="instructions-list">
          {defaultInstructions.map((inst, i) => (
            <li key={i}>{inst}</li>
          ))}
        </ol>
      </div>
    </>
  );
}

// ── Main component ───────────────────────────────────────────────────────────

export function PrintablePaper({ paper, subjectName, className }: Props) {
  const [sections, setSections] = useState(paper.parsedSections);
  const [resolving, setResolving] = useState(false);
  const resolved = useRef(false);

  useEffect(() => {
    if (resolved.current) return;
    resolved.current = true;

    const hasImages = paper.parsedSections.some(s =>
      s.questions.some(q => q.image)
    );
    if (!hasImages) return;

    setResolving(true);
    resolveAllImages(paper.parsedSections)
      .then((updated) => setSections(updated))
      .finally(() => setResolving(false));
  }, [paper.parsedSections]);

  const sectionPrefixes = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  const totalPages = 1 + Math.ceil(sections.length / 2); // rough estimate for footer

  return (
    <>
      <style dangerouslySetInnerHTML={{ __html: PRINT_CSS }} />

      {/* Screen toolbar */}
      <div className="screen-toolbar">
        <button onClick={() => window.print()}>
          🖨 Print / Save as PDF
        </button>
        <span className="toolbar-label">
          {resolving ? 'Resolving images…' : `${paper.name} · ${paper.totalMarks} marks · ${paper.duration} min`}
        </span>
      </div>

      <div className="print-root-wrapper">
        <div className="print-root">
          {/* Page 1: Cover + first section */}
          <div className="paper-page">
            <CoverPage paper={paper} subjectName={subjectName} className={className} />

            {sections.length > 0 && (
              <PrintSection
                section={sections[0]}
                prefix={sectionPrefixes[0]}
                isLast={sections.length === 1}
              />
            )}

            {sections.length > 1 && (
              <div className="page-footer">
                <span>Page 1</span>
                <span className="turn-over">Turn Over ▶</span>
              </div>
            )}
          </div>

          {/* Remaining sections, 2 per page */}
          {sections.slice(1).map((section, i) => {
            const sectionIdx = i + 1;
            const pageNum = sectionIdx + 1;
            const isLastPage = sectionIdx === sections.length - 1;

            return (
              <div key={sectionIdx} className="paper-page">
                <PrintSection
                  section={section}
                  prefix={sectionPrefixes[sectionIdx] || `S${sectionIdx + 1}`}
                  isLast={isLastPage}
                />

                <div className="page-footer">
                  <span>Page {pageNum}</span>
                  {!isLastPage && <span className="turn-over">Turn Over ▶</span>}
                  {isLastPage && <span style={{ fontWeight: 'bold' }}>— End of Paper —</span>}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </>
  );
}
