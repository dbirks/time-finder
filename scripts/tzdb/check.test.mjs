// Tests for scripts/tzdb/check.mjs (node:test, no dependencies).
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { compareTzVersions } from './check.mjs';

test('compareTzVersions: year dominates letter', () => {
  assert.equal(compareTzVersions('2026f', '2027a'), -1);
  assert.equal(compareTzVersions('2027a', '2026f'), 1);
});

test('compareTzVersions: letter within a year', () => {
  assert.equal(compareTzVersions('2026e', '2026f'), -1);
  assert.equal(compareTzVersions('2026f', '2026g'), -1);
  assert.equal(compareTzVersions('2026g', '2026e'), 1);
});

test('compareTzVersions: equal versions compare equal', () => {
  assert.equal(compareTzVersions('2026f', '2026f'), 0);
  assert.equal(compareTzVersions('2026', '2026'), 0);
});

test('compareTzVersions: multi-year steps', () => {
  assert.equal(compareTzVersions('2024k', '2026a'), -1);
  assert.equal(compareTzVersions('2026a', '2031z'), -1);
  assert.equal(compareTzVersions('2031z', '2026a'), 1);
});

test('compareTzVersions: rejects malformed versions', () => {
  assert.throws(() => compareTzVersions('2026', undefined), TypeError);
  assert.throws(() => compareTzVersions('2026f', 'not-a-version'), TypeError);
  assert.throws(() => compareTzVersions('', '2026f'), TypeError);
  assert.throws(() => compareTzVersions('26f', '2026f'), TypeError);
  assert.throws(() => compareTzVersions(2026, '2026f'), TypeError);
});
