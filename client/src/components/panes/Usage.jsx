import { useCallback, useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { formatNumber } from '../../lib/format.js';
import { Typewriter } from '../Typewriter.jsx';

/**
 * Presentation copy for the three usage designations, so each card reads like a
 * collectible trait card rather than a raw stat block.
 */
const TYPE_COPY = {
  Builder: {
    name: 'The Builder',
    blurb: 'A blank chat is a workbench. You draft, wire and debug until the thing actually runs.',
    chip: 'SHIP',
    traits: ['Make', 'Debug', 'Ship'],
    bg: '#4a2bd0',
    ink: '#f3eeff',
    chipBg: '#ffd60a',
    chipInk: '#1a0f33',
    burst: ['#ffd60a', '#ff7fd0'],
  },
  Learner: {
    name: 'The Learner',
    blurb: 'You arrive with questions and leave with understanding, turning every chat into a small lesson.',
    chip: 'STUDY',
    traits: ['Ask', 'Explain', 'Grow'],
    bg: '#ffd60a',
    ink: '#1a0f33',
    chipBg: '#4a2bd0',
    chipInk: '#ffffff',
    burst: ['#4a2bd0', '#ff7fd0'],
  },
  Strategist: {
    name: 'The Strategist',
    blurb: 'You think in moves — mapping options and pressure-testing ideas before you commit to one.',
    chip: 'PLAN',
    traits: ['Plan', 'Weigh', 'Decide'],
    bg: '#ff7fd0',
    ink: '#1a0f33',
    chipBg: '#4a2bd0',
    chipInk: '#ffffff',
    burst: ['#4a2bd0', '#ffd60a'],
  },
};

const DEFAULT_COPY = {
  name: '',
  blurb: 'A distinct way you put ChatGPT to work over the year.',
  chip: 'MODE',
  traits: ['Ask', 'Make', 'Learn'],
  bg: '#ff7fd0',
  ink: '#1a0f33',
  chipBg: '#4a2bd0',
  chipInk: '#ffffff',
  burst: ['#4a2bd0', '#ffd60a'],
};

/** The design tokens (colours) for a designation. The words — name, blurb,
 *  chip and traits — come from the AI response, so this is only the fallback
 *  used when the response omits a field (or predates those fields). */
function baseCopy(designation) {
  const key = Object.keys(TYPE_COPY).find(
    (k) => k.toLowerCase() === String(designation || '').toLowerCase(),
  );
  return TYPE_COPY[key] || { ...DEFAULT_COPY, name: designation || '' };
}

/** Decorative spiky burst with a gradient — the reference's "random svg". */
function Burst({ id, from, to }) {
  const spikes = 16;
  const points = [];
  for (let i = 0; i < spikes * 2; i += 1) {
    const a = (Math.PI * i) / spikes - Math.PI / 2;
    const r = i % 2 ? 34 : 50;
    points.push(`${(50 + r * Math.cos(a)).toFixed(2)},${(50 + r * Math.sin(a)).toFixed(2)}`);
  }
  return (
    <svg className="ud-burst" viewBox="0 0 100 100" aria-hidden="true">
      <defs>
        <radialGradient id={id} cx="50%" cy="46%" r="52%">
          <stop offset="0%" stopColor={from} />
          <stop offset="100%" stopColor={to} />
        </radialGradient>
      </defs>
      <polygon points={points.join(' ')} fill={`url(#${id})`} />
    </svg>
  );
}

/** Four-point decorative sparkle. */
function Sparkle({ className = '', size = 22, color = '#ffffff' }) {
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 100 100" aria-hidden="true">
      <path d="M50 2C54 34 66 46 98 50C66 54 54 66 50 98C46 66 34 54 2 50C34 46 46 34 50 2Z" fill={color} />
    </svg>
  );
}

/** Where each card in the stack sits: front, then two fanned behind. */
const STACK_POS = [
  { x: 0, y: 0, rotate: 0, scale: 1, z: 3, dim: 1 },
  { x: 34, y: -18, rotate: 7, scale: 0.95, z: 2, dim: 0.88 },
  { x: -34, y: -32, rotate: -7, scale: 0.9, z: 1, dim: 0.78 },
];

const FLIP = { duration: 0.5, ease: [0.22, 1, 0.36, 1] };

export default function Usage({ report, registerNav }) {
  const usage = report.ai_analysis?.usage;
  const summary = usage?.designation_summary || [];
  const cards = summary.filter((s) => s && s.designation);
  const n = cards.length;

  const [active, setActive] = useState(0);
  const activeRef = useRef(0);
  activeRef.current = active;

  // Hand the deck's beats to the flow controller: forward deals the next card
  // and only lets the flow leave the pane once the last card is on top; back
  // deals the previous card and only leaves at the first.
  const next = useCallback(() => {
    if (activeRef.current >= n - 1) return false;
    setActive(activeRef.current + 1);
    return true;
  }, [n]);
  const prev = useCallback(() => {
    if (activeRef.current <= 0) return false;
    setActive(activeRef.current - 1);
    return true;
  }, []);
  useEffect(() => registerNav?.({ next, prev }), [registerNav, next, prev]);

  if (!n) {
    return (
      <div className="poster ud-poster">
        <div className="ud-head">
          
          <h2 className="ud-title">Usage deck</h2>
        </div>
        <p className="ud-empty">
          {report.mode === 'local'
            ? 'Usage cards come from AI insight. Turn it on to deal your deck.'
            : 'No usage analysis was produced for this export.'}
        </p>
      </div>
    );
  }

  const dominant = usage?.dominant_designation;

  return (
    <div className="poster ud-poster">
      <div className="ud-head">
        
        <h2 className="ud-title">Usage deck</h2>
        {dominant && <p className="ud-sub">Dominant style · <b>{dominant}</b></p>}
      </div>

      <div
        className="ud-deck"
        role="group"
        aria-label="Usage deck — tap the right side or press → to reveal the next card"
      >
        {cards.map((item, i) => {
          const offset = (i - active + n) % n;
          const p = STACK_POS[offset] || STACK_POS[STACK_POS.length - 1];
          // the AI response supplies the words; the static copy only fills gaps
          const base = baseCopy(item.designation);
          const copy = {
            ...base,
            name: item.name || base.name || item.designation,
            blurb: item.blurb || base.blurb,
            chip: item.chip || base.chip,
            traits: Array.isArray(item.traits) && item.traits.length ? item.traits : base.traits,
          };
          const uid = item.designation.replace(/\s+/g, '');
          return (
            <motion.article
              key={item.designation}
              className="ud-card"
              style={{ background: copy.bg, color: copy.ink, zIndex: p.z, filter: `brightness(${p.dim})` }}
              animate={{ x: p.x, y: p.y, rotate: p.rotate, scale: p.scale }}
              transition={FLIP}
            >
              <div className="ud-burst-wrap">
                <Burst id={`ud-burst-${uid}`} from={copy.burst[0]} to={copy.burst[1]} />
                <Sparkle className="ud-spark ud-spark-1" color={copy.ink} />
                <Sparkle className="ud-spark ud-spark-2" size={14} color={copy.ink} />
                <Sparkle className="ud-spark ud-spark-3" size={11} color={copy.ink} />
              </div>

              <Typewriter as="h3" className="ud-name" text={copy.name} active={offset === 0} speed={65} delay={0.1} />
              <p className="ud-blurb">{copy.blurb}</p>

              <span className="ud-chip" style={{ background: copy.chipBg, color: copy.chipInk }}>
                ✦ {copy.chip} ✦
              </span>

              <div className="ud-traits">{copy.traits.join(' · ')}</div>
              <div className="ud-stat">
                {formatNumber(item.question_count)} questions · {item.percentage}%
              </div>
            </motion.article>
          );
        })}
      </div>

      <div className="ud-foot">
        <span>Tap the right side or press → to flip</span>
        <span>CARD {String(active + 1).padStart(2, '0')} / {String(n).padStart(2, '0')}</span>
      </div>
    </div>
  );
}
