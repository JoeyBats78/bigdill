// Pure calculations. No DOM, no storage: everything here is covered by tests/unit.mjs.
export const KEYS = ['cal', 'p', 'c', 'f', 'fib', 'sug', 'sod', 'fe'];
export const LB = 0.45359237, KCAL_LB = 3500;
export const ACTIVITY = [1.2, 1.375, 1.55, 1.725];
export const FLOOR = { f: 1200, m: 1500 };
export const round10 = x => Math.round(x / 10) * 10;

// Nutrients for an amount. Unknown stays null so the app never shows a made-up zero.
export const scale = (per, g) => Object.fromEntries(KEYS.map(k => [k, per[k] == null ? null : per[k] * g / 100]));

// Adds entries up. `gaps` lists nutrients where at least one food had no figure.
export function total(list) {
  const t = Object.fromEntries(KEYS.map(k => [k, 0])), gaps = {};
  for (const n of list) for (const k of KEYS) n[k] == null ? gaps[k] = true : t[k] += n[k];
  return { ...t, gaps };
}

// Mifflin-St Jeor resting energy, kcal a day (Am J Clin Nutr 1990;51:241-7).
export const bmr = ({ lb, inches, age, sex }) =>
  10 * lb * LB + 6.25 * inches * 2.54 - 5 * age + (sex === 'm' ? 5 : -161);
export const bmi = (lb, inches) => lb * LB / (inches * 0.0254) ** 2;

export function plan(p) {
  const { lb, goalLb, inches, age, sex, act, pace } = p;
  if (!(lb >= 60 && lb <= 900 && goalLb >= 60 && goalLb <= 900 && inches >= 48 && inches <= 90 && age >= 1 && age <= 110 && FLOOR[sex] && ACTIVITY[act]))
    return { error: 'fill' };
  if (age < 18) return { error: 'minor' };
  const losing = goalLb < lb - 0.5, gaining = goalLb > lb + 0.5;
  if (losing && bmi(goalLb, inches) < 18.5) return { error: 'low', minLb: Math.ceil(18.5 * (inches * 0.0254) ** 2 / LB) };
  const rest = bmr(p), burn = p.burn || rest * ACTIVITY[act];
  const rate = losing ? -Math.min(pace, 2) : gaining ? Math.min(pace, 1) : 0;
  const want = burn + rate * KCAL_LB / 7;
  const floor = FLOOR[sex], floored = losing && want < floor;
  // Someone who burns less than the floor should not be told to eat above what they burn.
  const cal = round10(floored ? Math.min(floor, burn) : want);
  return { rest, burn, change: cal - burn, cal, floored, rate, weekly: (cal - burn) * 7 / KCAL_LB, weeks: forecast(p, cal, burn), macros: macros(cal, lb, inches) };
}

// Weeks to the goal at a fixed calorie target. Burn falls as weight falls, so this is
// slower than the flat "3,500 calories a pound" sum. null = not within three years.
export function forecast(p, cal, burn) {
  const dir = Math.sign(p.goalLb - p.lb); if (Math.abs(p.goalLb - p.lb) <= 0.5) return 0;
  const k = burn / bmr(p); let lb = p.lb;
  for (let w = 1; w <= 156; w++) {
    const step = (cal - bmr({ ...p, lb }) * k) * 7 / KCAL_LB;
    if (step * dir < 0.05) return null;
    lb += step; if ((p.goalLb - lb) * dir <= 0) return w;
  }
  return null;
}

// Protein 1.6 g per kg (of weight at BMI 25 if above it), at most 35% of calories; fat 30%; carbs the rest.
export function macros(cal, lb, inches) {
  const kg = Math.min(lb * LB, 25 * (inches * 0.0254) ** 2);
  const p = Math.round(Math.min(1.6 * kg, cal * 0.35 / 4)), f = Math.round(cal * 0.3 / 9);
  return { p, f, c: Math.max(0, Math.round((cal - 4 * p - 9 * f) / 4)) };
}

// Iron: RDA by age and sex. Fiber and sodium: FDA daily values.
export const targets = (sex, age) => ({ fib: 28, sod: 2300, fe: sex === 'f' && age < 51 ? 18 : 8 });

// Daily burn learned from real weigh-ins and logs. weights: [{day, lb}], intake: [{day, cal}], day = whole number.
export function learnedBurn(weights, intake, formula) {
  if (weights.length < 4) return null;
  const last = Math.max(...weights.map(w => w.day)), w = weights.filter(x => x.day > last - 28);
  const first = Math.min(...w.map(x => x.day)), eat = intake.filter(x => x.day >= first && x.day < last && x.cal >= 800);
  if (w.length < 4 || last - first < 14 || eat.length < (last - first) * 0.7) return null;
  const mx = w.reduce((s, x) => s + x.day, 0) / w.length, my = w.reduce((s, x) => s + x.lb, 0) / w.length;
  const slope = w.reduce((s, x) => s + (x.day - mx) * (x.lb - my), 0) / w.reduce((s, x) => s + (x.day - mx) ** 2, 0);
  const seen = eat.reduce((s, x) => s + x.cal, 0) / eat.length - slope * KCAL_LB;
  // Half formula, half observed, and never more than 20% from the formula: scales and logs are noisy.
  return Math.min(formula * 1.2, Math.max(formula * 0.8, (seen + formula) / 2));
}

// ---- amounts
export function parseQty(s) {
  s = String(s).trim().replace(/½/g, ' 1/2').replace(/¼/g, ' 1/4').replace(/¾/g, ' 3/4').replace(/⅓/g, ' 1/3').replace(/⅔/g, ' 2/3').replace(',', '.').trim();
  const m = s.match(/^(?:(\d+)\s+)?(\d+)\s*\/\s*(\d+)$/);
  if (m) return +m[3] ? (+(m[1] || 0)) + m[2] / m[3] : NaN;
  return /^\d*\.?\d+$|^\d+\.$/.test(s) ? parseFloat(s) : NaN;
}
export function portions(f) {
  const o = [], add = (t, g) => { if (g > 0 && !o.some(x => x.t === t)) o.push({ t, g }); };
  for (const x of f.por || []) add(x.t, x.g);
  if (f.ss) {
    const m = (f.hh || '').match(/^((?:\d+ )?\d+\/\d+|\d*\.?\d+) (.+)$/), q = m && parseQty(m[1]);
    add(f.hh ? `serving (${f.hh})` : 'serving', f.ss);
    if (q > 0 && /^(cups?|tbsp|tablespoons?|tsp|slices?|pieces?|bars?|eggs?|cookies?|crackers?|links?|patt(y|ies)|bottles?|cans?|containers?)$/.test(m[2]) && q !== 1) add(m[2].replace(/patties/, 'patty').replace(/([^s])s$/, '$1').replace('tbp', 'tbsp'), f.ss / q);
  }
  if (f.unit !== 'serving') { add(f.unit, 1); f.unit === 'ml' ? add('fl oz', 29.5735) : add('oz', 28.3495); }
  return o;
}

/** The measure a food opens on: its usual one, else the one that reads most like its name ("1 Big Mac", not "1 Mac Jr"). */
export function usual(f) {
  const o = portions(f), por = f.por?.length || 0; if (!por || o.length < 2) return o[0];
  const flat = s => ' ' + s.toLowerCase().replace(/^(1|one) /, '').replace(/[^a-z0-9.]+/g, ' ').trim() + ' ', words = flat(f.name).trim().split(' ').map(w => w.replace(/s$/, '')).filter(w => w.length > 2), want = f.pick && flat(f.pick), drink = /\b(coffee|tea|milk|juice|drink|soda|latte|mocha|cappuccino|lemonade|smoothie|beverages?|beer|wine|water)\b/i.test(f.name);
  const kc = x => f.per.cal * x.g / 100, score = (x, i) => { const t = flat(x.t), hit = words.filter(w => t.includes(' ' + w)).length;
    return (want ? t === want ? 60 : t.startsWith(want) ? 50 : t.includes(want) ? 30 : 0 : 0) + (hit ? 6 + hit * 4 - (t.trim().split(' ').length - hit) * .6 : 0) + (/^ (medium|regular) /.test(t) ? 14 : 0) + (drink && / (can|bottle|cup|mug|glass|drink) | 8 fl oz /.test(t) ? 8 : 0)
      - (/ (miniature|bite|cubic|inch cube|guideline|thin|yields|pureed|nlea|jr|kid|kids|extra small) /.test(t) ? 12 : 0) - (drink && /^ fl oz /.test(t) && x.g < 60 ? 9 : 0) - (x.g < 3 ? 4 : 0) - (kc(x) > 700 && por > 1 ? 14 : 0) - (kc(x) < 15 && f.per.cal > 15 ? 12 : 0) - (/^ (medium |large |small )?pizza/.test(t) ? 20 : 0) - i * .1; };
  return o.slice(0, por).map((x, i) => [score(x, i), x]).reduce((a, b) => b[0] > a[0] ? b : a)[1];
}

// ---- barcodes: USDA stores them without leading zeros
export function normUpc(s) {
  s = String(s).replace(/\D/g, '');
  return s.replace(/^0+/, '');
}
export function expandUpcE(s) {
  s = String(s); if (s.length !== 8 || !/^[01]/.test(s)) return s;
  const [n, a, b, c, d, e, x, k] = s;
  const mid = x <= '2' ? a + b + x + '0000' + c + d + e : x === '3' ? a + b + c + '00000' + d + e : x === '4' ? a + b + c + d + '00000' + e : a + b + c + d + e + '0000' + x;
  return n + mid + k;
}
export function validCode(s) {
  if (!/^\d{8}$|^\d{12,14}$/.test(s)) return false;
  const d = [...s].map(Number), chk = d.pop();
  return (10 - d.reverse().reduce((t, x, i) => t + x * (i % 2 ? 1 : 3), 0) % 10) % 10 === chk;
}

// ---- speech: "I had two cups of whole milk" -> {q:'whole milk', qty:2, unit:'cup'}
const WORDS = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twelve: 12, half: 0.5 };
const UNITS = { cup: 'cup', tablespoon: 'tbsp', tbsp: 'tbsp', teaspoon: 'tsp', tsp: 'tsp', ounce: 'oz', oz: 'oz', gram: 'g', g: 'g', slice: 'slice', piece: 'piece', bar: 'bar', serving: 'serving' };
export function spoken(s) {
  s = s.toLowerCase().trim().replace(/[.?!]+$/, '').replace(/\b(\w+) percent\b/g, (_, n) => (WORDS[n] ?? n) + '%').replace(/(\d) %/g, '$1%');
  s = s.replace(/^(please )?(add|log|search for|search|find|i had|i ate|i just had|i just ate|i'm having|i am having|i'm eating)\s+/, '');
  let qty = null, unit = null, m;
  if ((m = s.match(/^half (?:a|an) /))) { qty = 0.5; s = s.slice(m[0].length); }
  else if ((m = s.match(/^((?:\d+ )?\d+\/\d+|\d*\.?\d+|[a-z]+)(?: and a half)? /)) && (WORDS[m[1]] ?? parseQty(m[1])) > 0) {
    qty = (WORDS[m[1]] ?? parseQty(m[1])) + (m[0].includes('and a half') ? 0.5 : 0); s = s.slice(m[0].length);
  }
  if (qty && (m = s.match(/^([a-z]+?)s? (of )?/)) && UNITS[m[1]] && s.length > m[0].length) { unit = UNITS[m[1]]; s = s.slice(m[0].length); }
  return { q: s.trim(), qty, unit };
}
