const KEYS = { days: 'stride.days.v1', settings: 'stride.settings.v1' };

const prefersLight = typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: light)').matches;
export const DEFAULT_SETTINGS = { goal: 10000, strideCm: 75, weightKg: 70, sensitivity: 3, theme: prefersLight ? 'light' : 'dark' };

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
export const loadSettings = () => ({ ...DEFAULT_SETTINGS, ...read(KEYS.settings, {}) });
export const saveSettings = (s) => write(KEYS.settings, s);
export const clearAll = () => {
  try { Object.values(KEYS).forEach((k) => localStorage.removeItem(k)); } catch { /* ignore */ }
};
