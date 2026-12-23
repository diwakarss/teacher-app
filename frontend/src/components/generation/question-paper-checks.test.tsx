import { expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { QuestionPaperChecks } from '@/components/generation/question-paper-checks';

it('tells the teacher that a paper with missing pairs is not complete', () => {
  render(
    <QuestionPaperChecks
      report={{ replaced: 0, reviewed: true, open: [{ id: 'C1', reason: 'x', missing: { have: 3, need: 5 } }] }}
    />
  );
  expect(screen.getByRole('alert').textContent).toContain('not complete: C1 has 3 of 5 pairs');
});
