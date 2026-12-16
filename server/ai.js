/**
 * Gemini insight generation (server only).
 *
 * Sends only the user's own questions and asks for the three wrapped sections
 * (topics, usage, developer) in a single combined response. Large exports are
 * split into batches and merged with a reduce pass so no request grows past a
 * safe size.
 */
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const WEBSITE_ROOT = join(__dirname, '..');
const WRAPPED_ROOT = join(WEBSITE_ROOT, '..');

export const DEFAULT_MODEL = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
const SECTIONS = ['topics', 'usage', 'developer'];
const ENDPOINT = (model) =>
  `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;

export function loadPrompts() {
  return JSON.parse(readFileSync(join(__dirname, 'prompts.json'), 'utf8'));
}

function loadEnvFile(path) {
  if (!existsSync(path)) return;
  for (const raw of readFileSync(path, 'utf8').split('\n')) {
    let line = raw.trim();
    if (!line || line.startsWith('#') || !line.includes('=')) continue;
    if (line.startsWith('export ')) line = line.slice(7).trim();
    const idx = line.indexOf('=');
    const key = line.slice(0, idx).trim();
    let value = line.slice(idx + 1).trim();
    if (value.length >= 2 && (value[0] === '"' || value[0] === "'") && value[0] === value[value.length - 1]) {
      value = value.slice(1, -1);
    }
    if (!(key in process.env)) process.env[key] = value;
  }
}

export function getApiKey() {
  for (const candidate of [join(WEBSITE_ROOT, '.env'), join(WRAPPED_ROOT, '.env')]) {
    loadEnvFile(candidate);
  }
  return (process.env.GEMINI_API_KEY || '').trim();
}

function parseJsonResponse(text) {
  const trimmed = String(text).trim();
  const cleaned = trimmed.replace(/^```(?:json)?\s*|\s*```$/gi, '').trim();
  const repaired = cleaned
    .replace(/([{,]\s*)([A-Za-z_][A-Za-z0-9_-]*)(\s*:)/g, '$1"$2"$3')
    .replace(/,\s*([}\]])/g, '$1');
  const attempts = [trimmed, cleaned, repaired];
  let lastErr;
  for (const candidate of attempts) {
    try { return JSON.parse(candidate); } catch (err) { lastErr = err; }
  }
  throw lastErr || new Error('could not parse JSON');
}

const RETRY_STATUS = [429, 500, 502, 503, 504];
const RETRY_ATTEMPTS = 5;

/**
 * Output-token budget for a single response. A reply that runs past this limit
 * is cut off in the middle of the JSON ("broken JSON"), so we ask for as much
 * as the model allows. If the model rejects that budget we fall back down the
 * ladder to values that are known to work. Override with GEMINI_MAX_OUTPUT_TOKENS.
 */
const DEFAULT_MAX_OUTPUT_TOKENS = Number(process.env.GEMINI_MAX_OUTPUT_TOKENS || 65536);
const OUTPUT_TOKEN_LADDER = [...new Set([DEFAULT_MAX_OUTPUT_TOKENS, 32768, 8192])];
// finishReason values that mean the model was cut off before it had finished.
const TRUNCATED_FINISH = ['MAX_TOKENS', 'LENGTH'];

function logAi(...args) {
  console.log(`[${new Date().toISOString()}] ai:`, ...args);
}

/**
 * Auto-close a JSON document that was cut off mid-stream: walk the text, then
 * append the missing `"`, `}` and `]` so the prefix becomes parseable again.
 */
function closeOpenJson(text) {
  const stack = [];
  let inString = false;
  let escaped = false;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') inString = true;
    else if (ch === '{') stack.push('}');
    else if (ch === '[') stack.push(']');
    else if (ch === '}' || ch === ']') stack.pop();
  }
  let out = text;
  if (inString) out += '"';
  out = out.replace(/,\s*$/, '').replace(/:\s*$/, ': null');
  while (stack.length) out += stack.pop();
  return out;
}

/**
 * Best-effort recovery of a truncated JSON payload. We remember every comma
 * that sits outside a string, then try each prefix (longest first) after
 * auto-closing whatever it left open. Returns the parsed value, or null when
 * nothing can be recovered.
 */
function salvageJson(raw) {
  const cleaned = String(raw).trim().replace(/^```(?:json)?\s*|\s*```$/gi, '').trim();
  const start = cleaned.search(/[{[]/);
  if (start < 0) return null;
  const src = cleaned.slice(start);

  const commas = [];
  let inString = false;
  let escaped = false;
  for (let i = 0; i < src.length; i += 1) {
    const ch = src[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === '"') inString = false;
    } else if (ch === '"') inString = true;
    else if (ch === ',') commas.push(i);
  }

  const candidates = [src];
  for (let c = commas.length - 1; c >= 0; c -= 1) candidates.push(src.slice(0, commas[c]));
  for (const base of candidates) {
    try { return JSON.parse(closeOpenJson(base)); } catch { /* try a shorter prefix */ }
  }
  return null;
}

/**
 * One Gemini call, retried strictly in sequence: attempt 1, wait for the full
 * response, then 2, 3, 4, 5. The next attempt only ever fires when the previous
 * one FAILED — a network error, a retryable HTTP status, an empty reply, a
 * response cut off by the token budget, or JSON that could not be parsed. The
 * moment an attempt yields a usable answer it is returned; a success is never
 * retried.
 *
 * `label` (e.g. "map 2/3") is only used to tag the log lines so a map/reduce
 * sequence stays readable.
 */
export async function geminiGenerate(prompt, apiKey, model = DEFAULT_MODEL, maxRetries = RETRY_ATTEMPTS, label = '') {
  const tag = label ? ` ${label}` : '';
  let lastError;
  let attempt = 0;
  let budgetIdx = 0;

  while (attempt < maxRetries) {
    attempt += 1;
    const maxOutputTokens = OUTPUT_TOKEN_LADDER[budgetIdx];
    const body = {
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: { temperature: 0.2, responseMimeType: 'application/json', maxOutputTokens },
    };
    logAi(`${model}${tag} attempt ${attempt}/${maxRetries} → sending (${prompt.length} chars, maxOut=${maxOutputTokens})`);

    let response;
    try {
      response = await fetch(ENDPOINT(model), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(300000),
      });
    } catch (err) {
      lastError = new Error(`Could not reach Gemini: ${err.message}`);
      if (attempt < maxRetries) {
        logAi(`${model}${tag} attempt ${attempt}/${maxRetries} failed (network: ${err.message}) — retrying`);
        continue;
      }
      logAi(`${model}${tag} attempt ${attempt}/${maxRetries} failed (network: ${err.message}) — giving up`);
      throw lastError;
    }

    if (!response.ok) {
      const errText = await response.text().catch(() => '');
      // The model may reject our output budget outright — drop to the next
      // known-good value and resend without spending a retry on it.
      if (response.status === 400 && /token/i.test(errText) && budgetIdx < OUTPUT_TOKEN_LADDER.length - 1) {
        budgetIdx += 1;
        attempt -= 1;
        logAi(`${model}${tag} output budget rejected (HTTP 400) — retrying with maxOut=${OUTPUT_TOKEN_LADDER[budgetIdx]}`);
        continue;
      }
      lastError = new Error(`Gemini HTTP ${response.status}: ${errText.slice(0, 300)}`);
      if (RETRY_STATUS.includes(response.status) && attempt < maxRetries) {
        logAi(`${model}${tag} attempt ${attempt}/${maxRetries} failed (HTTP ${response.status}) — retrying`);
        continue;
      }
      logAi(`${model}${tag} attempt ${attempt}/${maxRetries} failed (HTTP ${response.status}) — not retryable`);
      throw lastError;
    }

    const result = await response.json().catch(() => null);
    if (!result) {
      lastError = new Error('Gemini returned a non-JSON envelope.');
      if (attempt < maxRetries) {
        logAi(`${model}${tag} attempt ${attempt}/${maxRetries} returned a broken envelope — retrying`);
        continue;
      }
      logAi(`${model}${tag} attempt ${attempt}/${maxRetries} returned a broken envelope — giving up`);
      throw lastError;
    }
    if (result.promptFeedback && result.promptFeedback.blockReason) {
      throw new Error(`Gemini blocked the prompt: ${result.promptFeedback.blockReason}`);
    }

    const usage = result.usageMetadata || {};
    const candidate = (result.candidates || [])[0] || {};
    const finish = candidate.finishReason;
    const parts = candidate.content?.parts || [];
    const text = parts.map((p) => p.text || '').filter(Boolean).join('\n');
    const meta = `finish=${finish || '?'} out=${usage.candidatesTokenCount ?? '?'}`
      + `${usage.thoughtsTokenCount ? ` thoughts=${usage.thoughtsTokenCount}` : ''} chars=${text.length}`;

    if (!text.trim()) {
      lastError = new Error(`Gemini returned no text (${meta}).`);
      if (attempt < maxRetries) {
        logAi(`${model}${tag} attempt ${attempt}/${maxRetries} empty response (${meta}) — retrying`);
        continue;
      }
      logAi(`${model}${tag} attempt ${attempt}/${maxRetries} empty response (${meta}) — giving up`);
      throw lastError;
    }

    // A reply cut off by the token budget arrives as partial JSON. On the final
    // attempt we still try to salvage it; otherwise we resend for a full one.
    const truncated = TRUNCATED_FINISH.includes(finish);
    if (truncated && attempt < maxRetries) {
      lastError = new Error(`Gemini response was cut off (${meta}).`);
      logAi(`${model}${tag} attempt ${attempt}/${maxRetries} truncated (${meta}) — retrying for a complete response`);
      continue;
    }

    try {
      const parsed = parseJsonResponse(text);
      logAi(`${model}${tag} answered on attempt ${attempt}/${maxRetries} (${meta})`);
      return parsed;
    } catch (err) {
      const salvaged = truncated ? salvageJson(text) : null;
      if (salvaged) {
        logAi(`${model}${tag} salvaged a truncated response on attempt ${attempt}/${maxRetries} (${meta})`);
        return salvaged;
      }
      lastError = new Error(`Gemini response was not valid JSON (${meta}): ${text.slice(0, 500)}`);
      if (attempt < maxRetries) {
        logAi(`${model}${tag} attempt ${attempt}/${maxRetries} invalid JSON (${meta}) — retrying`);
        continue;
      }
      logAi(`${model}${tag} attempt ${attempt}/${maxRetries} invalid JSON (${meta}) — giving up`);
      throw lastError;
    }
  }
  throw lastError || new Error('Gemini request failed');
}

function chunkStrings(items, maxChars) {
  const chunks = [];
  let current = [];
  let currentChars = 0;
  for (const item of items) {
    const blob = JSON.stringify(item);
    if (blob.length > maxChars) {
      if (current.length) { chunks.push(JSON.stringify(current)); current = []; currentChars = 0; }
      const step = Math.max(1, maxChars - 2);
      for (let start = 0; start < item.length; start += step) {
        chunks.push(JSON.stringify([item.slice(start, start + step)]));
      }
      continue;
    }
    if (current.length && currentChars + blob.length + 1 > maxChars) {
      chunks.push(JSON.stringify(current)); current = []; currentChars = 0;
    }
    current.push(item);
    currentChars += blob.length + 1;
  }
  if (current.length) chunks.push(JSON.stringify(current));
  return chunks;
}

function combinedPrompt(prompts, chunk) {
  const blocks = SECTIONS.map((section) => `=== ${section.toUpperCase()} TASK ===\n${prompts[section].trim()}`);
  return (
    'You are given ONE dataset of questions a person asked ChatGPT. Perform all three '
    + 'tasks below on it and return a single JSON object with exactly three top-level keys: '
    + '"topics", "usage", "developer". Each key must hold that task\'s JSON object exactly '
    + 'as specified.\n\n' + blocks.join('\n\n') + '\n\nDATA:\n' + chunk
  );
}

/** The three merge instructions, performed together by the combined reduce call. */
const REDUCE_TASKS = {
  topics: 'You are merging per-batch topic lists into one ranked list of the top 11 topics the '
    + 'person explored. Merge topics that describe the same idea under a single canonical name and '
    + 'sum their question_count. Do not include any ids. Do not invent topics. Return JSON with keys: '
    + 'top_11_topics (array of objects with rank, topic, description, question_count), '
    + 'methodology_notes.',
  usage: 'You are merging several aggregate usage estimates of how a person used ChatGPT. Merge '
    + 'them into one estimate across the whole set: keep the three designations (Builder, Learner, '
    + 'Strategist), sum the question counts, recompute percentages so they total 100, and pick the '
    + 'overall dominant_designation. For each designation keep the single best trait-card (name, '
    + 'blurb, traits, chip) seen across the inputs and rewrite it so it reflects the merged whole. '
    + 'Merge and deduplicate the observations. Return JSON with keys: designation_summary (array of '
    + 'objects with designation, question_count, percentage, name, blurb, traits, chip), '
    + 'dominant_designation, observations.',
  developer: 'You are merging per-batch technology analyses into one. Keep only the top 7 '
    + 'technologies forming the person\'s development spectrum. Deduplicate technologies by name and '
    + 'alias; sum mention_count; set status to the strongest evidence seen (used/implemented > '
    + 'troubleshot). Never use the status "discussed". Do not include any ids. Return valid JSON with '
    + 'keys: technologies (array of objects with name, category, mention_count, status), '
    + 'observations.',
};

/**
 * One request that performs all three merges at once, so a reduce round costs a
 * single Gemini call instead of three.
 */
function combinedReducePrompt(sectionData) {
  const blocks = SECTIONS.map((section) => `=== ${section.toUpperCase()} MERGE ===\n${REDUCE_TASKS[section]}`);
  return (
    'You are merging several per-batch analyses of the SAME person\'s ChatGPT questions. The DATA '
    + 'object has one key per section ("topics", "usage", "developer"); each value is that section\'s '
    + 'per-batch outputs (an array that may contain duplicates and differing states). Perform all '
    + 'three merges below and return ONE JSON object with exactly three top-level keys: "topics", '
    + '"usage", "developer" — each holding that merge\'s JSON object exactly as specified.\n\n'
    + blocks.join('\n\n') + '\n\nDATA:\n' + JSON.stringify(sectionData)
  );
}

/** Group the per-batch outputs for all three sections into one object. */
function gatherSections(list) {
  return Object.fromEntries(
    SECTIONS.map((section) => [section, list.map((p) => (p ? p[section] : null)).filter((v) => v != null)]),
  );
}

/** Split a list into groups whose JSON stays under `maxChars`. */
function groupBySize(items, maxChars) {
  const groups = [];
  let current = [];
  let chars = 0;
  for (const item of items) {
    const size = JSON.stringify(item).length;
    if (current.length && chars + size + 1 > maxChars) {
      groups.push(current); current = []; chars = 0;
    }
    current.push(item);
    chars += size + 1;
  }
  if (current.length) groups.push(current);
  return groups;
}

/** Return {topics, usage, developer} for the given list of user questions. */
export async function runAiInsight(questions, apiKey, options = {}) {
  const { model = DEFAULT_MODEL, prompts = loadPrompts(), maxChars = 60000 } = options;
  if (!Array.isArray(questions) || !questions.length) {
    throw new Error('No user questions found to analyse.');
  }

  // Strictly sequential: one Gemini call at a time. Each call retries 1→2→3→4→5
  // and waits for the previous answer before moving on, so the logs always read
  // in order and never interleave.
  const chunks = chunkStrings(questions, maxChars);
  const partials = [];
  for (let i = 0; i < chunks.length; i += 1) {
    partials.push(await geminiGenerate(combinedPrompt(prompts, chunks[i]), apiKey, model, RETRY_ATTEMPTS, `map ${i + 1}/${chunks.length}`));
  }

  if (partials.length === 1) {
    const combined = partials[0] && typeof partials[0] === 'object' ? partials[0] : {};
    return Object.fromEntries(SECTIONS.map((s) => [s, combined[s] ?? null]));
  }

  // Merge all three sections together: one Gemini call per round instead of one
  // per section, so a reduce never costs three requests where one will do.
  let list = partials;
  for (let round = 1; ; round += 1) {
    const data = gatherSections(list);
    const tooBig = JSON.stringify(data).length > maxChars;
    const groups = tooBig ? groupBySize(list, maxChars) : [list];
    // Stop as soon as it fits, or when a round can no longer combine anything
    // (every group holds a single item) — never spin.
    if (!tooBig || groups.length === list.length || round >= 8) {
      const merged = await geminiGenerate(combinedReducePrompt(data), apiKey, model, RETRY_ATTEMPTS, 'reduce');
      const result = merged && typeof merged === 'object' ? merged : {};
      return Object.fromEntries(SECTIONS.map((s) => [s, result[s] ?? null]));
    }
    // Only when the per-batch outputs are too large for one request do we split
    // — and even then each split still asks all three sections together.
    const next = [];
    for (let i = 0; i < groups.length; i += 1) {
      next.push(await geminiGenerate(combinedReducePrompt(gatherSections(groups[i])), apiKey, model, RETRY_ATTEMPTS, `reduce ${i + 1}/${groups.length}`));
    }
    list = next;
  }
}
