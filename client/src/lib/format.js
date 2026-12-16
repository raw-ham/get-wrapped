export const formatNumber = (n) => Number(n ?? 0).toLocaleString('en-US');

export const formatCompact = (n) => {
  const value = Number(n ?? 0);
  if (value < 1000) return String(value);
  if (value < 1_000_000) return `${(value / 1000).toFixed(value < 10_000 ? 1 : 0)}k`;
  return `${(value / 1_000_000).toFixed(1)}M`;
};

export const formatDate = (value) => {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-US', { day: 'numeric', month: 'long', year: 'numeric' });
};

export const titleCase = (value) =>
  String(value || '').replace(/[-_]/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());

/** Split a list into the top N plus a remainder for compact charts. */
export const topEntries = (objectMap, count) =>
  Object.entries(objectMap || {}).slice(0, count);
