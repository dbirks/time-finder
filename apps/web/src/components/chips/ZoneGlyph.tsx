import { vivid } from '@time-finder/ui';

import { C, offsetToLon, R, sector } from '../map/geometry';
import landPolar from '../map/land-polar.json';

/**
 * The mini globe of design/handoff/README.md "Mini globe": the same polar
 * projection, drawn as the ocean and the land with the zone's slice lit. The
 * slice is 18° wide in its VIVID sky colour with a white outline, so it is
 * visible even when it is night there (an IST chip at night showed nothing).
 * `color` is the sky colour for the zone's local hour; hex values are lifted to
 * the vivid variant, CSS variables pass through.
 */
export const GLYPH_SLICE_HALF_SPAN_DEG = 9;
const GLYPH_OUTLINE = '#FFFFFF';
const GLYPH_OUTLINE_WIDTH = 22;
const GLYPH_RING_WIDTH = 30;

/** README "Mini globe": 26 px in chips, 42 px in search results, 44 px in the picker list. */
export const GLYPH_SIZE_CHIP = 26;
export const GLYPH_SIZE_SEARCH = 42;
export const GLYPH_SIZE_PICKER = 44;

export interface ZoneGlyphProps {
  offsetMinutes: number;
  size?: number;
  color: string;
}

export function ZoneGlyph({ offsetMinutes, size = GLYPH_SIZE_CHIP, color }: ZoneGlyphProps) {
  const lon = offsetToLon(offsetMinutes);
  const wedge = sector(lon - GLYPH_SLICE_HALF_SPAN_DEG, lon + GLYPH_SLICE_HALF_SPAN_DEG, 0, R);
  const fill = color.startsWith('#') ? vivid(color) : color;

  return (
    <svg
      width={size}
      height={size}
      viewBox="40 40 720 720"
      aria-hidden="true"
      focusable="false"
      style={{ flexShrink: 0 }}
    >
      <circle cx={C} cy={C} r={R} fill="var(--tf-map-ocean)" />
      <path d={landPolar.land} fill="var(--tf-map-land)" />
      <path
        d={wedge}
        fill={fill}
        stroke={GLYPH_OUTLINE}
        strokeWidth={GLYPH_OUTLINE_WIDTH}
        strokeLinejoin="round"
      />
      {/* README: a 30-unit ring in the `card` colour. */}
      <circle
        cx={C}
        cy={C}
        r={R}
        fill="none"
        stroke="var(--tf-card)"
        strokeWidth={GLYPH_RING_WIDTH}
      />
    </svg>
  );
}
