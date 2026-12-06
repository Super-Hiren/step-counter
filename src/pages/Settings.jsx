import { useEffect, useState } from 'react';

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

export default function Settings({ settings, update, onResetAll }) {
  const confirmWipe = () => {
    if (window.confirm('Delete all step history and reset settings? This cannot be undone.')) onResetAll();
  };
  return (
    <>
      <h1>Settings</h1>
      <div className="card">
        <Field label="Daily step goal" unit="steps" value={settings.goal} min={1000} max={100000} onCommit={(goal) => update({ goal })} />
        <Field label="Stride length" unit="cm" value={settings.strideCm} min={30} max={150} onCommit={(strideCm) => update({ strideCm })} />
        <Field label="Weight" unit="kg" value={settings.weightKg} min={20} max={250} onCommit={(weightKg) => update({ weightKg })} />
        <label className="field col">
          <span>Sensitivity: {settings.sensitivity} of 5</span>
          <input type="range" min="1" max="5" value={settings.sensitivity} onChange={(e) => update({ sensitivity: Number(e.target.value) })} />
          <small>Raise it if real steps are missed. Lower it if shaking the phone adds steps.</small>
        </label>
      </div>
      <div className="seg" role="group" aria-label="Theme">
        {['dark', 'light'].map((t) => (
          <button key={t} className={settings.theme === t ? 'on' : ''} onClick={() => update({ theme: t })}>{t === 'dark' ? 'Dark' : 'Light'}</button>
        ))}
      </div>
      <button className="btn danger" onClick={confirmWipe}>Reset all data</button>
    </>
  );
}
