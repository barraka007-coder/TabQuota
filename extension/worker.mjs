import { DEFAULTS, HISTORY_LIMIT, normalizeSettings, plan, isPaused, tabUrl, protectedTab } from './core.mjs';

const KEY = 'settings', HISTORY = 'history', ACTIVITY = 'activity';
const ALARM = 'tabquota-recheck';
let chain = Promise.resolve();
let timer;
function serial(task) {
  const result = chain.then(task);
  chain = result.catch(e => console.error('TabQuota:', e));
  return result;
}
async function settings() {
  const data = await chrome.storage.local.get(KEY);
  return normalizeSettings(data[KEY] || DEFAULTS);
}
async function tabs() {
  return (await chrome.tabs.query({windowType:'normal'})).filter(t => !t.incognito);
}
async function activity() { return (await chrome.storage.session.get(ACTIVITY))[ACTIVITY] || {}; }
async function touch(ids) {
  if (!ids.length) return;
  const a = await activity();
  for (const id of ids) a[id] = Date.now();
  await chrome.storage.session.set({[ACTIVITY]:a});
}
async function cleanActivity(current) {
  const a = await activity(), live = new Set(current.map(t => String(t.id)));
  for (const id of Object.keys(a)) if (!live.has(id)) delete a[id];
  await chrome.storage.session.set({[ACTIVITY]:a});
  return a;
}
async function ensureAlarm() {
  if (!(await chrome.alarms.get(ALARM))) await chrome.alarms.create(ALARM, {periodInMinutes:1});
}
function schedule(delay = 700) {
  // Coalesce bursts (including startup/session restore), with an alarm as a
  // fallback if Chrome suspends the MV3 worker before the timer fires.
  clearTimeout(timer);
  timer = setTimeout(() => serial(enforce).catch(console.error), delay);
}
async function history() { return (await chrome.storage.local.get(HISTORY))[HISTORY] || []; }
async function updateBadge(s, p) {
  const paused = isPaused(s);
  await chrome.action.setBadgeText({text:paused ? 'II' : p.excess ? String(Math.min(999,p.excess)) : ''});
  await chrome.action.setBadgeBackgroundColor({color:paused ? '#64748b' : '#c2410c'});
}
async function enforce() {
  const s = await settings();
  let current = await tabs();
  const a = await cleanActivity(current);
  const excluded = new Set();
  if (!isPaused(s)) {
    // Re-query before EACH closure: tab state can change while async APIs run.
    while (true) {
      current = await tabs();
      const p = plan(current,s,a,excluded);
      const candidate = p.candidates[0];
      if (!candidate) break;
      try {
        const latest = await chrome.tabs.get(candidate.id);
        if (protectedTab(latest,s) || tabUrl(latest) !== tabUrl(candidate) ||
            (latest.lastAccessed || 0) > (candidate.lastAccessed || 0)) continue;
        // Don't close a tab if the user has manually brought the count down.
        const fresh = await tabs();
        if (plan(fresh,s,a,excluded).candidates[0]?.id !== candidate.id) continue;
        const entry = { id: crypto.randomUUID(), title:latest.title || tabUrl(latest),
          url:tabUrl(latest), windowId:latest.windowId, index:latest.index,
          pinned:!!latest.pinned, closedAt:Date.now() };
        await chrome.tabs.remove(candidate.id);
        const h = await history();
        await chrome.storage.local.set({[HISTORY]:[entry,...h].slice(0,HISTORY_LIMIT)});
      } catch (e) { console.warn('TabQuota: closure skipped or history write failed',e); }
      finally { excluded.add(candidate.id); }
      // Yield to Chrome so changes in focus/activation are reflected in queries.
      await new Promise(resolve => setTimeout(resolve,30));
    }
  }
  const p = plan(await tabs(),s,a);
  await updateBadge(s,p);
}
function event(task, delay) {
  serial(async () => { await ensureAlarm(); await task?.(); schedule(delay); }).catch(console.error);
}
chrome.runtime.onInstalled.addListener(() => event(null,1500));
chrome.runtime.onStartup.addListener(() => event(null,3000));
chrome.tabs.onCreated.addListener(t => event(() => touch([t.id])));
chrome.tabs.onActivated.addListener(info => event(() => touch([info.tabId])));
chrome.tabs.onRemoved.addListener(() => event());
chrome.tabs.onAttached.addListener(() => event());
chrome.tabs.onDetached.addListener(() => event());
chrome.tabs.onReplaced.addListener(id => event(() => touch([id])));
chrome.tabs.onUpdated.addListener((id, change) => {
  if ('pinned' in change || 'audible' in change || 'url' in change || change.status === 'complete') event();
});
chrome.windows.onFocusChanged.addListener(id => {
  if (id !== chrome.windows.WINDOW_ID_NONE) event(async () => {
    const active = await chrome.tabs.query({windowId:id, active:true});
    await touch(active.map(t=>t.id));
  });
});
chrome.alarms.onAlarm.addListener(alarm => { if (alarm.name === ALARM) event(null,0); });

async function state() {
  const s = await settings();
  const all = await tabs();
  const p = plan(all,s,await activity());
  const windows = {};
  for (const t of all) windows[t.windowId] = (windows[t.windowId] || 0) + 1;
  return {settings:s, history:await history(), count:p.count, excess:p.excess, blocked:p.blocked, windows};
}
async function restore(id) {
  const h = await history();
  const entry = h.find(x => x.id === id);
  if (!entry) throw new Error('History entry not found');
  let target;
  try {
    const w = await chrome.windows.get(entry.windowId);
    if (w.type === 'normal' && !w.incognito) target = w.id;
  } catch {}
  const params = {url:entry.url, active:true, pinned:entry.pinned};
  if (target != null) {
    params.windowId = target;
    const inWindow = await chrome.tabs.query({windowId:target});
    params.index = Math.min(entry.index,inWindow.length);
  }
  const t = await chrome.tabs.create(params);
  await touch([t.id]);
  if (t.windowId != null) {
    try { await chrome.windows.update(t.windowId,{focused:true}); } catch {}
  }
  await chrome.storage.local.set({[HISTORY]:h.filter(x=>x.id !== id)});
}
chrome.runtime.onMessage.addListener((msg,sender,sendResponse) => {
  if (sender.id !== chrome.runtime.id || !msg || !['state','save','pause','resume','restore','clear'].includes(msg.type)) return false;
  serial(async () => {
    await ensureAlarm();
    if (msg.type === 'save') {
      const current = await settings();
      await chrome.storage.local.set({[KEY]:normalizeSettings({...current,...msg.settings})});
    }
    if (msg.type === 'pause' || msg.type === 'resume') {
      const s = await settings();
      s.pauseUntil = msg.type === 'pause' ? Date.now()+30*60*1000 : 0;
      await chrome.storage.local.set({[KEY]:s});
    }
    if (msg.type === 'restore') await restore(msg.id);
    if (msg.type === 'clear') await chrome.storage.local.set({[HISTORY]:[]});
    if (msg.type !== 'state') schedule();
    return await state();
  }).then(data=>sendResponse({ok:true,data}),e=>sendResponse({ok:false,error:String(e.message || e)}));
  return true;
});
ensureAlarm().catch(console.error);
