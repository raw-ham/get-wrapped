/**
 * Persistent cache of AI insight results, keyed by a stable per-user id.
 *
 * Once we have asked Gemini about a user's export we keep the answer and hand
 * it straight back on every later request from the same user, so repeated
 * attempts never spend another AI call.
 *
 * The store is a small JSON file (server/ai-cache.json), loaded once at boot
 * and rewritten whenever a new result is stored. On serverless platforms the
 * deployment filesystem is read-only, so this falls back to the writable temp
 * directory there; set AI_CACHE_PATH to force a specific location.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { tmpdir } from 'node:os';
import { createHash } from 'node:crypto';

const __dirname = dirname(fileURLToPath(import.meta.url));
const STORE_PATH = process.env.AI_CACHE_PATH
  || (process.env.VERCEL ? join(tmpdir(), 'wrapped-ai-cache.json') : join(__dirname, 'ai-cache.json'));

/**
 * Temporary kill switch: set AI_CACHE=off (also 0 / false / no) when starting
 * the server to bypass the cache for that run. Every request then goes to
 * Gemini and nothing is written back, so the stored results are left untouched.
 */
const DISABLED = ['0', 'false', 'no', 'off'].includes(String(process.env.AI_CACHE ?? '').toLowerCase());

export function cacheEnabled() {
  return !DISABLED;
}

const store = new Map();

function load() {
  if (!existsSync(STORE_PATH)) return;
  try {
    const raw = JSON.parse(readFileSync(STORE_PATH, 'utf8'));
    for (const [key, value] of Object.entries(raw)) store.set(key, value);
  } catch {
    // A corrupt cache is not fatal — start empty and rebuild as needed.
  }
}

function persist() {
  try {
    writeFileSync(STORE_PATH, JSON.stringify(Object.fromEntries(store), null, 2));
  } catch {
    // Non-fatal: the cache just stays in memory for this process.
  }
}

load();

/**
 * Hash the client-supplied user anchor (an export's earliest conversation id)
 * into a stable cache key.
 *
 * ChatGPT exports carry no user id, so the browser anchors on the earliest
 * conversation id — that value stays constant as the user's history grows, so
 * the same person always maps to the same key across uploads.
 */
export function userIdFromAnchor(anchor) {
  const value = String(anchor || '').trim();
  if (!value) return null;
  return createHash('sha256').update(value).digest('hex').slice(0, 16);
}

/** The stored AI insight for this user, or null if we have never asked. */
export function getCachedInsight(userId) {
  if (DISABLED || !userId) return null;
  return store.get(userId) || null;
}

/** Remember this user's AI insight so we never ask about them again. */
export function setCachedInsight(userId, insight) {
  if (DISABLED || !userId || !insight) return;
  store.set(userId, insight);
  persist();
}

export function cachedUserCount() {
  return store.size;
}
