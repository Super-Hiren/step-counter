import { useState } from 'react';
import { Bar, BarChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis } from 'recharts';
import { daily, monthly, weekly } from '../utils/history';
import { num } from '../utils/format';

const VIEWS = { daily: ['Daily', daily], weekly: ['Weekly', weekly], monthly: ['Monthly', monthly] };

export default function History({ days, goal, theme }) {
  const [view, setView] = useState('daily');
  const rows = VIEWS[view][1](days);
  const dark = theme === 'dark';
  const accent = dark ? '#3ddc84' : '#12a150';
  const muted = dark ? '#8fa399' : '#5d7066';
  const total = rows.reduce((s, r) => s + r.steps, 0);
  const best = Math.max(...rows.map((r) => r.steps));
  return (
    <>
      <h1>History</h1>
      <div className="seg" role="tablist">
        {Object.entries(VIEWS).map(([id, [label]]) => (
          <button key={id} role="tab" aria-selected={view === id} className={view === id ? 'on' : ''} onClick={() => setView(id)}>{label}</button>
        ))}
      </div>
      <div className="card chart">
        <ResponsiveContainer width="100%" height={220}>
          <BarChart data={rows} margin={{ top: 8, right: 0, left: 0, bottom: 0 }}>
            <XAxis dataKey="label" tick={{ fill: muted, fontSize: 11 }} axisLine={false} tickLine={false} interval="preserveStartEnd" />
            <Tooltip cursor={false} formatter={(v) => [num(v), 'Steps']}
              contentStyle={{ background: dark ? '#17211c' : '#fff', border: 'none', borderRadius: 8, color: dark ? '#e8f1ec' : '#10201a' }} />
            {view === 'daily' && <ReferenceLine y={goal} stroke={muted} strokeDasharray="4 4" />}
            <Bar dataKey="steps" fill={accent} radius={[6, 6, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <p className="note">
        {view === 'daily' && 'Dashed line is your daily goal. '}
        {num(total)} steps in this range. Best period: {num(best)}.
      </p>
      <ul className="list">
        {[...rows].reverse().map((r) => (
          <li key={r.label + r.steps}>
            <span>{r.label}</span>
            <b>{num(r.steps)}</b>
            <small>{r.avg !== undefined ? `${num(r.avg)}/day` : r.steps >= goal ? 'Goal met' : `${Math.round((r.steps / goal) * 100)}%`}</small>
          </li>
        ))}
      </ul>
    </>
  );
}
