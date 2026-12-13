import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { sky, vivid } from '@time-finder/ui';

import { offsetToLon, sector } from '../map/geometry';
import {
  GLYPH_SIZE_CHIP,
  GLYPH_SIZE_PICKER,
  GLYPH_SIZE_SEARCH,
  GLYPH_SLICE_HALF_SPAN_DEG,
  ZoneGlyph,
} from './ZoneGlyph';

/**
 * Round 11 (ADR-0016 item 8): the mini globe in the chips, the search rows and
 * the all-zones list draws the zone's slice 18° wide in its vivid sky colour
 * with a white outline, so it stays visible when it is night in that zone.
 */
function markup(offsetMinutes: number, color: string, size?: number): string {
  return renderToStaticMarkup(
    createElement(
      ZoneGlyph,
      size === undefined ? { offsetMinutes, color } : { offsetMinutes, color, size },
    ),
  );
}

describe('ZoneGlyph (mini globe)', () => {
  it('defaults to the chip size and exposes the three handoff sizes', () => {
    // README "Mini globe": 26 px in chips, 42 px in search results, 44 px in the picker list.
    expect(GLYPH_SIZE_CHIP).toBe(26);
    expect(GLYPH_SIZE_SEARCH).toBe(42);
    expect(GLYPH_SIZE_PICKER).toBe(44);
    const html = markup(0, 'var(--tf-accent)');
    expect(html).toContain('width="26"');
    expect(html).toContain('height="26"');
    expect(html).toContain('viewBox="40 40 720 720"');
  });

  it('draws the ocean, the land and a 30-unit ring in the card colour', () => {
    const html = markup(330, 'var(--tf-accent)', GLYPH_SIZE_PICKER);
    expect(html).toContain('r="330" fill="var(--tf-map-ocean)"');
    expect(html).toContain('fill="var(--tf-map-land)"');
    expect(html).toContain('stroke="var(--tf-card)" stroke-width="30"');
  });

  it('draws the slice 18° wide', () => {
    expect(GLYPH_SLICE_HALF_SPAN_DEG).toBe(9);
    const lon = offsetToLon(330); // IST, UTC+5:30
    expect(markup(330, sky(12))).toContain(sector(lon - 9, lon + 9, 0, 330));
  });

  it('outlines the slice in white so it is visible at night', () => {
    const html = markup(330, sky(2)); // 2 AM in Kolkata: the dark end of the palette
    expect(html).toContain('stroke="#FFFFFF"');
    expect(html).toContain('stroke-linejoin="round"');
  });

  it('fills with the vivid variant of the sky colour, not the flat one', () => {
    const night = sky(2);
    const html = markup(330, night);
    expect(html).toContain(`fill="${vivid(night)}"`);
    expect(html).not.toContain(`fill="${night}"`);
    // Vivid means bright enough to read on the dark ocean.
    const lightnessOf = (hex: string): number => {
      const channels = (hex.slice(1).match(/../g) ?? []).map((h) => parseInt(h, 16));
      return (Math.max(...channels) + Math.min(...channels)) / 2 / 255;
    };
    expect(lightnessOf(vivid(night))).toBeGreaterThan(0.5);
    expect(lightnessOf(vivid(night))).toBeGreaterThan(lightnessOf(night));
  });

  it('passes a non-hex colour (a CSS variable) straight through', () => {
    expect(markup(0, 'var(--tf-accent)')).toContain('fill="var(--tf-accent)"');
  });
});
