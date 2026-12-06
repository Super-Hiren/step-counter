import { useState } from 'react';
import BottomNav from './components/BottomNav';
import Home from './pages/Home';
import History from './pages/History';
import Settings from './pages/Settings';
import useSettings from './hooks/useSettings';
import useStepCounter from './hooks/useStepCounter';

export default function App() {
  const [tab, setTab] = useState('home');
  const [settings, update, resetSettings] = useSettings();
  const counter = useStepCounter(settings.sensitivity);
  const data = counter.days[counter.today] || { steps: 0, activeMs: 0 };

  return (
    <div className="app">
      <main>
        {tab === 'home' && (
          <Home data={data} settings={settings} running={counter.running} error={counter.error}
            onStart={counter.start} onPause={counter.pause} onReset={counter.resetToday} />
        )}
        {tab === 'history' && <History days={counter.days} goal={settings.goal} theme={settings.theme} />}
        {tab === 'settings' && (
          <Settings settings={settings} update={update} onResetAll={() => { counter.wipe(); resetSettings(); }} />
        )}
      </main>
      <BottomNav tab={tab} onChange={setTab} />
    </div>
  );
}
