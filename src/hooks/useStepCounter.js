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
  const gotData = useRef(false);
  const lastStep = useRef(0);
  const wake = useRef(null);

  // Persist every change, so a refresh or closed tab never loses steps.
  useEffect(() => { saveDays(days); }, [days]);

  useEffect(() => { detector.current?.setSensitivity(sensitivity); }, [sensitivity]);

  const lockScreen = async () => {
    try { wake.current = (await navigator.wakeLock?.request('screen')) || null; } catch { /* optional */ }
  };

  // Midnight rollover: refresh the date on a timer and when the app returns to the foreground.
  useEffect(() => {
    const refresh = () => {
      setToday(dateKey());
      if (document.visibilityState === 'visible' && active.current) lockScreen();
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

  const onMotion = useRef((e) => {
    const a = e.accelerationIncludingGravity;
    if (!a || a.x == null || a.y == null || a.z == null) return;
    gotData.current = true;
    detector.current?.push(a.x, a.y, a.z, performance.now());
  }).current;

  const pause = useCallback(() => {
    active.current = false;
    window.removeEventListener('devicemotion', onMotion);
    wake.current?.release?.().catch(() => {});
    wake.current = null;
    detector.current?.reset();
    setRunning(false);
  }, [onMotion]);

  const start = useCallback(async () => {
    setError('');
    if (!window.isSecureContext) return setError('Motion sensors only work over HTTPS. Open the https:// address of the deployed app.');
    if (typeof DeviceMotionEvent === 'undefined') return setError('This browser does not support motion sensors. Try Chrome on an Android phone.');
    try {
      if (typeof DeviceMotionEvent.requestPermission === 'function') {
        if ((await DeviceMotionEvent.requestPermission()) !== 'granted') {
          return setError('Motion access was denied. Allow it in your browser or site settings and tap Start again.');
        }
      }
    } catch {
      return setError('Could not get motion permission. Reload the page and tap Start again.');
    }
    detector.current = new StepDetector(addSteps, sensitivity);
    gotData.current = false;
    active.current = true;
    window.addEventListener('devicemotion', onMotion);
    lockScreen();
    setRunning(true);
    setTimeout(() => {
      if (active.current && !gotData.current) {
        pause();
        setError('No motion data received. This device may have no accelerometer, or Chrome has Motion sensors blocked (Site settings > Motion sensors).');
      }
    }, 3000);
  }, [addSteps, onMotion, pause, sensitivity]);

  useEffect(() => () => { window.removeEventListener('devicemotion', onMotion); }, [onMotion]);

  const resetToday = () => setDays((p) => ({ ...p, [dateKey()]: { steps: 0, activeMs: 0 } }));
  const wipe = () => { pause(); clearAll(); setDays({}); };

  return { days, today, running, error, start, pause, resetToday, wipe };
}
