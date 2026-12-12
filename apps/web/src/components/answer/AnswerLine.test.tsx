// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { AnswerLine } from './AnswerLine';

describe('AnswerLine', () => {
  afterEach(() => {
    cleanup();
  });

  it('renders need state without badge or jump', () => {
    render(
      <AnswerLine
        line={{ kind: 'need', text: 'Add one more zone to find a time' }}
        onJump={vi.fn()}
      />,
    );
    const el = screen.getByTestId('answer-line');
    expect(el.textContent).toBe('Add one more zone to find a time');
    expect(el.getAttribute('title')).toBeNull();
    expect(screen.queryByTestId('answer-jump')).toBeNull();
  });

  it('renders rated Best and OK states with utcTitle and optional jump', () => {
    const onJump = vi.fn();
    const { rerender } = render(
      <AnswerLine
        line={{
          kind: 'rated',
          rating: 'best',
          range: '10:00\u201310:30 AM',
          code: 'EST',
          utcTitle: '15:00 UTC',
        }}
        onJump={onJump}
      />,
    );
    const el = screen.getByTestId('answer-line');
    expect(el.getAttribute('title')).toBe('15:00 UTC');
    expect(el.querySelector('.tf-answerline-rt--best')).toBeTruthy();
    expect(el.querySelector('b')?.textContent).toBe('Best');
    expect(el.textContent).toContain('10:00\u201310:30 AM EST');
    expect(screen.queryByTestId('answer-jump')).toBeNull();

    rerender(
      <AnswerLine
        line={{
          kind: 'rated',
          rating: 'ok',
          range: '8:30\u20139:00 PM',
          code: 'EST',
          jump: { label: 'Best \u203a', slot: 40 },
          utcTitle: '01:30 UTC',
        }}
        onJump={onJump}
      />,
    );
    expect(el.querySelector('.tf-answerline-rt--ok')).toBeTruthy();
    expect(el.querySelector('b')?.textContent).toBe('OK');
    const jump = screen.getByTestId('answer-jump');
    expect(jump.textContent).toBe('Best \u203a');
    fireEvent.click(jump);
    expect(onJump).toHaveBeenCalledWith(40);
  });

  it('renders out-of-hours state with bold code, time, why, muted +N and jump', () => {
    const onJump = vi.fn();
    const { rerender } = render(
      <AnswerLine
        line={{
          kind: 'out',
          code: 'IST',
          time: '2:00 AM',
          why: 'too early',
          more: 1,
          jump: { label: 'Least bad \u203a', slot: 80 },
          utcTitle: '20:30 UTC',
        }}
        onJump={onJump}
      />,
    );
    const el = screen.getByTestId('answer-line');
    expect(el.getAttribute('title')).toBe('20:30 UTC');
    expect(el.querySelector('b')?.textContent).toBe('IST');
    expect(el.textContent).toContain('IST 2:00 AM too early +1');
    expect(el.querySelector('.tf-muted')?.textContent).toBe(' +1');
    fireEvent.click(screen.getByTestId('answer-jump'));
    expect(onJump).toHaveBeenCalledWith(80);

    rerender(
      <AnswerLine
        line={{
          kind: 'out',
          code: 'PST',
          time: '11:30 PM',
          why: 'too late',
          more: 0,
          utcTitle: '07:30 UTC',
        }}
        onJump={vi.fn()}
      />,
    );
    expect(el.textContent).toBe('PST 11:30 PM too late');
  });
});
