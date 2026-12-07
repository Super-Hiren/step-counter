import assert from 'node:assert/strict';
import test from 'node:test';
import { monthlyReport, weeklyReport } from './history.js';

test('weekly insights compare this week with the same weekdays last week', () => {
  const days = {
    '2026-02-23': { steps: 5000 },
    '2026-02-24': { steps: 6000 },
    '2026-02-25': { steps: 7000 },
    '2026-02-26': { steps: 8000 },
    '2026-02-27': { steps: 9000 },
    '2026-02-28': { steps: 10000 },
    '2026-03-02': { steps: 10000 },
    '2026-03-03': { steps: 6000 },
    '2026-03-04': { steps: 14000 },
    '2026-03-05': { steps: 10000 },
    '2026-03-07': { steps: 8000 },
  };

  const report = weeklyReport(days, 10000, new Date(2026, 2, 7, 12));
  assert.equal(report.current.total, 48000);
  assert.equal(report.current.dailyAverage, 8000);
  assert.equal(report.current.bestDay.key, '2026-03-04');
  assert.equal(report.current.bestDay.steps, 14000);
  assert.equal(report.current.goalDays, 3);
  assert.equal(report.current.periodDays, 6);
  assert.equal(report.previous.total, 45000);
});

test('monthly report uses elapsed days and ignores future dates', () => {
  const days = {
    '2026-04-01': { steps: 5000 },
    '2026-04-02': { steps: 10000 },
    '2026-04-03': { steps: 20000 },
  };

  const report = monthlyReport(days, 10000, new Date(2026, 3, 2, 12));
  assert.equal(report.total, 15000);
  assert.equal(report.dailyAverage, 7500);
  assert.equal(report.bestDay.key, '2026-04-02');
  assert.equal(report.goalDays, 1);
  assert.equal(report.periodDays, 2);
});
