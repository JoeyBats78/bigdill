// Recipes: finding them, allergies and kitchen amounts. No page code here, so it can be tested on its own.
export const ALLERGENS = { M: 'Milk', E: 'Eggs', F: 'Fish', S: 'Shellfish', T: 'Tree nuts', P: 'Peanuts', W: 'Wheat', Y: 'Soy', N: 'Sesame' };
export const TAGS = [['chicken', 'Chicken'], ['beef', 'Beef'], ['quick', 'Quick'], ['healthy', 'Healthy'], ['protein', 'High protein'], ['vegetarian', 'Vegetarian'], ['fish', 'Fish'], ['turkey', 'Turkey'], ['pork', 'Pork'], ['vegan', 'Vegan']];
const MEATS = ['chicken', 'beef', 'fish', 'turkey', 'pork'];
const names = s => [...s].map(x => ALLERGENS[x.toUpperCase()].toLowerCase());
export const list = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a.at(-1);
export const allergyText = (set, end = '') => list(names(set)) + end;
/** 'has' = an ingredient always contains it, 'check' = some brands do, '' = no ingredient is known to. */
export const risk = (r, avoid) => [...avoid].some(x => r.al.includes(x)) ? 'has' : [...avoid].some(x => r.chk.includes(x.toLowerCase())) ? 'check' : '';
/** Ingredients in this recipe whose label needs reading, with what to look for. */
export const labels = (data, r, avoid) => r.ing.map(([k]) => ({ n: data.ing[k].n, x: [...data.ing[k].al].filter(c => c !== c.toUpperCase() && avoid.includes(c.toUpperCase())).join('') })).filter(x => x.x);

const DULL = new Set('a an the and or of for with me my i want show find some something ideas idea recipe recipes meal meals make cook food please have like'.split(' '));
const stem = w => w.length > 3 ? w.replace(/ies$/, 'y').replace(/(sh|ch|x|o)es$/, '$1').replace(/([^s])s$/, '$1') : w;
export const words = q => q.toLowerCase().replace(/[^a-z0-9ñ ]+/g, ' ').split(' ').filter(w => w && !DULL.has(w)).map(stem);
const day = (id, seed) => { let h = 2166136261; for (const c of id + seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619); h ^= h >>> 15; return Math.imul(h, 2246822519) >>> 0; };
/** Matches in a fresh order each day (seed), best title match first when searching. */
export function find(data, { q = '', meal = '', tags = [], avoid = '', saved = null, seed = '' }) {
  const w = words(q), meats = tags.filter(t => MEATS.includes(t)), rest = tags.filter(t => !MEATS.includes(t)), out = []; let hid = 0;
  for (const r of data.recipes) {
    if (meal && !r.m.includes(meal) || meats.length && !meats.some(t => r.tags.includes(t)) || rest.some(t => !r.tags.includes(t)) || saved && !saved.includes(r.id)) continue;
    let score = 0;
    if (w.length) {
      const t = words(r.t), o = words([...r.tags, ...r.m, ...r.ing.map(i => data.ing[i[0]].n)].join(' '));
      const s = w.map(x => t.some(y => y.startsWith(x)) ? 2 : o.some(y => y.startsWith(x)) ? 1 : 0); if (s.includes(0)) continue; score = s.reduce((a, b) => a + b) + (t.at(-1).startsWith(w.at(-1)) ? .5 : 0); // "beef tacos" finds tacos before taco salad
    }
    if (risk(r, avoid) === 'has') { hid++; continue; }
    out.push([score, day(r.id, seed), r]);
  }
  return { hid, list: out.sort((a, b) => b[0] - a[0] || a[1] - b[1]).map(x => x[2]) };
}

// ---- amounts people can measure
const FR = [[0, ''], [1 / 8, '⅛'], [1 / 4, '¼'], [1 / 3, '⅓'], [1 / 2, '½'], [2 / 3, '⅔'], [3 / 4, '¾'], [1, '']];
export function frac(x) {
  if (x >= 10) return String(Math.round(x));
  let n = Math.floor(x), [v, s] = FR.reduce((a, b) => Math.abs(b[0] - (x - n)) < Math.abs(a[0] - (x - n)) ? b : a); if (v === 1) n++;
  return (n || !s ? n || (s ? '' : '⅛') : '') + s;
}
export const EACH = { deliturkey: 'slice', ham: 'slice', bacon: 'slice', cheddar: 'slice', swiss: 'slice', wwbread: 'slice', sourdough: 'slice', garlic: 'clove', celery: 'stalk' };
const TSP = { t: 1, T: 3, c: 48 };
export function amount([k, q, unit], times = 1) {
  let x = q * times, u = unit;
  if (TSP[u]) { const t = x * TSP[u]; u = t >= 12 - 1e-9 ? 'c' : t >= 3 - 1e-9 ? 'T' : 't'; if (unit === 'c' && t >= 48) u = 'c'; else if (unit !== 'c' && u === 'c' && Math.abs(t / 12 - Math.round(t / 12)) > .02 && Math.abs(t / 16 - Math.round(t / 16)) > .02) u = 'T'; x = t / TSP[u]; }
  if (u === 'oz' && x >= 16) { u = 'lb'; x /= 16; } else if (u === 'lb' && x < .99 && Math.abs(x * 4 - Math.round(x * 4)) > .02) { u = 'oz'; x = Math.round(x * 16); }
  const many = x > 1.06, f = frac(x);
  return u === 'c' ? `${f} cup${many ? 's' : ''}` : u === 'T' ? `${f} tbsp` : u === 't' ? `${f} tsp` : u === 'can' ? `${f} can${many ? 's' : ''}` : u === 'e' ? f + (EACH[k] ? ` ${EACH[k]}${many ? 's' : ''}` : '') : `${f} ${u}`;
}
/** A recipe as a food the log understands: one serving. The calories are in the key, so a corrected recipe never changes old days (r.v is when someone last changed their own). */
export const asFood = r => ({ key: `r${r.id}.${r.v || Math.round(r.per.cal)}`, name: r.t, brand: '', unit: 'serving', ss: 100, hh: '', per: r.per, src: 'recipe' });
