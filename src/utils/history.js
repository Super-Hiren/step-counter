import { dateKey } from './format.js';

const stepsOn = (days, key) => days[key]?.steps || 0;
const shift = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);

function summarizeRange(days, start, end, goal) {
  let total = 0;
  let periodDays = 0;
  let goalDays = 0;
  let bestDay = null;

  for (let date = start; date <= end; date = shift(date, 1)) {
    const key = dateKey(date);
    const steps = stepsOn(days, key);
    total += steps;
    periodDays += 1;
    if (goal > 0 && steps >= goal) goalDays += 1;
    if (steps > 0 && (!bestDay || steps > bestDay.steps)) {
      bestDay = {
        key,
        label: date.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' }),
        steps,
      };
    }
  }

  return {
    total,
    dailyAverage: periodDays ? total / periodDays : 0,
    bestDay,
    goalDays,
    periodDays,
  };
}

export function weeklyReport(days, goal, now = new Date()) {
  const sinceMonday = (now.getDay() + 6) % 7;
  const start = shift(now, -sinceMonday);
  const elapsedDays = sinceMonday + 1;
  const previousStart = shift(start, -7);
  return {
    current: summarizeRange(days, start, now, goal),
    previous: summarizeRange(days, previousStart, shift(previousStart, elapsedDays - 1), goal),
  };
}

export function monthlyReport(days, goal, now = new Date()) {
  return summarizeRange(days, new Date(now.getFullYear(), now.getMonth(), 1), now, goal);
}

export function daily(days, n = 14) {
  const now = new Date();
  return Array.from({ length: n }, (_, i) => {
    const d = shift(now, i - (n - 1));
    const key = dateKey(d);
    return { key, label: d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' }), steps: stepsOn(days, key) };
  });
}

export function weekly(days, n = 8) {
  const now = new Date();
  const todayKey = dateKey(now);
  const sinceMonday = (now.getDay() + 6) % 7;
  return Array.from({ length: n }, (_, i) => {
    const w = n - 1 - i;
    const start = shift(now, -sinceMonday - 7 * w);
    let total = 0;
    for (let k = 0; k < 7; k++) {
      const key = dateKey(shift(start, k));
      if (key <= todayKey) total += stepsOn(days, key);
    }
    const span = w === 0 ? sinceMonday + 1 : 7;
    return { label: start.toLocaleDateString(undefined, { day: 'numeric', month: 'short' }), steps: total, avg: Math.round(total / span) };
  });
}

export function monthly(days, n = 6) {
  const now = new Date();
  const todayKey = dateKey(now);
  return Array.from({ length: n }, (_, i) => {
    const m = n - 1 - i;
    const d = new Date(now.getFullYear(), now.getMonth() - m, 1);
    const prefix = dateKey(d).slice(0, 7);
    const total = Object.keys(days).filter((k) => k.startsWith(prefix) && k <= todayKey)
      .reduce((s, k) => s + stepsOn(days, k), 0);
    const span = m === 0 ? now.getDate() : new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
    return { label: d.toLocaleDateString(undefined, { month: 'short' }), steps: total, avg: Math.round(total / span) };
  });
}
