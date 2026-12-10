/**
 * Pure helpers for the Tracking screens (no React, so node can test them).
 *
 * The API does not fix column names, so every table is built from the keys of
 * the rows it returned.
 */

/** { rows, total } from whatever the API sent: {rows,total}, a bare array, or a first array property. */
export function normaliseList(payload) {
  let rows = [];
  if (Array.isArray(payload)) rows = payload;
  else if (payload && typeof payload === 'object') {
    if (Array.isArray(payload.rows)) rows = payload.rows;
    else {
      const first = Object.values(payload).find((v) => Array.isArray(v));
      if (first) rows = first;
    }
  }
  const total = payload && typeof payload === 'object' && !Array.isArray(payload) && Number.isFinite(Number(payload.total))
    ? Number(payload.total)
    : null;
  return { rows, total };
}

/** "created_at" -> "Created at" */
export function humanizeKey(key) {
  const text = String(key).replace(/[_-]+/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2').trim();
  return text ? text[0].toUpperCase() + text.slice(1) : String(key);
}

const TIME_KEY = /(^|_)(at|time|date|seen|created|updated|sent|signed)(_|$)/i;
const LEAD_KEYS = ['created_at', 'updated_at', 'sent_at', 'last_seen', 'newest_at', 'name', 'title', 'term', 'email', 'phone', 'message', 'status'];
const TAIL_KEYS = /(^id$|_id$|^uuid$|token|metadata|payload|raw)/i;

/** Keys of the rows, in a readable order: time and name first, ids and blobs last. */
export function columnKeys(rows) {
  const seen = [];
  for (const row of (rows || []).slice(0, 50)) {
    if (!row || typeof row !== 'object') continue;
    for (const k of Object.keys(row)) if (!seen.includes(k)) seen.push(k);
  }
  const rank = (k) => {
    const lead = LEAD_KEYS.indexOf(k);
    if (lead !== -1) return lead;
    if (TAIL_KEYS.test(k)) return 1000;
    return 100;
  };
  return seen
    .map((k, i) => ({ k, i }))
    .sort((a, b) => rank(a.k) - rank(b.k) || a.i - b.i)
    .map((x) => x.k);
}

/** True for a key that holds a timestamp. */
export function isTimeKey(key, value) {
  if (!TIME_KEY.test(String(key))) return false;
  if (value === null || value === undefined || value === '') return true;
  return typeof value === 'string' && !Number.isNaN(Date.parse(value));
}

/** One summary row -> health. "silent" = a source that recorded nothing in 7 days. */
export function sourceHealth(row) {
  const total = Number(row?.total ?? 0);
  const last7 = Number(row?.last_7d ?? 0);
  const last30 = Number(row?.last_30d ?? 0);
  return { total, last7, last30, silent: !(last7 > 0), empty: !(total > 0) };
}

/** Rows whose table the API could not read still arrive; keep them and flag them. */
export function summaryRows(payload) {
  return normaliseList(payload).rows.map((row) => {
    const h = sourceHealth(row);
    return { ...row, __silent: h.silent, __empty: h.empty };
  });
}

/** 404/405 from the tracking routes means the API update has not shipped. */
export function notDeployed(error) {
  return Boolean(error) && (error.status === 404 || error.status === 405 || error.isMissingEndpoint === true);
}

/** Query for a list call. Dates are inclusive days; `to` is sent as given. */
export function listQuery({ limit, offset, q, from, to }) {
  return {
    limit,
    offset,
    q: q || undefined,
    from: from || undefined,
    to: to || undefined,
  };
}

/** Group messages of a conversation into a transcript the drawer can print. */
export function transcriptLines(detail) {
  const messages = Array.isArray(detail?.messages) ? detail.messages : [];
  return messages.map((m) => ({
    role: String(m.role || m.sender || m.direction || m.from || 'unknown'),
    text: String(m.content ?? m.message ?? m.text ?? m.body ?? ''),
    at: m.created_at || m.sent_at || m.timestamp || null,
  }));
}
