import { describe, expect, it } from 'vitest';

import { PACKAGE } from './index';

describe('timezones', () => {
  it('exports the package name placeholder', () => {
    expect(PACKAGE).toBe('@time-finder/timezones');
  });
});
