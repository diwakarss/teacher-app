import { AlertTriangle, CheckCircle } from 'lucide-react';
import type { PaperReport } from '@/lib/question-paper/pipeline';

/** Tells the teacher, in plain words, what was checked and what is left to look at. */
export function QuestionPaperChecks({ report }: { report: PaperReport }) {
  const open = [...new Set(report.open.map((p) => p.id))];
  const fine = open.length === 0 && report.reviewed;
  const short = report.open.flatMap((p) => (p.missing ? [{ id: p.id, ...p.missing }] : []));

  return (
    <div
      role={short.length ? 'alert' : undefined}
      className={`flex gap-3 rounded-md border p-3 text-sm ${
        fine
          ? 'border-green-200 bg-green-50 text-green-800'
          : short.length
            ? 'border-red-300 bg-red-50 text-red-900'
            : 'border-amber-300 bg-amber-50 text-amber-900'
      }`}
    >
      {fine ? (
        <CheckCircle className="mt-0.5 h-5 w-5 flex-shrink-0" />
      ) : (
        <AlertTriangle className="mt-0.5 h-5 w-5 flex-shrink-0" />
      )}
      <div className="space-y-1">
        {short.length > 0 && (
          <p className="font-medium">
            This paper is not complete:{' '}
            {short.map((s) => `${s.id} has ${s.have} of ${s.need} pairs`).join('; ')}. Press
            Regenerate before you print.
          </p>
        )}
        <p className="font-medium">
          {open.length > 0
            ? `Please check ${open.join(', ')} before you print.`
            : report.reviewed
              ? 'Every question was compared with the book and your earlier papers, and solved once more.'
              : 'The questions are new, but the answers were not solved a second time. Please check the answer key.'}
        </p>
        {report.replaced > 0 && (
          <p>
            {report.replaced} weak or repeated{' '}
            {report.replaced === 1 ? 'question was' : 'questions were'} replaced.
          </p>
        )}
      </div>
    </div>
  );
}
