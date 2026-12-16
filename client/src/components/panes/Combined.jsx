import { useEffect, useRef, useState } from 'react';
import {
  DEFAULT_COLORS,
  FEATURES,
  downloadStoryCard,
  renderStoryCard,
  shareStoryCard,
  storyPalette,
} from '../../lib/story.js';
import { Flower } from './Developer.jsx';

const PREVIEW_W = 300;
const PREVIEW_H = 450; // 2:3

/** The three tweakable colours, shown under the picker. */
const COLOR_FIELDS = [
  { key: 'background', label: 'Background' },
  { key: 'primary', label: 'Primary' },
  { key: 'accent', label: 'Accent' },
];

const INITIAL_FEATURES = Object.fromEntries(FEATURES.map((f) => [f.key, true]));

export default function Combined({ report }) {
  const canvasRef = useRef(null);
  const [busy, setBusy] = useState('');
  const [note, setNote] = useState('');
  const [colors, setColors] = useState(DEFAULT_COLORS);
  const [features, setFeatures] = useState(INITIAL_FEATURES);

  const pal = storyPalette(colors);
  const options = { ...colors, ...features };

  useEffect(() => {
    const preview = canvasRef.current;
    if (!preview) return;
    const src = renderStoryCard(report, options);
    const ctx = preview.getContext('2d');
    ctx.clearRect(0, 0, preview.width, preview.height);
    ctx.drawImage(src, 0, 0, preview.width, preview.height);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [report, colors, features]);

  const setColor = (key, value) => setColors((c) => ({ ...c, [key]: value }));
  const toggleFeature = (key) => setFeatures((f) => ({ ...f, [key]: !f[key] }));

  async function handleShare() {
    setBusy('share');
    setNote('');
    try {
      const result = await shareStoryCard(report, options);
      if (result === 'downloaded') setNote('Sharing isn’t supported here — the card was downloaded instead.');
      if (result === 'shared') setNote('Shared!');
    } catch {
      setNote('Could not share the card. Try downloading instead.');
    } finally {
      setBusy('');
    }
  }

  async function handleDownload() {
    setBusy('download');
    setNote('');
    try {
      await downloadStoryCard(report, options);
    } finally {
      setBusy('');
    }
  }

  return (
    <div className="share-poster" style={{ background: pal.panel }}>
      <div className="share-deco" aria-hidden="true">
        <Flower className="share-flower share-flower-1" color={colors.accent} center={colors.primary} size={130} glow={false} />
        <Flower className="share-flower share-flower-2" color={colors.accent} center={colors.primary} size={104} glow={false} />
      </div>

      <div className="share-card-col">
        <div className="share-card">
          <canvas ref={canvasRef} width={PREVIEW_W} height={PREVIEW_H} aria-label="Story card preview" />
        </div>
      </div>

      <div className="share-divider" aria-hidden="true" />

      <div className="share-controls">
        <div className="share-scheme">
          <span className="share-scheme-label">Colors</span>
          <div className="share-colors">
            {COLOR_FIELDS.map((f) => (
              <label key={f.key} className="share-color" title={f.label}>
                <input
                  type="color"
                  value={colors[f.key]}
                  aria-label={f.label}
                  onChange={(e) => setColor(f.key, e.target.value)}
                />
                <span className="share-color-cap">{f.label}</span>
              </label>
            ))}
          </div>
        </div>

        <div className="share-scheme">
          <span className="share-scheme-label">Include</span>
          <div className="share-features">
            {FEATURES.map((f) => (
              <button
                key={f.key}
                type="button"
                className={`share-toggle ${features[f.key] ? 'on' : ''}`}
                aria-pressed={features[f.key]}
                onClick={() => toggleFeature(f.key)}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        <div className="share-actions">
          <button type="button" className="share-btn ghost" onClick={handleDownload} disabled={!!busy}>
            {busy === 'download' ? 'Preparing…' : 'Download PNG'}
          </button>
          <button type="button" className="share-btn solid" onClick={handleShare} disabled={!!busy}>
            {busy === 'share' ? 'Preparing…' : 'Share story'}
          </button>
        </div>
        {note && <p className="share-note">{note}</p>}
      </div>
    </div>
  );
}
