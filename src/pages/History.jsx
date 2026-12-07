import { useState } from 'react';
import { Bar, BarChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis } from 'recharts';
import { daily, monthly, monthlyReport, weekly, weeklyReport } from '../utils/history';
import { num } from '../utils/format';

const VIEWS = { daily: ['Daily', daily], weekly: ['Weekly', weekly], monthly: ['Monthly', monthly] };

function compareWeeks(current, previous) {
  const difference = current.total - previous.total;
  const value = previous.total === 0
    ? current.total === 0 ? '0%' : 'New activity'
    : `${difference > 0 ? '+' : ''}${Math.round((difference / previous.total) * 100)}%`;
  return { value, detail: `${num(current.total)} vs ${num(previous.total)} steps` };
}

export default function History({ days, goal, theme }) {
  const [view, setView] = useState('daily');
  const rows = VIEWS[view][1](days);
  const report = view === 'weekly'
    ? weeklyReport(days, goal)
    : view === 'monthly' ? monthlyReport(days, goal) : null;
  const summary = report ? (view === 'weekly' ? report.current : report) : null;
  const dark = theme === 'dark';
  const accent = dark ? '#3ddc84' : '#12a150';
  const muted = dark ? '#8fa399' : '#5d7066';
  const total = rows.reduce((s, r) => s + r.steps, 0);
  const best = Math.max(...rows.map((r) => r.steps));
  const comparison = view === 'weekly' ? compareWeeks(report.current, report.previous) : null;
  return (
    <>
      <h1>History</h1>
      <div className="seg" role="tablist">
        {Object.entries(VIEWS).map(([id, [label]]) => (
          <button key={id} role="tab" aria-selected={view === id} className={view === id ? 'on' : ''} onClick={() => setView(id)}>{label}</button>
        ))}
      </div>
      {report && (
        <section className="card report" aria-labelledby="report-title">
          <div className="report-heading">
            <h2 id="report-title">{view === 'weekly' ? 'Weekly Insights' : 'Monthly Report'}</h2>
            <p>{view === 'weekly' ? 'This week so far' : 'This month so far'}</p>
          </div>
          <div className="tiles insight-grid">
            <div>
              <b>{num(summary.total)}</b>
              <span>Total steps</span>
            </div>
            <div>
              <b>{num(summary.dailyAverage)}</b>
              <span>Daily average</span>
            </div>
            <div>
              <b>{summary.bestDay?.label || '—'}</b>
              <span>Best day</span>
              {summary.bestDay && <small>{num(summary.bestDay.steps)} steps</small>}
            </div>
            <div>
              <b>{summary.goalDays} / {summary.periodDays}</b>
              <span>Goal days</span>
            </div>
            {comparison && (
              <div>
                <b>{comparison.value}</b>
                <span>Vs same days last week</span>
                <small>{comparison.detail}</small>
              </div>
            )}
          </div>
        </section>
      )}
      <div className="card chart">
        <h2 className="chart-title">
          {view === 'daily' ? 'Daily steps' : view === 'weekly' ? 'Weekly steps' : 'Monthly steps'}
        </h2>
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
        {view === 'daily' && `Dashed line is your daily goal. ${num(total)} steps over the last ${rows.length} days. `}
        {view === 'weekly' && `${num(total)} steps across the last ${rows.length} weeks. `}
        {view === 'monthly' && `${num(total)} steps across the last ${rows.length} months. `}
        Best {view === 'daily' ? 'day' : view === 'weekly' ? 'week' : 'month'}: {num(best)}.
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
