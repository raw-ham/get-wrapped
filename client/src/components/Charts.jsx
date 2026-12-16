import { formatCompact, formatNumber } from '../lib/format.js';

/** Horizontal bar list — used for models, technologies, topics. */
export function BarList({ items, max, accent = 'violet', showValue = true }) {
  const top = max || Math.max(1, ...items.map((i) => i.value));
  return (
    <ul className="bar-list">
      {items.map((item, i) => (
        <li key={`${item.label}-${i}`} className="bar-row">
          <span className="bar-label" title={item.label}>{item.label}</span>
          <span className="bar-track">
            <span
              className={`bar-fill accent-${accent}`}
              style={{ width: `${Math.max(3, (item.value / top) * 100)}%` }}
            />
          </span>
          {showValue && <span className="bar-value">{formatNumber(item.value)}</span>}
        </li>
      ))}
    </ul>
  );
}

/** Month-by-month activity as a soft column chart (SVG). */
export function MonthChart({ data }) {
  const entries = Object.entries(data || {});
  if (!entries.length) return null;
  const max = Math.max(1, ...entries.map(([, v]) => v));
  const w = 100;
  const gap = 2;
  const barW = (w - gap * (entries.length - 1)) / entries.length;
  const h = 42;

  return (
    <div className="month-chart">
      <svg viewBox={`0 0 ${w} ${h + 6}`} preserveAspectRatio="none" className="month-svg">
        <defs>
          <linearGradient id="monthGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#4a2bd0" />
            <stop offset="100%" stopColor="#ff7fd0" />
          </linearGradient>
        </defs>
        {entries.map(([month, value], i) => {
          const barH = Math.max(1.5, (value / max) * h);
          const x = i * (barW + gap);
          return (
            <rect
              key={month}
              x={x}
              y={h - barH}
              width={barW}
              height={barH}
              rx="1"
              fill="url(#monthGrad)"
            />
          );
        })}
      </svg>
      <div className="month-axis">
        {entries.map(([month, value], i) => (
          (i === 0 || i === entries.length - 1 || value === max) && (
            <span key={month} className="month-tick" style={{ left: `${((i + 0.5) / entries.length) * 100}%` }}>
              {month.slice(2)}
            </span>
          )
        ))}
      </div>
      <div className="month-peak">
        Peak month <b>{formatCompact(max)}</b> conversations
      </div>
    </div>
  );
}
