import { motion } from 'framer-motion';
import { formatNumber } from '../../lib/format.js';
import { useCountUp } from '../Typewriter.jsx';
import WaveLines, { FP_STRIP, STRIP_STACK } from '../WaveLines.jsx';
import { SharpSpikes } from './FirstPrompt.jsx';
import { Flower } from './Developer.jsx';

/**
 * The master card shows just two numbers — total chats and the conversations
 * behind them — sitting on the shared light grid, framed by the poster art:
 * a stack of thick "stacked waves" in the corners, a lavender spike and a pink
 * spike, and a single pink flower. Every prop is reused from the other posters
 * (WaveLines, SharpSpikes, Flower) so the motion and palette stay uniform.
 */

// Two diagonal ribbons — top-left and bottom-right — each drawn as three
// stacked shades. Both sit at 45°, so they run parallel and never cross.
const MC_STRIPS = [
  { key: 'tl', centerY: 30, angle: -45, speed: 34 },
  { key: 'br', centerY: 872, angle: -45, speed: -28 },
];
const MC_STRIP = { ...FP_STRIP, strokeWidth: 132, amplitude: 42, wavelength: 620 };

const EASE = [0.22, 1, 0.36, 1];

// the card tells its story in three beats: the number counts all the way up,
// then the conversation badge wipes in from the left, and only then the flower
// blooms. The count hook works in ms, framer-motion delays in seconds.
const COUNT_MS = 1600;
const COUNT_DELAY_MS = 350;
const BADGE_AT = (COUNT_MS + COUNT_DELAY_MS + 120) / 1000;
const BADGE_DUR = 0.6;
const FLOWER_AT = BADGE_AT + BADGE_DUR + 0.15;

export default function MasterCard({ report }) {
  const ls = report.local_statistics || {};
  const chats = useCountUp(ls.messages, { duration: COUNT_MS, delay: COUNT_DELAY_MS });

  return (
    <div className="poster mc-poster">
      {/* stacked waves — three shades per band, drifting along their diagonal */}
      <div className="mc-bands" aria-hidden="true">
        {MC_STRIPS.map((band) => {
          const strip = { ...MC_STRIP, ...band };
          return (
            <div key={band.key} className="mc-band">
              {STRIP_STACK.map((color, li) => (
                <WaveLines
                  key={color}
                  className="mc-band-line"
                  config={{ ...strip, color, centerY: strip.centerY + li * strip.stackGap }}
                />
              ))}
            </div>
          );
        })}
      </div>

      {/* spikes — lavender top-right, pink bottom-left */}
      <SharpSpikes className="mc-spike mc-spike-tr" color="#c9b6f5" size={340} />
      <SharpSpikes className="mc-spike mc-spike-bl" color="#ff7fd0" size={230} />

      <motion.div
        className="mc-card"
        initial={{ opacity: 0, y: 26 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.7, ease: EASE }}
      >
        {/* a single pink flower anchoring the bottom-left corner, behind the text;
            it only blooms once the number and the badge have landed */}
        <div className="mc-flower mc-flower-bl" aria-hidden="true">
          <motion.div
            initial={{ opacity: 0, scale: 0.6 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.6, delay: FLOWER_AT, ease: EASE }}
          >
            <Flower className="mc-flower-spin" color="#ff7fd0" center="#ffd60a" glow={false} size={172} />
          </motion.div>
        </div>

        <p className="mc-k">Chats</p>
        <p className="mc-num">{formatNumber(chats)}</p>
        {/* the badge wipes in from the left — a fading marker-highlight sweep —
            only after the count has finished */}
        <motion.p
          className="mc-badge"
          initial={{ opacity: 0, clipPath: 'inset(0% 100% 0% 0%)' }}
          animate={{ opacity: 1, clipPath: 'inset(0% 0% 0% 0%)' }}
          transition={{ duration: BADGE_DUR, ease: EASE, delay: BADGE_AT }}
        >
          <b>{formatNumber(ls.conversations)}</b> conversations
        </motion.p>
      </motion.div>
    </div>
  );
}
