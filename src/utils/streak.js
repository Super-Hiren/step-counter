import { dateKey } from './format.js';

export const STREAK_ACHIEVEMENTS = [1, 7, 30, 100];

function shiftDate(key, amount) {
  const [year, month, day] = key.split('-').map(Number);
  return dateKey(new Date(year, month - 1, day + amount));
}

export function getStreakStats(days, goal, now = new Date()) {
  if (!days || typeof days !== 'object' || !Number.isFinite(goal) || goal <= 0) {
    return { current: 0, longest: 0 };
  }

  const today = dateKey(now);
  const successfulDays = new Set(
    Object.entries(days)
      .filter(([key, day]) => key <= today && Number.isFinite(day?.steps) && day.steps >= goal)
      .map(([key]) => key)
  );

  let longest = 0;
  let run = 0;
  let previous = '';
  for (const key of [...successfulDays].sort()) {
    run = previous && shiftDate(previous, 1) === key ? run + 1 : 1;
    longest = Math.max(longest, run);
    previous = key;
  }

  let current = 0;
  let day = successfulDays.has(today) ? today : shiftDate(today, -1);
  while (successfulDays.has(day)) {
    current += 1;
    day = shiftDate(day, -1);
  }

  return { current, longest };
}
