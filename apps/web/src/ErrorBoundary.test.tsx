// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ErrorBoundary } from './ErrorBoundary';

/** A component that throws during render, like a bad instant hitting the tz provider. */
function Boom(): never {
  throw new Error('epoch ms must be a safe integer: 1796794797090.5');
}

function Ok(): string {
  return 'all good';
}

beforeEach(() => {
  // React re-logs caught errors via console.error; keep test output clean.
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('ErrorBoundary', () => {
  it('renders its children when nothing throws', () => {
    render(
      <ErrorBoundary>
        <Ok />
      </ErrorBoundary>,
    );
    expect(screen.getByText('all good')).toBeDefined();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('renders the fallback instead of a blank tree when a child throws', () => {
    render(
      <ErrorBoundary>
        <Boom />
      </ErrorBoundary>,
    );
    expect(screen.getByRole('alert')).toBeDefined();
    expect(screen.getByText('Something went wrong. Reload to try again.')).toBeDefined();
    expect(screen.getByRole('button', { name: 'Reload' })).toBeDefined();
    expect(screen.queryByText('all good')).toBeNull();
  });

  it('logs the error locally only', () => {
    render(
      <ErrorBoundary>
        <Boom />
      </ErrorBoundary>,
    );
    const logged = vi
      .mocked(console.error)
      .mock.calls.some((call) =>
        call.some((arg) => typeof arg === 'string' && arg.includes('ErrorBoundary')),
      );
    expect(logged).toBe(true);
  });
});
