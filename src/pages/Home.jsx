import ProgressRing from '../components/ProgressRing';
import { duration, kcal, km, num } from '../utils/format';

export default function Home({
  data,
  settings,
  running,
  error,
  isNative = false,
  hasSensor = true,
  permissionDenied = false,
  streak,
  achievements,
  celebration,
  onStart,
  onPause,
  onReset,
}) {
  const { steps, activeMs } = data;
  const confirmReset = () => { if (window.confirm("Reset today's steps to 0?")) onReset(); };
  const statusText = isNative
    ? !hasSensor
      ? 'Step counter sensor unavailable on this device.'
      : permissionDenied
        ? 'Permission needed to count steps automatically.'
        : running
          ? 'Counting steps automatically in the background.'
          : 'Starting automatic step tracking...'
    : running
      ? 'Counting. Keep this screen on and carry your phone.'
      : 'Paused. Tap Start to count steps.';

  return (
    <>
      <h1>Today</h1>
      <ProgressRing value={steps} goal={settings.goal} />
      <p className="status" aria-live="polite">{statusText}</p>
      {error && <p className="alert" role="alert">{error}</p>}
      <div className="row">
        {isNative ? (
          permissionDenied && <button className="btn primary" onClick={onStart}>Allow permission</button>
        ) : (
          <button className="btn primary" onClick={running ? onPause : onStart}>{running ? 'Pause' : 'Start'}</button>
        )}
        <button className="btn" onClick={confirmReset} disabled={steps === 0}>Reset today</button>
      </div>
      <div className="tiles">
        <div><b>{km(steps, settings.strideCm).toFixed(2)}</b><span>km walked</span></div>
        <div><b>{num(kcal(steps, settings.strideCm, settings.weightKg))}</b><span>kcal (estimate)</span></div>
        <div><b>{duration(activeMs)}</b><span>active time</span></div>
      </div>
      <section className="card streak-card" aria-labelledby="streak-title">
        <h2 id="streak-title">Daily streak</h2>
        <div className="streak-overview">
          <div><span>Current</span><b>{streak.current} {streak.current === 1 ? 'day' : 'days'}</b></div>
          <div><span>Best</span><b>{streak.longest} {streak.longest === 1 ? 'day' : 'days'}</b></div>
        </div>
        <ul className="list streak-list" aria-label="Streak achievements">
          {achievements.map((days) => {
            const unlocked = streak.longest >= days;
            return (
              <li key={days}>
                <span>{days}-day streak</span>
                <b className={unlocked ? 'unlocked' : ''}>{unlocked ? 'Unlocked' : 'Locked'}</b>
              </li>
            );
          })}
        </ul>
      </section>
      {celebration && <p className="note celebration" role="status">{celebration}</p>}
      <p className="note">
        {isNative
          ? 'Steps are tracked automatically using your phone’s low-power step sensor.'
          : 'Steps are counted only while this app is open with the screen on. Browsers stop motion sensors when the screen locks or the app is in the background, so steps taken then are not recorded.'}
      </p>
    </>
  );
}
