import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

import { iconSvg, icons, PACKAGE } from './index';
import type { IconName } from './index';

const readSrc = (file: string): string => readFileSync(new URL(file, import.meta.url), 'utf8');

describe('ui', () => {
  it('exports the package name', () => {
    expect(PACKAGE).toBe('@time-finder/ui');
  });

  it('exports the 21 handoff icons (round 11: logoWheel; round 10: logoA, back, calendar, copy, download)', () => {
    expect(Object.keys(icons).sort()).toEqual([
      'back',
      'bestThumb',
      'biggerMap',
      'biggerTimeline',
      'calendar',
      'city',
      'copy',
      'country',
      'download',
      'logoA',
      'logoWheel',
      'okTilde',
      'search',
      'settings',
      'shareLink',
      'sunrise',
      'sunset',
      'themeDark',
      'themeLight',
      'viewMap',
      'viewTimeline',
    ]);
  });

  it('okTilde is the bold round-9 tilde path from the handoff', () => {
    expect(icons.okTilde).toContain('M3 14.5C5.5 9.5 8.5 9 12 12s6.5 2.5 9-2.5');
  });

  it('logoWheel has the 96 sky-colour wedges and thin light rim', () => {
    expect(icons.logoWheel.match(/<path /g)).toHaveLength(96);
    expect(icons.logoWheel).toContain('stroke="#EAF1FF"');
    expect(icons.logoWheel).toContain('viewBox="0 0 32 32"');
  });

  it('every icon is an <svg> string using currentColor (except multi-colour logoA and logoWheel)', () => {
    for (const name of Object.keys(icons) as IconName[]) {
      expect(icons[name].startsWith('<svg')).toBe(true);
      expect(icons[name]).toContain('focusable="false"');
      expect(icons[name]).toContain('aria-hidden="true"');
      if (name !== 'logoA' && name !== 'logoWheel') {
        expect(icons[name]).toContain('currentColor');
      }
    }
  });

  it('iconSvg rewrites width/height to the requested size', () => {
    const svg = iconSvg('search', 32);
    expect(svg).toContain('width="32"');
    expect(svg).toContain('height="32"');
    // Default size.
    expect(iconSvg('search')).toContain('width="24"');
  });

  it('tokens.css and fonts.css declare the same font family, only Nunito (ADR-0008)', () => {
    const declared = (file: string): string => {
      const css = readSrc(file);
      const m = /--tf-font-family\s*:\s*([^;]+);/.exec(css);
      expect(m, `${file} sets --tf-font-family`).not.toBeNull();
      const raw = m?.[1];
      if (typeof raw !== 'string') {
        throw new Error(`${file} sets --tf-font-family`);
      }
      return raw
        .split(',')
        .map((part) => part.trim().replace(/^['"]|['"]$/g, ''))
        .join(', ');
    };
    const value = declared('./tokens.css');
    expect(value).toBe('Nunito, system-ui, sans-serif');
    // Both files set the token on :root; whichever loads last wins, so they must agree.
    expect(declared('./fonts.css')).toBe(value);
    expect(readSrc('./fonts.css')).toContain("@import '@fontsource/nunito/latin-600.css'");
    expect(readSrc('./fonts.css')).toContain("@import '@fontsource/nunito/latin-900.css'");
  });

  it('tokens.css sky stops are never green-dominant', () => {
    const css = readSrc('./tokens.css');
    const stops = [...css.matchAll(/--tf-sky-[\w]*\s*:\s*(#[0-9a-fA-F]{6})/g)]
      .map((m) => m[1])
      .filter((h): h is string => typeof h === 'string');
    expect(stops).toHaveLength(20);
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
