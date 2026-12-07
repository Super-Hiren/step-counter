import { useCallback, useEffect, useRef, useState } from 'react';
import { StepDetector } from '../utils/stepDetector';
import { dateKey } from '../utils/format';
import { clearAll, loadDays, saveDays } from '../services/storage';

export default function useStepCounter(sensitivity) {
  const [days, setDays] = useState(loadDays);
  const [today, setToday] = useState(dateKey());
  const [running, setRunning] = useState(false);
  const [error, setError] = useState('');

  const detector = useRef(null);
  const active = useRef(false);
  const starting = useRef(false);
  const sessionId = useRef(0);
  const gotData = useRef(false);
  const lastStep = useRef(0);
  const wake = useRef(null);
  const sensorTimer = useRef(null);

  // Persist every change, so a refresh or closed tab never loses steps.
  useEffect(() => { saveDays(days); }, [days]);

  useEffect(() => { detector.current?.setSensitivity(sensitivity); }, [sensitivity]);

  const lockScreen = useCallback(async (id) => {
    let sentinel;
    try { sentinel = (await navigator.wakeLock?.request('screen')) || null; } catch { return; }
    if (!sentinel) return;
    if (active.current && sessionId.current === id) wake.current = sentinel;
    else sentinel.release().catch(() => {});
  }, []);

  // Midnight rollover: refresh the date on a timer and when the app returns to the foreground.
  useEffect(() => {
    const refresh = () => {
      setToday(dateKey());
      if (document.visibilityState === 'visible' && active.current) lockScreen(sessionId.current);
    };
    const id = setInterval(refresh, 15000);
    document.addEventListener('visibilitychange', refresh);
    return () => { clearInterval(id); document.removeEventListener('visibilitychange', refresh); };
  }, []);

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
  }, [onMotion]);

  const start = useCallback(async () => {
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
  }, [addSteps, lockScreen, onMotion, pause, sensitivity]);

  useEffect(() => () => {
    sessionId.current += 1;
    active.current = false;
    if (sensorTimer.current !== null) clearTimeout(sensorTimer.current);
    window.removeEventListener('devicemotion', onMotion);
    wake.current?.release?.().catch(() => {});
  }, [onMotion]);

  const resetToday = () => setDays((p) => ({ ...p, [dateKey()]: { steps: 0, activeMs: 0 } }));
  const replaceDays = useCallback((nextDays) => {
    pause();
    setDays(nextDays);
    setToday(dateKey());
  }, [pause]);
  const wipe = () => { pause(); clearAll(); setDays({}); };

  return { days, today, running, error, start, pause, resetToday, replaceDays, wipe };
}
