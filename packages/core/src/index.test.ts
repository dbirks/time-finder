import { describe, expect, it } from 'vitest';

import { PACKAGE } from './index';

describe('core', () => {
  it('exports the package name placeholder', () => {
    expect(PACKAGE).toBe('@time-finder/core');
  });
});
