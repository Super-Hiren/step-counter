const ICONS = {
  home: 'M3 11l9-8 9 8v9a1 1 0 01-1 1h-5v-6H9v6H4a1 1 0 01-1-1z',
  history: 'M5 20V10m7 10V4m7 16v-7',
  settings: 'M12 15a3 3 0 100-6 3 3 0 000 6zm7.4-3a7.4 7.4 0 00-.1-1.2l2-1.6-2-3.4-2.4 1a7 7 0 00-2-1.2L14.5 3h-4l-.4 2.6a7 7 0 00-2 1.2l-2.4-1-2 3.4 2 1.6a7.400 7.400 0 000 2.400l-2 1.600 2 3.400 2.400-1a7 7 0 002 1.200l.4 2.600h4l.4-2.600a7 7 0 002-1.200l2.400 1 2-3.400-2-1.600c.1-.4.1-.8.1-1.200z',
};
const TABS = [['home', 'Home'], ['history', 'History'], ['settings', 'Settings']];

export default function BottomNav({ tab, onChange }) {
  return (
    <nav className="nav">
      {TABS.map(([id, label]) => (
        <button key={id} className={tab === id ? 'on' : ''} onClick={() => onChange(id)} aria-current={tab === id ? 'page' : undefined}>
          <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d={ICONS[id]} />
          </svg>
          {label}
        </button>
      ))}
    </nav>
  );
}
