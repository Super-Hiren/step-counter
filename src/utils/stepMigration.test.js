import assert from 'node:assert/strict';
import test from 'node:test';
import { daysEqual, mergeLocalAndNativeDays, normalizeDaysMap } from './stepMigration.js';

test('migrates localStorage days when native storage is empty', () => {
  const local = {
    '2026-12-07': { steps: 4200, activeMs: 2100000 },
    '2026-12-08': { steps: 8100, activeMs: 4200000 },
  };
  const result = mergeLocalAndNativeDays(local, {});
  assert.equal(result.changed, true);
  assert.deepEqual(result.mergedDays, local);
});

test('never overwrites existing native day records during migration', () => {
  const local = {
    '2026-12-07': { steps: 4200, activeMs: 2100000 },
    '2026-12-09': { steps: 300, activeMs: 120000 },
  };
  const native = {
    '2026-12-09': { steps: 1500, activeMs: 800000 },
  };
  const result = mergeLocalAndNativeDays(local, native);
  assert.equal(result.changed, true);
  assert.deepEqual(result.mergedDays, {
    '2026-12-07': { steps: 4200, activeMs: 2100000 },
    '2026-12-09': { steps: 1500, activeMs: 800000 },
  });
});

test('marks unchanged when native already contains all migrated history', () => {
  const existing = { '2026-12-09': { steps: 500, activeMs: 200000 } };
  const result = mergeLocalAndNativeDays(existing, existing);
  assert.equal(result.changed, false);
  assert.equal(daysEqual(result.mergedDays, existing), true);
  assert.deepEqual(normalizeDaysMap({ invalid: { steps: 10, activeMs: 10 }, ...existing }), existing);
});
