// Family sharing: the kitchen, shopping list, own recipes and cookbooks, kept the same on every phone that joined.
// Each shared thing has a key ("k/garlic", "m/my-abc"). A phone remembers a fingerprint of what it last agreed on, sends what differs, and gets what changed since.
// The food log, foods, weight, water, goal, favorites and allergies are never part of it.
import { db, save, hook } from './store.js';
export const HOST = 'https://xkktsdgemuxbosiutkfh.supabase.co', KEY = 'sb_publishable_8lC7pYOtcNeZhvIHPyQMXw_-GfCqjkv'; // the public key: it can only call the functions in supabase/family.sql
const STORE = 'bigdill.fam', PLACES = ['fridge', 'freezer', 'pantry'], MEALS = ['breakfast', 'lunch', 'dinner', 'snack'];

// ---- the shared part of what is saved, as { key: text }
const canon = v => JSON.stringify(v, (k, x) => x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map(k => [k, x[k]])) : x);
export function flat(d) {
  const o = {}, put = (k, v) => { if (k.length <= 240) o[k] = canon(v); }, L = d.list || {};
  for (const k of d.kit) put('k/' + k, 1); for (const x of d.kown) put('o/' + x.id, x); for (const [k, p] of Object.entries(d.at)) put('a/' + k, p); for (const r of d.mine) put('m/' + r.id, r);
  for (const b of d.books) if (!b.solo) put('b/' + b.id, { id: b.id, t: b.t, by: b.by, cat: b.cat, c: b.c, f: b.kept || b.file ? (b.file || 0) + 1 : b.f, pic: (b.pic || '').length < 2e5 ? b.pic : '', cov: b.cov });
  for (const m of L.meals || []) put('lm/' + m.id, m); for (const x of L.own || []) put('lo/' + x.id, x); for (const k of L.again || []) put('la/' + k, 1); for (const [k, n] of Object.entries(L.q || {})) put('lq/' + k, n);
  return o;
}
export function mark(s) { let a = 0xdeadbeef, b = 0x41c6ce57; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); } a = Math.imul(a ^ a >>> 16, 2246822507) ^ Math.imul(b ^ b >>> 13, 3266489909); b = Math.imul(b ^ b >>> 16, 2246822507) ^ Math.imul(a ^ a >>> 13, 3266489909); return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36); }

// ---- what another phone sent is checked before it is used
const str = (s, n) => typeof s === 'string' ? s.slice(0, n) : '', okId = s => typeof s === 'string' && /^[\w-]{1,60}$/.test(s), int = (n, hi) => Number.isFinite(+n) && n !== null && n !== '' && +n >= 0 && +n <= hi ? +n : null, web = s => { try { const u = new URL(s); return /^https?:$/.test(u.protocol) && !u.username ? u.href : ''; } catch { return ''; } };
const ownItem = v => v && typeof v.id === 'string' && str(v.t, 200) ? { id: v.id.slice(0, 200), t: str(v.t, 200), p: PLACES.includes(v.p) ? v.p : 'pantry', ...(typeof v.k === 'string' ? { k: v.k.slice(0, 200) } : {}) } : null;
const line = l => { if (!l || typeof l.name !== 'string' || !l.name) return null; const o = {}; for (const [k, v] of Object.entries(l)) if (['raw', 'name', 'k'].includes(k) && typeof v === 'string') o[k] = v.slice(0, 300); else if (k === 'u' && /^[\w. ]{0,14}$/.test(v)) o[k] = v; else if (/^\w{1,12}$/.test(k) && !['raw', 'name', 'k', 'u'].includes(k) && (v === null || typeof v === 'boolean' || Number.isFinite(v))) o[k] = v; if (!('u' in o)) o.u = null; if (l.f && typeof l.f === 'object' && typeof l.f.key === 'string' && typeof l.f.name === 'string' && l.f.per && typeof l.f.per === 'object') o.f = { ...l.f, per: Object.fromEntries(Object.entries(l.f.per).map(([k, v]) => [k, typeof v === 'number' ? v : null])) }; return o; };
export const okRecipe = r => { if (!r || !okId(r.id) || !str(r.t, 200) || !Array.isArray(r.lines) || !(+r.n >= 1 && +r.n <= 60)) return null; const src = int(r.src, 1e5), at = int(r.at, 1e5), lines = r.lines.slice(0, 200).map(line).filter(Boolean); return { id: r.id, v: str(r.v, 40), t: str(r.t, 200), link: r.link ? web(r.link) : '', m: MEALS.filter(m => Array.isArray(r.m) && r.m.includes(m)), min: int(r.min, 1e4), n: Math.round(+r.n), kids: !!r.kids, said: int(r.said, 1e5), lines, steps: (Array.isArray(r.steps) ? r.steps : []).slice(0, 100).map(s => str(s, 3000)).filter(Boolean), ...(okId(r.book) ? { book: r.book, page: str(r.page, 12), ...(src != null ? { src } : {}), ...(at ? { at } : {}) } : {}) }; };
const okBook = b => b && okId(b.id) && str(b.t, 200) ? { id: b.id, t: str(b.t, 200), by: str(b.by, 100), cat: str(b.cat, 60), c: Math.round(int(b.c, 1e6) || 0), ...(int(b.f, 1e5) ? { f: int(b.f, 1e5) } : {}), pic: /^data:image\/(?:webp|jpeg|png);base64,[\w+/=]+$/.test(b.pic || '') ? b.pic : '', ...(b.cov === 'own' || b.cov === 'book' ? { cov: b.cov } : {}) } : null;

const swap = (l, id, x, top) => { const i = l.findIndex(y => y.id === id); if (!x) return l.filter(y => y.id !== id); if (i >= 0) return l.map((y, j) => j === i ? x : y); return top ? [x, ...l] : [...l, x]; };
/** One change from another phone. v is null when it was deleted. A cookbook whose file is on this phone is never taken away; it just stops being shared. */
export function take(d, key, v) {
  const i = key.indexOf('/'), kind = key.slice(0, i), id = key.slice(i + 1), L = d.list, set = (l, on) => { l = (l || []).filter(x => x !== id); return on ? [...l, id] : l; }; if (!id || id === '__proto__') return;
  if (kind === 'k') d.kit = set(d.kit, v); if (kind === 'la') L.again = set(L.again, v);
  if (kind === 'a') { if (PLACES.includes(v)) d.at[id] = v; else delete d.at[id]; }
  if (kind === 'lq') { const n = int(v, 20); if (n) (L.q ||= {})[id] = n; else if (L.q) delete L.q[id]; }
  if (kind === 'o') { const x = v && ownItem(v); if (!v || x?.id === id) d.kown = swap(d.kown, id, x); }
  if (kind === 'm') { const x = v && okRecipe(v); if (!v || x?.id === id) d.mine = swap(d.mine, id, x, true); }
  if (kind === 'lm') { if (!v || okId(id) && v.id === id && int(v.n, 60)) L.meals = swap(L.meals, id, v && { id, n: int(v.n, 60) }); }
  if (kind === 'lo') { const kit = v && v.kit && ownItem(v.kit); if (!v || str(v.t, 200) && v.id === id) L.own = swap(L.own, id, v && { id, t: str(v.t, 200), got: !!v.got, ...(kit ? { kit } : {}) }); }
  if (kind === 'b') {
    const old = d.books.find(b => b.id === id), x = v && okBook(v); if (old?.solo) return;
    if (!v) d.books = old && (old.kept || old.file) ? d.books.map(b => b === old ? { ...b, solo: 1 } : b) : d.books.filter(b => b.id !== id);
    else if (x?.id === id) d.books = swap(d.books, id, old ? { ...old, ...x } : { ...x, from: 1 });
    for (const b of d.books) if (b.cat && !d.cats.includes(b.cat)) d.cats.push(b.cat); d.cats = d.cats.filter(c => d.books.some(b => b.cat === c));
  }
}

// ---- one shelf from two phones. Nothing stored changes: this only decides what this phone shows.
const plain = t => String(t || '').toLowerCase().normalize('NFKD').replace(/\p{M}/gu, '').replace(/&/g, ' and ').replace(/[^\p{L}\p{N}]+/gu, ' ').trim().replace(/^(?:the|a|an) /, '');
/** The same title. A subtitle may be missing from one of them, but "Simple" and "Simple Too" are two books. */
export function sameBook(a, b) { const x = String(a.t), y = String(b.t), cut = /\s*(?::| [-–—] |\().*$/, hx = x.replace(cut, ''), hy = y.replace(cut, ''); return !!plain(x) && (plain(x) === plain(y) || (hx === x || hy === y) && plain(hx).length > 3 && plain(hx) === plain(hy)); }
const theirs = b => b.from && !b.kept;
export const twin = (books, b) => books.find(x => x !== b && !theirs(x) && sameBook(x, b));
/** A book from another phone is left off the shelf when it can't be opened here (its file is on that phone) or when this phone has the same one. */
export const hidden = (books, b) => !!(theirs(b) && (b.f || b.cov === 'book' || twin(books, b)));
/** Own recipes as this phone shows them: one from a hidden book moves to this phone's copy, or stands on its own with the book's name. */
export function placed(d) {
  const at = new Map(); for (const b of d.books) if (hidden(d.books, b)) at.set(b.id, [b, twin(d.books, b)]); if (!at.size) return d.mine;
  return d.mine.map(r => {
    if (!at.has(r.book)) return r; const [b, t] = at.get(r.book); if (!t) return { ...r, book: '', src: undefined, at: undefined, was: b.t };
    const same = b.f && b.f === (t.file || 0) + 1; // the same file has the same recipes in the same order. If not, or not known yet, its page is looked up by name.
    return { ...r, book: t.id, ...(same ? {} : { src: undefined, at: undefined, ...(t.kept ? { seek: r.t } : {}) }), theirs: true, ...(d.mine.some(x => x.book === t.id && plain(x.t) === plain(r.t)) ? { dup: true } : {}) };
  });
}
export const sameName = (a, b) => plain(a) === plain(b);

// ---- keeping phones the same
export const fam = { on: false, phones: 1, link: false, err: '', last: 0 };
const read = () => { try { const s = JSON.parse(localStorage.getItem(STORE)); return s?.t ? s : null; } catch { return null; } }, write = s => { try { s ? localStorage.setItem(STORE, JSON.stringify(s)) : localStorage.removeItem(STORE); } catch {} };
const key = n => btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(n)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '');
async function call(fn, body) {
  const c = new AbortController(), t = setTimeout(() => c.abort(), 25000); try { const r = await fetch(`${HOST}/rest/v1/rpc/${fn}`, { method: 'POST', headers: { apikey: KEY, 'content-type': 'application/json' }, body: JSON.stringify(body), signal: c.signal, cache: 'no-store' }); if (!r.ok) throw Error(/family is full/.test(await r.text()) ? 'full' : 'net'); return await r.json(); }
  catch (e) { throw e.message === 'full' ? e : Error('net'); } finally { clearTimeout(t); }
}
let app = { hold: () => false, changed() {}, status() {}, ended() {} }, busy = null, again = false, timer, mine = false;
const show = () => { const s = read(); fam.on = !!s; if (s) { fam.phones = s.phones || 1; fam.link = !!s.link; } app.status(); };
/** The rows to send: what this phone has that differs from what was last agreed. */
export function diff(now, base) { const out = []; for (const k in now) if (base[k] !== mark(now[k])) out.push({ k, v: now[k] }); for (const k in base) if (!(k in now)) out.push({ k, v: null }); return out; }
async function round(s) {
  const first = db.fam !== s.id; if (first) { s.rev = 0; s.base = {}; } // just joined, or a backup was loaded: take what the family has, then add what is only here
  const before = flat(db), all = first ? [] : diff(before, s.base), set = []; let size = 0; for (const x of all) { size += (x.v || '').length; if (set.length && (size > 1e6 || set.length >= 300)) break; set.push(x); }
  const r = await call('fam_sync', { p_token: s.t, p_since: s.rev, p_set: set }); if (read()?.id !== s.id) return false;
  if (r.error === 'gone') { write(null); show(); app.ended(); return false; } if (r.error || !Array.isArray(r.rows)) throw Error('net');
  if (app.hold()) { for (const x of set) if (x.v === null) delete s.base[x.k]; else s.base[x.k] = mark(x.v); write(s); again = true; return false; } // someone may still tap Undo, which puts back what was here before: take in changes after that
  const old = structuredClone(db);
  if (first && !db.kown.length && db.kit.length === 2 && db.kit.includes('salt') && db.kit.includes('pepper') && r.rows.some(x => x.v)) { old.kit = db.kit; db.kit = []; delete before['k/salt']; delete before['k/pepper']; } // the starting kitchen isn't something they said they have
  const now = flat(db), sent = new Map(set.map(x => [x.k, x.v])); let got = false; const seen = [];
  for (const { k, v } of r.rows.sort((a, b) => a.k < b.k ? -1 : 1)) {
    if (first && v === null) continue; if (now[k] !== before[k]) { if (v === null) delete s.base[k]; else s.base[k] = mark(v); continue; } // changed here while asking: this phone's goes next
    if (v !== (now[k] ?? null)) { try { take(db, k, v === null ? null : JSON.parse(v)); got = true; } catch (e) { console.warn('shared item skipped', k); } } seen.push(k);
  }
  const then = got || first ? flat(db) : now; for (const k of seen) if (k in then) s.base[k] = mark(then[k]); else delete s.base[k];
  for (const [k, v] of sent) if (!seen.includes(k) && now[k] === before[k]) { if (v === null) delete s.base[k]; else s.base[k] = mark(v); }
  db.fam = s.id; if (got || first) { mine = true; const ok = save(); mine = false; if (!ok) { for (const k in db) if (!(k in old)) delete db[k]; Object.assign(db, old); throw Error('room'); } }
  Object.assign(s, { rev: r.rev, phones: r.phones, link: r.link }); write(s); if (got) app.changed(); return first || all.length > set.length;
}
export function sync() {
  clearTimeout(timer); if (busy) { again = true; return busy; } const s = read(); if (!s || !navigator.onLine) { show(); return Promise.resolve(); } if (app.hold()) { timer = setTimeout(sync, 1500); return Promise.resolve(); }
  return busy = (async () => { try { for (let i = 0; i < 60 && await round(s); i++); fam.err = ''; fam.last = Date.now(); } catch (e) { fam.err = e.message; } finally { busy = null; show(); if (again) { again = false; timer = setTimeout(sync, 1000); } } })();
}
const enter = () => { const id = key(9); return { id, t: key(32), rev: 0, base: {} }; };
const WHY = { link: 'That link has ended. Ask for a new one.', many: 'Eight phones are already sharing.', full: 'Sharing is full right now.', net: 'Couldn’t connect. Try again in a moment.' }, need = r => { if (!r.ok) throw Error(r.error || 'net'); }, tell = e => WHY[e.message] || WHY.net;
export async function start() { const s = enter(); need(await call('fam_new', { p_token: s.t })); write(s); show(); await sync(); }
export async function join(code) { const s = enter(); need(await call('fam_join', { p_invite: code, p_token: s.t })); write(s); show(); await sync(); }
export async function invite(on = true) { const s = read(), c = on ? key(18) : null; need(await call('fam_invite', { p_token: s.t, p_invite: c })); const n = read(); if (n) { n.link = on; write(n); } show(); return c && `${location.origin}${location.pathname}#join/${c}`; }
export async function only() { need(await call('fam_only', { p_token: read().t })); await sync(); }
export async function quit() { need(await call('fam_leave', { p_token: read().t })); write(null); show(); }
export const why = tell, codeIn = t => (String(t).match(/#join\/([\w-]{20,100})/) || String(t).trim().match(/^([\w-]{20,100})$/) || [])[1] || '';
export function begin(a) {
  app = { ...app, ...a }; show(); hook.saved = () => { if (!mine && fam.on) { clearTimeout(timer); timer = setTimeout(sync, 1200); } }; sync();
  addEventListener('online', sync); addEventListener('offline', () => app.status()); document.addEventListener('visibilitychange', () => { if (!document.hidden) sync(); }); setInterval(() => { if (!document.hidden && fam.on) sync(); }, 12000);
}
