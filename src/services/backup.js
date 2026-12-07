import { DEFAULT_SETTINGS } from './storage.js';

const FORMAT = 'stride-step-counter-backup';
const VERSION = 1;
const BASE_SETTING_KEYS = ['goal', 'strideCm', 'weightKg', 'sensitivity', 'theme'];
const REMINDER_SETTING_KEYS = ['remindersEnabled', 'reminderTime'];
const SETTINGS_RANGES = {
  goal: [1000, 100000],
  strideCm: [30, 150],
  weightKg: [20, 250],
  sensitivity: [1, 5],
};

export function createBackup(days, settings) {
  return {
    format: FORMAT,
    version: VERSION,
    exportedAt: new Date().toISOString(),
    days,
    settings,
  };
}

export function parseBackupJson(json) {
  let backup;
  try {
    backup = JSON.parse(json);
  } catch {
    throw new Error('The selected file is not valid JSON.');
  }

  if (!backup || typeof backup !== 'object' || Array.isArray(backup)
    || !hasExactKeys(backup, ['format', 'version', 'exportedAt', 'days', 'settings'])
    || backup.format !== FORMAT || backup.version !== VERSION) {
    throw new Error('This is not a supported Stride backup file.');
  }
  if (typeof backup.exportedAt !== 'string' || Number.isNaN(Date.parse(backup.exportedAt))
    || !isValidDays(backup.days) || !isValidSettings(backup.settings)) {
    throw new Error('The backup contains invalid step history or settings.');
  }

  return { days: backup.days, settings: { ...DEFAULT_SETTINGS, ...backup.settings } };
}

function isValidDays(days) {
  if (!days || typeof days !== 'object' || Array.isArray(days)) return false;
  return Object.entries(days).every(([key, day]) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(key)) return false;
    const date = new Date(`${key}T00:00:00.000Z`);
    if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== key) return false;
    return day !== null && typeof day === 'object' && !Array.isArray(day)
      && hasExactKeys(day, ['steps', 'activeMs'])
      && Number.isSafeInteger(day.steps) && day.steps >= 0
      && Number.isSafeInteger(day.activeMs) && day.activeMs >= 0;
  });
}

function isValidSettings(settings) {
  if (!settings || typeof settings !== 'object' || Array.isArray(settings)) return false;
  const hasReminderSettings = REMINDER_SETTING_KEYS.some((key) => Object.hasOwn(settings, key));
  const expectedKeys = hasReminderSettings
    ? [...BASE_SETTING_KEYS, ...REMINDER_SETTING_KEYS]
    : BASE_SETTING_KEYS;
  if (!hasExactKeys(settings, expectedKeys)) return false;
  if (settings.theme !== 'dark' && settings.theme !== 'light') return false;
  const validRanges = Object.entries(SETTINGS_RANGES).every(([key, [min, max]]) =>
    Number.isSafeInteger(settings[key]) && settings[key] >= min && settings[key] <= max
  );
  if (!validRanges) return false;
  if (!hasReminderSettings) return true;
  return typeof settings.remindersEnabled === 'boolean' && isValidReminderTime(settings.reminderTime);
}

function isValidReminderTime(time) {
  if (typeof time !== 'string' || !/^\d{2}:\d{2}$/.test(time)) return false;
  const [hour, minute] = time.split(':').map(Number);
  return hour <= 23 && minute <= 59;
}

function hasExactKeys(object, keys) {
  return Object.keys(object).length === keys.length && keys.every((key) => Object.hasOwn(object, key));
}
