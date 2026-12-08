import { C, offsetToLon, R, sector } from '../map/geometry';
import landPolar from '../map/land-polar.json';

export interface ZoneGlyphProps {
  offsetMinutes: number;
  size?: number;
  color: string;
}

export function ZoneGlyph({ offsetMinutes, size = 28, color }: ZoneGlyphProps) {
  const lon = offsetToLon(offsetMinutes);
  const wedge = sector(lon - 7.5, lon + 7.5, 0, R);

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
      <path d={wedge} fill={color} />
      <circle cx={C} cy={C} r={R} fill="none" stroke="var(--tf-card)" strokeWidth={30} />
    </svg>
  );
}
