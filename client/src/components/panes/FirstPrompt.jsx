import { useState } from 'react';
import { motion } from 'framer-motion';
import { formatDate } from '../../lib/format.js';
import { Typewriter } from '../Typewriter.jsx';
import WaveLines, { FIRST_PROMPT_STRIPS, FP_STRIP, STRIP_STACK } from '../WaveLines.jsx';

const EASE = [0.22, 1, 0.36, 1];

/**
 * Sharp, pointed burst — a fan of narrow rays. Used in the corners.
 */
export function SharpSpikes({ className = '', color = '#492bd088', size = 132, spikes = 12, inner = 0.36 }) {
  const points = [];
  for (let i = 0; i < spikes * 2; i += 1) {
    const angle = (Math.PI * i) / spikes - Math.PI / 2;
    const radius = i % 2 ? 50 * inner : 50;
    points.push(`${(50 + radius * Math.cos(angle)).toFixed(2)},${(50 + radius * Math.sin(angle)).toFixed(2)}`);
  }
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 100 100" aria-hidden="true">
      <polygon points={points.join(' ')} fill={color} />
    </svg>
  );
}

/**
 * Flat spike crown — broad, wide-based teeth along a baseline. Used beside the
 * title.
 */
function FlatSpikes({ className = '', color = '#ffd60a', width = 168, height = 74, teeth = 6 }) {
  const step = 100 / teeth;
  let d = 'M0,100';
  for (let i = 0; i < teeth; i += 1) {
    const peak = i % 2 === 0 ? 0 : 36;
    const mid = i * step + step / 2;
    d += ` L${mid.toFixed(2)},${peak} L${((i + 1) * step).toFixed(2)},100`;
  }
  d += ' Z';
  return (
    <svg
      className={className}
      width={width}
      height={height}
      viewBox="0 0 100 100"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <path d={d} fill={color} />
    </svg>
  );
}

/** Four-point decorative sparkle. */
function Sparkle({ className = '', size = 44, color = '#ff7fd0' }) {
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 100 100" aria-hidden="true">
      <path
        d="M50 2C54 34 66 46 98 50C66 54 54 66 50 98C46 66 34 54 2 50C34 46 46 34 50 2Z"
        fill={color}
      />
    </svg>
  );
}

/**
 * Yellow panes stacked behind the prompt card. Each pane sits a little lower
 * than the one in front of it and is narrower, so the stack fans out into a
 * solid 3-D block of panels.
 */
const CARD_PANES = [
  { width: '94%', y: 20, color: '#c39a00', z: 3 },
  { width: '88%', y: 40, color: '#9f7d00', z: 2 },
];

export default function FirstPrompt({ report }) {
  const hl = report.local_statistics?.highlights || {};
  const first = hl.first_prompt;
  const yearLabel = report.source?.filter_year || new Date().getFullYear();
  const promptText = first?.text
    || 'Your export had no timestamps, so the first prompt can’t be placed in time.';

  // three beats, each one waiting for the last: the headline types itself in,
  // then the yellow card fades in, then the card's title and prompt body type.
  const [step, setStep] = useState(0);

  return (
    <div className="poster fp-poster">
      {/* Two animated ribbons (one top, one bottom). Each is drawn as three
          stacked shades, offset by the config's stackGap and darkening, so it
          reads as a 3-D band. */}
      <div className="fp-bands" aria-hidden="true">
        {FIRST_PROMPT_STRIPS.map((band) => {
          const strip = { ...FP_STRIP, ...band };
          return (
            <div key={band.key} className="fp-band">
              {STRIP_STACK.map((color, li) => (
                <WaveLines
                  key={color}
                  className="fp-band-line"
                  config={{ ...strip, color, centerY: strip.centerY + li * strip.stackGap }}
                />
              ))}
            </div>
          );
        })}
      </div>

      {/* sharp purple spikes in the corners */}
      <SharpSpikes className="fp-deco fp-corner fp-corner-tl" size = {200}/>
      <SharpSpikes className="fp-deco fp-corner fp-corner-tr" size={404} />
      <SharpSpikes className="fp-deco fp-corner fp-corner-bl" size={104} />
      <SharpSpikes className="fp-deco fp-corner fp-corner-br" size={300} />

      <div className="fp-stage">
        <div className="fp-center">
          <FlatSpikes className="fp-flat fp-flat-left" color="#ffd60a" />
          {/* the headline reserves its two-line height, so typing it in from the
              top never nudges the block below */}
          <Typewriter
            as="h1"
            className="fp-big"
            text={'HOW YOU\nSTARTED'}
            speed={80}
            delay={0.2}
            reserve
            onDone={() => setStep(1)}
          />
          <FlatSpikes className="fp-flat fp-flat-right" color="#ffd60a" />
          <span className="fp-chip">{yearLabel}</span>
        </div>

        <motion.div
          className="fp-card-wrap"
          initial={false}
          animate={step >= 1 ? { opacity: 1, y: 0 } : { opacity: 0, y: 50 }}
          transition={{ duration: 1.6, ease: EASE }}
          onAnimationComplete={() => setStep((s) => (s === 1 ? 2 : s))}
        >
          <div className="fp-stack" aria-hidden="true">
            {CARD_PANES.map((pane) => (
              <span
                key={pane.z}
                className="fp-pane"
                style={{
                  width: pane.width,
                  background: pane.color,
                  zIndex: pane.z,
                  transform: `translate(-50%, ${pane.y}px)`,
                }}
              />
            ))}
          </div>

          <div className="fp-card">
            <span className="fp-card-date">{first ? formatDate(first.created_at) : 'No date'}</span>
            <h2 className="fp-card-head">
              <span className="fp-mark open">“</span>
              {/* title types first, then hands off to the prompt body */}
              <Typewriter
                text={first ? first.title : 'No dated conversations'}
                speed={45}
                active={step >= 2}
                hideInactive
                reserve
                onDone={() => setStep(3)}
              />
            </h2>
            <span className="fp-card-label">Prompt —</span>
            <p className="fp-card-text">
              <Typewriter
                text={promptText}
                speed={14}
                active={step >= 3}
                hideInactive
                reserve
              />
            </p>
            <span className="fp-mark close">”</span>
          </div>
        </motion.div>
      </div>

      <Sparkle className="fp-sparkle fp-sparkle-pink" />
      <Sparkle className="fp-sparkle fp-sparkle-lav" color="#b9a4f2" size={30} />
    </div>
  );
}
