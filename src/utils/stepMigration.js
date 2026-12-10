const DATE_KEY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function isValidDayKey(key) {
  if (typeof key !== 'string' || !DATE_KEY_PATTERN.test(key)) return false;
  const date = new Date(`${key}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === key;
}

export function normalizeDaysMap(rawDays) {
  if (!rawDays || typeof rawDays !== 'object' || Array.isArray(rawDays)) return {};
  const clean = {};
  for (const [key, day] of Object.entries(rawDays)) {
    if (!isValidDayKey(key) || !day || typeof day !== 'object' || Array.isArray(day)) continue;
    const steps = Number.isFinite(day.steps) ? Math.max(0, Math.round(day.steps)) : 0;
    const activeMs = Number.isFinite(day.activeMs) ? Math.max(0, Math.round(day.activeMs)) : 0;
    clean[key] = { steps, activeMs };
  }
  return clean;
}

export function daysEqual(a, b) {
  const keysA = Object.keys(a || {});
  const keysB = Object.keys(b || {});
  if (keysA.length !== keysB.length) return false;
  return keysA.every((key) => {
    const dayA = a[key];
    const dayB = b?.[key];
    return Boolean(dayB) && dayA.steps === dayB.steps && dayA.activeMs === dayB.activeMs;
  });
}

/**
 * Merges legacy localStorage step history into native storage without
 * overwriting existing non-empty native records.
 */
export function mergeLocalAndNativeDays(localDays, nativeDays) {
  const cleanLocal = normalizeDaysMap(localDays);
  const cleanNative = normalizeDaysMap(nativeDays);
  const mergedDays = { ...cleanNative };

  for (const [key, localRecord] of Object.entries(cleanLocal)) {
    const existingNative = mergedDays[key];
    const hasNativeData = Boolean(
      existingNative && (existingNative.steps > 0 || existingNative.activeMs > 0)
    );
    if (hasNativeData) continue;
    if (localRecord.steps > 0 || localRecord.activeMs > 0 || !existingNative) {
      mergedDays[key] = localRecord;
    }
  }

  return {
    mergedDays,
    changed: !daysEqual(mergedDays, cleanNative),
  };
}
