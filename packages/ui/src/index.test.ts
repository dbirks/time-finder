import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

import { iconSvg, icons, PACKAGE } from './index';
import type { IconName } from './index';

const readSrc = (file: string): string => readFileSync(new URL(file, import.meta.url), 'utf8');

describe('ui', () => {
  it('exports the package name', () => {
    expect(PACKAGE).toBe('@time-finder/ui');
  });

  it('exports the 14 handoff icons', () => {
    expect(Object.keys(icons).sort()).toEqual([
      'bestThumb',
      'biggerMap',
      'biggerTimeline',
      'city',
      'country',
      'okShrug',
      'search',
      'settings',
      'sunrise',
      'sunset',
      'themeDark',
      'themeLight',
      'viewMap',
      'viewTimeline',
    ]);
  });

  it('every icon is an <svg> string using currentColor', () => {
    for (const name of Object.keys(icons) as IconName[]) {
      expect(icons[name].startsWith('<svg')).toBe(true);
      expect(icons[name]).toContain('currentColor');
    }
  });

  it('iconSvg rewrites width/height to the requested size', () => {
    const svg = iconSvg('search', 32);
    expect(svg).toContain('width="32"');
    expect(svg).toContain('height="32"');
    // Default size.
    expect(iconSvg('search')).toContain('width="24"');
  });

  it('tokens.css sky stops are never green-dominant', () => {
    const css = readSrc('./tokens.css');
    const stops = [...css.matchAll(/--tf-sky-[\w]*\s*:\s*(#[0-9a-fA-F]{6})/g)]
      .map((m) => m[1])
      .filter((h): h is string => typeof h === 'string');
    expect(stops.length).toBeGreaterThanOrEqual(19);
    for (const hex of stops) {
      const h = hex.slice(1).toLowerCase();
      const r = Number.parseInt(h.slice(0, 2), 16);
      const g = Number.parseInt(h.slice(2, 4), 16);
      const b = Number.parseInt(h.slice(4, 6), 16);
      if (g > r && g > b) {
        // Green is the strictly largest channel: it must not lead by more than 20.
        expect(g - Math.min(r, b), `${hex} is green-dominant`).toBeLessThanOrEqual(20);
      }
    }
  });
});
