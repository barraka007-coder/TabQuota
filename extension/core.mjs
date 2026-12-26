export const DEFAULTS = Object.freeze({
  enabled: true, limit: 20, scope: 'global', protectPinned: true,
  protectAudible: true, domains: [], pauseUntil: 0, language: 'auto'
});
export const HISTORY_LIMIT = 100;
export function domain(value) {
  const raw = String(value).trim().toLowerCase();
  if (!raw) return '';
  try {
    const url = new URL(raw.includes('://') ? raw : 'https://' + raw);
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) return '';
    return url.hostname.replace(/\.$/, '').replace(/^\*\./, '');
  } catch { return ''; }
}
export function normalizeSettings(input = {}) {
  const n = Number(input.limit);
  return {
    enabled: input.enabled !== false,
    limit: Number.isInteger(n) && n >= 1 && n <= 999 ? n : DEFAULTS.limit,
    scope: input.scope === 'window' ? 'window' : 'global',
    protectPinned: input.protectPinned !== false,
    protectAudible: input.protectAudible !== false,
    domains: [...new Set((Array.isArray(input.domains) ? input.domains : []).map(domain).filter(Boolean))].slice(0, 500),
    pauseUntil: Number.isFinite(input.pauseUntil) ? Math.max(0, input.pauseUntil) : 0,
    language: ['cs','en'].includes(input.language) ? input.language : 'auto'
  };
}
export function isPaused(s, now = Date.now()) { return !s.enabled || s.pauseUntil > now; }
export function tabUrl(t) { return t.pendingUrl || t.url || ''; }
export function restorable(t) {
  try { return ['http:', 'https:', 'file:', 'chrome:', 'about:'].includes(new URL(tabUrl(t)).protocol); }
  catch { return false; }
}
export function protectedTab(t, s) {
  if (t.active || t.incognito || t.id == null || !restorable(t)) return true;
  if (s.protectPinned && t.pinned) return true;
  if (s.protectAudible && t.audible) return true;
  // A tab may be navigating: protect its current AND destination host.
  for (const address of [t.url, t.pendingUrl]) {
    const host = domain(address || '');
    if (host && s.domains.some(d => host === d || host.endsWith('.' + d))) return true;
  }
  return false;
}
export function usedAt(t, activity = {}) {
  return Math.max(Number(t.lastAccessed) || 0, Number(activity[t.id]) || 0);
}
export function plan(tabs, s, activity = {}, excluded = new Set(), now = Date.now()) {
  const groups = new Map();
  for (const t of tabs.filter(t => !t.incognito)) {
    const k = s.scope === 'window' ? t.windowId : 'global';
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(t);
  }
  const candidates = [];
  let excess = 0, blocked = 0;
  for (const list of groups.values()) {
    const over = Math.max(0, list.length - s.limit);
    excess += over;
    const eligible = list.filter(t => !protectedTab(t, s) && !excluded.has(t.id))
      .sort((a,b) => usedAt(a,activity) - usedAt(b,activity) || a.id-b.id);
    blocked += Math.max(0, over - eligible.length);
    candidates.push(...eligible.slice(0, over));
  }
  candidates.sort((a,b) => usedAt(a,activity)-usedAt(b,activity) || a.id-b.id);
  return { candidates: isPaused(s, now) ? [] : candidates, excess, blocked, count: tabs.filter(t => !t.incognito).length };
}
