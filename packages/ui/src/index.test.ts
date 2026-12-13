import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

import { iconSvg, icons, PACKAGE } from './index';
import type { IconName } from './index';

const readSrc = (file: string): string => readFileSync(new URL(file, import.meta.url), 'utf8');

describe('ui', () => {
  it('exports the package name', () => {
    expect(PACKAGE).toBe('@time-finder/ui');
  });

  it('exports the 27 final handoff icons (round 20: trash, rows, closeX, sleep, chevronDown, chevronUp)', () => {
    expect(Object.keys(icons).sort()).toEqual([
      'back',
      'bestThumb',
      'biggerMap',
      'biggerTimeline',
      'calendar',
      'chevronDown',
      'chevronUp',
      'city',
      'closeX',
      'copy',
      'country',
      'download',
      'logoA',
      'logoWheel',
      'okTilde',
      'rows',
      'search',
      'settings',
      'shareLink',
      'sleep',
      'sunrise',
      'sunset',
      'themeDark',
      'themeLight',
      'trash',
      'viewMap',
      'viewTimeline',
    ]);
  });

  it('trash and rows carry the exact prototype `ic` paths', () => {
    expect(icons.trash).toContain(
      'M4 7h16M9.5 7V4.5h5V7M6.2 7l.9 12.2a2 2 0 0 0 2 1.8h5.8a2 2 0 0 0 2-1.8L17.8 7M10 11v6M14 11v6',
    );
    expect(icons.rows).toContain('M4 6h10M4 12h16M4 18h7');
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

  it('tokens.css carries the final (round 20) values in both themes', () => {
    const css = readSrc('./tokens.css');
    const decl = (name: string, selector?: string): string => {
      const start = selector ? css.indexOf(selector) : 0;
      expect(start, `selector ${selector ?? '(file start)'} found`).toBeGreaterThanOrEqual(0);
      const end = selector ? css.indexOf('}', start) : css.length;
      const scope = css.slice(start, end);
      const m = new RegExp(`${name}\\s*:\\s*([^;]+);`).exec(scope);
      expect(m, `${name} is declared`).not.toBeNull();
      return m?.[1]?.trim() ?? '';
    };
    const light = "[data-theme='light']";
    // Dark is the default theme; these are set on :root/[data-theme='dark'] directly.
    expect(decl('--tf-pop')).toBe('#1d2b5a');
    expect(decl('--tf-badge')).toBe('#3d7bd9');
    expect(decl('--tf-badge-ink')).toBe('#ffffff');
    expect(decl('--tf-sun')).toBe('#f3d27c');
    expect(decl('--tf-map-coast-width')).toBe('1.8');
    expect(decl('--tf-map-tint-opacity')).toBe('0.75');
    expect(decl('--tf-radius-card')).toBe('28px');
    expect(decl('--tf-sky-9_5')).toBe('#f3e6d6');
    // Light overrides.
    expect(decl('--tf-pop', light)).toBe('#ffffff');
    expect(decl('--tf-badge', light)).toBe('#3d7bd9');
    expect(decl('--tf-map-coast-width', light)).toBe('1.6');
    expect(decl('--tf-bar-pill-stroke', light)).toBe('none');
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
