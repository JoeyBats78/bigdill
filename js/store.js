// Everything the person logs, kept on this phone.
const KEY = 'bigdill.v1';
const blank = () => ({ v: 1, foods: {}, log: {}, weights: {}, water: {}, goal: null, recent: [], saved: [], allergy: { on: false, set: '' }, kit: ['salt', 'pepper'], kown: [], at: {}, heard: '', list: { meals: [], own: [] }, wm: { items: {}, wait: '' }, mine: [], draft: null, books: [], cats: [], look: { size: 100, pg: 'cream' } });
export let db = read();
function read() { try { const d = JSON.parse(localStorage.getItem(KEY)); if (d && d.v === 1) return { ...blank(), ...d }; } catch {} return blank(); }
export function reload() { db = read(); }
export const hook = { saved() {} }; // told after every save
export function save() { try { localStorage.setItem(KEY, JSON.stringify(db)); hook.saved(); return true; } catch { return false; } }
export const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const toDate = k => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
export const shift = (k, n) => { const d = toDate(k); d.setDate(d.getDate() + n); return dayKey(d); };
export const dayNo = k => { const [y, m, d] = k.split('-').map(Number); return Date.UTC(y, m - 1, d) / 864e5; };
export function restore(text) {
  const d = JSON.parse(text);
  if (!d || d.app !== 'big-dill' || !d.data || d.data.v !== 1 || typeof d.data.log !== 'object' || typeof d.data.foods !== 'object' || ['mine', 'books', 'cats', 'kown'].some(k => d.data[k] && !Array.isArray(d.data[k]))) throw Error('not a Big Dill backup');
  for (const l of Object.values(d.data.log)) for (const e of l) if (!d.data.foods[e.k] || !(e.q > 0) || !(e.g > 0)) throw Error('damaged backup');
  const old = db; db = { ...blank(), ...d.data }; delete db.fam; if (!save()) { db = old; save(); throw Error('no room on this phone'); }
  return d.found && typeof d.found === 'object' ? d.found : {};
}
export const backup = found => JSON.stringify({ app: 'big-dill', made: new Date().toISOString(), data: db, ...(found ? { found } : {}) });

// Too big for localStorage, so kept in IndexedDB by book: the recipes found in imported books, and the book files themselves.
function shelf(name, store) {
  let idb; const open = () => idb ||= new Promise((a, b) => { const r = indexedDB.open(name, 1); r.onupgradeneeded = () => r.result.createObjectStore(store); r.onsuccess = () => a(r.result); r.onerror = () => { idb = null; b(r.error); }; });
  const run = async (mode, f) => { const t = (await open()).transaction(store, mode), q = f(t.objectStore(store)); return new Promise((a, b) => { t.oncomplete = () => a(q.result); t.onerror = t.onabort = () => b(t.error); }); };
  return { get: k => run('readonly', s => s.get(k)), set: (k, v) => run('readwrite', s => s.put(v, k)), del: k => run('readwrite', s => s.delete(k)) };
}
export const shelfFile = shelf('bigdill', 'found'), bookFile = shelf('bigdill-files', 'files'), bookPics = shelf('bigdill-pics', 'pics');
