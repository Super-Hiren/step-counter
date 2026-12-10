import { useCallback, useEffect, useRef } from 'react';
import { num, dateKey } from '../utils/format';
import { loadNotificationState, saveNotificationState } from '../services/storage';
import { notificationsSupported, showAppNotification } from '../services/notifications';
import { isNativeAndroid } from '../services/nativeStepCounter';

function markDate(field, date) {
  const state = loadNotificationState();
  saveNotificationState({ ...state, [field]: date });
}

export default function useSmartReminders({ days, today, steps, goal, enabled, reminderTime }) {
  const native = isNativeAndroid();
  const latest = useRef(null);
  latest.current = { days, goal, reminderTime };
  const progress = useRef({ today, steps, goal });
  const suppressCompletion = useRef(false);
  const attempted = useRef({ reminderSentDate: '', goalCompletionDate: '' });

  const notifyOnce = useCallback(async (field, date, title, body) => {
    const state = loadNotificationState();
    if (state[field] === date || attempted.current[field] === date) return;
    attempted.current[field] = date;
    saveNotificationState({ ...state, [field]: date });

    await showAppNotification(title, {
      body,
      tag: `stride-${field}-${date}`,
      renotify: false,
    });
  }, []);

  useEffect(() => {
    if (native) return undefined;
    const previous = progress.current;
    const crossedGoal = previous.today === today && previous.goal === goal
      && previous.steps < goal && steps >= goal;
    if (enabled && crossedGoal && !suppressCompletion.current) {
      void notifyOnce('goalCompletionDate', today, 'Daily step goal reached!', `You reached your ${num(goal)}-step goal. Great work!`);
    }
    progress.current = { today, steps, goal };
    suppressCompletion.current = false;
  }, [days, enabled, goal, native, notifyOnce, steps, today]);

  useEffect(() => {
    if (native || !enabled) return undefined;

    const checkReminder = () => {
      if (!notificationsSupported() || window.Notification.permission !== 'granted') return;
      const { days: currentDays, goal: currentGoal, reminderTime: time } = latest.current;
      const [hour, minute] = time.split(':').map(Number);
      const now = new Date();
      if (now.getHours() * 60 + now.getMinutes() < hour * 60 + minute) return;

      const date = dateKey(now);
      const state = loadNotificationState();
      if (state.reminderSentDate === date || attempted.current.reminderSentDate === date) return;
      const stepsToday = currentDays[date]?.steps || 0;
      if (stepsToday >= currentGoal) {
        attempted.current.reminderSentDate = date;
        markDate('reminderSentDate', date);
        return;
      }

      const remaining = Math.max(0, currentGoal - stepsToday);
      const progressPercent = Math.floor((stepsToday / currentGoal) * 100);
      void notifyOnce(
        'reminderSentDate',
        date,
        'Your daily step check-in',
        `You are at ${progressPercent}% of your goal, with ${num(remaining)} steps to go.`
      );
    };

    checkReminder();
    const timer = window.setInterval(checkReminder, 30000);
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') checkReminder();
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [enabled, native, reminderTime, notifyOnce]);

  const suppressNextCompletion = useCallback(() => {
    suppressCompletion.current = true;
  }, []);

  return { suppressNextCompletion };
}
