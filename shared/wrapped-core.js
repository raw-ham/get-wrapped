/**
 * Shared "wrapped" core.
 *
 * Parses a ChatGPT/Codex export (a .zip or a conversations JSON file) and
 * computes the local statistics + presentation highlights. This module is
 * environment-agnostic so it can run in the Node server and, when the user
 * disables AI insight, directly in the browser.
 *
 * The counting rules mirror the Python CLI (wrapv2.py) so both produce the
 * same numbers.
 */
import { unzipSync, strFromU8 } from 'fflate';

const CHAT_FILE = /^(?:conversations\.json|conversations-\d+\.json)$/i;
const CODEX_FILE = /^codex(?:-\d+)?\.json$/i;
const HIDDEN_CONTENT_TYPES = new Set(['thoughts', 'reasoning_recap']);
const TEXT_KEYS = new Set(['', 'part', 'text', 'transcript', 'caption', 'title',
  'prompt', 'user_profile', 'about_user_message']);
const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'];

const obj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
const arr = (v) => (Array.isArray(v) ? v : []);
const pad2 = (n) => String(n).padStart(2, '0');
const ymd = (d) => `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}`;
const ym = (d) => `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}`;

export function asDatetime(value) {
  if (value === null || value === undefined) return null;
  if (typeof value === 'number') {
    const seconds = value > 1e12 ? value / 1000 : value;
    const d = new Date(seconds * 1000);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  if (typeof value === 'string' && value.trim()) {
    const d = new Date(value.trim());
    return Number.isNaN(d.getTime()) ? null : d;
  }
  return null;
}

const iso = (d) => (d instanceof Date ? d.toISOString() : null);
const minDate = (dates) => (dates.length ? new Date(Math.min(...dates.map((d) => d.getTime()))) : null);
const maxDate = (dates) => (dates.length ? new Date(Math.max(...dates.map((d) => d.getTime()))) : null);

/** Tiny insertion-ordered counter that mimics Python's collections.Counter.most_common(). */
class Counter {
  constructor() { this.map = new Map(); }
  inc(key, by = 1) { this.map.set(key, (this.map.get(key) || 0) + by); }
  get size() { return this.map.size; }
  entries() { return [...this.map.entries()]; }
  /** [key, count] sorted by count desc; ties keep first-seen order. */
  mostCommon() {
    return this.entries()
      .map((e, i) => [e[0], e[1], i])
      .sort((a, b) => b[1] - a[1] || a[2] - b[2])
      .map((e) => [e[0], e[1]]);
  }
  /** object with keys sorted alphabetically */
  sortedObject() {
    const out = {};
    for (const key of [...this.map.keys()].sort()) out[key] = this.map.get(key);
    return out;
  }
  /** object ordered by count desc */
  objectByCount() {
    const out = {};
    for (const [key, count] of this.mostCommon()) out[key] = count;
    return out;
  }
}

export function cleanText(text) {
  let out = String(text).replace(/\uE200([a-z_]+)\uE202([\s\S]*?)\uE201/g, (_m, kind, body) => {
    if (kind !== 'cite') return '';
    const parts = String(body).split(/[\uE202\uE201]/).filter(Boolean);
    return parts.length > 1 ? `[${parts.length} citations]` : '[citation]';
  });
  out = out.replace(/([^\s])(\[(?:\d+ citations|citation)\])/g, '$1 $2');
  out = out.replace(/[ \t]+\n/g, '\n');
  out = out.replace(/\n{3,}/g, '\n\n');
  return out.trim();
}

function collectText(value, output, assets, key = '') {
  if (typeof value === 'string') {
    if (value.startsWith('file-service://') || value.startsWith('sediment://')) {
      assets.add(value);
    } else if (TEXT_KEYS.has(key) && value.trim()) {
      output.push(value);
    }
  } else if (Array.isArray(value)) {
    for (const item of value) collectText(item, output, assets, key);
  } else if (value && typeof value === 'object') {
    if (typeof value.asset_pointer === 'string') assets.add(value.asset_pointer);
    for (const [childKey, child] of Object.entries(value)) {
      if (childKey !== 'asset_pointer') collectText(child, output, assets, childKey);
    }
  }
}

export function messageFromNode(node) {
  const n = obj(node);
  if (!Object.keys(n).length) return null;
  const author = obj(n.author);
  const role = typeof author.role === 'string' ? author.role : 'unknown';
  const metadata = obj(n.metadata);
  const content = obj(n.content);
  const contentType = content.content_type || 'unknown';

  if (HIDDEN_CONTENT_TYPES.has(contentType)) return null;
  if (contentType === 'user_editable_context' && metadata.is_user_system_message) return null;
  if (metadata.is_visually_hidden_from_conversation && !metadata.is_user_system_message) return null;
  if (role === 'system' && !metadata.is_user_system_message) return null;

  const channel = typeof n.channel === 'string' ? n.channel : '';
  const recipient = typeof n.recipient === 'string' ? n.recipient : '';
  if (role !== 'user' && role !== 'assistant') return null;
  if (channel && channel !== 'final') return null;
  if (recipient && recipient !== 'all') return null;
  if (role === 'assistant' && contentType === 'code') return null;

  const pieces = [];
  const assets = new Set();
  for (const part of arr(content.parts)) collectText(part, pieces, assets, 'part');
  collectText(content.text, pieces, assets, 'text');
  collectText(content.transcript, pieces, assets, 'transcript');
  for (const attachment of arr(metadata.attachments)) {
    if (obj(attachment).id) assets.add(String(attachment.id));
  }
  if (typeof content.asset_pointer === 'string') assets.add(content.asset_pointer);
  collectText(content.assets, pieces, assets, 'assets');

  const text = cleanText(pieces.filter((x) => x && x.trim()).map((x) => x.trim()).join('\n'));
  if (!text && !assets.size) return null;

  const result = { role: role === 'assistant' ? 'ChatGPT' : role, text, created_at: asDatetime(n.create_time) };
  if (role === 'assistant') {
    const model = metadata.model_slug;
    const resolved = metadata.resolved_model_slug;
    result.model_slug = typeof model === 'string' && model.trim() ? model.trim() : null;
    result.resolved_model_slug = typeof resolved === 'string' && resolved.trim() ? resolved.trim() : null;
  }
  return result;
}

export function selectedBranch(conversation) {
  const mapping = obj(conversation.mapping);
  const current = conversation.current_node;
  let branch = [];
  const seen = new Set();
  let nodeId = typeof current === 'string' ? current : '';
  while (nodeId && !seen.has(nodeId)) {
    seen.add(nodeId);
    const node = obj(mapping[nodeId]);
    if (!Object.keys(node).length) break;
    branch.push(node);
    nodeId = typeof node.parent === 'string' ? node.parent : '';
  }
  if (branch.length) {
    branch = branch.reverse();
  } else {
    branch = Object.values(mapping).map(obj);
    branch.sort((a, b) => {
      const ta = asDatetime(obj(a.message).create_time);
      const tb = asDatetime(obj(b.message).create_time);
      return (ta ? ta.getTime() : -Infinity) - (tb ? tb.getTime() : -Infinity);
    });
  }
  const messages = [];
  for (const node of branch) {
    const message = messageFromNode(node.message);
    if (message) messages.push(message);
  }
  return messages;
}

export function parseChatConversation(record, source) {
  const messages = selectedBranch(record);
  const times = messages.map((m) => m.created_at).filter(Boolean);
  const created = asDatetime(record.create_time) || minDate(times);
  const updated = asDatetime(record.update_time) || maxDate(times) || created;
  const model = record.default_model_slug;
  return {
    id: String(record.id || record.conversation_id || source),
    title: record.title || 'Untitled conversation',
    product: 'ChatGPT',
    created_at: created,
    updated_at: updated,
    default_model: typeof model === 'string' && model.trim() ? model.trim() : 'unknown',
    messages,
    source,
  };
}

function codexTimestampFromId(value) {
  const match = /^task_e_([0-9a-fA-F]{8})/.exec(String(value || ''));
  if (!match) return null;
  const d = new Date(parseInt(match[1], 16) * 1000);
  return Number.isNaN(d.getTime()) ? null : d;
}

function codexMessageText(content) {
  if (!Array.isArray(content)) return '';
  return content
    .map(obj)
    .filter((item) => item.content_type === 'text' && item.text)
    .map((item) => String(item.text))
    .join('\n\n')
    .replace(/\t\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function parseCodexConversation(record, source, index) {
  const turns = arr(record.turns).map(obj);
  const messages = [];
  for (const turn of turns) {
    for (const item of arr(turn.input_items).map(obj)) {
      const text = codexMessageText(item.content);
      if (text) {
        const role = String(item.role || turn.role || 'message').toLowerCase();
        messages.push({ role: role === 'user' ? 'user' : 'Codex', text, created_at: null });
      }
    }
    for (const item of arr(turn.output_items).map(obj)) {
      let text;
      if (item.type === 'pr') {
        text = [item.pr_title ? `PR: ${item.pr_title}` : '', item.pr_message || ''].filter(Boolean).join('\n\n').trim();
      } else {
        text = codexMessageText(item.content);
      }
      if (text) {
        const role = String(item.role || turn.role || 'assistant').toLowerCase();
        const mapped = ['assistant', 'codex'].includes(role) ? 'Codex' : (role === 'user' ? 'user' : role);
        messages.push({ role: mapped, text, created_at: null });
      }
    }
  }
  let created = codexTimestampFromId(record.id);
  const turnDates = turns.map((t) => codexTimestampFromId(t.id)).filter(Boolean);
  if (turnDates.length) {
    const all = [created, ...turnDates].filter(Boolean);
    created = minDate(all);
  }
  const updated = maxDate([created, ...turnDates].filter(Boolean));
  const title = record.title
    || (messages.find((m) => m.role === 'user' && m.text.length > 80)?.text.slice(0, 77) + '...')
    || messages.find((m) => m.role === 'user')?.text
    || 'Codex conversation';
  return {
    id: String(record.id || `codex-conversation-${index}`),
    title, product: 'Codex', created_at: created, updated_at: updated,
    default_model: null, messages, source,
  };
}

export function loadJsonRecords(data, kind, source) {
  if (kind === 'chat') {
    const records = Array.isArray(data) ? data : [];
    return records.filter((r) => r && typeof r === 'object').map((r) => parseChatConversation(r, source));
  }
  if (kind === 'codex') {
    const records = Array.isArray(data) ? data : arr(obj(data).conversations);
    return records
      .map((r, i) => ({ r: obj(r), i }))
      .filter(({ r }) => Array.isArray(r.turns))
      .map(({ r, i }) => parseCodexConversation(r, source, i));
  }
  return [];
}

function sniffKind(raw, base) {
  if (CHAT_FILE.test(base)) return 'chat';
  if (CODEX_FILE.test(base)) return 'codex';
  if (Array.isArray(raw)) return 'chat';
  if (raw && typeof raw === 'object') {
    return ('conversations' in raw || 'turns' in raw) ? 'codex' : 'chat';
  }
  return null;
}

/** Parse uploaded bytes (a .zip export or a JSON file) into conversations. */
export function parseExport(filename, bytes) {
  const base = String(filename || '').split('/').pop();
  const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const conversations = [];
  const seen = new Set();
  const add = (raw, source, kind) => {
    for (const conv of loadJsonRecords(raw, kind, source)) {
      if (!seen.has(conv.id)) { seen.add(conv.id); conversations.push(conv); }
    }
  };

  const isZip = base.toLowerCase().endsWith('.zip') || (u8[0] === 0x50 && u8[1] === 0x4b);
  if (isZip) {
    const files = unzipSync(u8);
    for (const name of Object.keys(files).sort()) {
      const inner = name.split('/').pop();
      const kind = CHAT_FILE.test(inner) ? 'chat' : CODEX_FILE.test(inner) ? 'codex' : null;
      if (!kind) continue;
      try { add(JSON.parse(strFromU8(files[name])), name, kind); } catch { /* skip bad entry */ }
    }
  } else {
    const raw = JSON.parse(strFromU8(u8));
    const kind = sniffKind(raw, base);
    if (kind) add(raw, base, kind);
  }
  return conversations;
}

/**
 * Parse a whole export folder into one deduplicated list.
 * `entries` is an array of { name, bytes } — one per uploaded file. Files that
 * aren't conversation data (ads.json, manifest, chat.html, ...) are skipped.
 */
export function parseExportAll(entries) {
  const list = Array.isArray(entries) ? entries : [entries];
  const conversations = [];
  const seen = new Set();
  for (const entry of list) {
    if (!entry || !entry.bytes) continue;
    const base = String(entry.name || '').split('/').pop();
    const isZip = base.toLowerCase().endsWith('.zip');
    if (!isZip && !CHAT_FILE.test(base) && !CODEX_FILE.test(base)) continue;
    let parsed;
    try {
      parsed = parseExport(entry.name, entry.bytes);
    } catch {
      continue;
    }
    for (const conv of parsed) {
      if (!seen.has(conv.id)) { seen.add(conv.id); conversations.push(conv); }
    }
  }
  return conversations;
}

/**
 * Every user question across all conversations, in order. This is the only
 * slice of an export that is ever sent to the AI — the raw export itself stays
 * in the browser.
 */
export function collectQuestions(conversations) {
  const questions = [];
  for (const conv of conversations || []) {
    for (const message of conv.messages || []) {
      if (message.role === 'user' && (message.text || '').trim()) questions.push(message.text);
    }
  }
  return questions;
}

/**
 * A stable per-user anchor taken from the export: the earliest conversation id.
 * ChatGPT exports carry no user id, so this stands in for one — it stays
 * constant as the user's history grows, so the same person always maps to the
 * same key across uploads. The server hashes it into the AI cache key.
 */
export function userAnchor(conversations) {
  const ids = (conversations || []).map((c) => (c && c.id ? String(c.id) : '')).filter(Boolean);
  if (!ids.length) return null;
  ids.sort();
  return ids[0];
}

export function activityStats(conversations) {
  const dated = conversations
    .filter((c) => c.created_at)
    .sort((a, b) => (a.created_at - b.created_at) || String(a.title).localeCompare(String(b.title)));
  if (!dated.length) {
    return {
      peak_date: null, peak_hour: null, peak_weekday: null, peak_month: null,
      night_owl_score: { percentage: 0, night_conversations: 0, dated_conversations: 0, window_utc: '22:00-04:59' },
      by_weekday: DAY_NAMES.map((day) => ({ day, count: 0 })),
      first_conversation_of_year: null,
    };
  }

  const dates = new Counter();
  const hours = new Counter();
  const weekdays = new Counter();
  const months = new Counter();
  for (const c of dated) {
    dates.inc(ymd(c.created_at));
    hours.inc(c.created_at.getUTCHours());
    weekdays.inc(c.created_at.getUTCDay());
    months.inc(c.created_at.getUTCMonth() + 1);
  }
  const [peakDate, peakDateCount] = dates.mostCommon()[0];
  const [peakHour, peakHourCount] = hours.mostCommon()[0];
  const [peakWeekday, peakWeekdayCount] = weekdays.mostCommon()[0];
  const [peakMonth, peakMonthCount] = months.mostCommon()[0];
  const nightCount = dated.filter((c) => {
    const h = c.created_at.getUTCHours();
    return h >= 22 || h < 5;
  }).length;
  const first = dated[0];
  const hour12 = peakHour % 12 || 12;

  const wdMap = {};
  for (const [key, count] of weekdays.entries()) wdMap[key] = count;

  return {
    peak_date: { date: peakDate, conversation_starts: peakDateCount },
    peak_hour: { hour_24: peakHour, label: `${hour12} ${peakHour < 12 ? 'AM' : 'PM'}`, conversation_starts: peakHourCount },
    peak_weekday: { weekday: DAY_NAMES[peakWeekday], conversation_starts: peakWeekdayCount },
    peak_month: { month: MONTH_NAMES[peakMonth - 1], month_number: peakMonth, conversation_starts: peakMonthCount },
    by_weekday: DAY_NAMES.map((day, i) => ({ day, count: wdMap[i] || 0 })),
    night_owl_score: {
      percentage: Math.round((nightCount / dated.length) * 1000) / 10,
      night_conversations: nightCount,
      dated_conversations: dated.length,
      window_utc: '22:00-04:59',
    },
    first_conversation_of_year: {
      id: first.id, title: first.title, product: first.product, created_at: iso(first.created_at),
    },
  };
}

export function statsFor(conversations, year = 'all') {
  if (year !== 'all') {
    conversations = conversations.filter((c) => c.created_at && String(c.created_at.getUTCFullYear()) === year);
  }

  const months = new Counter();
  const models = new Counter();
  const replyModels = new Counter();
  const replyResolved = new Counter();
  const roleCounts = new Counter();
  let undated = 0;
  let unknownModel = 0;
  let messageTotal = 0;
  let missingReplyModel = 0;

  for (const conv of conversations) {
    const messages = conv.messages;
    messageTotal += messages.length;
    const created = conv.created_at;
    if (created) months.inc(ym(created));
    else undated += 1;

    const model = conv.default_model;
    if (conv.product !== 'ChatGPT') {
      // Codex sessions are excluded from the default-model chart.
    } else if (!model || model === 'unknown') {
      unknownModel += 1;
    } else {
      models.inc(model);
    }

    for (const message of messages) {
      roleCounts.inc(message.role);
      if (conv.product === 'ChatGPT' && message.role === 'ChatGPT') {
        const label = message.model_slug || '';
        const resolved = message.resolved_model_slug || '';
        if (label) {
          replyModels.inc(label);
          replyResolved.inc(`${label}\u0000${resolved}`);
        } else {
          missingReplyModel += 1;
        }
      }
    }
  }

  const resolution = replyResolved.entries()
    .map(([key, count]) => {
      const [model, resolved] = key.split('\u0000');
      return { model, resolved_model: resolved || null, replies: count };
    })
    .sort((a, b) => (b.replies - a.replies)
      || a.model.localeCompare(b.model)
      || String(a.resolved_model).localeCompare(String(b.resolved_model)));

  return {
    conversations: conversations.length,
    messages: messageTotal,
    by_role: roleCounts.sortedObject(),
    by_start_month_utc: months.sortedObject(),
    by_default_model_chatgpt_only: models.objectByCount(),
    conversations_without_start_date: undated,
    conversations_with_unknown_default_model: unknownModel,
    assistant_replies_by_recorded_model: replyModels.objectByCount(),
    assistant_replies_without_recorded_model: missingReplyModel,
    assistant_reply_model_and_resolution: resolution,
    activity_patterns: activityStats(conversations),
  };
}

const clip = (text, max) => {
  const value = String(text || '').trim();
  return value.length > max ? `${value.slice(0, max - 1).trimEnd()}…` : value;
};

/** Evenly pick up to `count` items spread across a list. */
function sampleEven(list, count) {
  if (list.length <= count) return list;
  const out = [];
  const step = list.length / count;
  for (let i = 0; i < count; i += 1) out.push(list[Math.floor(i * step)]);
  return out;
}

export function buildHighlights(conversations) {
  let userMessages = 0;
  let assistantMessages = 0;
  let longestMessage = { chars: 0, title: null };
  const rows = [];
  const prompts = [];

  for (const conv of conversations) {
    let um = 0;
    let am = 0;
    for (const m of conv.messages) {
      if (m.role === 'user') {
        um += 1;
        const text = m.text || '';
        if (text.trim()) prompts.push({ title: conv.title, text, chars: text.length });
        if (text.length > longestMessage.chars) longestMessage = { chars: text.length, title: conv.title };
      } else {
        am += 1;
      }
    }
    userMessages += um;
    assistantMessages += am;
    rows.push({
      title: conv.title, product: conv.product, message_count: conv.messages.length,
      user_messages: um, created_at: iso(conv.created_at),
    });
  }

  const topConversations = [...rows].sort((a, b) => b.message_count - a.message_count).slice(0, 5);

  const dated = conversations.filter((c) => c.created_at).sort((a, b) => a.created_at - b.created_at);
  let firstPrompt = null;
  if (dated.length) {
    const first = dated[0];
    const text = first.messages.find((m) => m.role === 'user' && m.text)?.text || '';
    firstPrompt = {
      title: first.title, product: first.product,
      created_at: iso(first.created_at), text: clip(text, 800),
    };
  }

  // Longest prompts plus a spread of "other" prompts for the prompts pane.
  const ranked = prompts
    .map((p, i) => ({ ...p, i }))
    .sort((a, b) => b.chars - a.chars);
  const longestPrompts = ranked.slice(0, 5)
    .map((p) => ({ title: p.title, chars: p.chars, text: clip(p.text, 320) }));
  const used = new Set(ranked.slice(0, 5).map((p) => p.i));
  if (prompts.length) used.add(0);
  const otherPrompts = sampleEven(
    prompts.filter((_, i) => !used.has(i)), 6,
  ).map((p) => ({ title: p.title, chars: p.chars, text: clip(p.text, 220) }));

  const models = new Counter();
  for (const conv of conversations) {
    if (conv.product !== 'ChatGPT') continue;
    for (const m of conv.messages) {
      if (m.role === 'ChatGPT' && m.model_slug) models.inc(m.model_slug);
    }
  }
  let mostUsedModel = null;
  if (models.size) {
    const [name, count] = models.mostCommon()[0];
    const total = models.entries().reduce((sum, [, c]) => sum + c, 0);
    mostUsedModel = { model: name, replies: count, share: Math.round((count / Math.max(1, total)) * 1000) / 10 };
  }

  let spanDays = 0;
  if (dated.length) {
    const first = dated[0].created_at;
    const last = dated[dated.length - 1].created_at;
    spanDays = Math.floor((last - first) / 86400000) + 1;
  }

  return {
    user_messages: userMessages,
    assistant_messages: assistantMessages,
    top_conversations: topConversations,
    longest_message: longestMessage,
    first_prompt: firstPrompt,
    longest_prompts: longestPrompts,
    other_prompts: otherPrompts,
    most_used_model: mostUsedModel,
    span_days: spanDays,
  };
}

export function buildReport(conversations, year = 'latest') {
  const years = [...new Set(conversations.filter((c) => c.created_at).map((c) => String(c.created_at.getUTCFullYear())))]
    .sort((a, b) => (a < b ? 1 : a > b ? -1 : 0));
  // "latest" → the present year when we have data for it, otherwise the newest year available.
  const currentYear = String(new Date().getFullYear());
  const resolvedYear = year === 'latest'
    ? (years.includes(currentYear) ? currentYear : (years[0] ?? 'all'))
    : year;
  const filtered = resolvedYear === 'all'
    ? conversations
    : conversations.filter((c) => c.created_at && String(c.created_at.getUTCFullYear()) === resolvedYear);

  const statistics = statsFor(filtered, 'all');
  statistics.highlights = buildHighlights(filtered);

  return {
    generated_at: new Date().toISOString(),
    source: { available_years: years, filter_year: resolvedYear, conversations_parsed: conversations.length },
    local_statistics: statistics,
  };
}
