import { useCallback, useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { formatNumber } from '../../lib/format.js';
import { Typewriter } from '../Typewriter.jsx';
import WaveLines, { FP_STRIP } from '../WaveLines.jsx';
import { SharpSpikes } from './FirstPrompt.jsx';
import { Flower } from './Developer.jsx';

/**
 * Trio report — three activity stats (night-owl score, busiest date, most
 * active weekday) told as a deck of three full cards, the same way the Usage
 * pane deals its cards: every card is rendered up-front, fanned behind one
 * another, and each is brought to the front — one by one — only when the
 * reader acts (tap, Enter/Space, or ←). Nothing moves on its own.
 *
 * Art reuses the shared kits: yellow "stacked waves" (WaveLines + FP_STRIP),
 * a pink spike (SharpSpikes) and spinning pink flowers (Flower).
 */

// yellow ribbon shades (light → dark) for the stacked corner waves
const YELLOW_STACK = ['#ffe98a', '#ffd60a', '#c8a400'];

const TR_STRIPS = [
  { key: 'tl', centerY: 40, angle: -45, speed: 40 },
  { key: 'br', centerY: 862, angle: -45, speed: -30 },
];
const TR_STRIP = { ...FP_STRIP, strokeWidth: 120, amplitude: 36, wavelength: 600 };

// where each card in the deck sits: the front one, then two fanned behind it.
// Each card carries its own colour, so the pile already reads as three stats.
const STACK_POS = [
  { x: 0, y: 0, rotate: 0, scale: 1, z: 3, dim: 1 },
  { x: 46, y: -24, rotate: 5, scale: 0.96, z: 2, dim: 0.9 },
  { x: -46, y: -40, rotate: -5, scale: 0.92, z: 1, dim: 0.8 },
];

const EASE = [0.22, 1, 0.36, 1];
const FLIP = { duration: 0.5, ease: EASE };

const NIGHT_WINDOW = '10 PM to 4 AM';

/** "2026-01-16" → "16 Jan". */
function shortDate(value) {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-US', { day: 'numeric', month: 'short' });
}

/* ---------- small dark icons, drawn on the card ---------- */
function OwlIcon({ size = 66 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true">
      <path d="M13 11l7 12-11 2z" fill="#1a0f33" />
      <path d="M51 11l-7 12 11 2z" fill="#1a0f33" />
      <path d="M32 8c16 0 24 13 24 27S46 58 32 58 8 49 8 35 16 8 32 8z" fill="#1a0f33" />
      <circle cx="23" cy="30" r="9.5" fill="#ff7fd0" />
      <circle cx="41" cy="30" r="9.5" fill="#ff7fd0" />
      <circle cx="23" cy="30" r="4.5" fill="#1a0f33" />
      <circle cx="41" cy="30" r="4.5" fill="#1a0f33" />
      <path d="M32 39l-5 8h10z" fill="#ff7fd0" />
    </svg>
  );
}

function ChatIcon({ size = 60 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true">
      <path d="M12 12h40a6 6 0 016 6v22a6 6 0 01-6 6H28l-12 10V46h-4a6 6 0 01-6-6V18a6 6 0 016-6z" fill="#1a0f33" />
      <circle cx="22" cy="29" r="3.2" fill="#ff7fd0" />
      <circle cx="32" cy="29" r="3.2" fill="#ff7fd0" />
      <circle cx="42" cy="29" r="3.2" fill="#ff7fd0" />
    </svg>
  );
}

function CalendarIcon({ size = 60 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true">
      <rect x="8" y="14" width="48" height="42" rx="8" fill="#1a0f33" />
      <rect x="8" y="14" width="48" height="12" rx="6" fill="#ff7fd0" />
      <rect x="18" y="6" width="6" height="12" rx="3" fill="#1a0f33" />
      <rect x="40" y="6" width="6" height="12" rx="3" fill="#1a0f33" />
      <circle cx="42" cy="42" r="6" fill="#ff7fd0" />
    </svg>
  );
}

export default function TrioReport({ report, registerNav }) {
  const ap = report.local_statistics?.activity_patterns || {};
  const owl = ap.night_owl_score || {};
  const pct = formatNumber(owl.percentage ?? 0);
  const day = ap.peak_date || {};
  const weekday = ap.peak_weekday || {};

  // the three cards are fixed up-front — a pink night-owl card, a yellow date
  // card, and a pink weekday card
  const beats = [
    {
      id: 'owl',
      value: `${pct}%`,
      desc: `You spent ${pct}% of your chats between ${NIGHT_WINDOW}.`,
      icon: <OwlIcon />,
      color: '#ff7fd0',
    },
    {
      id: 'date',
      value: shortDate(day.date),
      desc: `${formatNumber(day.conversation_starts ?? 0)} conversations started — your busiest day.`,
      icon: <ChatIcon />,
      color: '#ffd60a',
    },
    {
      id: 'weekday',
      value: weekday.weekday || '—',
      desc: `${formatNumber(weekday.conversation_starts ?? 0)} conversations started on ${weekday.weekday || 'your peak'}s.`,
      icon: <CalendarIcon />,
      color: '#ff7fd0',
    },
  ];

  const n = beats.length;
  const [beat, setBeat] = useState(0);
  const beatRef = useRef(0);
  beatRef.current = beat;

  // Hand the deck's beats to the flow controller: forward deals the next card
  // and only lets the flow leave the pane once the last card is on top; back
  // deals the previous card and only leaves at the first.
  const next = useCallback(() => {
    if (beatRef.current >= n - 1) return false;
    setBeat(beatRef.current + 1);
    return true;
  }, [n]);
  const prev = useCallback(() => {
    if (beatRef.current <= 0) return false;
    setBeat(beatRef.current - 1);
    return true;
  }, []);
  useEffect(() => registerNav?.({ next, prev }), [registerNav, next, prev]);

  return (
    <div className="poster tr-poster">
      {/* stacked yellow waves in the corners */}
      <div className="tr-bands" aria-hidden="true">
        {TR_STRIPS.map((band) => {
          const strip = { ...TR_STRIP, ...band };
          return (
            <div key={band.key} className="tr-band">
              {YELLOW_STACK.map((color, li) => (
                <WaveLines
                  key={color}
                  className="tr-band-line"
                  config={{ ...strip, color, centerY: strip.centerY + li * strip.stackGap }}
                />
              ))}
            </div>
          );
        })}
      </div>

      <SharpSpikes className="tr-spike" color="#ff7fd0" size={250} />

      <motion.div
        className="tr-stage"
        initial={{ opacity: 0, y: 34, scale: 0.96 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.7, ease: EASE, delay: 0.35 }}
      >
        {/* top-right flower sits in the least Z — behind the whole deck */}
        <div className="tr-flower tr-flower-tr" aria-hidden="true">
          <motion.div initial={{ opacity: 0, scale: 0.6 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.6, delay: 0.4, ease: EASE }}>
            <Flower className="tr-flower-spin" color="#ff7fd0" center="#ffd60a" glow={false} size={158} />
          </motion.div>
        </div>

        {/* the deck: all three cards live here; the front one is dealt to the
            back on each forward step, exactly like the Usage pane */}
        <div
          className="tr-deck"
          role="group"
          aria-label="Trio deck — tap the right side or press → to deal the next card"
        >
          {beats.map((b, i) => {
            const offset = (i - beat + n) % n;
            const p = STACK_POS[offset] || STACK_POS[STACK_POS.length - 1];
            return (
              <motion.article
                key={b.id}
                className="tr-card"
                style={{ background: b.color, zIndex: p.z, filter: `brightness(${p.dim})` }}
                initial={false}
                animate={{ x: p.x, y: p.y, rotate: p.rotate, scale: p.scale }}
                transition={FLIP}
              >
                <span className="tr-icon">{b.icon}</span>
                <div className="tr-tag">
                  <Typewriter className="tr-value" text={b.value} active={offset === 0} speed={90} delay={0.1} />
                  <p className="tr-desc">{b.desc}</p>
                  <span className="tr-rule" aria-hidden="true" />
                </div>
              </motion.article>
            );
          })}
        </div>

        {/* bottom-left flower overlaps the deck, tucked into its corner */}
        <div className="tr-flower tr-flower-bl" aria-hidden="true">
          <motion.div initial={{ opacity: 0, scale: 0.6 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.6, delay: 0.55, ease: EASE }}>
            <Flower className="tr-flower-spin" color="#ff7fd0" center="#ffd60a" glow={false} size={112} />
          </motion.div>
        </div>
      </motion.div>
    </div>
  );
}
