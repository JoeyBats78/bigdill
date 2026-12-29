import test from 'node:test'; import a from 'node:assert/strict';
import * as N from '../js/nutrition.js';
const P = { lb: 190, goalLb: 175, inches: 70, age: 35, sex: 'm', act: 1, pace: 1 };
test('Mifflin-St Jeor matches hand sums', () => {
  a.equal(Math.round(N.bmr(P)), 1803);           // 10*86.18 + 6.25*177.8 - 175 + 5
  a.equal(Math.round(N.bmr({ lb: 150, inches: 65, age: 40, sex: 'f' })), 1351); // 680.4+1031.9-200-161
});
test('goal matches the approved mockup', () => { const r = N.plan(P); a.equal(r.cal, 1980); a.ok(!r.floored); a.ok(r.weeks >= 15 && r.weeks <= 20, r.weeks + ''); });
test('macros add up to the goal', () => { const r = N.plan(P), m = r.macros; a.ok(Math.abs(4 * m.p + 4 * m.c + 9 * m.f - r.cal) < 8); });
test('never below the floor', () => {
  const r = N.plan({ lb: 130, goalLb: 115, inches: 63, age: 50, sex: 'f', act: 0, pace: 2 }); a.equal(r.cal, 1200); a.ok(r.floored && r.weekly > -2 && r.weekly < 0);
  const s = N.plan({ lb: 105, goalLb: 100, inches: 58, age: 90, sex: 'f', act: 0, pace: 1 }); a.ok(s.cal <= s.burn + 5 && s.weeks === null);
});
test('refuses unsafe goals', () => { a.equal(N.plan({ ...P, age: 15 }).error, 'minor'); const l = N.plan({ ...P, goalLb: 120 }); a.equal(l.error, 'low'); a.equal(l.minLb, 129); a.equal(N.plan({ ...P, lb: NaN }).error, 'fill'); });
test('maintain and gain', () => { a.equal(N.plan({ ...P, goalLb: 190 }).weeks, 0); const g = N.plan({ ...P, goalLb: 200, pace: 2 }); a.equal(g.rate, 1); a.ok(g.cal > g.burn); });
test('unknown nutrients stay unknown', () => { const s = N.scale({ cal: 200, p: 10, c: 5, f: 2, fib: null, sug: 0, sod: 1, fe: null }, 50); a.equal(s.cal, 100); a.equal(s.fib, null); a.equal(s.sug, 0); const t = N.total([s, s]); a.equal(t.cal, 200); a.deepEqual(t.gaps, { fib: true, fe: true }); });
test('learned burn follows real data', () => {
  const w = [0, 7, 14, 21].map(d => ({ day: d, lb: 190 - d / 7 })), eat = [...Array(21)].map((_, d) => ({ day: d, cal: 2000 }));
  a.equal(Math.round(N.learnedBurn(w, eat, 2500)), 2500); a.equal(Math.round(N.learnedBurn(w, eat, 2300)), 2400);
  a.equal(N.learnedBurn(w.slice(0, 3), eat, 2500), null); a.equal(N.learnedBurn(w, eat.slice(0, 5), 2500), null);
});
test('amounts', () => { a.equal(N.parseQty('1 1/2'), 1.5); a.equal(N.parseQty('½'), .5); a.equal(N.parseQty('1½'), 1.5); a.equal(N.parseQty('.75'), .75); a.ok(isNaN(N.parseQty('abc'))); a.ok(isNaN(N.parseQty('1/0'))); });
test('portions', () => { const o = N.portions({ unit: 'g', ss: 114, hh: '1/2 cup' }); a.deepEqual(o[0], { t: 'serving (1/2 cup)', g: 114 }); a.equal(o.find(x => x.t === 'cup').g, 228); a.equal(o.find(x => x.t === 'g').g, 1); });
test('barcodes', () => { a.equal(N.normUpc('0072730313156'), '72730313156'); a.equal(N.expandUpcE('01234565'), '012345000065'); a.ok(N.validCode('012345000065')); a.ok(N.validCode('3017620422003')); a.ok(!N.validCode('3017620422004')); });
test('speech', () => {
  a.deepEqual(N.spoken('I had two cups of whole milk'), { q: 'whole milk', qty: 2, unit: 'cup' });
  a.deepEqual(N.spoken('Prairie Farms cottage cheese.'), { q: 'prairie farms cottage cheese', qty: null, unit: null });
  a.deepEqual(N.spoken('two percent milk'), { q: '2% milk', qty: null, unit: null });
  a.deepEqual(N.spoken('half a cup of rice'), { q: 'rice', qty: .5, unit: 'cup' });
  a.deepEqual(N.spoken('three eggs'), { q: 'eggs', qty: 3, unit: null });
  a.deepEqual(N.spoken('one and a half cups of oatmeal'), { q: 'oatmeal', qty: 1.5, unit: 'cup' });
  a.equal(N.spoken('granola bar').q, 'granola bar'); a.equal(N.spoken('2% milk').q, '2% milk');
});

// ---- recipes
const assert = a;
import fs from 'node:fs'; import zlib from 'node:zlib';
import * as R from '../js/recipes.js'; import { PICS } from '../js/plates.js';
const book = JSON.parse(fs.readFileSync(new URL('../data/recipes.json', import.meta.url)));
test('recipe nutrition matches USDA, added up a second way', () => {
  const c = zlib.gunzipSync(fs.readFileSync(new URL('../data/generic.gz', import.meta.url))).toString().split('\f').map(x => x.split('\n')), at = {}; c[0].forEach((n, i) => at[n] ??= i);
  for (const r of book.recipes) ['cal', 'p', 'c', 'f', 'fib', 'sug', 'sod', 'fe'].forEach((k, j) => {
    const sum = r.ing.reduce((s, [id, , , g]) => { const i = at[book.ing[id].food]; assert.ok(i >= 0, id); return s + (+c[5 + j][i] || 0) * g / 100; }, 0) / r.n;
    assert.ok(Math.abs(sum - r.per[k]) <= .3 + sum * .002, `${r.id} ${k} ${sum} ${r.per[k]}`);
  });
});
test('allergy filter never shows a recipe with that ingredient', () => {
  const words = { M: /milk(?! *,? *(unsweetened))|cheese|yogurt|butter$|cheddar|mozzarella|parmesan|feta|ricotta|jack|sour cream|swiss|pesto/i, E: /\beggs?\b|mayo/i, F: /salmon|cod |tilapia|tuna|worcestershire/i, S: /shrimp|oyster/i, T: /almond|walnut|pecan|cashew|pesto|granola/i, P: /peanut/i, W: /bread|pasta|flour|tortillas, 8|bun|bagel|muffin|naan|pita|couscous|egg noodle|soy sauce|oyster|gnocchi/i, Y: /tofu|edamame|soy sauce|oyster|mayo/i, N: /sesame|tahini|hummus/i };
  for (const [a, re] of Object.entries(words)) for (const r of R.find(book, { avoid: a }).list) for (const [id] of r.ing) { const n = book.ing[id].n; assert.ok(!re.test(n) || /almond milk|peanut butter|almond butter|coconut milk/i.test(n) && a === 'M' || a === 'E' && n === 'Eggplant', `${a}: ${r.id} has ${n}`); }
  const all = R.find(book, { avoid: 'MP' }); assert.equal(all.hid + all.list.length, book.recipes.length); assert.ok(all.list.length > 20);
});
test('recipe search and categories', () => {
  const ids = o => R.find(book, o).list.map(r => r.id);
  assert.equal(ids({ q: 'beef tacos' })[0], 'beef-tacos'); assert.ok(ids({ q: 'show me some salmon recipes' }).includes('lemon-salmon')); assert.ok(ids({ q: 'tomatoes' }).includes('tomato-soup')); assert.deepEqual(ids({ q: 'zzz' }), []);
  assert.ok(R.find(book, { tags: ['chicken', 'quick'] }).list.every(r => r.tags.includes('chicken') && r.min <= 20)); assert.ok(ids({ tags: ['chicken', 'beef'] }).length > 20);
  assert.deepEqual(ids({ seed: 'a' }), ids({ seed: 'a' })); assert.notDeepEqual(ids({ seed: 'a' }), ids({ seed: 'b' })); for (const m of ['breakfast', 'lunch', 'dinner', 'snack']) assert.ok(ids({ meal: m }).length >= 20, m);
});
test('kitchen amounts', () => {
  const t = (q, u, x, k = 'rice') => R.amount([k, q, u], x);
  assert.equal(t(1.25, 'lb'), '1¼ lb'); assert.equal(t(1, 'T', .5), '1½ tsp'); assert.equal(t(1, 't', 3), '1 tbsp'); assert.equal(t(.25, 'c', .5), '2 tbsp'); assert.equal(t(1, 'c', 1.5), '1½ cups'); assert.equal(t(2, 'e', 1, 'garlic'), '2 cloves'); assert.equal(t(.5, 'e', 1, 'avocado'), '½');
  assert.equal(t(1, 'can', 2), '2 cans'); assert.equal(t(2, 'T', 4), '½ cup'); assert.equal(t(.125, 't', .25), '⅛ tsp'); assert.equal(t(12, 'oz', 2), '1½ lb');
  for (const r of book.recipes) { assert.ok(PICS.includes(r.pic.split(':')[0]), r.pic); for (let n = 1; n < 25; n++) for (const i of r.ing) assert.match(R.amount(i, n / r.n), /^[\d⅛¼⅓½⅔¾]/, r.id); }
});
