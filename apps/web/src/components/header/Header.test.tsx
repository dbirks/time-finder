// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { Header, type HeaderProps } from './Header';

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
  it('shows the brand and the Settings button, and no Share without zones', () => {
    renderHeader();
    expect(screen.getByTestId('app-header').textContent).toContain('Time Finder');
    expect(screen.getByRole('button', { name: 'Settings' })).toBeTruthy();
    expect(screen.queryByTestId('share-button')).toBeNull();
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
    expect(dialog.textContent).toContain('About Time Finder');
    expect(dialog.textContent).not.toContain('Night');
    expect(dialog.textContent).not.toContain('Map centre');

    fireEvent.click(button);
    expect(screen.queryByRole('dialog', { name: 'Settings' })).toBeNull();
  });

  it('About Time Finder forwards to onAbout (reopens the intro)', () => {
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
