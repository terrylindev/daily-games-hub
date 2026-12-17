import { isIP } from 'node:net';

// Category ids from lib/games-data.ts.
export const CATEGORIES = ['word', 'geography', 'music', 'movies', 'gaming', 'sports', 'math', 'other'];

export const normalizeUrl = (url) =>
  url.toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/\/+$/, '');

export function isPublicHttps(url) {
  let u;
  try { u = new URL(url); } catch { return false; }
  const host = u.hostname.replace(/^\[|\]$/g, '');
  return u.protocol === 'https:' && !isIP(host) && host.includes('.') &&
    !/\.(local|internal|localhost)$/.test(host);
}

export function staticCheck(s) {
  if (!s.name || !s.url || !s.category || !s.description) return 'missing_fields';
  return isPublicHttps(s.url) ? null : 'invalid_url';
}

export function findOlderDuplicate(item, all) {
  const key = normalizeUrl(item.suggestion.url);
  const older = all.find((o) => o.number < item.number && normalizeUrl(o.suggestion.url) === key);
  return older ? older.number : null;
}

const words = (text) => new Set(text.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 2));

export function overlap(a, b) {
  const x = words(a), y = words(b);
  const shared = [...x].filter((w) => y.has(w)).length;
  const union = x.size + y.size - shared;
  return union === 0 ? 0 : shared / union;
}

// Returns the issue number of the most similar description on a different URL, or null.
export function findLookalike(item, all, threshold = 0.5) {
  let best = null, bestScore = threshold;
  for (const o of all) {
    if (o.number === item.number) continue;
    if (normalizeUrl(o.suggestion.url) === normalizeUrl(item.suggestion.url)) continue;
    const score = overlap(item.suggestion.description, o.suggestion.description);
    if (score >= bestScore) { best = o.number; bestScore = score; }
  }
  return best;
}

const BLOCK_PAGE = /just a moment|verify you are human|captcha|access denied/i;

// 'dead_link' = provable rejection, 'review' = a person must look, null = page is usable.
export function classifyRender(r) {
  if (r.outcome === 'dns' || r.status === 404 || r.status === 410) return 'dead_link';
  if (r.outcome !== 'ok' || r.status >= 400) return 'review';
  if (BLOCK_PAGE.test(`${r.title} ${r.text.slice(0, 500)}`)) return 'review';
  return null;
}

// true = already on the site, false = not on the site, null = the site did not answer.
// Reads existingGame only: "exists" is always true, because the suggestion is in pending_games.
export async function siteDuplicate(siteUrl, s, fetchFn = fetch) {
  try {
    const res = await fetchFn(`${siteUrl}/api/check-game-exists`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name: s.name, url: s.url }),
    });
    if (!res.ok) return null;
    return Boolean((await res.json()).existingGame);
  } catch { return null; }
}
