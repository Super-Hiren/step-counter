import { useEffect, useMemo, useRef, useState } from 'react';
import BottomNav from './components/BottomNav';
import Home from './pages/Home';
import History from './pages/History';
import Settings from './pages/Settings';
import useSettings from './hooks/useSettings';
import useStepCounter from './hooks/useStepCounter';
import useSmartReminders from './hooks/useSmartReminders';
import { getStreakStats, STREAK_ACHIEVEMENTS } from './utils/streak';

export default function App() {
  const [tab, setTab] = useState('home');
  const [celebration, setCelebration] = useState('');
  const [settings, update, resetSettings] = useSettings();
  const counter = useStepCounter(settings.sensitivity);
  const data = counter.days[counter.today] || { steps: 0, activeMs: 0 };
  const reminders = useSmartReminders({
    days: counter.days,
    today: counter.today,
    steps: data.steps,
    goal: settings.goal,
    enabled: settings.remindersEnabled,
    reminderTime: settings.reminderTime,
  });
  const streak = useMemo(
    () => getStreakStats(counter.days, settings.goal),
    [counter.days, counter.today, settings.goal]
  );
  const previousLongest = useRef(streak.longest);
  const previousGoal = useRef(settings.goal);
  const suppressCelebration = useRef(false);
  const celebrationTimer = useRef(null);

  useEffect(() => {
    const goalChanged = previousGoal.current !== settings.goal;
    if (!goalChanged && !suppressCelebration.current && streak.longest > previousLongest.current) {
      const achievement = [...STREAK_ACHIEVEMENTS].reverse()
        .find((days) => days > previousLongest.current && days <= streak.longest);
      if (achievement) {
        setCelebration(`Achievement unlocked: ${achievement}-day streak!`);
        clearTimeout(celebrationTimer.current);
        celebrationTimer.current = setTimeout(() => setCelebration(''), 6000);
      }
    }
    previousLongest.current = streak.longest;
    previousGoal.current = settings.goal;
    suppressCelebration.current = false;
  }, [counter.days, settings.goal, streak.longest]);

  useEffect(() => () => clearTimeout(celebrationTimer.current), []);

  const restoreBackup = async (backup) => {
    suppressCelebration.current = true;
    reminders.suppressNextCompletion();
    setCelebration('');
    clearTimeout(celebrationTimer.current);
    await counter.replaceDays(backup.days);
    update(backup.settings);
  };

  const resetAll = async () => {
    suppressCelebration.current = true;
    setCelebration('');
    clearTimeout(celebrationTimer.current);
    await counter.wipe();
    resetSettings();
  };

  return (
    <div className="app">
      <main>
        {tab === 'home' && (
          <Home data={data} settings={settings} running={counter.running} error={counter.error}
            isNative={counter.isNative} hasSensor={counter.hasSensor} permissionDenied={counter.permissionDenied}
            streak={streak} achievements={STREAK_ACHIEVEMENTS} celebration={celebration}
            onStart={counter.start} onPause={counter.pause} onReset={counter.resetToday} />
        )}
        {tab === 'history' && <History days={counter.days} goal={settings.goal} theme={settings.theme} />}
        {tab === 'settings' && (
          <Settings settings={settings} days={counter.days} isNative={counter.isNative} update={update}
            onRestore={restoreBackup} onResetAll={resetAll} />
        )}
      </main>
      <BottomNav tab={tab} onChange={setTab} />
    </div>
  );
}
