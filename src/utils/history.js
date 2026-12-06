import { dateKey } from './format';

const stepsOn = (days, key) => days[key]?.steps || 0;
const shift = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);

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
  const sinceMonday = (now.getDay() + 6) % 7;
  return Array.from({ length: n }, (_, i) => {
    const w = n - 1 - i;
    const start = shift(now, -sinceMonday - 7 * w);
    let total = 0;
    for (let k = 0; k < 7; k++) total += stepsOn(days, dateKey(shift(start, k)));
    const span = w === 0 ? sinceMonday + 1 : 7;
    return { label: start.toLocaleDateString(undefined, { day: 'numeric', month: 'short' }), steps: total, avg: Math.round(total / span) };
  });
}

export function monthly(days, n = 6) {
  const now = new Date();
  return Array.from({ length: n }, (_, i) => {
    const m = n - 1 - i;
    const d = new Date(now.getFullYear(), now.getMonth() - m, 1);
    const prefix = dateKey(d).slice(0, 7);
    const total = Object.keys(days).filter((k) => k.startsWith(prefix)).reduce((s, k) => s + stepsOn(days, k), 0);
    const span = m === 0 ? now.getDate() : new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
    return { label: d.toLocaleDateString(undefined, { month: 'short' }), steps: total, avg: Math.round(total / span) };
  });
}
