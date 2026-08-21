'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { questionPaperService } from '@/services/question-paper-service';
import { subjectService } from '@/services/subject-service';
import { classService } from '@/services/class-service';
import { PrintablePaper } from '@/components/generation/printable-paper';
import type { QuestionPaperWithParsed } from '@/services/question-paper-service';

interface PaperMeta {
  subjectName: string;
  className: string;
}

export default function PrintPage() {
  const params = useParams();
  const id = params.id as string;

  const [paper, setPaper] = useState<QuestionPaperWithParsed | null>(null);
  const [meta, setMeta] = useState<PaperMeta>({ subjectName: '', className: '' });
  const [error, setError] = useState('');

  useEffect(() => {
    async function load() {
      try {
        const raw = await questionPaperService.getById(id);
        if (!raw) { setError('Paper not found'); return; }
        const parsed = questionPaperService.parsePaper(raw);
        setPaper(parsed);

        const subject = await subjectService.getById(raw.subjectId);
        if (subject) {
          setMeta(prev => ({ ...prev, subjectName: subject.name }));
          const cls = await classService.getById(subject.classId);
          if (cls) setMeta(prev => ({ ...prev, className: cls.name }));
        }
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Failed to load paper');
      }
    }
    load();
  }, [id]);

  if (error) {
    return (
      <div style={{ padding: '2rem', fontFamily: 'sans-serif', color: '#c00' }}>
        Error: {error}
      </div>
    );
  }

  if (!paper) {
    return (
      <div style={{ padding: '2rem', fontFamily: 'sans-serif', color: '#666' }}>
        Loading…
      </div>
    );
  }

  return (
    <PrintablePaper
      paper={paper}
      subjectName={meta.subjectName}
      className={meta.className}
    />
  );
}
