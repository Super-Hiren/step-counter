import { useCallback, useEffect, useRef, useState } from 'react';
import { StepDetector } from '../utils/stepDetector';
import { dateKey } from '../utils/format';
import {
  clearAll,
  hasNativeDaysMigrated,
  loadDays,
  markNativeDaysMigrated,
  saveDays,
} from '../services/storage';
import { isNativeAndroid, StepCounter } from '../services/nativeStepCounter';
import { daysEqual, mergeLocalAndNativeDays, normalizeDaysMap } from '../utils/stepMigration';

const NO_SENSOR_ERROR = 'This device does not have a hardware step counter sensor.';
const PERMISSION_ERROR = 'Physical activity permission is required for automatic background step counting.';
const SERVICE_RESTRICTED_ERROR = 'Background step tracking could not start automatically. Reopen the app or check app permissions.';

export default function useStepCounter(sensitivity) {
  const native = isNativeAndroid();
  const [days, setDays] = useState(() => (native && hasNativeDaysMigrated() ? {} : loadDays()));
  const [today, setToday] = useState(dateKey());
  const [running, setRunning] = useState(false);
  const [error, setError] = useState('');
  const [hasSensor, setHasSensor] = useState(true);
  const [permissionDenied, setPermissionDenied] = useState(false);

  const detector = useRef(null);
  const active = useRef(false);
  const starting = useRef(false);
  const sessionId = useRef(0);
  const gotData = useRef(false);
  const lastStep = useRef(0);
  const wake = useRef(null);
  const sensorTimer = useRef(null);
  const nativeSyncing = useRef(false);

  const applyNativePayload = useCallback((payload) => {
    if (!payload || typeof payload !== 'object') return;
    if (payload.days && typeof payload.days === 'object') {
      const nextDays = normalizeDaysMap(payload.days);
      setDays((prev) => (daysEqual(prev, nextDays) ? prev : nextDays));
    }
    if (typeof payload.today === 'string' && payload.today) {
      setToday(payload.today);
    }
    if (typeof payload.running === 'boolean') {
      setRunning(payload.running);
    }
    if (typeof payload.hasSensor === 'boolean') {
      setHasSensor(payload.hasSensor);
    }
  }, []);

  const applyNativeStatus = useCallback((status) => {
    if (!status || typeof status !== 'object') return;
    if (typeof status.hasSensor === 'boolean') setHasSensor(status.hasSensor);
    if (typeof status.running === 'boolean') setRunning(status.running);
    if (typeof status.today === 'string' && status.today) setToday(status.today);

    if (status.hasSensor === false || status.reason === 'no_sensor') {
      setPermissionDenied(false);
      setError(NO_SENSOR_ERROR);
      return;
    }

    if (status.reason === 'permission_denied' || status.activityRecognition !== 'granted') {
      setPermissionDenied(true);
      setError(PERMISSION_ERROR);
      return;
    }

    setPermissionDenied(false);
    if (status.started === false && status.reason === 'restricted') {
      setError(SERVICE_RESTRICTED_ERROR);
    } else {
      setError('');
    }
  }, []);

  // Persist every web change, so a refresh or closed tab never loses steps.
  useEffect(() => {
    if (!native) saveDays(days);
  }, [days, native]);

  useEffect(() => {
    if (!native) detector.current?.setSensitivity(sensitivity);
  }, [native, sensitivity]);

  const lockScreen = useCallback(async (id) => {
    let sentinel;
    try { sentinel = (await navigator.wakeLock?.request('screen')) || null; } catch { return; }
    if (!sentinel) return;
    if (active.current && sessionId.current === id) wake.current = sentinel;
    else sentinel.release().catch(() => {});
  }, []);

  const syncNativeOnResume = useCallback(async () => {
    if (!native || nativeSyncing.current) return;
    nativeSyncing.current = true;
    try {
      const status = await StepCounter.getStatus();
      applyNativeStatus(status);
      if (status.hasSensor && status.activityRecognition === 'granted') {
        if (!status.running) {
          const started = await StepCounter.startTracking({ requestPermission: false });
          applyNativeStatus(started);
        }
        const flushed = await StepCounter.flush();
        applyNativePayload(flushed);
      } else {
        const current = await StepCounter.getDays();
        applyNativePayload(current);
      }
    } catch {
      // Keep current state if bridge call fails transiently.
    } finally {
      nativeSyncing.current = false;
    }
  }, [applyNativePayload, applyNativeStatus, native]);

  // Native Android lifecycle: listener, one-time localStorage migration, auto-start, and resume sync.
  useEffect(() => {
    if (!native) return undefined;

    let cancelled = false;
    let listenerHandle = null;

    const initNative = async () => {
      try {
        listenerHandle = await StepCounter.addListener('stepsUpdated', (payload) => {
          if (!cancelled) applyNativePayload(payload);
        });
        if (cancelled) {
          await listenerHandle?.remove?.();
          return;
        }

        const [status, nativePayload] = await Promise.all([
          StepCounter.getStatus(),
          StepCounter.getDays(),
        ]);
        if (cancelled) return;

        if (!hasNativeDaysMigrated()) {
          const localDays = loadDays();
          const { mergedDays, changed } = mergeLocalAndNativeDays(localDays, nativePayload?.days || {});
          if (changed) {
            const migratedPayload = await StepCounter.setDays({ days: mergedDays });
            if (!cancelled) applyNativePayload(migratedPayload);
          } else {
            applyNativePayload(nativePayload);
          }
          markNativeDaysMigrated();
        } else {
          applyNativePayload(nativePayload);
        }

        if (cancelled) return;
        applyNativeStatus(status);

        if (status.hasSensor) {
          const startResult = await StepCounter.startTracking({ requestPermission: true });
          if (cancelled) return;
          applyNativeStatus(startResult);
          if (startResult.started) {
            const flushed = await StepCounter.flush();
            if (!cancelled) applyNativePayload(flushed);
          }
        }
      } catch {
        if (!cancelled) {
          setRunning(false);
          setError('Could not initialize native step tracking.');
        }
      }
    };

    void initNative();

    const onResume = () => {
      if (document.visibilityState === 'visible') {
        setToday(dateKey());
        void syncNativeOnResume();
      }
    };
    const onFocus = () => {
      setToday(dateKey());
      void syncNativeOnResume();
    };
    const midnightTimer = window.setInterval(() => setToday(dateKey()), 15000);
    document.addEventListener('visibilitychange', onResume);
    window.addEventListener('focus', onFocus);

    return () => {
      cancelled = true;
      window.clearInterval(midnightTimer);
      document.removeEventListener('visibilitychange', onResume);
      window.removeEventListener('focus', onFocus);
      void listenerHandle?.remove?.();
    };
  }, [applyNativePayload, applyNativeStatus, native, syncNativeOnResume]);

  // Web midnight rollover & wake lock refresh.
  useEffect(() => {
    if (native) return undefined;
    const refresh = () => {
      setToday(dateKey());
      if (document.visibilityState === 'visible' && active.current) lockScreen(sessionId.current);
    };
    const id = setInterval(refresh, 15000);
    document.addEventListener('visibilitychange', refresh);
    return () => { clearInterval(id); document.removeEventListener('visibilitychange', refresh); };
  }, [lockScreen, native]);

  const addSteps = useCallback((n) => {
    const now = Date.now();
    const gap = now - lastStep.current;
    lastStep.current = now;
    const ms = n > 1 ? n * 550 : gap < 2500 ? gap : 0;
    const key = dateKey(); // computed per step so steps after midnight land on the new day
    setDays((prev) => {
      const d = prev[key] || { steps: 0, activeMs: 0 };
      return { ...prev, [key]: { steps: d.steps + n, activeMs: d.activeMs + ms } };
    });
    setToday(key);
  }, []);

  const onMotion = useRef((event) => {
    if (!active.current) return;
    const acceleration = event.accelerationIncludingGravity;
    if (!acceleration || ![acceleration.x, acceleration.y, acceleration.z].every(Number.isFinite)) return;
    const magnitude = Math.hypot(acceleration.x, acceleration.y, acceleration.z);
    if (!Number.isFinite(magnitude) || magnitude < 0.1) return;
    gotData.current = true;
    if (sensorTimer.current !== null) {
      clearTimeout(sensorTimer.current);
      sensorTimer.current = null;
    }
    detector.current?.push(acceleration.x, acceleration.y, acceleration.z, performance.now());
  }).current;

  const pause = useCallback(() => {
    if (native) return;
    sessionId.current += 1;
    starting.current = false;
    active.current = false;
    if (sensorTimer.current !== null) {
      clearTimeout(sensorTimer.current);
      sensorTimer.current = null;
    }
    window.removeEventListener('devicemotion', onMotion);
    wake.current?.release?.().catch(() => {});
    wake.current = null;
    detector.current?.reset();
    lastStep.current = 0;
    setRunning(false);
  }, [native, onMotion]);

  const start = useCallback(async () => {
    if (native) {
      const result = await StepCounter.startTracking({ requestPermission: true });
      applyNativeStatus(result);
      if (result.started) {
        const flushed = await StepCounter.flush();
        applyNativePayload(flushed);
      }
      return;
    }
    if (active.current || starting.current) return;
    const id = ++sessionId.current;
    starting.current = true;
    setError('');
    try {
      if (!window.isSecureContext) {
        setError('Motion sensors only work over HTTPS. Open the https:// address of the deployed app.');
        return;
      }
      const MotionEvent = window.DeviceMotionEvent;
      if (typeof MotionEvent === 'undefined') {
        setError('This browser does not support motion sensors. Try Chrome on an Android phone.');
        return;
      }
      if (typeof MotionEvent.requestPermission === 'function') {
        let permission;
        try {
          permission = await MotionEvent.requestPermission();
        } catch (permissionError) {
          if (sessionId.current !== id) return;
          setError(permissionError?.name === 'NotAllowedError' || permissionError?.name === 'SecurityError'
            ? 'Motion permission was denied or blocked. Allow Motion sensors in your browser or site settings, then tap Start again.'
            : 'Could not request motion sensor permission. Check your browser settings and try again.');
          return;
        }
        if (sessionId.current !== id) return;
        if (permission !== 'granted') {
          setError('Motion permission was denied. Allow Motion sensors in your browser or site settings, then tap Start again.');
          return;
        }
      }

      if (sessionId.current !== id) return;
      detector.current = new StepDetector(addSteps, sensitivity);
      gotData.current = false;
      active.current = true;
      window.addEventListener('devicemotion', onMotion);
      setRunning(true);
      lockScreen(id);
      sensorTimer.current = window.setTimeout(() => {
        if (active.current && sessionId.current === id && !gotData.current) {
          pause();
          setError('No motion sensor data is available. Make sure your device has an accelerometer and allow Motion sensors in browser or site settings.');
        }
      }, 3000);
    } catch {
      if (sessionId.current === id) {
        active.current = false;
        window.removeEventListener('devicemotion', onMotion);
        detector.current?.reset();
        setRunning(false);
        setError('Could not start motion tracking. Check that motion sensors are allowed and try again.');
      }
    } finally {
      if (sessionId.current === id) starting.current = false;
    }
  }, [addSteps, applyNativePayload, applyNativeStatus, lockScreen, native, onMotion, pause, sensitivity]);

  useEffect(() => () => {
    if (native) return;
    sessionId.current += 1;
    active.current = false;
    if (sensorTimer.current !== null) clearTimeout(sensorTimer.current);
    window.removeEventListener('devicemotion', onMotion);
    wake.current?.release?.().catch(() => {});
  }, [native, onMotion]);

  const resetToday = useCallback(async () => {
    if (native) {
      const res = await StepCounter.resetToday();
      applyNativePayload(res);
      return;
    }
    setDays((p) => ({ ...p, [dateKey()]: { steps: 0, activeMs: 0 } }));
  }, [applyNativePayload, native]);

  const replaceDays = useCallback(async (nextDays) => {
    if (native) {
      const res = await StepCounter.setDays({ days: normalizeDaysMap(nextDays) });
      applyNativePayload(res);
      return;
    }
    pause();
    setDays(nextDays);
    setToday(dateKey());
  }, [applyNativePayload, native, pause]);

  const wipe = useCallback(async () => {
    if (native) {
      const res = await StepCounter.clearAll();
      clearAll();
      markNativeDaysMigrated();
      applyNativePayload(res);
      return;
    }
    pause();
    clearAll();
    setDays({});
  }, [applyNativePayload, native, pause]);

  return {
    days,
    today,
    running,
    error,
    isNative: native,
    hasSensor,
    permissionDenied,
    start,
    pause,
    resetToday,
    replaceDays,
    wipe,
  };
}
