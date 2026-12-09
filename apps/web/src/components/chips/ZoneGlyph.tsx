import { vivid } from '@time-finder/ui';

import { C, offsetToLon, R, sector } from '../map/geometry';
import landPolar from '../map/land-polar.json';

/**
 * Round 11: the zone's slice is drawn 18° wide in its VIVID sky colour with a
 * white outline, so it is visible even when it is night there (an IST chip at
 * night showed nothing). `color` is the sky colour for the zone's local hour;
 * hex values are lifted to the vivid variant, CSS variables pass through.
 */
export const GLYPH_SLICE_HALF_SPAN_DEG = 9;
const GLYPH_OUTLINE = '#FFFFFF';
const GLYPH_OUTLINE_WIDTH = 22;

export interface ZoneGlyphProps {
  offsetMinutes: number;
  size?: number;
  color: string;
}

export function ZoneGlyph({ offsetMinutes, size = 28, color }: ZoneGlyphProps) {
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
      <circle cx={C} cy={C} r={R} fill="none" stroke="var(--tf-card)" strokeWidth={30} />
    </svg>
  );
}
