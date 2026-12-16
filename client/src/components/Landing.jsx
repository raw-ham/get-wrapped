import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import WaveLines, { LANDING_STRIP, LANDING_STRIPS, STRIP_STACK } from './WaveLines.jsx';
import { Flower } from './panes/Developer.jsx';

const EASE = [0.22, 1, 0.36, 1];

/** Author shown in the landing byline. Configurable per-deployment via the
 *  `VITE_AUTHOR` env var (set it in `.env` as `VITE_AUTHOR=Your Name`). */
const AUTHOR = import.meta.env.VITE_AUTHOR || 'Wrapped';

/** Track the viewport so the side ribbons can be re-placed for portrait screens. */
function useViewport() {
  const [size, setSize] = useState(() => ({ w: window.innerWidth, h: window.innerHeight }));
  useEffect(() => {
    let raf = 0;
    const onResize = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => setSize({ w: window.innerWidth, h: window.innerHeight }));
    };
    window.addEventListener('resize', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      cancelAnimationFrame(raf);
    };
  }, []);
  return size;
}

/** The ribbons live on a 1600×900 canvas that is cropped to the frame with
 *  `preserveAspectRatio="slice"`. On a wide desktop that keeps the two rotated
 *  side ribbons right on the left / right edges, but on a portrait phone the
 *  slice only shows the middle of the canvas, so the side ribbons end up far
 *  outside the frame (that's why they were invisible). Re-place them for the
 *  current viewport: a band drawn at `centerY` and rotated 90° lands at viewBox
 *  `x = 1250 − centerY`, so solve for the `centerY` that puts the front shade on
 *  each edge. Returns {} on landscape screens, where the desktop geometry
 *  already frames the poster. */
function sideStripOverrides({ w, h }) {
  if (w >= h) return {};
  const scale = Math.max(w / 1600, h / 900); // the `slice` scale factor
  const halfX = (w / 2) / scale; // visible half-width, in viewBox units
  const stroke = 100; // slimmer than desktop so the ribbon doesn't swamp a phone
  const edge = stroke / 2; // keep the ribbon just inside the border
  const gap = 64; // 3-D shade offset (sign fans the shades inward)
  return {
    left: { angle: 90, strokeWidth: stroke, stackGap: gap, centerY: 1250 - (800 - halfX + edge) - 2 * gap },
    right: { angle: 90, strokeWidth: stroke, stackGap: -gap, centerY: 1250 - (800 + halfX - edge) + 2 * gap },
  };
}

/* ---------- landing ---------- */
export default function Landing({ onGetWrapped }) {
  const sideGeom = sideStripOverrides(useViewport());
  return (
    <section className="lp">
      {/* Four ribbons frame the year: one across the top, one along the bottom
          and one down each side. Each band is drawn as three stacked shades
          (light → dark), offset by the strip's `stackGap`, so it reads as a 3-D
          ribbon. The "WRAPPED" marquee rides the front (topmost) shade only, so
          the word isn't tripled. */}
      <div className="lp-frame" aria-hidden="true">
        {LANDING_STRIPS.map((base) => {
          const cfg = sideGeom[base.key] ? { ...base, ...sideGeom[base.key] } : base;
          return (
            <div key={cfg.key} className={`lp-strip ${cfg.key}`}>
              {STRIP_STACK.map((color, li) => {
                const front = li === STRIP_STACK.length - 1;
                return (
                  <WaveLines
                    key={color}
                    className="lp-wave"
                    config={{
                      ...LANDING_STRIP,
                      ...cfg,
                      color,
                      centerY: cfg.centerY + li * cfg.stackGap,
                      ...(front ? null : { text: '', texts: null, textSpacing: 0 }),
                    }}
                  />
                );
              })}
            </div>
          );
        })}
      </div>

      {/* the year, sitting over the ribbons — the two digits share a baseline,
          nudged off it a little: the "2" sits low, the "6" sits high */}
      <div className="lp-year" aria-hidden="true">
        <span className="lp-digit lp-two">2</span>
        <span className="lp-digit lp-six">6</span>
      </div>

      {/* two spinning flowers — one tucked beside the "6", one down by the "2" */}
      <motion.span
        className="lp-flower lp-flower-a"
        initial={{ opacity: 0, scale: 0.4 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.7, delay: 0.7, ease: EASE }}
      >
        <Flower className="lp-flower-spin" color="#ffd60a" center="#e6a800" size={176} glow={false} />
      </motion.span>
      <motion.span
        className="lp-flower lp-flower-b"
        initial={{ opacity: 0, scale: 0.4 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.7, delay: 0.86, ease: EASE }}
      >
        <Flower className="lp-flower-spin-r" color="#ffd60a" center="#e6a800" size={150} glow={false} />
      </motion.span>

      {/* the year's one call to action, centred across the digits */}
      <motion.div
        className="lp-center"
        initial={{ opacity: 0, scale: 0.9 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.6, delay: 0.55, ease: EASE }}
      >
        <button type="button" className="lp-get" onClick={onGetWrapped}>Get wrapped</button>
      </motion.div>

      {/* byline, pinned to the bottom of the poster */}
      <p className="lp-made">
        Made with love by <span className="lp-made-name">{AUTHOR}</span>
      </p>
    </section>
  );
}
