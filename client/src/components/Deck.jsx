import { useCallback, useEffect, useRef } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import MasterCard from './panes/MasterCard.jsx';
import TrioReport from './panes/TrioReport.jsx';
import FirstPrompt from './panes/FirstPrompt.jsx';
import Prompts from './panes/Prompts.jsx';
import Usage from './panes/Usage.jsx';
import Developer from './panes/Developer.jsx';
import AiInsight from './panes/AiInsight.jsx';
import ModelStats from './panes/ModelStats.jsx';
import Combined from './panes/Combined.jsx';

/**
 * The wrapped panes, in order. Each one is addressable at `/wrapped/<id>`, so
 * visiting a pane is a real page change (browser history, back/forward, share
 * links) rather than a step inside one screen.
 */
export const PANES = [
  { id: 'master', label: 'Master card', Component: MasterCard, full: true },
  { id: 'trio', label: 'Trio report', Component: TrioReport, full: true },
  { id: 'first', label: 'First prompt', Component: FirstPrompt, full: true },
  { id: 'usage', label: 'Usage', Component: Usage, full: true },
  { id: 'developer', label: 'Developer', Component: Developer, full: true },
  //{ id: 'prompts', label: 'Prompts', Component: Prompts },
  { id: 'ai', label: 'AI insight', Component: AiInsight, full: true },
  { id: 'models', label: 'Models', Component: ModelStats },
  { id: 'combined', label: 'Share', Component: Combined, full: true },
];

export const PANE_IDS = PANES.map((pane) => pane.id);

// Soft crossfade between pages — the outgoing pane fades up while the incoming
// one fades in, so switching never hard-cuts or feels sticky.
const PANE_TRANSITION = { duration: 1, ease: [0.22, 1, 0.36, 1] };
const fade = {
  initial: { opacity: 0, y: 18, scale: 0.994 },
  animate: { opacity: 1, y: 0, scale: 1 },
  exit: { opacity: 0, y: -14, scale: 0.996 },
};

export default function Deck({ report, paneId = PANE_IDS[0], onNavigate }) {
  const index = Math.max(0, PANE_IDS.indexOf(paneId));
  const { Component, full } = PANES[index];

  // Navigation is a route change: it pushes a new URL instead of moving an
  // internal step, so the URL always names the page you're on.
  const go = useCallback((next) => {
    const clamped = Math.max(0, Math.min(PANES.length - 1, next));
    onNavigate(PANES[clamped].id);
  }, [onNavigate]);

  // Panes that tell their story in several "beats" — the trio, top-interests and
  // usage decks, and the models frame — register a small step controller here.
  // The whole flow is one-way: a forward step first walks the pane's own beats
  // and only leaves for the next pane once the last beat is done; a backward
  // step is the exact mirror. Panes with no controller page straight through.
  const innerNav = useRef(null);
  const registerNav = useCallback((api) => {
    innerNav.current = api;
    return () => { if (innerNav.current === api) innerNav.current = null; };
  }, []);

  const stepBy = useCallback((dir) => {
    const api = innerNav.current;
    if (api && (dir > 0 ? api.next() : api.prev())) return;
    go(index + dir);
  }, [go, index]);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'ArrowRight') stepBy(1);
      if (e.key === 'ArrowLeft') stepBy(-1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [stepBy]);

  // Tap navigation: tapping the left half of the deck steps back, the right half
  // steps forward — mirroring the ← / → keys. A tap on a real control (button,
  // link, input…) or part of a drag/text-selection is ignored, so the
  // interactive panes (e.g. the share card's colour pickers) still work.
  const downRef = useRef(null);

  const onPointerDown = (e) => {
    downRef.current = { x: e.clientX, y: e.clientY };
  };

  const onPointerUp = (e) => {
    const down = downRef.current;
    downRef.current = null;
    if (!down) return;
    if (Math.abs(e.clientX - down.x) > 10 || Math.abs(e.clientY - down.y) > 10) return;
    if (e.target.closest('button, a, input, label, textarea, select, [data-tap-ignore]')) return;
    const rect = e.currentTarget.getBoundingClientRect();
    stepBy(e.clientX - rect.left < rect.width / 2 ? -1 : 1);
  };

  const dots = PANES.map((pane, i) => (
    <button
      key={pane.id}
      type="button"
      className={`poster-dot ${i === index ? 'on' : ''}`}
      aria-label={pane.label}
      aria-current={i === index ? 'page' : undefined}
      onClick={() => onNavigate(pane.id)}
    />
  ));

  const share = PANES[index].id === 'combined';

  return (
    <section
      className={`screen deck active${full ? ' deck-full' : ''}${share ? ' deck-share' : ''}`}
      onPointerDown={onPointerDown}
      onPointerUp={onPointerUp}
    >
      <main className="deck-body">
        <div className="pane-stage">
          <AnimatePresence initial={false}>
            <motion.div
              key={paneId}
              className={`pane${full ? ' pane-full' : ''}`}
              initial={fade.initial}
              animate={fade.animate}
              exit={fade.exit}
              transition={PANE_TRANSITION}
            >
              <Component report={report} registerNav={registerNav} />
            </motion.div>
          </AnimatePresence>
        </div>
      </main>

      <footer className="deck-foot">
        <nav className="deck-dots" aria-label="Wrapped pages">{dots}</nav>
      </footer>

      <nav className="poster-dots" aria-label="Wrapped pages">{dots}</nav>
    </section>
  );
}
