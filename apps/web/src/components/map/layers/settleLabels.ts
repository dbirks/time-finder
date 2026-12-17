/**
 * Round 22 "Added-zone labels" (README): place the added-zone pills so none
 * overlap, each as close to its own slice at 0.62R as the spring and separation
 * allow, with a 5-unit gap. A pure, deterministic port of the prototype's
 * `settleLabels()`: positions depend only on the zones added (angles, sizes and
 * ids), never on the time.
 */

import { C, pt, R } from '../geometry';

/** Pill font size in map units (24 × 0.95, README "Added-zone labels"). */
export const LABEL_FONT_SIZE = 22.8;

/** Home radius factor: each label starts on its own slice at 0.62R. */
export const LABEL_HOME_RADIUS_FACTOR = 0.62;

/** Minimum gap between two pill boxes, in map units. */
export const SETTLE_GAP = 5;

/** Spring rate pulling each label back toward its home in the first rounds. */
export const SETTLE_SPRING_RATE = 0.06;

/** Rounds with a spring; after this, pure separation so nothing overlaps. */
export const SETTLE_SPRING_ROUNDS = 200;

/** Maximum rounds (including the pure separation tail). */
export const SETTLE_MAX_ROUNDS = 260;

/** A settled pill must stay between 0.2R and 0.9R − max(w, h)/4 from the centre. */
export const SETTLE_MIN_RADIUS_FACTOR = 0.2;
export const SETTLE_MAX_RADIUS_FACTOR = 0.9;

/** Leader dot radius on the slice, clamped to 0.3R–0.93R from the centre. */
export const LEADER_MIN_RADIUS_FACTOR = 0.3;
export const LEADER_MAX_RADIUS_FACTOR = 0.93;

/** Extra clearance past the pill's half-size before a pill needs a leader. */
export const LEADER_PAD = 2;

export interface LabelSettleInput {
  id: string;
  /**
   * Longitude (degrees east) of the label's slice centre line. The default
   * home is 0.62R along it; the leader dot sits on it when pushed off.
   */
  angle: number;
  /** Pill box size in map units. */
  w: number;
  h: number;
  /** Optional home override in map units (defaults to 0.62R on `angle`). */
  homeX?: number | undefined;
  homeY?: number | undefined;
}

export interface SettledLabel {
  id: string;
  x: number;
  y: number;
  /** Dot on the slice the leader connects to, or null when the pill covers it. */
  leader: { x: number; y: number } | null;
}

/**
 * Pill box size for a label: width grows with the code length only (the timed
 * suffix " 10:00 AM" is 9 characters), never with the digits, so the pill does
 * not jiggle while scrubbing. Height is 30 × s/15.
 */
export function labelPillSize(
  codeLength: number,
  fontSize: number = LABEL_FONT_SIZE,
  timed: boolean = true,
): { w: number; h: number } {
  const s = fontSize / 15;
  return { w: (18 + (codeLength + (timed ? 9 : 0)) * 8.6) * s, h: 30 * s };
}

interface WorkingLabel {
  id: string;
  angle: number;
  w: number;
  h: number;
  x0: number;
  y0: number;
  x: number;
  y: number;
}

function clampInside(label: WorkingLabel): void {
  const dx = label.x - C;
  const dy = label.y - C;
  const d = Math.hypot(dx, dy);
  const max = R * SETTLE_MAX_RADIUS_FACTOR - Math.max(label.w, label.h) / 4;
  const min = R * SETTLE_MIN_RADIUS_FACTOR;
  if (d > max) {
    label.x = C + (dx / d) * max;
    label.y = C + (dy / d) * max;
  } else if (d < min && d > 0) {
    label.x = C + (dx / d) * min;
    label.y = C + (dy / d) * min;
  }
}

/** Leader dot position for a settled pill on `angle`, clamped onto its slice. */
function leaderFor(label: WorkingLabel, south: boolean): { x: number; y: number } | null {
  const dx = label.x - C;
  const dy = label.y - C;
  const dist = Math.hypot(dx, dy);
  const radius = Math.min(
    R * LEADER_MAX_RADIUS_FACTOR,
    Math.max(R * LEADER_MIN_RADIUS_FACTOR, dist),
  );
  const [ax, ay] = pt(label.angle, radius, south);
  const off =
    Math.abs(ax - label.x) > label.w / 2 + LEADER_PAD ||
    Math.abs(ay - label.y) > label.h / 2 + LEADER_PAD;
  return off ? { x: ax, y: ay } : null;
}

/**
 * Settle labels so none of their boxes overlap. Canonical order is angle then
 * id, so the result is independent of the input order and deterministic. The
 * first 200 rounds run a 6% spring toward each home; the last rounds only push
 * overlaps apart and stop early once nothing overlaps.
 */
export function settleLabels(
  items: readonly LabelSettleInput[],
  radius: number = R,
  south: boolean = false,
): SettledLabel[] {
  const working: WorkingLabel[] = [...items]
    .sort((a, b) => a.angle - b.angle || a.id.localeCompare(b.id))
    .map((item) => {
      let x0: number;
      let y0: number;
      if (item.homeX !== undefined && item.homeY !== undefined) {
        x0 = item.homeX;
        y0 = item.homeY;
      } else {
        const r = radius * LABEL_HOME_RADIUS_FACTOR;
        [x0, y0] = pt(item.angle, r, south);
      }
      return { id: item.id, angle: item.angle, w: item.w, h: item.h, x0, y0, x: x0, y: y0 };
    });

  const n = working.length;
  if (n >= 2) {
    for (let iter = 0; iter < SETTLE_MAX_ROUNDS; iter++) {
      const k = iter < SETTLE_SPRING_ROUNDS ? SETTLE_SPRING_RATE : 0;
      let moved = false;
      for (let a = 0; a < n; a++) {
        for (let b = a + 1; b < n; b++) {
          const p = working[a]!;
          const q = working[b]!;
          const dx = q.x - p.x;
          const dy = q.y - p.y;
          const ox = (p.w + q.w) / 2 + SETTLE_GAP - Math.abs(dx);
          const oy = (p.h + q.h) / 2 + SETTLE_GAP - Math.abs(dy);
          if (ox <= 0 || oy <= 0) continue;
          moved = true;
          if (oy <= ox) {
            const sgn = dy !== 0 ? Math.sign(dy) : b > a ? 1 : -1;
            p.y -= (sgn * oy) / 2;
            q.y += (sgn * oy) / 2;
          } else {
            const sgn = dx !== 0 ? Math.sign(dx) : b > a ? 1 : -1;
            p.x -= (sgn * ox) / 2;
            q.x += (sgn * ox) / 2;
          }
        }
      }
      for (const it of working) {
        it.x += (it.x0 - it.x) * k;
        it.y += (it.y0 - it.y) * k;
        clampInside(it);
      }
      if (!moved && iter >= SETTLE_SPRING_ROUNDS) break;
    }
  }

  const settled = new Map(
    working.map((it) => [it.id, { id: it.id, x: it.x, y: it.y, leader: leaderFor(it, south) }]),
  );
  return items.map((item) => settled.get(item.id)!);
}
