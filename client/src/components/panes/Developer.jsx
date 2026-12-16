import { motion } from 'framer-motion';
import { formatNumber } from '../../lib/format.js';
import { Typewriter } from '../Typewriter.jsx';

/** Deterministic pseudo-random in [-1, 1] so tilts stay stable between renders. */
function jitter(i, seed = 1) {
  const s = Math.sin((i + 1) * 12.9898 * seed) * 43758.5453;
  return (s - Math.floor(s)) * 2 - 1;
}

/** Smooth eight-petal flower that spins slowly, with an optional coloured glow.
 *  Also reused by the models pane, hence the named export. */
export function Flower({ className = '', color = '#ffd60a', center = 'rgba(26, 15, 51, 0.18)', size = 150, glow = true }) {
  const petals = 8;
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 100 100"
      aria-hidden="true"
      style={glow ? { filter: `drop-shadow(0 0 9px ${color}) drop-shadow(0 0 22px ${color})` } : undefined}
    >
      {Array.from({ length: petals }).map((_, i) => (
        <ellipse
          key={i}
          cx="50"
          cy="27"
          rx="11.5"
          ry="23"
          fill={color}
          transform={`rotate(${(360 / petals) * i} 50 50)`}
        />
      ))}
      <circle cx="50" cy="50" r="5.5" fill={center} />
    </svg>
  );
}

const EASE = [0.22, 1, 0.36, 1];
// seconds — the flowers only bloom once every pill has landed, so the deck
// fills up first and the spinning flowers fade in last.
const FLOWER_DELAY = 1.15;

export default function Developer({ report }) {
  const ai = report.ai_analysis;
  const techs = (ai?.developer?.technologies || []).slice(0, 5);
  const n = techs.length;

  const tilts = techs.map((_, i) => jitter(i, 1) * 5); // ±5°
  const widths = techs.map((_, i) => 66 + jitter(i, 3) * 14); // each pill a different width (52%–80%)
  // each tile sits a little off-centre, at a different random amount, so the
  // stack reads like a hand-dealt pile rather than a rigid column
  const shifts = techs.map((_, i) => jitter(i, 2) * 34); // ±34px

  if (!n) {
    return (
      <div className="poster dv-poster">
        <div className="dv-head">
          <Typewriter as="h2" className="dv-title" text="Developer deck" speed={80} delay={0.2} />
        </div>
        <p className="dv-empty">
          {report.mode === 'local'
            ? 'The developer deck comes from AI insight. Turn it on to deal your tech cards.'
            : 'No standout technologies were detected in your questions.'}
        </p>
      </div>
    );
  }

  return (
    <div className="poster dv-poster">
      <div className="dv-head">
        <Typewriter as="h2" className="dv-title" text="Developer deck" speed={120} delay={0} />
      </div>

      <div className="dv-list">
        {/* spinning flowers — fade in once all the pills have loaded, and fade
            back out with the pane when you page away */}
        <motion.div
          className="dv-flower dv-flower-1"
          initial={{ opacity: 0, scale: 0.6 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.6, delay: FLOWER_DELAY, ease: EASE }}
        >
          <Flower className="dv-flower-spin" color="#ffd60a" size={152} />
        </motion.div>
        <motion.div
          className="dv-flower dv-flower-2"
          initial={{ opacity: 0, scale: 0.6 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.6, delay: FLOWER_DELAY + 0.15, ease: EASE }}
        >
          <Flower className="dv-flower-spin" color="#8b7bf0" center="#ffd60a" size={140} />
        </motion.div>

        {techs.map((t, i) => (
          <motion.div
            key={t.name}
            className="dv-pill"
            style={{ width: `${widths[i]}%`, marginLeft: `${shifts[i]}px` }}
            initial={{ opacity: 0, y: 600, rotate: tilts[i] * 1.9, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, rotate: tilts[i], scale: 1 }}
            transition={{ duration: 1.25, delay: 0.25 + i * 0.2, ease: EASE }}
          >
            <Typewriter className="dv-name" text={t.name} speed={55} delay={0.3 + i * 0.2} />
            <span className="dv-count">{formatNumber(t.mention_count)}</span>
          </motion.div>
        ))}
      </div>

      <div className="dv-foot">
        <span>Field notes</span>
        <span>Top {String(n).padStart(2, '0')} technologies</span>
      </div>
    </div>
  );
}
