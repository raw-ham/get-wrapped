import { useCallback, useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { formatNumber } from '../../lib/format.js';
import { Typewriter } from '../Typewriter.jsx';
import WaveLines, { FP_STRIP } from '../WaveLines.jsx';
import { SharpSpikes } from './FirstPrompt.jsx';
import { Flower } from './Developer.jsx';

/**
 * Top interests — the top 11 topics told with the same fan-deck as the trio
 * report: every topic is its own coloured card, fanned behind one another, and
 * the deck is dealt forward — one card at a time — only when the reader steps
 * on (tap the right side or →). Nothing moves on its own.
 *
 * The ground is light white with the shared grid, and the corner waves are the
 * cool "blue" counterparts of the trio's yellow ribbons. Everything on the page
 * that reads as text — the eyebrow, the TOP INTERESTS headline, and each card's
 * name, blurb and question count — is typed in one letter at a time, in order:
 * each line only starts once the line before it has finished.
 */

// blue ribbon shades (light → dark) for the stacked corner waves
const BLUE_STACK = ['#9db9ff', '#4a2bd0', '#2f1a86'];

const AI_STRIPS = [
  { key: 'tl', centerY: 40, angle: -45, speed: 40 },
  { key: 'br', centerY: 862, angle: -45, speed: -30 },
];
const AI_STRIP = { ...FP_STRIP, strokeWidth: 120, amplitude: 36, wavelength: 600 };

// each card cycles through one of these, so the pile reads as a colourful stack
const CARD_COLORS = ['#ffd60a', '#ff7fd0', '#a9c2ff'];

// where each card in the deck sits: the front one, then two fanned behind it
const STACK_POS = [
  { x: 0, y: 0, rotate: 0, scale: 1, z: 3, dim: 1 },
  { x: 46, y: -24, rotate: 5, scale: 0.96, z: 2, dim: 0.9 },
  { x: -46, y: -40, rotate: -5, scale: 0.92, z: 1, dim: 0.8 },
];

const EASE = [0.22, 1, 0.36, 1];
const FLIP = { duration: 0.5, ease: EASE };
// small breath between two lines of the same card while it types itself in
const GAP = 90;

/**
 * The typed body of one interest card. Nothing is shown until the card is at
 * the front of the deck (`front`) and the headline has finished (`begin`); the
 * name, blurb and count then load strictly one after another rather than
 * together. Every string reserves its full height so the card never reflows
 * while the letters arrive.
 */
function InterestTag({ topic, front, begin }) {
  const [step, setStep] = useState(0);
  const desc = topic.description || '';
  const live = front && begin;
  return (
    <div className="ai-tag">
      <Typewriter
        className="ai-name"
        text={topic.topic}
        active={live}
        hideInactive
        reserve
        speed={42}
        delay={GAP}
        onDone={() => setStep(1)}
      />
      {desc && (
        <p className="ai-desc">
          <Typewriter
            text={desc}
            active={live && step >= 1}
            hideInactive
            reserve
            speed={18}
            delay={GAP}
            onDone={() => setStep(2)}
          />
        </p>
      )}
      <span className="ai-rule" aria-hidden="true" />
      <span className="ai-count">
        <Typewriter
          text={`${formatNumber(topic.question_count ?? 0)} questions`}
          active={live && step >= (desc ? 2 : 1)}
          hideInactive
          reserve
          speed={40}
          delay={GAP}
        />
      </span>
    </div>
  );
}

export default function AiInsight({ report, registerNav }) {
  const ai = report.ai_analysis;
  const topics = ai?.topics?.top_11_topics || [];
  const n = topics.length;

  const [active, setActive] = useState(0);
  const activeRef = useRef(0);
  activeRef.current = active;

  // the headline loads in sequence: eyebrow → title → sub → first card
  const [head, setHead] = useState(0);

  // Hand the deck's beats to the flow controller: forward reveals the next
  // topic and only lets the flow leave the pane once the last is on top; back
  // reveals the previous topic and only leaves at the first.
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

  if (!ai || !n) {
    const disabled = report.mode === 'local';
    const title = !ai ? (disabled ? 'AI insight is off' : 'AI insight unavailable') : 'No standout topics';
    const note = !ai
      ? (report.ai_analysis_error
        || (disabled
          ? 'You chose local mode, so nothing was sent for analysis. Every other pane was computed right here in your browser. Turn AI insight on to add topics, a usage deck and a tech spectrum.'
          : 'No AI analysis was produced for this export.'))
      : 'No standout topics were detected in your questions.';
    return (
      <div className="poster ai-poster">
        <div className="pane-inner">
          <p className="pane-eyebrow">AI insight</p>
          <h2 className="pane-title">{title}</h2>
          <p className="pane-note">{note}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="poster ai-poster">
      {/* stacked blue waves in the corners */}
      <div className="ai-bands" aria-hidden="true">
        {AI_STRIPS.map((band) => {
          const strip = { ...AI_STRIP, ...band };
          return (
            <div key={band.key} className="ai-band">
              {BLUE_STACK.map((color, li) => (
                <WaveLines
                  key={color}
                  className="ai-band-line"
                  config={{ ...strip, color, centerY: strip.centerY + li * strip.stackGap }}
                />
              ))}
            </div>
          );
        })}
      </div>

      <SharpSpikes className="ai-spike ai-spike-tr" color="#8fb2ff" size={320} />

      <motion.div
        className="ai-stage"
        initial={{ opacity: 0, y: 34, scale: 0.96 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.7, ease: EASE, delay: 0.3 }}
      >
        <div className="ai-head">
          <p className="ai-eyebrow">
            <Typewriter text="AI insight" speed={70} onDone={() => setHead(1)} />
          </p>
          <Typewriter
            as="h2"
            className="ai-title"
            text="TOP INTERESTS"
            speed={80}
            active={head >= 1}
            hideInactive
            onDone={() => setHead(2)}
          />
          <p className="ai-sub">
            <Typewriter
              text="What you asked again and again"
              speed={20}
              active={head >= 2}
              hideInactive
              onDone={() => setHead(3)}
            />
          </p>
        </div>

        {/* the deck: one card per top interest; the front card is dealt to the
            back on each forward step, exactly like the trio + usage decks */}
        <div
          className="ai-deck"
          role="group"
          aria-label="Top interests deck — tap the right side or press → to reveal the next topic"
        >
          {topics.map((t, i) => {
            const offset = (i - active + n) % n;
            // only the front three slots are visible; everything else waits
            // hidden at the back of the pile
            const p = STACK_POS[offset] || { ...STACK_POS[STACK_POS.length - 1], z: 0 };
            const front = offset === 0;
            return (
              <motion.article
                key={t.rank ?? i}
                className="ai-card"
                style={{ background: CARD_COLORS[i % CARD_COLORS.length], zIndex: p.z, filter: `brightness(${p.dim})` }}
                initial={false}
                animate={{ x: p.x, y: p.y, rotate: p.rotate, scale: p.scale, opacity: STACK_POS[offset] ? 1 : 0 }}
                transition={FLIP}
              >
                {/* the rank keeps its place in the layout but only shows once the
                    card is on top, so the fanned cards behind stay blank */}
                <motion.span
                  className="ai-rank"
                  animate={{ opacity: front ? 1 : 0 }}
                  transition={{ duration: 0.3, ease: EASE }}
                >
                  {String(t.rank ?? i + 1).padStart(2, '0')}
                </motion.span>
                {/* keyed on "front" so the card remounts and re-types itself from
                    the first letter every time it is dealt to the top */}
                <InterestTag
                  key={front ? 'front' : 'back'}
                  topic={t}
                  front={front}
                  begin={head >= 3}
                />
              </motion.article>
            );
          })}
        </div>

        {/* bottom-left flower overlaps the deck, tucked into its corner */}
        <div className="ai-flower ai-flower-bl" aria-hidden="true">
          <motion.div initial={{ opacity: 0, scale: 0.6 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.6, delay: 0.55, ease: EASE }}>
            <Flower className="ai-flower-spin" color="#ff7fd0" center="#ffd60a" glow={false} size={112} />
          </motion.div>
        </div>
      </motion.div>
    </div>
  );
}
