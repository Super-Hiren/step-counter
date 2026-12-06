import ProgressRing from '../components/ProgressRing';
import { duration, kcal, km, num } from '../utils/format';

export default function Home({ data, settings, running, error, onStart, onPause, onReset }) {
  const { steps, activeMs } = data;
  const confirmReset = () => { if (window.confirm("Reset today's steps to 0?")) onReset(); };
  return (
    <>
      <h1>Today</h1>
      <ProgressRing value={steps} goal={settings.goal} />
      <p className="status" aria-live="polite">
        {running ? 'Counting. Keep this screen on and carry your phone.' : 'Paused. Tap Start to count steps.'}
      </p>
      {error && <p className="alert" role="alert">{error}</p>}
      <div className="row">
        <button className="btn primary" onClick={running ? onPause : onStart}>{running ? 'Pause' : 'Start'}</button>
        <button className="btn" onClick={confirmReset} disabled={steps === 0}>Reset today</button>
      </div>
      <div className="tiles">
        <div><b>{km(steps, settings.strideCm).toFixed(2)}</b><span>km walked</span></div>
        <div><b>{num(kcal(steps, settings.strideCm, settings.weightKg))}</b><span>kcal (estimate)</span></div>
        <div><b>{duration(activeMs)}</b><span>active time</span></div>
      </div>
      <p className="note">
        Steps are counted only while this app is open with the screen on. Browsers stop motion sensors when
        the screen locks or the app is in the background, so steps taken then are not recorded.
      </p>
    </>
  );
}
