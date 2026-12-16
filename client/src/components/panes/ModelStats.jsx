import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Flower } from './Developer.jsx';
import { Typewriter } from '../Typewriter.jsx';
import { formatNumber, titleCase } from '../../lib/format.js';

const EASE = [0.22, 1, 0.36, 1];
const FADE = { duration: 0.45, ease: EASE };

/** One simple centred frame tells the whole models story in three user-driven
 *  beats: the #1 model badge → month-by-month columns → replies by model.
 *  The frame hugs whatever is inside it (never taller than 15% of the screen)
 *  and only its width is animated between beats. */
const BEATS = ['hero', 'months', 'models'];
const FRAME_WIDTH = { hero: 340, months: 460, models: 520 };

/** "gpt-6.1" → "6.1" (the big badge figure). */
function versionLabel(model) {
  const match = String(model || '').match(/\d+(?:[.-]\d+)*/);
  return match ? match[0].replace(/-/g, '.') : titleCase(model);
}

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

/** "2026-03" → "March" (falls back to the raw key). */
function monthLabel(key) {
  const match = String(key || '').match(/(\d{4})-(\d{1,2})/);
  const name = match ? MONTH_NAMES[Number(match[2]) - 1] : null;
  return name || titleCase(key);
}

export default function ModelStats({ report, registerNav }) {
  const ls = report.local_statistics || {};
  const top = ls.highlights?.most_used_model;
  const byReply = ls.assistant_replies_by_recorded_model || {};
  const months = ls.by_start_month_utc || {};

  const monthEntries = Object.entries(months).slice(-12);
  const replyItems = Object.entries(byReply)
    .slice(0, 6)
    .map(([label, value]) => ({ label: titleCase(label), value }));

  // the month with the most conversations — shown under the month columns
  const busiest = monthEntries.reduce(
    (best, entry) => (entry[1] > (best?.[1] ?? -Infinity) ? entry : best),
    null,
  );

  const [stage, setStage] = useState(0);
  const stageRef = useRef(0);
  stageRef.current = stage;

  // Hand the frame's beats to the flow controller: forward steps through the
  // beats and only lets the flow leave the pane once the last one is shown;
  // back steps through them in reverse and only leaves at the first.
  const next = useCallback(() => {
    const s = stageRef.current;
    if (s >= BEATS.length - 1) return false;
    setStage(s + 1);
    return true;
  }, []);
  const prev = useCallback(() => {
    const s = stageRef.current;
    if (s <= 0) return false;
    setStage(s - 1);
    return true;
  }, []);
  useEffect(() => registerNav?.({ next, prev }), [registerNav, next, prev]);

  const captions = {
    hero: top ? `${formatNumber(top.replies)} replies · ${top.share}% of everything` : '',
    months: (
      <>
        <span>Conversations per month</span>
        {busiest && (
          <span className="md-caption-sub">{monthLabel(busiest[0])} was your busiest month</span>
        )}
      </>
    ),
    models: 'Replies by model',
  };

  if (!top && !monthEntries.length && !replyItems.length) {
    return (
      <div className="md-pane">
        <p className="md-caption">No assistant model metadata was found in this export.</p>
      </div>
    );
  }

  const monthMax = Math.max(1, ...monthEntries.map(([, v]) => v));
  const replyMax = Math.max(1, ...replyItems.map((i) => i.value));
  const current = BEATS[stage];

  return (
    <div className="md-pane">
      <div className="md-stage">
        <motion.div
          className="md-frame"
          initial={false}
          animate={{ width: FRAME_WIDTH[current] }}
          transition={{ duration: 0.6, ease: EASE }}
        >
          <AnimatePresence>
            {current === 'hero' && (
              <motion.div
                key="hero"
                className="md-hero"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={FADE}
              >
                <div className="md-strips" aria-hidden="true">
                  <span className="s1" />
                  <span className="s2" />
                  <span className="s3" />
                </div>
                <motion.div
                  className="md-hero-flower"
                  initial={{ opacity: 0, scale: 0.5, rotate: -40 }}
                  animate={{ opacity: 1, scale: 1, rotate: 0 }}
                  exit={{ opacity: 0, scale: 0.6 }}
                  transition={{ duration: 0.55, ease: EASE }}
                >
                  <Flower className="md-flower-spin" color="#ffd60a" center="#ff7fd0" size={62} />
                </motion.div>
                <div className="md-hero-ver">
                  <Typewriter className="md-hero-num" text={versionLabel(top?.model || '')} speed={90} delay={0.2} />
                  <span className="md-hero-gpt">GPT</span>
                </div>
              </motion.div>
            )}

            {current === 'months' && (
              <motion.div
                key="months"
                className="md-plot"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={FADE}
              >
                <div className="md-bars">
                  {monthEntries.map(([month, value], i) => (
                    <div className="md-bar-col" key={month} title={`${month} · ${value}`}>
                      <motion.span
                        className="md-bar"
                        initial={{ height: 0 }}
                        animate={{ height: `${Math.max(6, (value / monthMax) * 100)}%` }}
                        transition={{ delay: 0.1 + i * 0.05, duration: 0.5, ease: EASE }}
                      />
                    </div>
                  ))}
                </div>
              </motion.div>
            )}

            {current === 'models' && (
              <motion.div
                key="models"
                className="md-list-wrap"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={FADE}
              >
                <ul className="bar-list md-model-list">
                  {replyItems.map((item, i) => (
                    <li key={item.label} className="bar-row">
                      <span className="bar-label" title={item.label}>{item.label}</span>
                      <span className="bar-track">
                        <motion.span
                          className="bar-fill accent-violet"
                          initial={{ width: 0 }}
                          animate={{ width: `${Math.max(4, (item.value / replyMax) * 100)}%` }}
                          transition={{ delay: 0.12 + i * 0.05, duration: 0.5, ease: EASE }}
                        />
                      </span>
                      <span className="bar-value">{formatNumber(item.value)}</span>
                    </li>
                  ))}
                </ul>
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>

        <div className="md-caption">
          <AnimatePresence>
            <motion.span
              key={current}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={FADE}
            >
              {captions[current]}
            </motion.span>
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}
