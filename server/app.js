/**
 * ChatGPT Wrapped — the Express application.
 *
 * The app is exported without binding a port so the same code runs both as a
 * long-lived local server (server/index.js) and as a single Vercel Function
 * (api/*.js). On Vercel the built client is served from `public/` by the CDN,
 * so the express.static()/SPA fallback below only take effect locally.
 *
 * POST /api/insight accepts a JSON body of the user's questions
 * ({ questions: string[], anchor?: string }) and returns the Gemini insight.
 * The browser parses the export and computes every local statistic itself, so
 * the raw export never leaves the device — only the extracted questions do.
 */
import express from 'express';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

import { DEFAULT_MODEL, getApiKey, loadPrompts, runAiInsight } from './ai.js';
import { cachedUserCount, getCachedInsight, setCachedInsight, userIdFromAnchor } from './ai-cache.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
// The Vite build outputs here (see vite.config.js → build.outDir).
const PUBLIC_DIR = join(__dirname, '..', 'public');

/** Timestamped console logger so every request is traceable. */
function log(...args) {
  console.log(`[${new Date().toISOString()}]`, ...args);
}

const app = express();

// Allow a separately-hosted client (e.g. one pointed here via VITE_API_BASE)
// to call the API. Same-origin deployments are unaffected.
app.use((req, res, next) => {
  res.header('Access-Control-Allow-Origin', '*');
  res.header('Access-Control-Allow-Headers', 'Content-Type, x-user-id');
  res.header('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  if (req.method === 'OPTIONS') return res.sendStatus(204);
  next();
});

// The only body we accept is a JSON list of questions. A prolific export can
// carry a lot of text, so allow well past the 100kb default.
app.use(express.json({ limit: '16mb' }));

// Request logger for the API surface: logs each request on arrival and its
// status code + duration once the response finishes.
app.use('/api', (req, res, next) => {
  const t0 = Date.now();
  log(`→ ${req.method} ${req.originalUrl}`);
  res.on('finish', () => {
    log(`← ${req.method} ${req.originalUrl} ${res.statusCode} ${Date.now() - t0}ms`);
  });
  next();
});

app.get('/api/health', (_req, res) => {
  const aiAvailable = Boolean(getApiKey());
  log(`health: ok ai_available=${aiAvailable} model=${DEFAULT_MODEL}`);
  res.json({ ok: true, ai_available: aiAvailable, model: DEFAULT_MODEL });
});

app.post('/api/insight', async (req, res) => {
  const started = Date.now();
  const body = req.body || {};
  const questions = (Array.isArray(body.questions) ? body.questions : [])
    .filter((q) => typeof q === 'string' && q.trim());
  const anchor = String(req.get('x-user-id') || body.anchor || '').trim();

  log(`insight: received ${questions.length} questions (anchor=${anchor ? 'yes' : 'no'})`);

  if (!questions.length) {
    log('insight: rejected — no questions provided');
    return res.status(400).json({ error: 'No questions were provided to analyse.' });
  }

  const apiKey = getApiKey();
  if (!apiKey) {
    log('insight: GEMINI_API_KEY is not configured');
    return res.status(503).json({ error: 'AI insight was requested but no GEMINI_API_KEY is configured.' });
  }

  // Identify the user so repeated attempts reuse one AI answer instead of
  // spending a fresh call each time. The anchor is the export's earliest
  // conversation id (derived in the browser) unless an explicit id is sent.
  const userId = userIdFromAnchor(anchor);
  const cached = getCachedInsight(userId);
  if (cached) {
    log(`insight: served from cache for user_id=${userId} — no AI call (${cachedUserCount()} users cached)`);
    return res.json({ ai_analysis: cached, ai_analysis_cached: true });
  }

  log(`insight: new user_id=${userId || '(none)'} — requesting AI insight from ${DEFAULT_MODEL} (up to 5 attempts)…`);
  const tAi = Date.now();
  try {
    const insight = await runAiInsight(questions, apiKey, { model: DEFAULT_MODEL, prompts: loadPrompts() });
    setCachedInsight(userId, insight);
    log(`insight: ready in ${Date.now() - tAi}ms — stored for user_id=${userId} (total ${Date.now() - started}ms)`);
    return res.json({
      ai_analysis: insight,
      ai_analysis_meta: { model: DEFAULT_MODEL, questions: questions.length },
    });
  } catch (err) {
    // Retries inside geminiGenerate are exhausted — the model is still busy.
    // The browser already holds the full local report, so it degrades gracefully.
    log(`insight: unavailable after ${Date.now() - tAi}ms — ${err.message}`);
    return res.status(502).json({ error: 'AI insight was unavailable this time — the model stayed busy after several attempts.' });
  }
});

if (existsSync(PUBLIC_DIR)) {
  app.use(express.static(PUBLIC_DIR));
  app.get('*', (_req, res) => res.sendFile(join(PUBLIC_DIR, 'index.html')));
  log(`static: serving built client from ${PUBLIC_DIR}`);
} else {
  app.get('/', (_req, res) => res
    .status(200)
    .send('Client not built yet. Run "npm run build", or use "npm run dev".'));
  log('static: no built client found — run "npm run build" first');
}

export default app;
