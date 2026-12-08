/**
 * Share-link popover helpers (ADR-0011). Pure: the address is broken for
 * display only — the copied text is always the exact link.
 */

/**
 * Split a share address into display chunks: a line break opportunity before
 * every `?` and `&`, and after every `,`. Rendering the chunks in order with a
 * `<wbr/>` between them keeps the address on one selectable string while it
 * wraps where a human would read it (handoff "Sharing": broken before `?` and
 * `&`, after commas).
 *
 * `splitAddress('/app?zones=A/B,C,D&date=2026-12-07')`
 *   → ['/app', '?zones=A/B,', 'C,', 'D&date=2026-12-07']  (last chunk has no
 *     break after it, so it ends the list)
 */
export function splitAddress(address: string): string[] {
  const chunks: string[] = [];
  let current = '';
  const push = (): void => {
    if (current !== '') chunks.push(current);
    current = '';
  };
  for (const char of address) {
    if (char === '?' || char === '&') {
      push();
      current = char;
      continue;
    }
    current += char;
    if (char === ',') push();
  }
  push();
  return chunks;
}

/** One line of explanation under the address. */
export function shareExplanation(timePicked: boolean): string {
  return timePicked
    ? 'Includes the time you picked. Edit the address by hand if you like. Nothing is stored.'
    : 'No time picked yet: the link opens on these zones. Edit the address by hand if you like. Nothing is stored.';
}
