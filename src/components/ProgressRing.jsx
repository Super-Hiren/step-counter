export default function ProgressRing({ value, goal }) {
  const size = 280, stroke = 18;
  const r = (size - stroke) / 2, c = 2 * Math.PI * r;
  const ratio = goal > 0 ? value / goal : 0;
  const props = { cx: size / 2, cy: size / 2, r, strokeWidth: stroke };
  return (
    <div className="ring" role="img" aria-label={`${value} of ${goal} steps`}>
      <svg viewBox={`0 0 ${size} ${size}`}>
        <circle {...props} className="ring-track" />
        <circle {...props} className="ring-bar" strokeDasharray={c}
          strokeDashoffset={c * (1 - Math.min(ratio, 1))} transform={`rotate(-90 ${size / 2} ${size / 2})`} />
      </svg>
      <div className="ring-text">
        <strong>{value.toLocaleString()}</strong>
        <span>of {goal.toLocaleString()} steps</span>
        <em>{Math.round(ratio * 100)}%</em>
      </div>
    </div>
  );
}
