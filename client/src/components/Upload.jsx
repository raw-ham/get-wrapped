import { useCallback, useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { formatCompact } from '../lib/format.js';
import { getHealth } from '../lib/api.js';

/* ---------- drag & drop helpers (flattens dropped folders) ---------- */
function readEntries(reader) {
  return new Promise((resolve) => {
    const all = [];
    const next = () => reader.readEntries((batch) => {
      if (!batch.length) return resolve(all);
      all.push(...batch);
      next();
    }, () => resolve(all));
    next();
  });
}

async function walk(entry, out) {
  if (!entry) return;
  if (entry.isFile) {
    await new Promise((resolve) => entry.file((file) => { out.push(file); resolve(); }, resolve));
  } else if (entry.isDirectory) {
    const children = await readEntries(entry.createReader());
    for (const child of children) await walk(child, out);
  }
}

async function filesFromDrop(dataTransfer) {
  const items = dataTransfer.items ? Array.from(dataTransfer.items) : [];
  const entries = items
    .map((item) => (item.webkitGetAsEntry ? item.webkitGetAsEntry() : null))
    .filter(Boolean);
  if (entries.length) {
    const out = [];
    for (const entry of entries) await walk(entry, out);
    if (out.length) return out;
  }
  return Array.from(dataTransfer.files || []);
}

const EASE = [0.22, 1, 0.36, 1];

/**
 * Dedicated upload page — a full screen of its own that follows the violet /
 * amber scheme: a dashed amber drop box sitting on the grid, a black AI-insight
 * pill toggle, and a single black "generate" pill as the call to action.
 */
export default function Upload({ onSubmit, error, onBack, onGuide }) {
  const [files, setFiles] = useState([]);
  const [ai, setAi] = useState(true);
  const [aiAvailable, setAiAvailable] = useState(true);
  const [dragging, setDragging] = useState(false);
  const fileInputRef = useRef(null);
  const dirInputRef = useRef(null);

  // Probe the API server once so we know whether AI insight is actually
  // available; if it isn't, default to local mode and lock the toggle off.
  useEffect(() => {
    let alive = true;
    getHealth().then((health) => {
      if (!alive || !health?.ok || !health.ai_available) {
        if (alive) { setAiAvailable(false); setAi(false); }
      }
    });
    return () => { alive = false; };
  }, []);

  const pick = useCallback((list) => {
    const next = Array.from(list || []);
    if (next.length) setFiles(next);
  }, []);

  const onDrop = useCallback(async (event) => {
    event.preventDefault();
    setDragging(false);
    const dropped = await filesFromDrop(event.dataTransfer);
    if (dropped.length) setFiles(dropped);
  }, []);

  const ready = files.length > 0;
  const count = files.length;

  const aiNote = !aiAvailable
    ? 'AI insight is unavailable right now — everything runs locally in your browser.'
    : ai
      ? 'Gemini analyses your questions on our server.'
      : 'Everything runs locally in your browser.';

  return (
    <section
      className="up"
      onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
      onDragLeave={() => setDragging(false)}
      onDrop={onDrop}
    >
      <header className="up-head">
        <button type="button" className="ghost-link" onClick={onBack}>← Back</button>
        <span className="up-brand">WRAPPED</span>
      </header>

      <motion.div
        className="up-card"
        initial={{ opacity: 0, y: 24, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.5, ease: EASE }}
      >
        <button type="button" className="up-toplink" onClick={onGuide}>how to generate export</button>

        <button type="button" className="up-drop" onClick={() => fileInputRef.current?.click()}>
          {ready ? (
            <>
              <span className="up-drop-big">{count === 1 ? files[0].name : `${count} files`}</span>
              <span className="up-drop-sub">
                {count === 1 ? `${formatCompact(files[0].size)} bytes` : 'folder'} · click to change
              </span>
            </>
          ) : (
            <>
              <span className="up-drop-big">upload</span>
              <span className="up-drop-big">export file</span>
            </>
          )}
        </button>

        <p className="up-browse">
          <button type="button" className="lp-link" onClick={() => fileInputRef.current?.click()}>browse files</button>
          {' · '}
          <button type="button" className="lp-link" onClick={() => dirInputRef.current?.click()}>choose folder</button>
        </p>

        <button
          type="button"
          className={`up-pill up-ai ${ai ? 'on' : ''}`}
          role="switch"
          aria-checked={ai}
          disabled={!aiAvailable}
          onClick={() => aiAvailable && setAi((v) => !v)}
        >
          <span>AI insight {ai ? '· on' : '· off'}</span>
          <span className="up-spark" aria-hidden="true">✦</span>
        </button>
        <p className="up-ai-note">{aiNote}</p>

        <button
          type="button"
          className="up-pill up-go"
          disabled={!ready}
          onClick={() => ready && onSubmit(files, ai)}
        >
          Generate my wrapped <span className="lp-chev">›</span>
        </button>
        {error && <p className="lp-err" role="alert">{error}</p>}
      </motion.div>

      <input
        ref={fileInputRef}
        type="file"
        accept=".zip,.json,application/zip,application/json"
        multiple
        hidden
        onChange={(e) => pick(e.target.files)}
      />
      <input
        ref={dirInputRef}
        type="file"
        webkitdirectory=""
        directory=""
        multiple
        hidden
        onChange={(e) => pick(e.target.files)}
      />

      {dragging && <div className="lp-dropveil">Drop your export to begin</div>}
    </section>
  );
}
