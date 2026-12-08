import { describe, expect, it } from 'vitest';

import { PACKAGE } from './index';

describe('ui', () => {
  it('exports the package name placeholder', () => {
    expect(PACKAGE).toBe('@time-finder/ui');
  });
});
