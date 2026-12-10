import { useEffect, useRef, useState } from 'react';
import { createBackup, parseBackupJson } from '../services/backup';
import { notificationsSupported, requestNotificationPermission } from '../services/notifications';
import { StepCounter } from '../services/nativeStepCounter';

function Field({ label, unit, value, min, max, onCommit }) {
  const [text, setText] = useState(String(value));
  useEffect(() => setText(String(value)), [value]);
  const commit = () => {
    const v = Math.min(max, Math.max(min, Math.round(Number(text)) || value));
    onCommit(v);
    setText(String(v));
  };
  return (
    <label className="field">
      <span>{label}</span>
      <div>
        <input inputMode="numeric" value={text} onChange={(e) => setText(e.target.value.replace(/\D/g, ''))} onBlur={commit} />
        <small>{unit}</small>
      </div>
    </label>
  );
}

export default function Settings({ settings, days, isNative = false, update, onRestore, onResetAll }) {
  const fileInput = useRef(null);
  const [backupError, setBackupError] = useState('');
  const [backupMessage, setBackupMessage] = useState('');
  const [notificationError, setNotificationError] = useState('');
  const [permissionPending, setPermissionPending] = useState(false);
  const [nativePermission, setNativePermission] = useState('prompt');
  const browserNotificationSupport = notificationsSupported();
  const browserPermission = browserNotificationSupport ? window.Notification.permission : 'unsupported';
  const notificationSupport = isNative ? true : browserNotificationSupport;
  const permission = isNative ? nativePermission : browserPermission;

  useEffect(() => {
    if (!isNative) return undefined;
    let cancelled = false;
    const syncPermission = async () => {
      try {
        const perms = await StepCounter.checkPermissions();
        if (!cancelled && perms?.notifications) {
          setNativePermission(perms.notifications);
        }
      } catch {
        // Keep last known permission state.
      }
    };
    void syncPermission();
    const onResume = () => {
      if (document.visibilityState === 'visible') void syncPermission();
    };
    document.addEventListener('visibilitychange', onResume);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onResume);
    };
  }, [isNative]);

  const toggleReminders = async (event) => {
    const enabled = event.currentTarget.checked;
    setNotificationError('');
    if (!enabled) {
      update({ remindersEnabled: false });
      return;
    }
    if (!notificationSupport) {
      setNotificationError('Notifications are not supported in this browser. You can still check progress in the app.');
      return;
    }

    setPermissionPending(true);
    try {
      const result = isNative
        ? (await StepCounter.requestPermissions({ permissions: ['notifications'] }))?.notifications || 'prompt'
        : await requestNotificationPermission();
      if (isNative) setNativePermission(result);
      if (result === 'granted') {
        update({ remindersEnabled: true });
      } else if (result === 'denied') {
        setNotificationError(
          isNative
            ? 'Notification permission was denied. Allow notifications in Android app settings, then try again.'
            : 'Notification permission was denied. Allow notifications in your browser or site settings, then try again.'
        );
      } else if (result === 'unsupported') {
        setNotificationError('Notifications are not supported in this browser. You can still check progress in the app.');
      } else {
        setNotificationError('Notification permission was not granted. Check your settings and try again.');
      }
    } catch {
      setNotificationError('Could not request notification permission. Check your settings and try again.');
    } finally {
      setPermissionPending(false);
    }
  };

  const downloadBackup = async () => {
    setBackupError('');
    setBackupMessage('');
    try {
      const exportDays = isNative ? ((await StepCounter.getDays())?.days || days) : days;
      const filename = `stride-backup-${new Date().toISOString().slice(0, 10)}.json`;
      const contents = JSON.stringify(createBackup(exportDays, settings), null, 2);
      if (isNative) {
        await StepCounter.shareBackup({ filename, content: contents });
        setBackupMessage('Backup ready to save or share.');
        return;
      }
      const url = URL.createObjectURL(new Blob([contents], { type: 'application/json' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setBackupMessage('Backup downloaded.');
    } catch {
      setBackupError('Could not create the backup file.');
    }
  };

  const restoreBackup = async (event) => {
    const input = event.currentTarget;
    const file = input.files?.[0];
    input.value = '';
    setBackupError('');
    setBackupMessage('');
    if (!file) return;

    let backup;
    try {
      backup = parseBackupJson(await file.text());
    } catch (error) {
      setBackupError(error instanceof Error ? error.message : 'Could not read the backup file.');
      return;
    }

    if (!window.confirm('Replace all current step history and settings with this backup? This cannot be undone.')) return;
    try {
      await onRestore(backup);
      setBackupMessage('Backup restored.');
    } catch {
      setBackupError('Could not restore the backup.');
    }
  };

  const confirmWipe = async () => {
    if (window.confirm('Delete all step history and reset settings? This cannot be undone.')) {
      await onResetAll();
    }
  };
  return (
    <>
      <h1>Settings</h1>
      <div className="card">
        <Field label="Daily step goal" unit="steps" value={settings.goal} min={1000} max={100000} onCommit={(goal) => update({ goal })} />
        <Field label="Stride length" unit="cm" value={settings.strideCm} min={30} max={150} onCommit={(strideCm) => update({ strideCm })} />
        <Field label="Weight" unit="kg" value={settings.weightKg} min={20} max={250} onCommit={(weightKg) => update({ weightKg })} />
        {!isNative && (
          <label className="field col">
            <span>Sensitivity: {settings.sensitivity} of 5</span>
            <input type="range" min="1" max="5" value={settings.sensitivity} onChange={(e) => update({ sensitivity: Number(e.target.value) })} />
            <small>Raise it if real steps are missed. Lower it if shaking the phone adds steps.</small>
          </label>
        )}
      </div>
      <div className="seg" role="group" aria-label="Theme">
        {['dark', 'light'].map((t) => (
          <button key={t} className={settings.theme === t ? 'on' : ''} onClick={() => update({ theme: t })}>{t === 'dark' ? 'Dark' : 'Light'}</button>
        ))}
      </div>
      <section className="card reminder-card" aria-labelledby="reminder-title">
        <h2 id="reminder-title">Smart reminders</h2>
        <label className="field">
          <span>Enable daily reminders</span>
          <input type="checkbox" checked={settings.remindersEnabled} disabled={permissionPending} onChange={toggleReminders} />
        </label>
        <label className="field">
          <span>Daily reminder time</span>
          <input type="time" value={settings.reminderTime} disabled={!settings.remindersEnabled || !notificationSupport}
            onChange={(e) => update({ reminderTime: e.target.value })} />
        </label>
        {notificationError
          ? <p className="alert reminder-message" role="alert">{notificationError}</p>
          : <p className="note reminder-message" role="status">
            {!notificationSupport
              ? 'Notifications are not supported in this browser. You can still check progress in the app.'
              : permission === 'denied'
                ? isNative
                  ? 'Notifications are blocked. Allow them in Android app settings to use reminders.'
                  : 'Notifications are blocked. Allow them in browser or site settings to use reminders.'
                : settings.remindersEnabled && permission !== 'granted'
                  ? 'Notification permission is not granted. Turn reminders off and on to request permission.'
                  : settings.remindersEnabled
                  ? isNative
                    ? `Reminder set for ${settings.reminderTime} local time.`
                    : `Reminder set for ${settings.reminderTime} local time. Reminders only run while the app is open.`
                  : 'Enable reminders to get a daily progress check-in and a goal-completion notification.'}
          </p>}
      </section>
      <div className="row">
        <button className="btn" onClick={downloadBackup}>Backup data</button>
        <button className="btn" onClick={() => { setBackupError(''); setBackupMessage(''); fileInput.current?.click(); }}>Restore data</button>
        <input ref={fileInput} type="file" accept=".json,application/json" hidden onChange={restoreBackup} />
      </div>
      {backupError && <p className="alert" role="alert">{backupError}</p>}
      {backupMessage && <p className="note" role="status">{backupMessage}</p>}
      <button className="btn danger" onClick={confirmWipe}>Reset all data</button>
    </>
  );
}
