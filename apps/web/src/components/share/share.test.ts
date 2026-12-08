// @vitest-environment jsdom
/**
 * Share popover and banner (ADR-0011). Rendered with `createElement` (the repo
 * runs `.test.ts`, not `.tsx`, under the root vitest config).
 */

import { cleanup, fireEvent, render } from '@testing-library/react';
import { createElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ShareButton } from './ShareButton';
import { ShareLinkBanner } from './ShareLinkBanner';
import { shareExplanation, splitAddress } from './share';

afterEach(cleanup);

const LINK =
  'https://time-finder.pig.workers.dev/app?zones=America/New_York,Asia/Kolkata&date=2026-12-07&len=30&at=10:00';

/** Replace navigator.clipboard.writeText with a resolver we control. */
function stubClipboard(result: Promise<void>): ReturnType<typeof vi.fn> {
  const writeText = vi.fn(() => result);
  Object.defineProperty(navigator, 'clipboard', {
    configurable: true,
    value: { writeText },
  });
  return writeText;
}

describe('splitAddress', () => {
  it('breaks before ? and & and after commas', () => {
    expect(splitAddress('/app?zones=A/B,C,D&date=2026-12-07&len=30&at=10:00')).toEqual([
      '/app',
      '?zones=A/B,',
      'C,',
      'D',
      '&date=2026-12-07',
      '&len=30',
      '&at=10:00',
    ]);
  });

  it('keeps a plain address in one chunk', () => {
    expect(splitAddress('https://example.test')).toEqual(['https://example.test']);
    expect(splitAddress('')).toEqual([]);
  });

  it('explains the link differently with and without a picked time', () => {
    expect(shareExplanation(true)).toContain('Includes the time you picked');
    expect(shareExplanation(false)).toContain('No time picked yet');
  });
});

describe('ShareButton', () => {
  it('is hidden without an address', () => {
    const { container } = render(createElement(ShareButton, { url: '', timePicked: false }));
    expect(container.textContent).toBe('');
  });

  it('opens a popover with the whole address, selectable', () => {
    const { getByTestId, queryByTestId } = render(
      createElement(ShareButton, { url: LINK, timePicked: true }),
    );
    expect(queryByTestId('share-popover')).toBeNull();
    fireEvent.click(getByTestId('share-button'));
    const popover = getByTestId('share-popover');
    expect(popover.getAttribute('role')).toBe('dialog');
    // The rendered text is the exact link (breaks are <wbr>, not characters).
    expect(getByTestId('share-url').textContent).toBe(LINK);
    expect(popbarBreaks(popover)).toBeGreaterThan(0);
    expect(getByTestId('share-copy').textContent).toBe('Copy link');
  });

  it('reports a successful copy inline and to the caller', async () => {
    const writeText = stubClipboard(Promise.resolve());
    const onCopied = vi.fn();
    const { getByTestId } = render(
      createElement(ShareButton, { url: LINK, timePicked: true, onCopied }),
    );
    fireEvent.click(getByTestId('share-button'));
    fireEvent.click(getByTestId('share-copy'));
    await vi.waitFor(() => {
      expect(getByTestId('share-copy').textContent).toBe('Copied');
    });
    expect(writeText).toHaveBeenCalledWith(LINK);
    expect(onCopied).toHaveBeenCalledWith(true);
  });

  it('says so when the clipboard is blocked', async () => {
    stubClipboard(Promise.reject(new Error('denied')));
    const onCopied = vi.fn();
    const { getByTestId } = render(
      createElement(ShareButton, { url: LINK, timePicked: false, onCopied }),
    );
    fireEvent.click(getByTestId('share-button'));
    fireEvent.click(getByTestId('share-copy'));
    await vi.waitFor(() => {
      expect(getByTestId('share-copy').textContent).toBe('Copy blocked');
    });
    expect(getByTestId('share-popover').textContent).toContain('No time picked yet');
    expect(onCopied).toHaveBeenCalledWith(false);
  });

  it('closes on Escape and returns focus to the button', () => {
    const { getByTestId } = render(createElement(ShareButton, { url: LINK, timePicked: true }));
    const button = getByTestId('share-button');
    fireEvent.click(button);
    expect(getByTestId('share-popover')).toBeTruthy();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(() => getByTestId('share-popover')).toThrow();
    expect(document.activeElement).toBe(button);
  });

  it('closes on a pointerdown outside the popover', () => {
    const { getByTestId } = render(createElement(ShareButton, { url: LINK, timePicked: true }));
    fireEvent.click(getByTestId('share-button'));
    fireEvent.pointerDown(document.body);
    expect(() => getByTestId('share-popover')).toThrow();
  });
});

function popbarBreaks(element: HTMLElement): number {
  return element.querySelectorAll('wbr').length;
}

describe('ShareLinkBanner', () => {
  it('explains that changes stay local and can be dismissed', () => {
    const onDismiss = vi.fn();
    const { getByTestId } = render(createElement(ShareLinkBanner, { onDismiss }));
    const banner = getByTestId('share-link-banner');
    expect(banner.getAttribute('role')).toBe('note');
    expect(banner.textContent).toContain(
      'Opened from a shared link. Change anything; it’s only on your screen.',
    );
    fireEvent.click(getByTestId('share-banner-dismiss'));
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });
});
