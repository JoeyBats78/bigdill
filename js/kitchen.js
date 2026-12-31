// What you have, what you can make with it, and what's left to buy. No page code here.
import { words, risk, frac, EACH } from './recipes.js';
import { amountText, toks, LOOK, lexicon as lexicon1 } from './mine.js';
import { STAPLES, BRANDS } from './staples.js';
export const AISLES = [['Produce', 'var(--l)'], ['Meat and fish', '#FFD9CF'], ['Dairy and eggs', '#E8DDFF'], ['Bakery', '#FFEFB0'], ['Frozen', '#D3EEFF'], ['Pantry', '#FFEFB0'], ['Spices', '#FFD9CF'], ['Other', '#fff']];
export const BASICS = 'salt pepper oliveoil canola butter garlic onion honey brownsugar flour cornstarch soy dijon ketchup chilipow cumin paprika oregano garlicpow cinnamon'.split(' ');
// Things that stand in for each other without adding a main allergen or needing a hotter safe temperature
// (so never ground turkey for beef: those steps say 160°F and turkey needs 165°F).
const SWAPS = ['chxbreast chxthigh', 'flank sirloin', 'cod tilapia mahi', 'salmon trout', 'mushroom shiitake', 'zucchini yellowsquash', 'raisins cranberries', 'walnuts pecans', 'peach nectarine', 'wwbread sourdough whitebread', 'mozz provolone', 'salsa salsaverde', 'olives greenolives', 'flakes cayenne', 'sugar brownsugar', 'brownrice whiterice', 'pasta wwpasta', 'onion redonion shallot', 'redpepper greenpepper', 'tomato cherry', 'crushed diced', 'oliveoil canola vegoil avocadooil', 'blackbeans kidney whitebeans pinto', 'blueberries frozenberries strawberries raspberries', 'chxbroth vegbroth beefbroth fullchxbroth fullbeefbroth', 'cider redvin ricevin', 'cheddar jack colbyjack mexcheese', 'honey maple', 'romaine greens', 'cabbage redcabbage napa', 'spinach kale chard', 'lemon lime', 'flourtort pita whitepita', 'greek sourcream fullgreek lowgreek fullsour yogurt', 'soy fullsoy', 'mayo fullmayo', 'milk wholemilk onemilk skimmilk', 'creamch fullcreamch', 'ricotta fullricotta', 'cottage fullcottage', 'butter unsalted', 'gbeef beef80 beef85 beef93 beef95', 'gturkey turkey85 turkey99', 'bun whitebun', 'bagel whitebagel', 'muffin whitemuffin', 'crumbs panko', 'tuna tunaoil'].map(s => s.split(' '));
const group = {}; SWAPS.forEach(g => g.forEach(k => group[k] = g));

// ---- naming what you have
const ALSO = { gpork: 'mince', glamb: 'mince', gchx: 'mince', gturkey: 'mince', chuck: 'pot stew', porkshould: 'butt', rotis: 'cooked leftover', kielbasa: 'polish', trout: 'fish', mahi: 'fish', cansalmon: 'fish', sardines: 'fish', scallops: 'shellfish', crab: 'crabmeat', provolone: 'cheese', blue: 'cheese gorgonzola', halfhalf: 'cream halfandhalf', grits: 'polenta corn', orzo: 'pasta', soba: 'buckwheat', wonton: 'dumpling', chard: 'green', collards: 'green', snowpeas: 'sugar snap', portobello: 'portabella', napa: 'chinese', flakes: 'chili crushed', hotsauce: 'tabasco frank', oj: 'oj', clementine: 'mandarin tangerine', tsausage: 'breakfast', cheddar: 'cheese', mozz: 'cheese', jack: 'cheese', swiss: 'cheese', parm: 'cheese', feta: 'cheese', goat: 'cheese', oats: 'oatmeal', gbeef: 'hamburger mince burger', wwbread: 'toast', shrimp: 'prawn', scallion: 'scallion spring', cilantro: 'coriander', chickpeas: 'garbanzo', sausage: 'pork', porktend: 'loin', flank: 'beef', sirloin: 'beef', pb: 'pb', greens: 'lettuce', chips: 'corn', popcorn: 'corn', bbq: 'bbq', cod: 'fish', tilapia: 'fish', salmon: 'fish', tuna: 'fish', paste: 'puree', zucchini: 'courgette', kidney: 'red', paprika: 'paprika', marinara: 'pasta spaghetti tomato', pasta: 'spaghetti macaroni penne noodle', wwpasta: 'spaghetti macaroni penne', crumbs: 'bread', chiles: 'chili', oliveoil: 'cooking', canola: 'vegetable cooking', frozenberries: 'berry', blueberries: 'berry', strawberries: 'berry', raspberries: 'berry', milk: 'whole skim', bun: 'hamburger', darkchoc: 'chip' };
// What one plain word means when several things share it.
const PLAIN = { chicken: 'chxbreast', beef: 'gbeef', turkey: 'gturkey', pork: 'porkchop', lamb: 'glamb', sausage: 'sausage', bacon: 'bacon', salmon: 'salmon', mushroom: 'mushroom', cherry: 'cherries', ginger: 'ginger', coconut: 'coconut', orange: 'orange', honey: 'honey', yam: 'sweetpot', salsa: 'salsa', cream: 'halfhalf', cauliflower: 'cauliflower', basil: 'basil', mozzarella: 'mozz', carrot: 'carrot', steak: 'sirloin', fish: 'tilapia', rice: 'whiterice', pepper: 'redpepper', cheese: 'cheddar', bread: 'wwbread', tortilla: 'flourtort', yogurt: 'greek', bean: 'blackbeans', berry: 'blueberries', pasta: 'pasta', noodle: 'pasta', oil: 'oliveoil', onion: 'onion', potato: 'potato', lettuce: 'romaine', broth: 'chxbroth', vinegar: 'cider', milk: 'milk', corn: 'corn', butter: 'butter', tomato: 'tomato', egg: 'egg', garlic: 'garlic', squash: 'butternut', apple: 'apple', banana: 'banana', mustard: 'dijon', chocolate: 'darkchoc', lentil: 'lentils', mayo: 'mayo', mayonnaise: 'mayo', oat: 'oats', cabbage: 'cabbage', flour: 'flour', sugar: 'sugar', soy: 'soy', peanut: 'peanuts', almond: 'almonds', olive: 'olives', pickle: 'pickle', ham: 'ham', pea: 'peas', cream: 'sourcream', spinach: 'spinach' };
let lex, lexOf;
function lexicon(data) { if (lexOf !== data) { lexOf = data; const n = {}; (data.common || data.recipes).forEach(r => r.ing.forEach(([k]) => n[k] = (n[k] || 0) + 1)); lex = Object.entries(data.ing).map(([k, v]) => ({ k, n: v.n, w: words(v.n), x: words(ALSO[k] || ''), uses: n[k] || 0 })); } return lex; }
/** Ingredients to offer while someone types. */
export function suggest(data, q, kit = []) {
  const w = words(q); if (!w.length) return [];
  return lexicon(data).filter(i => !kit.includes(i.k) && w.every(x => [...i.w, ...i.x].some(y => y.startsWith(x) && (y !== 'rinsed' || x === y)))).map(i => [(w.length === 1 && PLAIN[w[0]] === i.k ? 100 : 0) + (i.w[0].startsWith(w[0]) ? 50 : 0) + (Object.entries(PLAIN).some(([p, k]) => k === i.k && p.startsWith(w[0])) ? 60 : 0) + i.uses, i]).sort((a, b) => b[0] - a[0]).slice(0, 6).map(x => x[1].k);
}
// Words that only describe, so they never name an ingredient on their own.
const WEAK = new Set('powder sauce fresh canned frozen ground dried dry red green white black brown light lower reduced sweet sodium whole wheat plain baby sliced grated shredded crumbled boneless meat juice in 2 90 93 lean fat free clove stalk stick extra firm rolled mixed rinsed trimmed cubed unsweetened nonfat skim part inch 8 deli fillet head water large other cooking'.split(' ').map(w => words(w)[0]));
const FILL = new Set('weve ive lets theres thats youve hes shes im its id got there is are in our fridge freezer pantry kitchen few bag box can carton jar bottle pack package left over also then plus little bit lot lots half dozen one two three four five six seven eight nine ten twelve pound cup we ve has um uh uhh umm i have a an the of or some and to for my with that it so ok okay oh yeah well next let see think maybe about another more couple pair loaf loave gallon quart pint ounce oz lb container tub stick sleeve case bunch head block full opened open new just need get add put want know what else all ll m s re be do big large small medium family size those these this too really like probably actually'.split(' '));
const FOLD = { fridge: 'pantry onion redonion garlic potato sweetpot butternut acorn banana shallot', pantry: 'fridge mayo fullmayo ketchup dijon salsa salsaverde pickle sriracha jam bbq pesto sauerkraut ranch caesar italiandr honeymustard buffalo relish hoisin oyster capers olives greenolives beer' };
const HOME = { Produce: 'fridge', 'Meat and fish': 'fridge', 'Dairy and eggs': 'fridge', Frozen: 'freezer', Bakery: 'pantry', Pantry: 'pantry', Spices: 'pantry', Other: 'pantry' }, ODD = {}; Object.values(FOLD).forEach(l => { const [p, ...ks] = l.split(' '); ks.forEach(k => ODD[k] = p); });
export const PLACES = [['fridge', 'Fridge', '#CFEBFF'], ['freezer', 'Freezer', '#E4D9FF'], ['pantry', 'Pantry', '#FFEFB0']];
/** Where something usually lives. Anything can be moved. */
export const place = (data, k) => ODD[k] || HOME[data.ing[k]?.a] || 'pantry';

// ---- hearing a list
const BRAND = new Set(BRANDS.flatMap(w => toks(w))), CAN = /^(can|canned|tin|tinned)$/;
const TWO = [[/\b(mac|macaroni) (?:and|&|'?n'?) cheese\b/g, '$1 n cheese'], [/\bhalf (?:and|&|'?n'?) half\b/g, 'halfandhalf'], [/\bpeas and carrots\b/g, 'peas carrots'], [/\bm ?(?:and|&) ?m'?s?\b/g, 'm ms'], [/(\d) ?(?:percent|per cent)\b/g, '$1%'], [/\bone percent\b/g, '1%'], [/\btwo percent\b/g, '2%'], [/(^|,|\band\b|\bsome) *greens\b/g, '$1 salad greens']];
const HEADS = new Set('powder sauce mix seasoning dressing bar nugget patty strip'.split(' '));
const WHERE = /\b(?:(?:and |then |also |now )*(?:in|inside|from|for|to|into|on) )?(?:the |my |our )?(fridge|refrigerator|freezer(?! (?:pops?|bags?|meals?|burn))|deep freeze|pantry|cupboards?|cabinets?)\b(?: (?:i|we)(?:'ve| have| got| have got|'ve got))?(?: there(?:'s| is| are))?/g;
let said, saidOf;
function phrases(data) { if (saidOf === data) return said; saidOf = data; said = new Map(); for (const [t, k] of lexicon1(data)) said.set(t, { k }); for (const [p, l] of Object.entries(STAPLES)) for (const x of l.split(', ')) { const t = toks(x).join(' '); if (!said.has(t)) said.set(t, { p }); } return said; }
const cap = s => s ? s[0].toUpperCase() + s.slice(1) : s, shown = s => cap(s.replace(/\bhalfandhalf\b/g, 'half and half').replace(/^(mac|macaroni) n /, '$1 and ').replace(/^m ms$/, 'M&Ms').replace(/^peas carrots$/, 'peas and carrots'));
/** One stretch with no commas -> [{ k, t, p, ask }]. Every word ends up in an item unless it is filler. */
function split(data, text) {
  const P = phrases(data), L = lexicon(data), out = [], raw = text.replace(/[^a-z0-9ñ%&'’é ]+/g, ' ').split(' ').filter(Boolean), w = raw.map(x => ({ x, t: toks(x)[0] || '', r: words(x)[0] || '' })).filter(x => x.t || /^(of|and|on|the|n)$/.test(x.x));
  let i = 0, run = [], pre = []; const say = l => l.map(x => x.x).join(' ').replace(/^(?:(?:of|the|and|on|n) )+|(?: (?:of|the|and|on|n))+$/g, '');
  const flush = () => { while (run.length && (!run[0].t || FILL.has(run[0].t))) run.shift(); while (run.length && (!run.at(-1).t || FILL.has(run.at(-1).t))) run.pop(); if (run.length) out.push({ t: shown(say(run)), ask: true }); run = []; };
  while (i < w.length) {
    const c = w[i]; if (!c.t) { if (c.x === 'and') flush(); else if (run.length) run.push(c); i++; continue; }
    let hit = null, n = 0, real = 0;
    // The longest name that is spelled out in the food list
    for (let j = Math.min(w.length, i + 7); j > i && !hit; j--) { const l = w.slice(i, j); if (!l.at(-1).t || l.some(x => x.x === 'and')) continue; const t = l.map(x => x.t).filter(Boolean).join(' '), h = P.get(t); if (h && !(j === i + 1 && (FILL.has(c.t) || c.t === 'leftover' && w[i + 1]?.t && !FILL.has(w[i + 1].t)))) { hit = h; n = j - i; real = l.filter(x => x.t).length; } }
    // A longer description that still points at one food ("boneless chicken thighs")
    if (!FILL.has(c.t)) for (let j = Math.min(w.length, i + 4); j > i + Math.max(n, 1) && real < 2; j--) { const s = w.slice(i, j); if (s.some(x => !x.r || !x.t || FILL.has(x.t)) || s.every(x => WEAK.has(x.r))) continue; const m = L.filter(x => s.every(y => x.w.includes(y.r) || x.x.includes(y.r))).sort((a, b) => a.w.length - b.w.length || b.uses - a.uses)[0]; if (m && s.filter(y => m.w.includes(y.r)).length > 1) { hit = { k: m.k }; n = j - i; break; } }
    if (!hit && !FILL.has(c.t) && c.t !== 'leftover' && !WEAK.has(c.r)) { const k = PLAIN[c.r]; if (k && data.ing[k]) hit = { k }; else { const m = c.r && L.filter(x => x.w[0] === c.r || x.x.includes(c.r)).sort((a, b) => a.w.length - b.w.length || b.uses - a.uses)[0]; if (m) hit = { k: m.k }; } n = 1; }
    if (hit) {
      let l = w.slice(i, i + n), cold = false, tin = false, old = false; i += n;
      if (HEADS.has(w[i]?.t)) { l.push(w[i++]); hit = { p: 'pantry', ask: true }; }
      const head = [...run]; while (head.length && (BRAND.has(head.at(-1).t) || !head.at(-1).t || FILL.has(head.at(-1).t) || WEAK.has(head.at(-1).r) || LOOK.has(head.at(-1).t) || /^leftover$/.test(head.at(-1).t))) { const h = head.pop(); cold ||= h.t === 'frozen'; tin ||= CAN.test(h.t); old ||= h.t === 'leftover'; }
      run = head; flush(); tin ||= pre.some(x => CAN.test(x.t)) || l.some(x => CAN.test(x.t)); cold ||= l.some(x => x.t === 'frozen'); pre = [];
      const it = { ...hit, t: shown(say(l)) };
      if (old) { delete it.k; it.t = 'Leftover ' + it.t.toLowerCase(); it.p = 'fridge'; }
      else if (tin && it.k && ['Frozen', 'Produce'].includes(data.ing[it.k].a)) { delete it.k; it.t = 'Canned ' + it.t.toLowerCase().replace(/^(?:canned|cans?|tins?) (?:of )?/, ''); it.p = 'pantry'; }
      else if (cold && (it.k ? place(data, it.k) !== 'freezer' : it.p !== 'freezer')) it.p = 'freezer';
      out.push(it);
    } else { if (run.length || !FILL.has(c.t) || CAN.test(c.t)) run.push(c); i++; }
  }
  flush(); return out;
}
/** Is this just the food's own name, or a kind of it worth keeping as said (spaghetti, for pasta)? */
const same = (data, k, t) => { const n = new Set([...toks(data.ing[k].n), 'cheese']); return toks(t).every(x => n.has(x) || LOOK.has(x)); };
/** "In the freezer, peas and chicken. Rice and paper towels in the pantry" -> [{ id, t, k, p, ask }]. k: the food it counts as. key: true when it is that food by name. */
export function hear(data, text) {
  let s = ' ' + text.toLowerCase().replace(/’/g, "'") + ' '; for (const [a, b] of TWO) s = s.replace(a, b);
  const bits = []; let at = 0, p = ''; for (const m of s.matchAll(WHERE)) { bits.push([p, s.slice(at, m.index)]); at = m.index + m[0].length; p = /^(fri|ref)/.test(m[1]) ? 'fridge' : /^(fre|deep)/.test(m[1]) ? 'freezer' : 'pantry'; } bits.push([p, s.slice(at)]);
  const got = bits.map(([p, t]) => [p, t.split(/[,;.\n:]+|\bplus\b/).flatMap(x => split(data, x.trim()))]);
  // "peas in the freezer, rice in the pantry" names the place last
  if (got.length > 1 && got[0][1].length && !got.at(-1)[1].length) for (let i = 0; i < got.length - 1; i++) got[i][0] = got[i + 1][0];
  const out = new Map();
  for (const [p, l] of got) for (const x of l) { const key = !!x.k && same(data, x.k, x.t), id = key ? x.k : 'o:' + x.t.toLowerCase(); if (key) x.t = shopName(data.ing[x.k].n).split(',')[0]; out.set(id, { id, key, ...(x.k ? { k: x.k } : {}), t: x.t.slice(0, 60), p: p || x.p || '', said: !!p, ...(x.ask ? { ask: true } : {}) }); }
  return [...out.values()];
}

// ---- matching recipes
/** What a recipe still needs. One thing you have can stand in for one missing thing, never for two. */
export function match(r, kit) {
  const need = [...new Set(r.ing.map(i => i[0]))], used = new Set(need), miss = [], swaps = [];
  for (const k of need) { if (kit.includes(k)) continue; const s = group[k]?.find(x => kit.includes(x) && !used.has(x)); if (s) { used.add(s); swaps.push([k, s]); } else miss.push(k); }
  return { r, miss, swaps, total: need.length, have: need.length - miss.length };
}
const fresh = (data, m) => m.r.ing.filter(([k]) => !m.miss.includes(k) && !['Pantry', 'Spices'].includes(data.ing[k].a)).length;
export function ideas(data, kit, { show = 'all', avoid = '' } = {}) {
  const ready = [], almost = [], start = []; let hid = 0;
  for (const r of data.recipes) {
    if (show === 'snacks' && !r.m.includes('snack') || show === 'meals' && r.m.every(m => m === 'snack') || show === 'quick' && !r.tags.includes('quick')) continue;
    const m = match(r, kit); m.fresh = fresh(data, m); const to = !m.miss.length ? ready : m.miss.length <= 3 && m.have >= m.miss.length + 1 && m.fresh ? almost : m.fresh ? start : null; if (!to) continue;
    if (risk(r, avoid) === 'has') { if (to !== start) hid++; continue; } to.push(m);
  }
  const by = (a, b) => a.miss.length - b.miss.length || b.fresh - a.fresh || a.swaps.length - b.swaps.length;
  return { ready: ready.sort(by), almost: almost.sort(by), start: start.sort((a, b) => b.fresh / b.total - a.fresh / a.total || by(a, b)), hid };
}

// ---- shopping
const up = (x, step, slack = .02) => Math.max(step, Math.ceil(x / step - slack) * step), s = n => n > 1.06 ? 's' : '', WEIGHT = ['lb', 'oz', 'g'];
// The next kitchen measure up, so a list never comes up short.
const cupUp = x => { if (x >= 10) return String(Math.ceil(x * .97)); const n = Math.floor(x); return frac(n + [n ? 0 : .125, 1 / 8, 1 / 4, 1 / 3, 1 / 2, 2 / 3, 3 / 4, 1].find(v => n + v >= x * .97)); };
const NAMED = { ...EACH, romaine: 'head', tilapia: 'fillet' };
const weigh = g => g >= 453.6 * .99 ? `${frac(up(g / 453.6, .25))} lb` : `${up(g / 28.35, 1)} oz`;
/** How much to buy, from the grams needed and the units the recipes use. Rounds up, except that a tenth of an onion doesn't mean another onion. */
export function buy(ing, k, g, units) {
  const { u, a } = ing, all = l => units.every(x => l.includes(x)), count = n => `${n}${NAMED[k] ? ` ${NAMED[k]}${s(n)}` : ''}`;
  if (a === 'Meat and fish') return all(['e']) && NAMED[k] ? count(up(g / u.e, 1)) : weigh(g);
  if (u.can) { const n = up(g / u.can, 1, .06); return `${n} can${s(n)}`; }
  if (all(WEIGHT)) return weigh(g);
  if (u.e && (a === 'Produce' || all(['e']))) return count(up(g / u.e, 1, a === 'Produce' ? .1 : .02));
  const byWeight = (a === 'Produce' || a === 'Frozen') && g >= 56; if (byWeight && units.some(x => WEIGHT.includes(x))) return weigh(g);
  // A cup of basil leaves weighs less than 16 tablespoons of chopped, so convert with the measures the recipes used.
  const TS = { t: 1, T: 3, c: 48 }, has = Object.keys(TS).filter(x => u[x]), own = has.filter(x => units.includes(x)), t = Math.max(0, ...(own.length ? own : has).map(x => g / u[x] * TS[x])); if (!t) return weigh(g);
  const c = t / 48, vol = t >= 11.7 ? `${cupUp(c)} cup${s(c)}` : t >= 2.95 ? `${cupUp(t / 3)} tbsp` : `${cupUp(t)} tsp`;
  return byWeight ? `${vol}, about ${weigh(g)}` : vol;
}
/** Names without the prep you do at home. */
export const shopName = n => n.replace(/, (rinsed|shredded|crumbled|cubed|grated|trimmed)$/, '');
/** Everything the chosen meals need, added together, by aisle. meals: [{ id, n }] where n is servings; again: things that ran out. */
export function shopping(data, meals, again = []) {
  const need = {};
  for (const { id, n } of meals) { const r = data.recipes.find(x => x.id === id); if (!r) continue; for (const [k, , unit, g, own] of r.ing) { const x = need[k] ||= { k, g: 0, units: [], from: [], say: [] }; if (!g && own) x.say.push(amountText(own.l, n / r.n)); x.g += g * n / r.n; x.units.push(unit); x.from.push(r.t); } }
  for (const k of again) if (data.ing[k]) need[k] ||= { k, g: 0, units: [], from: [], say: [] };
  const order = AISLES.map(a => a[0]);
  return Object.values(need).map(x => ({ ...x, n: shopName(data.ing[x.k].n), a: data.ing[x.k].a, qty: x.g ? buy(data.ing[x.k], x.k, x.g, x.units) : x.say.join(' + ') })).sort((a, b) => order.indexOf(a.a) - order.indexOf(b.a) || a.n.localeCompare(b.n));
}
/** Something you have that would do instead. */
export const standIn = (k, kit) => group[k]?.find(x => x !== k && kit.includes(x));
