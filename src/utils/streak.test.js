import assert from 'node:assert/strict';
import test from 'node:test';
import { getStreakStats } from './streak.js';

test('keeps yesterday’s streak active while today is still in progress', () => {
  const days = {
    '2026-02-07': { steps: 10000 },
    '2026-02-08': { steps: 10000 },
    '2026-02-09': { steps: 10000 },
    '2026-02-10': { steps: 5000 },
  };

  assert.deepEqual(getStreakStats(days, 10000, new Date(2026, 1, 10, 12)), { current: 3, longest: 3 });
});

test('breaks a streak on missed days and ignores future dates', () => {
  const days = {
    '2026-02-01': { steps: 10000 },
    '2026-02-02': { steps: 10000 },
    '2026-02-04': { steps: 10000 },
    '2026-02-11': { steps: 10000 },
  };

  assert.deepEqual(getStreakStats(days, 10000, new Date(2026, 1, 10, 12)), { current: 0, longest: 2 });
});

test('recognizes a 100-day streak using calendar-day boundaries', () => {
  const start = new Date(2026, 0, 1, 12);
  const days = {};
  for (let i = 0; i < 100; i += 1) {
    const date = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i, 12);
    const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
    days[key] = { steps: 10000 };
  }

  assert.deepEqual(getStreakStats(days, 10000, new Date(2026, 3, 10, 12)), { current: 100, longest: 100 });
});
