// Everything the person logs, kept on this phone.
const KEY = 'bigdill.v1';
const blank = () => ({ v: 1, foods: {}, log: {}, weights: {}, water: {}, goal: null, recent: [], saved: [], allergy: { on: false, set: '' }, kit: ['salt', 'pepper'], list: { meals: [], own: [] }, wm: { items: {}, wait: '' }, mine: [], draft: null });
export let db = read();
function read() { try { const d = JSON.parse(localStorage.getItem(KEY)); if (d && d.v === 1) return { ...blank(), ...d }; } catch {} return blank(); }
export function reload() { db = read(); }
export function save() { try { localStorage.setItem(KEY, JSON.stringify(db)); return true; } catch { return false; } }
export const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const toDate = k => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
export const shift = (k, n) => { const d = toDate(k); d.setDate(d.getDate() + n); return dayKey(d); };
export const dayNo = k => { const [y, m, d] = k.split('-').map(Number); return Date.UTC(y, m - 1, d) / 864e5; };
export function restore(text) {
  const d = JSON.parse(text);
  if (!d || d.app !== 'big-dill' || !d.data || d.data.v !== 1 || typeof d.data.log !== 'object' || typeof d.data.foods !== 'object' || d.data.mine && !Array.isArray(d.data.mine)) throw Error('not a Big Dill backup');
  for (const l of Object.values(d.data.log)) for (const e of l) if (!d.data.foods[e.k] || !(e.q > 0) || !(e.g > 0)) throw Error('damaged backup');
  const old = db; db = { ...blank(), ...d.data }; if (!save()) { db = old; save(); throw Error('no room on this phone'); }
}
export const backup = () => JSON.stringify({ app: 'big-dill', made: new Date().toISOString(), data: db });
