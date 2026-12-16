import { buildReport, collectQuestions, parseExportAll, userAnchor } from '../../../shared/wrapped-core.js';

/**
 * Base URL of the Wrapped API server. Empty in dev (Vite proxies `/api` to the
 * Node server) and in production (the same server hosts the built app). Point
 * it at a separate AI-backed deployment with `VITE_API_BASE` when needed.
 */
export const API_BASE = (import.meta.env.VITE_API_BASE || '').replace(/\/+$/, '');

/**
 * Ask the server whether it is up and whether AI insight is configured.
 * Never throws — returns `{ ok: false }` when the server can't be reached so
 * callers can fall back to local mode.
 */
export async function getHealth() {
  try {
    const response = await fetch(`${API_BASE}/api/health`);
    if (!response.ok) return { ok: false };
    return await response.json();
  } catch {
    return { ok: false };
  }
}

/** Read a FileList / array of File objects into { name, bytes } entries. */
async function toEntries(files) {
  const list = Array.from(files || []);
  return Promise.all(list.map(async (file) => ({
    name: file.name,
    bytes: new Uint8Array(await file.arrayBuffer()),
  })));
}

/** Parse the export in the browser and build the local report. */
async function parseAndBuild(files) {
  const entries = await toEntries(files);
  const conversations = parseExportAll(entries);
  if (!conversations.length) {
    throw new Error('No conversations were found. Upload the export .zip, conversations.json, or the whole export folder.');
  }
  return { conversations, report: buildReport(conversations) };
}

/**
 * Compute the wrapped report entirely in the browser (AI insight disabled).
 * Accepts one file or a whole export folder. Nothing is uploaded anywhere.
 */
export async function computeLocal(files) {
  const { report } = await parseAndBuild(files);
  report.mode = 'local';
  report.ai_analysis = null;
  return report;
}

/**
 * Parse the export and build the local report in the browser, then send ONLY
 * the extracted user questions to the server for the Gemini insight and merge
 * the result back in. The raw export never leaves the device.
 */
export async function computeServer(files) {
  const { conversations, report } = await parseAndBuild(files);
  report.mode = 'server';

  const questions = collectQuestions(conversations);
  if (!questions.length) {
    report.ai_analysis = null;
    report.ai_analysis_error = 'No user questions were found to analyse.';
    return report;
  }

  try {
    const response = await fetch(`${API_BASE}/api/insight`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ questions, anchor: userAnchor(conversations) }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || `Server error (${response.status}).`);
    report.ai_analysis = data.ai_analysis ?? null;
    if (data.ai_analysis_meta) report.ai_analysis_meta = data.ai_analysis_meta;
    if (data.ai_analysis_cached) report.ai_analysis_cached = true;
  } catch (err) {
    // The local report is already complete — surface the AI failure in its
    // pane instead of losing the whole wrapped.
    report.ai_analysis = null;
    report.ai_analysis_error = err?.message || 'AI insight was unavailable this time.';
  }
  return report;
}
