/**
 * Renders the 1080x1620 (2:3) "Wrapped" share card to a canvas and exports it
 * as a PNG. The look is the reference design: an off-white squared grid, violet
 * sine-wave ribbons flowing in from the top-right and bottom-left, an amber
 * asterisk burst behind a rounded violet card, and a pink flower overlapping the
 * card's lower-right corner. The card itself carries the headline number, the
 * conversation count, a night-owl stat, a weekday bar, the developer-deck topic
 * list and the AI top-topic list, with a bold "WRAPPED <year>" mark below it.
 *
 * The three user colours map onto the design: `background` paints the card and
 * the corner ribbons, `accent` paints the headline number / moon / squares / top
 * burst, and `primary` paints the pink flower.
 */
import { formatNumber } from './format.js';

const W = 1080;
const H = 1620;
const FONT = "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif";
const DISPLAY = "'Archivo Black', 'Arial Black', system-ui, sans-serif";

const PAPER = '#f3f1ec';
const GRID = 'rgba(52, 40, 110, 0.13)';
const GRID_STEP = 108;
const OUTER_INK = '#111111';
const CARD_INK = '#f3eeff';

/** The three colours the user can tweak: the card/blobs, the pink flower and
 *  the amber highlights. */
export const DEFAULT_COLORS = {
  background: '#4a2bd0',
  primary: '#ff7fd0',
  accent: '#ffd60a',
};

/** The parts of the card the user may switch off. Everything else on the card
 *  is mandatory and always drawn. The share pane renders a toggle per entry. */
export const FEATURES = [
  { key: 'nightOwl', label: 'Night owl' },
  { key: 'devTopics', label: 'Dev topics' },
  { key: 'topTopics', label: 'Top topics' },
];

const DEFAULT_OPTIONS = {
  ...DEFAULT_COLORS,
  // always-on parts of the card
  decor: true,
  eyebrow: true,
  messages: true,
  conversations: true,
  weekday: true,
  url: true,
  yearMark: true,
  ...Object.fromEntries(FEATURES.map((f) => [f.key, true])),
};

/** Lighten (amt > 0) or darken (amt < 0) a hex colour by a fraction. */
function shade(hex, amt) {
  const clean = String(hex || '#000000').replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  const n = parseInt(full, 16) || 0;
  const channels = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) =>
    Math.max(0, Math.min(255, Math.round(amt < 0 ? c * (1 + amt) : c + (255 - c) * amt))));
  return `#${channels.map((c) => c.toString(16).padStart(2, '0')).join('')}`;
}

/** Perceived brightness of a hex colour, 0 (black) – 1 (white). */
function luminance(hex) {
  const clean = String(hex || '#000000').replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  const n = parseInt(full, 16) || 0;
  const r = ((n >> 16) & 255) / 255;
  const g = ((n >> 8) & 255) / 255;
  const b = (n & 255) / 255;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Derive the whole palette the card needs from the three user colours. */
export function storyPalette(colors = {}) {
  const c = { ...DEFAULT_COLORS, ...colors };
  const bg = c.background;
  return {
    panel: `linear-gradient(135deg, ${shade(bg, 0.08)} 0%, ${bg} 48%, ${shade(bg, -0.36)} 100%)`,
    card: bg,
    cardInk: luminance(bg) < 0.55 ? CARD_INK : shade(bg, -0.82),
    blobDark: shade(bg, -0.4),
    blobLight: shade(bg, 0.2),
    primary: c.primary,
    accent: c.accent,
  };
}

export function storyFacts(report) {
  const ls = report?.local_statistics || {};
  const hl = ls.highlights || {};
  const ai = report?.ai_analysis || {};
  const ap = ls.activity_patterns || {};
  const years = (report?.source?.available_years || []).slice().sort();
  const filterYear = String(report?.source?.filter_year ?? '');
  const yearLabel = /^\d{4}$/.test(filterYear)
    ? filterYear
    : (years.length > 1 ? `${years[0]}–${years[years.length - 1]}` : (years[0] || new Date().getFullYear()));

  const model = hl.most_used_model?.model || '';
  const versionMatch = String(model).match(/\d+(?:[.-]\d+)*/);

  return {
    yearLabel,
    conversations: ls.conversations ?? 0,
    messages: ls.messages ?? 0,
    model,
    modelShort: versionMatch ? versionMatch[0].replace(/-/g, '.') : (model || '—'),
    peak: ap.peak_weekday && ap.peak_hour
      ? `${ap.peak_weekday.weekday} ${ap.peak_hour.label}`
      : '—',
    nightOwl: String(ap.night_owl_score?.percentage ?? 0),
    byWeekday: (ap.by_weekday || []).map((d) => ({ day: d.day, count: d.count ?? 0 })),
    topTopic: ai.topics?.top_11_topics?.[0]?.topic || null,
    topTech: ai.developer?.technologies?.[0]?.name || null,
    topics: (ai.topics?.top_11_topics || []).map((t) => ({ rank: t.rank, topic: t.topic })),
    techs: (ai.developer?.technologies || []).map((t) => ({ name: t.name, count: t.mention_count })),
  };
}

function roundRect(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

/** Trim `text` with an ellipsis so it fits `maxWidth` at the current font. */
function fitText(ctx, text, maxWidth) {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let t = String(text);
  while (t.length > 1 && ctx.measureText(`${t}…`).width > maxWidth) t = t.slice(0, -1);
  return `${t}…`;
}

/** Break `text` into lines that each fit `maxWidth`, on word boundaries. */
function wrapText(ctx, text, maxWidth) {
  const words = String(text).split(/\s+/).filter(Boolean);
  const lines = [];
  let line = '';
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (line && ctx.measureText(test).width > maxWidth) {
      lines.push(line);
      line = word;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines;
}

/** Largest font size (between min and max) that keeps `text` inside `maxWidth`. */
function fitSize(ctx, text, max, min, maxWidth, fontFn) {
  let size = max;
  ctx.font = fontFn(size);
  while (ctx.measureText(text).width > maxWidth && size > min) {
    size -= 2;
    ctx.font = fontFn(size);
  }
  return size;
}

/** Width of `text` once every glyph is spaced out by `tracking` pixels. */
function trackedWidth(ctx, text, tracking) {
  const chars = Array.from(String(text));
  let w = 0;
  chars.forEach((ch, i) => {
    w += ctx.measureText(ch).width;
    if (i < chars.length - 1) w += tracking;
  });
  return w;
}

/** Draw left-aligned `text` with extra letter-spacing (canvas `letterSpacing`
 *  is still patchy across browsers, so we place each glyph ourselves). */
function drawTracked(ctx, text, x, y, tracking) {
  let cx = x;
  for (const ch of Array.from(String(text))) {
    ctx.fillText(ch, cx, y);
    cx += ctx.measureText(ch).width + tracking;
  }
}

/** Lay labels out as small horizontal pills, wrapping to new lines as needed.
 *  Returns the y just below the last pill row. */
function drawPills(ctx, items, x, y, maxWidth, pal) {
  const font = `700 20px ${FONT}`;
  const padX = 16;
  const padY = 11;
  const gap = 12;
  const lineGap = 10;
  const h = 20 + padY * 2;
  let cx = x;
  let cy = y;
  items.forEach((item) => {
    ctx.font = font;
    const w = ctx.measureText(item).width + padX * 2;
    if (cx > x && cx + w > x + maxWidth) {
      cx = x;
      cy += h + lineGap;
    }
    roundRect(ctx, cx, cy, w, h, h / 2);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.fill();
    ctx.fillStyle = pal.cardInk;
    ctx.fillText(item, cx + padX, cy + h / 2 + 7);
    cx += w + gap;
  });
  return cy + h;
}

function drawPaper(ctx, grid = true) {
  ctx.fillStyle = PAPER;
  ctx.fillRect(0, 0, W, H);
  if (!grid) return;
  ctx.strokeStyle = GRID;
  ctx.lineWidth = 2;
  for (let x = 0; x <= W; x += GRID_STEP) {
    ctx.beginPath();
    ctx.moveTo(x + 0.5, 0);
    ctx.lineTo(x + 0.5, H);
    ctx.stroke();
  }
  for (let y = 0; y <= H; y += GRID_STEP) {
    ctx.beginPath();
    ctx.moveTo(0, y + 0.5);
    ctx.lineTo(W, y + 0.5);
    ctx.stroke();
  }
}

/** A single solid ribbon following a sine wave. Drawn in a rotated local frame
 *  so it flows across the paper at an angle; `offset` shifts it perpendicular to
 *  its length, which lets several shades stack into one parallel 3-D band. */
function waveRibbon(ctx, { cx, cy, len, thick, amp, waves, rot, color, phase = 0, offset = 0 }) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rot);
  const steps = 200;
  const half = thick / 2;
  const wave = (t) => amp * Math.sin(t * Math.PI * 2 * waves + phase);
  const edge = (t, off) => [-len / 2 + len * t, wave(t) + off + offset];
  ctx.beginPath();
  for (let i = 0; i <= steps; i += 1) {
    const [x, y] = edge(i / steps, -half);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  for (let i = steps; i >= 0; i -= 1) {
    const [x, y] = edge(i / steps, half);
    ctx.lineTo(x, y);
  }
  ctx.closePath();
  // a soft blurred shadow so each stacked shade reads as a layer on top
  ctx.shadowColor = 'rgba(22, 8, 64, 0.30)';
  ctx.shadowBlur = 30;
  ctx.shadowOffsetX = 10;
  ctx.shadowOffsetY = 14;
  ctx.fillStyle = color;
  ctx.fill();
  ctx.restore();
}

/** The sine-wave ribbons: solid shades stacked in parallel, tucked into the
 *  top-right and bottom-left corners only. Every shade shares the same wave and
 *  is offset perpendicular to the others, so the three read as one thick 3-D
 *  band. Each ribbon is long enough that both ends run past the frame, leaving
 *  no blunt endpoint visible. */
function drawWaves(ctx, pal) {
  const step = 132; // perpendicular offset between the stacked shades
  const shades = [shade(pal.card, 0.34), shade(pal.card, -0.05), shade(pal.card, -0.48)];
  const bands = [
    // top-right corner — the corner sits on the ribbon's -y side
    { cx: 902, cy: 262, dir: -1 },
    // bottom-left corner — the corner sits on the ribbon's +y side
    { cx: 178, cy: 1358, dir: 1 },
  ];
  bands.forEach((b) => {
    shades.forEach((color, i) => {
      // light shade innermost, dark shade toward the corner (and on top)
      waveRibbon(ctx, {
        cx: b.cx,
        cy: b.cy,
        len: 2400,
        thick: 210,
        amp: 90,
        waves: 1.2,
        rot: 0.785,
        phase: 1.15,
        color,
        offset: (i - 1) * b.dir * step,
      });
    });
  });
}

/** A thick rounded asterisk: `arms` capsules radiating from the centre. */
function asterisk(ctx, cx, cy, outerR, armW, color, arms = 8) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.fillStyle = color;
  for (let i = 0; i < arms; i += 1) {
    ctx.save();
    ctx.rotate((Math.PI * 2 * i) / arms);
    roundRect(ctx, -armW / 2, -outerR, armW, outerR, armW / 2);
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();
}

/** A crescent moon that opens to the right (the cut is punched with the card fill). */
function drawMoon(ctx, x, y, r, color, cut) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.beginPath();
  ctx.arc(x + r * 0.52, y - r * 0.16, r * 0.95, 0, Math.PI * 2);
  ctx.fillStyle = cut;
  ctx.fill();
  ctx.restore();
}

/** Small tracked section header, left-aligned with an underline beneath it. */
function sectionHeader(ctx, text, x, y, pal) {
  ctx.fillStyle = pal.cardInk;
  ctx.font = `700 20px ${FONT}`;
  drawTracked(ctx, text, x, y, 6);
  const w = trackedWidth(ctx, text, 6);
  ctx.strokeStyle = 'rgba(243, 238, 255, 0.5)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(x, y + 12);
  ctx.lineTo(x + w, y + 12);
  ctx.stroke();
}

function drawCard(ctx, facts, pal, opts) {
  const cardX = 170;
  const cardY = 346;
  const cardW = 740;
  const cardH = 1016;
  const radius = 58;
  const pad = 58;
  const innerW = cardW - pad * 2;
  const cx = cardX + pad;

  // card plate with a soft drop shadow
  ctx.save();
  ctx.shadowColor = 'rgba(40, 16, 110, 0.32)';
  ctx.shadowBlur = 70;
  ctx.shadowOffsetY = 28;
  roundRect(ctx, cardX, cardY, cardW, cardH, radius);
  ctx.fillStyle = pal.card;
  ctx.fill();
  ctx.restore();

  // faint top highlight so the plate edge reads
  roundRect(ctx, cardX + 2, cardY + 2, cardW - 4, cardH - 4, radius - 2);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
  ctx.lineWidth = 3;
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';

  // every block flows from this cursor, so dropping one closes the gap
  let y = cardY + 96;

  // eyebrow
  if (opts.eyebrow) {
    ctx.fillStyle = pal.cardInk;
    ctx.font = `800 36px ${FONT}`;
    drawTracked(ctx, 'CHATGPT - WRAPPED', cx, y, 7);
    y += 156;
  }

  // headline number + "MESSAGES" label
  if (opts.messages) {
    const big = String(facts.messages ?? 0);
    const bigSize = fitSize(ctx, big, 112, 76, innerW, (s) => `800 ${s}px ${DISPLAY}`);
    ctx.fillStyle = pal.accent;
    ctx.font = `800 ${bigSize}px ${DISPLAY}`;
    ctx.fillText(big, cx, y);
    ctx.fillStyle = pal.cardInk;
    ctx.font = `700 22px ${FONT}`;
    drawTracked(ctx, 'MESSAGES', cx, y + 48, 5);
    y += 114;
  }

  // thin divider
  if (opts.messages || opts.conversations) {
    ctx.strokeStyle = 'rgba(243, 238, 255, 0.5)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cx, y);
    ctx.lineTo(cx + innerW, y);
    ctx.stroke();
  }
  y += 86;

  // conversations (left) + night-owl moon stat (right)
  if (opts.conversations) {
    const convText = `${formatNumber(facts.conversations)} CONVERSATIONS`;
    const availW = opts.nightOwl ? innerW * 0.6 : innerW;
    const convSize = fitSize(ctx, convText, 44, 26, availW, (s) => `800 ${s}px ${DISPLAY}`);
    ctx.fillStyle = pal.cardInk;
    ctx.font = `800 ${convSize}px ${DISPLAY}`;
    ctx.fillText(convText, cx, y);
  }
  if (opts.nightOwl) {
    ctx.font = `800 42px ${DISPLAY}`;
    const stat = facts.nightOwl;
    const statW = ctx.measureText(stat).width;
    const statX = cx + innerW - statW;
    drawMoon(ctx, statX - 34 - 22, y - 15, 22, pal.accent, pal.card);
    ctx.fillStyle = pal.accent;
    ctx.fillText(stat, statX, y);
  }
  if (opts.conversations || opts.nightOwl) y += 28;

  // row of amber squares — one per weekday, opacity tracks how busy that day is
  if (opts.weekday) {
    const byDay = facts.byWeekday?.length === 7 ? facts.byWeekday.map((d) => d.count) : null;
    const maxDay = byDay ? Math.max(1, ...byDay) : 1;
    const sq = 26;
    const gap = 11;
    ctx.fillStyle = pal.accent;
    for (let i = 0; i < 7; i += 1) {
      ctx.globalAlpha = byDay ? 0.35 + 0.65 * (byDay[i] / maxDay) : 1;
      roundRect(ctx, cx + i * (sq + gap), y, sq, sq, 4);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    y += 72;
  } else if (opts.conversations || opts.nightOwl) {
    y += 44;
  }

  // developer-deck topics as small horizontal pills
  if (opts.devTopics) {
    sectionHeader(ctx, 'DEV STACKS', cx, y, pal);
    const devNames = facts.techs.slice(0, 3).map((t) => String(t.name || '').toUpperCase());
    y = drawPills(ctx, devNames, cx, y + 34, innerW, pal) + 44;
  }

  // AI top topics (top 3 of 11) as a wrapped list
  if (opts.topTopics) {
    sectionHeader(ctx, 'TOP TOPICS', cx, y, pal);
    ctx.font = `700 22px ${FONT}`;
    let ly = y + 42;
    const aiRows = facts.topics.slice(0, 3)
      .map((t, i) => `#${i + 1} ${String(t.topic || '').toUpperCase()}`);
    aiRows.forEach((label) => {
      const wrapped = wrapText(ctx, label, innerW);
      const lines = wrapped.length > 2
        ? [wrapped[0], fitText(ctx, wrapped.slice(1).join(' '), innerW)]
        : wrapped;
      lines.forEach((ln, li) => ctx.fillText(ln, cx, ly + li * 29));
      ly += lines.length * 29 + 10;
    });
  }

  // site url — pinned to the bottom of the plate
  if (opts.url) {
    ctx.fillStyle = 'rgba(243, 238, 255, 0.85)';
    ctx.font = `700 22px ${FONT}`;
    drawTracked(ctx, 'GETYOURWRAPPED.VERCEL.APP', cx, cardY + 958, 4);
  }
}

export function renderStoryCard(report, options = {}) {
  const opts = { ...DEFAULT_OPTIONS, ...options };
  const pal = storyPalette(opts);
  const facts = storyFacts(report);
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  drawPaper(ctx, opts.decor);

  if (opts.decor) {
    drawWaves(ctx, pal);
    // amber burst tucked behind the card's top-left corner, primary centre dot
    asterisk(ctx, 194, 316, 150, 60, pal.accent, 8);
    ctx.beginPath();
    ctx.arc(194, 316, 24, 0, Math.PI * 2);
    ctx.fillStyle = pal.primary;
    ctx.fill();
  }

  drawCard(ctx, facts, pal, opts);

  if (opts.decor) {
    // pink flower (amber centre) overlapping the card's lower-right corner
    ctx.save();
    ctx.shadowColor = pal.primary;
    ctx.shadowBlur = 40;
    asterisk(ctx, 848, 1314, 152, 50, pal.primary, 8);
    ctx.restore();
    ctx.beginPath();
    ctx.arc(848, 1314, 22, 0, Math.PI * 2);
    ctx.fillStyle = pal.accent;
    ctx.fill();
  }

  // year mark under the card
  if (opts.yearMark) {
    ctx.textAlign = 'right';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = OUTER_INK;
    ctx.font = `800 54px ${DISPLAY}`;
    ctx.fillText(`WRAPPED  ${facts.yearLabel}`, 950, H - 66);
  }

  return canvas;
}

export function storyCardBlob(report, options = {}) {
  return new Promise((resolve) => {
    renderStoryCard(report, options).toBlob((blob) => resolve(blob), 'image/png');
  });
}

function triggerDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export async function downloadStoryCard(report, options = {}) {
  const blob = await storyCardBlob(report, options);
  triggerDownload(blob, 'chatgpt-wrapped.png');
}

export async function shareStoryCard(report, options = {}) {
  const blob = await storyCardBlob(report, options);
  const file = new File([blob], 'chatgpt-wrapped.png', { type: 'image/png' });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: 'My ChatGPT Wrapped' });
      return 'shared';
    } catch (err) {
      if (err && err.name === 'AbortError') return 'cancelled';
    }
  }
  triggerDownload(blob, 'chatgpt-wrapped.png');
  return 'downloaded';
}
