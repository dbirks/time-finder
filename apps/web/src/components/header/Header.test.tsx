// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { Header, type HeaderProps } from './Header';

const HEADER_CSS = readFileSync(
  resolve(process.cwd(), 'apps/web/src/components/header/header.css'),
  'utf8',
);
const WORDMARK_CSS = readFileSync(
  resolve(process.cwd(), 'apps/web/src/components/header/Wordmark.css'),
  'utf8',
);
const APP_CSS = readFileSync(resolve(process.cwd(), 'apps/web/src/styles/app.css'), 'utf8');

/** The rule block for `selector` in `css` (one rule per line-group). */
function ruleFor(css: string, selector: string): string {
  const at = css.indexOf(`${selector} {`);
  expect(at, selector).toBeGreaterThanOrEqual(0);
  return css.slice(at, css.indexOf('}', at));
}

const compact = (text: string): string => text.replace(/\s+/g, ' ').trim();

function renderHeader(overrides: Partial<HeaderProps> = {}) {
  const props: HeaderProps = {
    theme: 'system',
    onChangeTheme: vi.fn(),
    onAbout: vi.fn(),
    tzdbVersion: '2026b',
    shareUrl: '',
    shareTimePicked: false,
    ...overrides,
  };
  return { ...render(<Header {...props} />), props };
}

afterEach(() => {
  cleanup();
});

describe('Header (handoff README "Header")', () => {
  it('shows the "timezone pie" wordmark brand and the Settings button, and no Share without zones', () => {
    renderHeader();
    const header = screen.getByTestId('app-header');
    // Accessible name of the banner landmark is the lower-case product name.
    expect(screen.getByRole('banner', { name: 'timezone pie' })).toBeTruthy();
    expect(header.getAttribute('aria-label')).toBe('timezone pie');
    const brand = header.querySelector('.tf-brand');
    expect(brand?.textContent).toBe('timezone pie');
    expect(brand?.querySelector('.tf-wordmark-pie')?.textContent).toBe('pie');
    expect(header.textContent).not.toContain('Time Finder');
    expect(screen.getByRole('button', { name: 'Settings' })).toBeTruthy();
    expect(screen.queryByTestId('share-button')).toBeNull();
  });

  it('renders the served-slice logo at 32 px with the pie circle centred', () => {
    renderHeader();
    const svg = screen.getByTestId('app-header').querySelector('.tf-brand svg');
    expect(svg).not.toBeNull();
    expect(svg?.getAttribute('width')).toBe('32');
    expect(svg?.getAttribute('height')).toBe('32');
    expect(svg?.getAttribute('viewBox')).toBe('44 44 424 424');
    expect(svg?.getAttribute('class')).toBe('logo');
    expect(svg?.querySelectorAll('.gut')).toHaveLength(12);
    expect(svg?.querySelectorAll('.gutf')).toHaveLength(1);
  });

  it('shows Share once a zone exists (non-empty share url)', () => {
    renderHeader({
      shareUrl: 'https://example.app/?zones=Asia%2FKolkata&date=2026-12-07',
      shareTimePicked: true,
    });
    expect(screen.getByTestId('share-button')).toBeTruthy();
  });

  it('the Settings button opens the theme-only popover and reports state', () => {
    renderHeader();
    const button = screen.getByRole('button', { name: 'Settings' });
    expect(button.getAttribute('aria-expanded')).toBe('false');

    fireEvent.click(button);
    expect(button.getAttribute('aria-expanded')).toBe('true');
    const dialog = screen.getByRole('dialog', { name: 'Settings' });
    // Theme and About only (ADR-0022 item 31).
    expect(dialog.textContent).toContain('Theme');
    expect(dialog.textContent).toContain('About timezone pie');
    expect(dialog.textContent).not.toContain('Night');
    expect(dialog.textContent).not.toContain('Map centre');

    fireEvent.click(button);
    expect(screen.queryByRole('dialog', { name: 'Settings' })).toBeNull();
  });

  it('About timezone pie forwards to onAbout (reopens the intro)', () => {
    const { props } = renderHeader();
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }));
    fireEvent.click(screen.getByTestId('settings-about'));
    expect(props.onAbout).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('settings-popover')).toBeNull();
  });

  it('accepts the deprecated night/beadMarks props without rendering them', () => {
    renderHeader({
      night: 'faint',
      onChangeNight: vi.fn(),
      beadMarks: 'dots',
      onChangeBeadMarks: vi.fn(),
    });
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }));
    const dialog = screen.getByRole('dialog', { name: 'Settings' });
    expect(dialog.textContent).not.toContain('Dots');
    expect(dialog.textContent).not.toContain('Night');
  });
});

describe('Header sizing and installed-app CSS (README "Header", "Installed app")', () => {
  it('sets the header logo 32 px, wordmark 18 px and 10 px gap; wordmark is Nunito 900 with --tf-pie', () => {
    const brand = ruleFor(HEADER_CSS, '.tf-wrap .tf-header .tf-brand');
    expect(brand).toContain('gap: 10px;');
    expect(brand).toContain('font-size: 18px;');
    expect(brand).toContain('font-weight: 900;');
    expect(brand).toContain('letter-spacing: -0.02em;');
    const logo = ruleFor(HEADER_CSS, '.tf-wrap .tf-header .tf-brand svg');
    expect(logo).toContain('width: 32px;');
    expect(logo).toContain('height: 32px;');
    const wm = ruleFor(WORDMARK_CSS, '.tf-wordmark');
    expect(wm).toContain('font-weight: 900;');
    expect(wm).toContain('letter-spacing: -0.02em;');
    expect(ruleFor(WORDMARK_CSS, '.tf-wordmark-pie')).toContain('color: var(--tf-pie);');
    // The shared app.css brand rule no longer shrinks or sizes the wordmark.
    expect(ruleFor(APP_CSS, '.tf-brand')).toContain('font-size: 18px;');
    expect(ruleFor(APP_CSS, '.tf-brand')).toContain('gap: 10px;');
  });

  it('grows the header by the standalone safe-area inset, and makes WCO the title bar', () => {
    const standalone = APP_CSS.slice(APP_CSS.indexOf('@media (display-mode: standalone)'));
    expect(standalone).toContain('padding-top: env(safe-area-inset-top);');
    expect(standalone).toContain('height: calc(56px + env(safe-area-inset-top));');
    expect(standalone).toContain('height: calc(64px + env(safe-area-inset-top));');

    const wco = compact(
      APP_CSS.slice(APP_CSS.indexOf('@media (display-mode: window-controls-overlay)')),
    );
    expect(wco).toContain('-webkit-app-region: drag;');
    expect(wco).toContain('app-region: drag;');
    expect(wco).toContain('padding-left: max(28px, env(titlebar-area-x, 0px));');
    expect(wco).toMatch(
      /padding-right: max\(\s*28px,\s*calc\(100vw - env\(titlebar-area-x, 0px\) - env\(titlebar-area-width, 100vw\)\)\s*\);/,
    );
    expect(wco).toContain(
      '.tf-header button, .tf-header .tf-panel { -webkit-app-region: no-drag; app-region: no-drag; }',
    );
  });
});
