import type { ReactElement } from 'react';

import { iconSvg } from '@time-finder/ui';
import type { AnswerLine as AnswerLineModel } from '../../model/answer';
import './answerLine.css';

export interface AnswerLineProps {
  line: AnswerLineModel;
  onJump: (slot: number) => void;
}

/**
 * One-line answer summary (ADR-0018 item 3, round 16): thumb/tilde badge +
 * "Best"/"OK" range, or first out-of-hours zone with "+N", and optional
 * "Best ›" / "Least bad ›" jump button. `title` carries the UTC instant.
 */
export function AnswerLine({ line, onJump }: AnswerLineProps): ReactElement {
  if (line.kind === 'need') {
    return (
      <p className="tf-answerline" aria-live="polite" data-testid="answer-line">
        <span className="tf-answerline-txt tf-muted">{line.text}</span>
      </p>
    );
  }

  return (
    <p className="tf-answerline" title={line.utcTitle} aria-live="polite" data-testid="answer-line">
      {line.kind === 'rated' ? (
        <>
          <span
            className={`tf-answerline-rt tf-answerline-rt--${line.rating}`}
            aria-hidden="true"
            // Static handoff SVG icon from @time-finder/ui
            dangerouslySetInnerHTML={{
              __html: iconSvg(line.rating === 'best' ? 'bestThumb' : 'okTilde', 14),
            }}
          />
          <span className="tf-answerline-txt">
            <b>{line.rating === 'best' ? 'Best' : 'OK'}</b> {line.range} {line.code}
          </span>
        </>
      ) : (
        <span className="tf-answerline-txt">
          <b>{line.code}</b> {line.time} {line.why}
          {line.more > 0 ? <span className="tf-muted"> +{line.more}</span> : null}
        </span>
      )}
      {line.jump ? (
        <button
          type="button"
          className="tf-answerline-jump"
          data-testid="answer-jump"
          onClick={() => onJump(line.jump!.slot)}
        >
          {line.jump.label}
        </button>
      ) : null}
    </p>
  );
}
