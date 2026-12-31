// What you have, what you can make with it, and what's left to buy. No page code here.
import { words, risk, frac, EACH } from './recipes.js';
import { amountText } from './mine.js';
export const AISLES = [['Produce', 'var(--l)'], ['Meat and fish', '#FFD9CF'], ['Dairy and eggs', '#E8DDFF'], ['Bakery', '#FFEFB0'], ['Frozen', '#D3EEFF'], ['Pantry', '#FFEFB0'], ['Spices', '#FFD9CF'], ['Other', '#fff']];
export const BASICS = 'salt pepper oliveoil canola butter garlic onion honey brownsugar flour cornstarch soy dijon ketchup chilipow cumin paprika oregano garlicpow cinnamon'.split(' ');
// Things that stand in for each other without adding a main allergen or needing a hotter safe temperature
// (so never ground turkey for beef: those steps say 160°F and turkey needs 165°F).
const SWAPS = ['chxbreast chxthigh', 'flank sirloin', 'cod tilapia mahi', 'salmon trout', 'mushroom shiitake', 'zucchini yellowsquash', 'raisins cranberries', 'walnuts pecans', 'peach nectarine', 'wwbread sourdough whitebread', 'mozz provolone', 'salsa salsaverde', 'olives greenolives', 'flakes cayenne', 'sugar brownsugar', 'brownrice whiterice', 'pasta wwpasta', 'onion redonion', 'redpepper greenpepper', 'tomato cherry', 'crushed diced', 'oliveoil canola', 'blackbeans kidney whitebeans pinto', 'blueberries frozenberries strawberries raspberries', 'chxbroth vegbroth beefbroth', 'cider redvin ricevin', 'cheddar jack', 'honey maple', 'romaine greens', 'cabbage redcabbage napa', 'spinach kale chard', 'lemon lime', 'flourtort pita', 'greek sourcream'].map(s => s.split(' '));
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
const FILL = new Set('got there is are in our fridge freezer pantry kitchen few bag box can carton jar bottle pack package left over leftover also then plus little bit lot lots half dozen one two three four five six pound cup we ve has um uh'.split(' '));
/** "I have eggs, chicken and brown rice" -> the ingredients named, and any words that matched nothing. */
export function parse(data, text) {
  const L = lexicon(data), keys = [], left = [];
  for (const part of text.toLowerCase().replace(/\b(salt and pepper|pepper and salt)\b/, 'salt, black pepper').replace(/\bhalf (and|&|n) half\b/, 'halfandhalf').replace(/(^|,|\band|\bsome) *greens\b/g, '$1 salad greens').split(/,|\band\b|\n/)) {
    const w = words(part); let i = 0;
    while (i < w.length) {
      if (FILL.has(w[i])) { i++; continue; }
      let hit = null, len = Math.min(4, w.length - i);
      for (; len > 0 && !hit; len--) {
        const s = w.slice(i, i + len); if (len === 1 && PLAIN[s[0]] && data.ing[PLAIN[s[0]]]) { hit = PLAIN[s[0]]; break; }
        if (s.every(y => WEAK.has(y))) continue;
        const m = L.filter(x => s.every(y => x.w.includes(y) || x.x.includes(y))).sort((a, b) => s.filter(y => b.w.includes(y)).length - s.filter(y => a.w.includes(y)).length || a.w.length - b.w.length || b.uses - a.uses)[0];
        if (m) { hit = m.k; break; }
      }
      // "onion powder" isn't onions
      if (hit && w[i + len] === 'powder') { left.push(w.slice(i, i + len + 1).join(' ')); i += len + 1; continue; }
      if (hit) { if (!keys.includes(hit)) keys.push(hit); i += len; } else { if (!WEAK.has(w[i]) && !/^\d+$/.test(w[i])) left.push(w[i]); i++; }
    }
  }
  return { keys, left };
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
