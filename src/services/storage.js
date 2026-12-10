const KEYS = { days: 'stride.days.v1', settings: 'stride.settings.v1', notifications: 'stride.notifications.v1' };
const NATIVE_MIGRATION_KEYS = {
  days: 'stride.nativeMigrated.v1',
  settings: 'stride.nativeSettingsMigrated.v1',
};

const prefersLight = typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: light)').matches;
export const DEFAULT_SETTINGS = {
  goal: 10000,
  strideCm: 75,
  weightKg: 70,
  sensitivity: 3,
  theme: prefersLight ? 'light' : 'dark',
  remindersEnabled: false,
  reminderTime: '20:00',
};

function read(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}
function write(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* storage full or blocked */ }
}

// days: { "YYYY-MM-DD": { steps, activeMs } }
export const loadDays = () => read(KEYS.days, {});
export const saveDays = (days) => write(KEYS.days, days);
export const loadSettings = () => {
  const saved = read(KEYS.settings, {});
  const reminderTime = saved?.reminderTime;
  const validReminderTime = typeof reminderTime === 'string'
    && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(reminderTime);
  return {
    ...DEFAULT_SETTINGS,
    ...saved,
    remindersEnabled: typeof saved?.remindersEnabled === 'boolean'
      ? saved.remindersEnabled
      : DEFAULT_SETTINGS.remindersEnabled,
    reminderTime: validReminderTime ? reminderTime : DEFAULT_SETTINGS.reminderTime,
  };
};
export const saveSettings = (s) => write(KEYS.settings, s);
export const loadNotificationState = () => {
  const state = read(KEYS.notifications, {});
  return state && typeof state === 'object' && !Array.isArray(state) ? state : {};
};
export const saveNotificationState = (state) => write(KEYS.notifications, state);
export const hasNativeDaysMigrated = () => {
  try { return localStorage.getItem(NATIVE_MIGRATION_KEYS.days) === '1'; } catch { return false; }
};
export const markNativeDaysMigrated = () => {
  try { localStorage.setItem(NATIVE_MIGRATION_KEYS.days, '1'); } catch { /* ignore */ }
};
export const hasNativeSettingsMigrated = () => {
  try { return localStorage.getItem(NATIVE_MIGRATION_KEYS.settings) === '1'; } catch { return false; }
};
export const markNativeSettingsMigrated = () => {
  try { localStorage.setItem(NATIVE_MIGRATION_KEYS.settings, '1'); } catch { /* ignore */ }
};
export const clearAll = () => {
  try {
    [...Object.values(KEYS), ...Object.values(NATIVE_MIGRATION_KEYS)].forEach((k) => localStorage.removeItem(k));
  } catch { /* ignore */ }
};
