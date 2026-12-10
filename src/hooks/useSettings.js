import { useCallback, useEffect, useState } from 'react';
import {
  DEFAULT_SETTINGS,
  hasNativeSettingsMigrated,
  loadSettings,
  markNativeSettingsMigrated,
  saveSettings,
} from '../services/storage';
import { isNativeAndroid, StepCounter } from '../services/nativeStepCounter';

function sanitizeSettings(raw) {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_SETTINGS };
  const reminderTime = raw.reminderTime;
  const validReminderTime = typeof reminderTime === 'string'
    && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(reminderTime);
  return {
    ...DEFAULT_SETTINGS,
    ...raw,
    remindersEnabled: typeof raw.remindersEnabled === 'boolean'
      ? raw.remindersEnabled
      : DEFAULT_SETTINGS.remindersEnabled,
    reminderTime: validReminderTime ? reminderTime : DEFAULT_SETTINGS.reminderTime,
  };
}

export default function useSettings() {
  const native = isNativeAndroid();
  const [settings, setSettings] = useState(loadSettings);

  useEffect(() => {
    saveSettings(settings);
    document.documentElement.dataset.theme = settings.theme;
    document.querySelector('meta[name="theme-color"]')
      ?.setAttribute('content', settings.theme === 'dark' ? '#0f1512' : '#f3f7f4');
  }, [settings]);

  useEffect(() => {
    if (!native) return undefined;
    let cancelled = false;

    const hydrateNativeSettings = async () => {
      try {
        const res = await StepCounter.getSettings();
        if (cancelled) return;
        if (res?.settings && typeof res.settings === 'object') {
          setSettings((prev) => sanitizeSettings({ ...prev, ...res.settings }));
          markNativeSettingsMigrated();
        } else if (!hasNativeSettingsMigrated()) {
          const current = loadSettings();
          await StepCounter.setSettings({ settings: current });
          markNativeSettingsMigrated();
        }
      } catch {
        // Keep localStorage settings if native settings bridge is temporarily unavailable.
      }
    };

    void hydrateNativeSettings();
    return () => { cancelled = true; };
  }, [native]);

  const update = useCallback((patch) => {
    setSettings((prev) => {
      const next = sanitizeSettings({ ...prev, ...patch });
      if (native) {
        void StepCounter.setSettings({ settings: next }).catch(() => {});
      }
      return next;
    });
  }, [native]);

  const reset = useCallback(() => {
    const next = { ...DEFAULT_SETTINGS };
    setSettings(next);
    if (native) {
      void StepCounter.setSettings({ settings: next }).catch(() => {});
    }
  }, [native]);

  return [settings, update, reset];
}
