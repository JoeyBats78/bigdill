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

// ---- family sharing
import * as F from '../js/family.js';
test('family sharing: the same on both phones, and nothing odd gets in', async () => {
  const M = await import('../js/mine.js'), blank = () => ({ kit: [], kown: [], at: {}, mine: [], books: [], cats: [], list: { meals: [], own: [] } }), lines = ['1 (14 oz) can coconut milk', '2-3 tbsp olive oil, for frying', 'salt', 'my "odd" thing', '2 fl oz rum'].map(t => M.line(book, t));
  lines.push({ raw: '1 bar', name: 'bar', q: 1, u: 'e', f: { key: 'x1', name: 'Bar', brand: '', unit: 'g', ss: 40, hh: '1 bar', per: { cal: 400, p: 10, c: 50, f: 10, fib: null } } });
  const A = { ...blank(), kit: ['egg', 'milk'], kown: [{ id: "trader joe's", t: "Trader Joe's", p: 'freezer' }], at: { egg: 'pantry' }, books: [{ id: 'b1', t: 'Soups', by: 'Me', cat: 'Winter', c: 2, pic: 'data:image/webp;base64,AAAA', cov: 'book', kept: 'pdf', file: 9, read: { p: 3 } }], cats: ['Winter'],
    mine: [{ id: 'my-1', v: 'a', t: 'Soup <b>', link: 'https://x.com/a', m: ['dinner'], min: null, n: 4, kids: false, said: null, lines, steps: ['Stir.'], book: 'b1', page: '12', src: 0 }], list: { meals: [{ id: 'my-1', n: 4 }], own: [{ id: 'x1', t: 'Foil', got: false, kit: { id: 'foil', t: 'Foil', p: 'pantry' } }], again: ['egg'], q: { egg: 2 }, sent: { egg: '1' } } };
  const B = blank(), a = F.flat(A); for (const [k, v] of Object.entries(a)) F.take(B, k, JSON.parse(v)); assert.deepEqual(F.flat(B), a); assert.deepEqual(F.diff(F.flat(B), Object.fromEntries(Object.entries(a).map(([k, v]) => [k, F.mark(v)]))), []);
  assert.equal(B.books[0].kept, undefined); assert.equal(B.list.sent, undefined); assert.ok(!JSON.stringify(a).includes('"read"')); assert.deepEqual(B.cats, ['Winter']);
  for (const k of Object.keys(a)) F.take(B, k, null); assert.deepEqual(F.flat(B), {}); F.take(A, 'b/b1', null); assert.equal(A.books.length, 1); assert.equal(F.flat(A)['b/b1'], undefined); // a book file here is never thrown away from another phone
  const C = blank(), bad = '"><img src=x onerror=alert(1)>'; F.take(C, 'm/' + bad, { ...A.mine[0], id: bad }); F.take(C, 'm/my-2', { ...A.mine[0], id: 'my-3' }); F.take(C, 'lm/' + bad, { id: bad, n: 2 }); F.take(C, 'lq/egg', bad); F.take(C, 'at/x', bad); F.take(C, 'a/egg', bad); F.take(C, 'b/b2', { id: 'b2', t: 'x', c: bad, pic: 'https://spy.example/x.png' }); F.take(C, 'a/__proto__', 'pantry');
  assert.equal(C.mine.length + C.list.meals.length, 0); assert.deepEqual([C.books[0].c, C.books[0].pic], [0, '']); assert.deepEqual(C.at, {});
  const r = F.okRecipe({ ...A.mine[0], link: 'javascript:alert(1)', min: bad, src: bad, lines: [{ raw: 'a', name: 'a', q: bad, u: bad, k: 'egg' }] }); assert.equal(r.link, ''); assert.equal(r.min, null); assert.equal(r.src, undefined); assert.equal(r.lines[0].q, undefined); assert.equal(r.lines[0].u, null);
  assert.equal(F.codeIn('Join: https://joeybats78.github.io/bigdill/#join/abcdefghijklmnopqrstuvwx'), 'abcdefghijklmnopqrstuvwx'); assert.equal(F.codeIn('hello'), '');
});

test('family sharing: one shelf from two phones', () => {
  const same = (x, y) => F.sameBook({ t: x }, { t: y }); assert.ok(same('Ottolenghi Simple Too', 'OTTOLENGHI  simple too')); assert.ok(same('The Winter Table', 'Winter Table: 100 Suppers')); assert.ok(!same('Ottolenghi Simple', 'Ottolenghi Simple Too')); assert.ok(!same('Baking: Bread', 'Baking: Cakes')); assert.ok(!same('', '')); assert.ok(!same('手料理', '家庭料理'));
  const mine = { id: 'a', t: 'Simple Too', kept: 'epub', file: 3 }, hers = { id: 'b', t: 'Simple too', from: 1, f: 4, cov: 'book' }, only = { id: 'c', t: 'Plenty', from: 1, cov: 'book' }, paper = { id: 'd', t: 'Grandma', from: 1 }, books = [mine, hers, only, paper];
  assert.deepEqual(books.map(b => F.hidden(books, b)), [false, true, true, false]); assert.ok(F.hidden([...books, { id: 'e', t: 'Grandma' }], paper)); assert.ok(!F.hidden(books, { ...only, kept: 'pdf' }));
  const r = [{ id: '1', t: 'Soup', book: 'a', src: 0 }, { id: '2', t: 'soup', book: 'b', src: 0 }, { id: '3', t: 'Rice', book: 'b', src: 2 }, { id: '4', t: 'Pie', book: 'c', src: 1 }, { id: '5', t: 'Ham', book: 'd' }], was = JSON.stringify(r), o = F.placed({ books, mine: r });
  assert.deepEqual(o.map(x => [x.book, x.src, !!x.dup, x.was]), [['a', 0, false, undefined], ['a', 0, true, undefined], ['a', 2, false, undefined], ['', undefined, false, 'Plenty'], ['d', undefined, false, undefined]]); assert.equal(JSON.stringify(r), was);
  hers.f = 9; assert.deepEqual(F.placed({ books, mine: r })[2].seek, 'Rice'); assert.equal(F.placed({ books, mine: r })[2].src, undefined);
});

// ---- kitchen and shopping
import * as K from '../js/kitchen.js';
const by = id => book.recipes.find(r => r.id === id);
test('hears what is in the kitchen', async () => {
  const M = await import('../js/mine.js'), all = M.merge(book, [], new Set()), f = x => `${x.key ? x.k : x.t + (x.k ? '=' + x.k : '')}/${(x.p || (x.k ? K.place(all, x.k) : '?')).slice(0, 3)}`;
  const t = (s, want) => a.equal(K.hear(all, s).map(f).join(', '), want, s);
  t('I have eggs, chicken and brown rice', 'egg/fri, chxbreast/fri, brownrice/pan'); t('peanut butter bananas milk and some oatmeal', 'pb/pan, banana/pan, milk/fri, Oatmeal=oats/pan'); t('', ''); t('um let’s see we’ve got a dozen eggs', 'egg/fri');
  t('in the freezer I have chicken nuggets frozen peas and two pounds of ground beef in the fridge milk and leftover pizza in the pantry spaghetti two cans of corn cheerios', 'Chicken nuggets/fre, peas/fre, beef80/fre, milk/fri, Leftover pizza/fri, Spaghetti=pasta/pan, Canned corn/pan, Cheerios/pan');
  t('chicken in the freezer rice in the pantry', 'chxbreast/fre, whiterice/pan'); t('milk, eggs, in the freezer, peas, waffles', 'milk/fri, egg/fri, peas/fre, Waffles/fre'); t('half and half, cream cheese and greens', 'halfhalf/fri, fullcreamch/fri, greens/fri');
  t('mac and cheese ketchup soy sauce', 'Mac and cheese/pan, ketchup/fri, fullsoy/pan'); t('frozen broccoli, paper towels', 'Frozen broccoli=broccoli/fre, Paper towels/pan'); a.ok(K.hear(all, 'zzyzx gummies')[0].ask);
  for (const [k, v] of Object.entries(all.ing)) a.ok(K.hear(all, v.n.replace(/,/g, '')).some(x => x.k === k), v.n + ' ' + JSON.stringify(K.hear(all, v.n.replace(/,/g, ''))));
  for (const [k, v] of Object.entries(book.ing)) a.ok(K.suggest(book, v.n).includes(k), v.n);
  for (const k of Object.keys(all.ing)) a.ok(K.PLACES.some(p => p[0] === K.place(all, k)), k);
});
test('matches recipes to the kitchen', () => {
  const r = by('beef-tacos'), all = r.ing.map(i => i[0]); a.equal(K.match(r, all).miss.length, 0); a.deepEqual(K.match(r, all.filter(k => k !== 'salsa')).miss, ['salsa']);
  a.deepEqual(K.match(r, [...all.filter(k => k !== 'gbeef'), 'gturkey']).miss, ['gbeef']);
  a.deepEqual(K.match(by('lemon-herb-chicken'), ['chxthigh']).swaps, [['chxbreast', 'chxthigh']]);
  const chili = by('veggie-chili'), one = chili.ing.map(i => i[0]).filter(k => !['blackbeans', 'kidney'].includes(k)); a.equal(K.match(chili, [...one, 'whitebeans']).miss.length, 1); // one can can't fill two gaps
  const x = K.ideas(book, Object.keys(book.ing)); a.equal(x.ready.length, book.recipes.length); a.equal(x.almost.length, 0);
  const m = K.ideas(book, Object.keys(book.ing), { avoid: 'M' }); a.ok(m.hid && m.ready.every(y => !y.r.al.includes('M'))); a.equal(K.ideas(book, ['salt', 'pepper', 'oliveoil']).start.length, 0);
});
test('shopping list adds meals together', () => {
  const q = (m, k) => K.shopping(book, m).find(x => x.k === k)?.qty, one = id => ({ id, n: by(id).n });
  a.equal(q([one('beef-tacos')], 'gbeef'), '1 lb'); a.equal(q([one('beef-tacos'), one('beef-chili')], 'gbeef'), '2¼ lb'); a.equal(q([{ id: 'beef-tacos', n: 6 }], 'gbeef'), '1½ lb'); a.equal(q([{ id: 'beef-tacos', n: 6 }], 'corntort'), '12');
  a.equal(q([one('chicken-burrito-bowl'), one('breakfast-burrito')], 'blackbeans'), '2 cans'); a.equal(q([one('steak-salad')], 'romaine'), undefined); a.equal(q([one('beef-broccoli')], 'broccoli'), '5 cups, about 1 lb'); a.deepEqual(K.shopping(book, [{ id: 'gone', n: 2 }]), []);
  // never tells you to buy clearly less than the recipes need
  for (const r of book.recipes) for (const n of [1, r.n, 7]) for (const x of K.shopping(book, [{ id: r.id, n }])) {
    a.match(x.qty, /^[\d⅛¼⅓½⅔¾]/, r.id); const F = { '⅛': .125, '¼': .25, '⅓': 1 / 3, '½': .5, '⅔': 2 / 3, '¾': .75 }, [, d, f, u] = x.qty.split(',')[0].match(/^(\d*)([⅛¼⅓½⅔¾]?) ?(\w*)/), v = (+d || 0) + (F[f] || 0), U = book.ing[x.k].u;
    const VOL = { t: 1, T: 3, c: 48, tsp: 1, tbsp: 3, cup: 48 }, W = { can: U.can, lb: 453.6, oz: 28.35 }, out = u.replace(/s$/, ''), i = r.ing.find(i => i[0] === x.k);
    if (VOL[out]) { if (VOL[i[2]]) a.ok(v * VOL[out] >= i[1] * VOL[i[2]] * n / r.n * .96 - .03, `${r.id} for ${n}: ${x.n} ${x.qty}`); }
    else a.ok(v * (W[out] ?? U.e) >= x.g * .96 - .3 - (x.a === 'Produce' && !W[out] ? .1 * U.e : 0), `${r.id} for ${n}: ${x.n} ${x.qty} < ${x.g} g`);
  }
});

// ---- walmart
import * as W from '../js/walmart.js';
test('walmart links', () => {
  const id = (t, x) => W.product(t, x)?.id ?? null;
  a.equal(id('https://www.walmart.com/ip/Fresh-Lemon-Each/41752773?athbdg=L1&from=/search'), '41752773'); a.equal(id('Great Value Black Beans https://walmart.com/ip/10534083'), '10534083'); a.equal(id('www.walmart.com/ip/123456789'), '123456789');
  for (const t of ['https://notwalmart.com/ip/x/12345678', 'https://walmart.com.evil.io/ip/12345678', 'https://www.walmart.com/search?q=12345678', 'https://www.walmart.com/ip/x', '', 'lemons', 'https://evil.io/?u=walmart.com/ip/x']) a.equal(id(t), null, t);
  a.equal(W.product('https://www.walmart.com/ip/GV-Diced-Tomatoes-14-5-oz/10415307').name, 'GV Diced Tomatoes 14.5 oz'); a.equal(W.product('Check this out! https://www.walmart.com/ip/Fresh-Lime-Each/44391100').name, 'Fresh Lime Each'); a.equal(W.product('https://www.walmart.com/ip/a/44391100', 'Fresh Lime, Each - Walmart.com').name, 'Fresh Lime, Each');
  a.equal(W.cartUrl([{ id: '41752773', q: 2 }, { id: '10534083', q: 1 }]), 'https://www.walmart.com/sc/cart/addToCart?items=41752773_2,10534083_1');
});
test('walmart cart adds up a product used twice', () => a.match(W.cartUrl([{ id: '11111', q: 1 }, { id: '22222', q: 1 }, { id: '11111', q: 2 }]), /items=11111_3,22222_1$/));
test('walmart packs', () => {
  const n = (k, g, name) => W.packs(g, W.packGrams(name, book.ing[k]));
  a.equal(n('lemon', 48 * 3, 'Fresh Lemon, Each'), 3); a.equal(n('gbeef', 453.6 * 2.25, 'All Natural 90% Lean Ground Beef, 1 lb'), 3); a.equal(n('egg', 400, 'Large White Eggs, 12 Count'), 1); a.equal(n('blackbeans', 508, 'Black Beans, 15.5 oz Can'), 2); a.equal(n('soy', 48, 'Less Sodium Soy Sauce, 15 fl oz'), 1); a.equal(n('spinach', 240, 'Baby Spinach 6 oz'), 2); a.equal(n('corntort', 24 * 40, 'Corn Tortillas, 30 ct'), 2);
  for (const s of ['Black Beans, 15 oz, 4 Pack', 'Chicken Breast, 2.25 - 3.2 lb Tray', 'Chicken Breasts', 'Tuna, 5 oz Can, 12 Count']) a.equal(n('blackbeans', 500, s), null, s);
  for (const v of Object.values(book.ing)) a.match(W.searchFor(K.shopName(v.n)), /^[^,]{3,}$/);
});

test('a full recipe book', () => {
  a.ok(book.recipes.length >= 500, `${book.recipes.length} recipes`);
  const n = f => book.recipes.filter(f).length;
  for (const [m, min] of [['breakfast', 60], ['lunch', 80], ['dinner', 150], ['snack', 60]]) a.ok(n(r => r.m.includes(m)) >= min, m);
  // the allergy filter still leaves plenty to eat
  for (const x of 'MEFSTPWYN') for (const m of ['breakfast', 'lunch', 'dinner', 'snack']) a.ok(R.find(book, { avoid: x, meal: m }).list.length >= 20, `${m} without ${x}`);
  // every allergen an ingredient always has is on the recipe
  for (const r of book.recipes) for (const [k] of r.ing) for (const c of book.ing[k].al) if (c === c.toUpperCase()) a.ok(r.al.includes(c), r.id); else a.ok(r.al.includes(c.toUpperCase()) || r.chk.includes(c), r.id);
  for (const r of book.recipes) if (r.tags.includes('vegetarian')) a.ok(!/chicken|beef|pork|turkey|bacon|ham\b|salmon|tuna|shrimp|sausage/i.test(r.ing.map(i => book.ing[i[0]].n).join()), r.id);
});

// ---- My recipes
import * as M from '../js/mine.js'; import * as R0 from '../js/recipes.js'; import fs0 from 'node:fs';
const mb = JSON.parse(fs0.readFileSync(new URL('../data/recipes.json', import.meta.url))), L = s => M.line(mb, s), G = s => Math.round(M.grams(mb, L(s))?.g ?? -1);
test('own recipes: amounts are read the way people write them', () => {
  for (const [s, k, g] of [['2 lbs chicken breast', 'chxbreast', 907], ['½ cup heavy cream', 'heavycream', 119], ['2 (6 oz) salmon fillets', 'salmon', 340], ['1 (15 oz) can black beans, drained', 'blackbeans', 255], ['2 x 400g tins chickpeas', 'chickpeas', 480], ['2T soy sauce', 'fullsoy', 32], ['1 lb 80/20 ground beef', 'beef80', 454], ['93/7 ground beef - 1 lb', 'beef93', 454], ['4 chicken breasts (about 2 lbs)', 'chxbreast', 907], ['1 cup + 2 tbsp flour', 'flour', 141], ['Chicken breast 500g', 'chxbreast', 500], ['Flour: 1 cup', 'flour', 125], ['1-2 tbsp olive oil', 'oliveoil', 20], ['1 cup/240ml milk', 'milk', 244], ['16 oz box penne', 'pasta', 454], ['1 inch piece ginger, grated', 'ginger', 15]]) { a.equal(L(s).k, k, s); a.equal(G(s), g, s); }
  a.ok(G('2 cups cooked rice') > 100 && G('2 cups cooked rice') < 125); a.equal(G('2 cups rice'), 370); // cooked rice is mostly water
});
test('own recipes: nothing is guessed silently', () => {
  a.equal(M.state(mb, L('olive oil')), 'none'); a.equal(M.state(mb, L('salt to taste')), 'none'); a.equal(M.state(mb, L('cilantro, for garnish')), 'little'); a.equal(M.state(mb, L('? salmon')), 'amt'); a.equal(M.state(mb, L('oregano')), 'little'); a.equal(M.state(mb, L('1 cup water')), 'free');
  for (const s of ['2 tbsp gochujang', '1 cup sugar free maple syrup', '1 cup unicorn dust']) a.equal(M.state(mb, L(s)), 'food', s);
  a.equal(M.pickFood({ plain: [], brands: [{ name: 'Vegan Butternut Squash Bisque', per: { cal: 38 } }] }, 'vegan butter'), null); a.equal(M.pickFood({ dropped: 'x', plain: [{ name: 'Cottage cheese', per: { cal: 82 } }], brands: [] }, 'cottage cheese wrap'), null);
});
test('cookbook lines: right weights, very little yellow', async () => {
  const fs = await import('fs'), lines = fs.readFileSync(new URL('./fixtures/cookbook-lines.txt', import.meta.url), 'utf8').trim().split('\n').flatMap(x => M.split(mb, x)), c = {}; for (const x of lines) { const s = M.state(mb, L(x)); c[s] = (c[s] || 0) + 1; }
  a.ok(lines.length > 390 && ((c.food || 0) + (c.amt || 0) + (c.ask || 0)) / lines.length < .13, JSON.stringify(c)); // before the USDA search fills in most of the rest
  for (const [s, k, g] of [['1 tsp Urfa or Aleppo chile flakes', 'flakes', 1.8], ['1 onion, thinly sliced (1 1/4 cups/160g)', 'onion', 160], ['3 1/2 tbsp/50g unsalted butter', 'unsalted', 50], ['1 lb 2 oz/500g cherry tomatoes', 'cherry', 500], ['2 large eggplants (1 lb 9 oz/700g)', 'eggplant', 709], ['1/2 cup walnuts or pecans, chopped', 'walnuts', 58.5], ['1 pound dried spaghetti', 'pasta', 454], ['2 cups half-and-half', 'halfhalf', 484], ['1 baguette', 'sourdough', 250], ['1 9-inch pie crust', 'piecrust', 229], ['14 oz/400g canned chickpeas, drained and rinsed', 'chickpeas', 240], ['2 pounds mussels, scrubbed', 'mussels', 227]]) { const l = L(s); a.equal(l.k, k, s); a.ok(Math.abs(M.grams(mb, l).g - g) < Math.max(.6, g * .02), s + ' ' + M.grams(mb, l).g); }
  for (const s of ['1/2 cup candied ginger', '2 cups pumpkin butter', '2 dried limes']) a.equal(M.state(mb, L(s)), 'food', s); // not the plain food
  a.match(M.build(mb, { id: 'x', v: 1, t: 'x', n: 1, m: ['dinner'], steps: [], lines: [L('1 cup shrimp stock')] }).al, /S/);
  a.deepEqual(M.split(mb, '1 whole head of garlic, top sliced off').map(x => L(x).k), ['garlic']); a.equal(M.state(mb, L('1 quart peanut oil, for frying')), 'none'); a.equal(M.state(mb, L('2 tbsp olive oil, for frying')), 'ok'); a.equal(L('2 tablespoons nonfat dry milk').k, 'drymilk');
  a.equal(Math.round(M.grams(mb, L('2 lb bone-in, skin-on chicken thighs')).g), 726); // a fifth is bone
  a.equal(M.pickFood({ plain: [{ name: 'Celery root 100% juice', per: { cal: 20 } }], brands: [{ name: 'Lemongrass Chicken', per: { cal: 150 } }] }, 'celery root'), null);
  const open = [{ ...L('1 cup unicorn'), raw: '1 tsp Urfa or Aleppo chile flakes', k: undefined }, { ...L('salt'), own: 5 }], next = M.again(mb, open); a.equal(next[0].k, 'flakes'); a.equal(next[1], open[1]);
});
const posts = ["HIGH PROTEIN LASAGNA SOUP 🍝🔥\n\nSave this one for later! It's SO good.\n\nServes 4 | 480 cals | 42g protein\n\nIngredients:\n- 1 lb 93/7 ground beef\n- 1 yellow onion, diced\n- 4 cloves garlic, minced\n- 1 (24 oz) jar marinara sauce\n- 4 cups low sodium beef broth\n- 8 oz lasagna noodles, broken\n- 1 cup cottage cheese\n- 1/2 cup shredded mozzarella\n- 1 tsp Italian seasoning\n- Salt & pepper to taste\n\nInstructions:\n1. Brown the beef with the onion and garlic.\n2. Add marinara and broth. Bring to a boil.\n3. Add noodles and cook 12 minutes.\n4. Top with cottage cheese and mozzarella.\n\nFollow @fitfoodie for more! 💪\n#highprotein #lasagnasoup", "Hot Honey Chicken Bowls 🍯🌶️\n\n✨What you’ll need:\nFor the chicken:\n• 1.5 lbs chicken thighs\n• 2 tbsp avocado oil\n• 1 tsp each: smoked paprika, garlic powder, onion powder, salt\nFor the bowls:\n• 2 cups cooked rice\n• 1 avocado\n• 1 cucumber\nHot honey sauce:\n• ¼ cup honey\n• 1 tbsp hot sauce\n\nHow to make it:\n1️⃣ Toss the chicken with oil and spices.\n2️⃣ Air fry at 400F for 15 min.\n3️⃣ Mix honey and hot sauce, drizzle over and serve!\n\nMakes 4 bowls\nPer bowl: 520 calories, 38P 45C 20F", "3 Ingredient Banana Pancakes\n\n2 ripe bananas\n4 eggs\n1/2 cup oats\n\nBlend everything until smooth. Cook on a greased pan over medium heat 2 min per side. Top with berries!", "Viral Marry Me Chicken! Ingredients: 2 chicken breasts, 1 tbsp olive oil, 3 cloves garlic, 1/2 cup heavy cream, 1/2 cup chicken broth, 1/3 cup sun dried tomatoes, 1/2 cup parmesan, 1 tsp oregano. Instructions: 1. Sear the chicken 5 min per side. 2. Remove it and cook the garlic. 3. Add cream, broth, parmesan and tomatoes. 4. Return the chicken and simmer until 165F.", "Overnight oats\n40g oats\n200ml almond milk\n1 tbsp chia seeds\n30g vanilla protein powder\n100g blueberries\nMix it all, leave in the fridge overnight", "the easiest weeknight dinner you'll make all month\n\ncreamy tuscan shrimp pasta\nserves 4 (25 min)\n\n8oz pasta\n1lb shrimp\nolive oil\nsalt, pepper, paprika\n3 garlic cloves\n1 cup half + half\nhandful spinach\n\nboil pasta. season shrimp and sear 2 min each side in oil. add garlic, half and half, spinach. toss it together."];
test('own recipes: whole captions', () => {
  const [soup, bowl, pan, marry, oats, pasta] = posts.map(p => M.readPost(mb, p)), shape = d => [d.t, d.n, d.min, d.said, d.lines.length, d.steps.length];
  a.deepEqual(shape(soup), ['High protein lasagna soup', 4, null, 480, 11, 4]); a.deepEqual(shape(bowl), ['Hot Honey Chicken Bowls', 4, null, 520, 11, 3]); a.deepEqual(shape(pan).slice(0, 5), ['3 Ingredient Banana Pancakes', null, null, null, 3]);
  a.deepEqual(shape(marry), ['Viral Marry Me Chicken', null, null, null, 8, 4]); a.equal(oats.lines.length, 5); a.equal(pasta.n, 4); a.equal(pasta.min, 25); a.equal(pasta.lines.length, 9);
  const b = M.build(mb, { id: 'my-1', v: 1, ...bowl }); a.ok(Math.abs(b.per.cal - 520) < 26, 'near the stated 520: ' + b.per.cal); a.deepEqual(b.off, []); a.deepEqual(M.readPost(mb, '').lines, []);
});
test('own recipes: allergens and labels stay careful', () => {
  const mk = t => M.build(mb, { id: 'x', v: 1, t: 'x', n: 1, m: ['dinner'], t: 'X', min: null, steps: [], lines: t.split('|').map(L) });
  const o = mk('1 cup mystery cashew cream|1 cup broccoli'); a.match(o.al, /T/); a.ok(!o.tags.includes('vegan') && !o.tags.includes('vegetarian')); a.match(o.chk, /m/); a.deepEqual(o.gap.length, 8);
  a.ok(mk('1 cup broccoli|1 tbsp olive oil').tags.includes('vegan')); a.ok(!mk('1 cup broccoli|1 tbsp honey').tags.includes('vegan')); a.ok(!mk('2 eggs').tags.includes('vegan'));
  a.equal(M.allergens('butternut squash'), ''); a.equal(M.allergens('almond milk'), 'T'); a.match(M.allergens('peanut butter'), /P/); a.ok(!M.allergens('peanut butter').includes('M'));
});
test('own recipes: a light version is never counted as the full-fat one', () => {
  a.equal(L('1 oz light cream cheese').k, 'creamch'); a.equal(L('1 cup lite sour cream').k, 'sourcream'); a.equal(L('2 tbsp light butter').k, undefined); a.equal(L('12 oz shells').k, 'pasta'); a.equal(L('6 taco shells').k === 'pasta', false); a.equal(L('1/4 cup light brown sugar').k, 'brownsugar');
  a.equal(M.readPost(mb, 'Taco pasta\nPrep: 10 min | Cook: 20 min | Serves: 6\n1 lb shells').min, 30);
});
test('the closest title comes first, whatever the day', () => { for (let d = 1; d < 29; d++) a.equal(R0.find(mb, { q: 'beef tacos', seed: '2027-01-' + d }).list[0].id, 'beef-tacos'); });
test('kid friendly: rules hold, and toddler tips fit the ingredients', () => {
  const kids = mb.recipes.filter(r => r.tags.includes('kids')), tips = id => R0.toddler(mb, mb.recipes.find(r => r.id === id)).join(' ');
  a.ok(kids.length >= 75, kids.length + ''); for (const m of ['breakfast', 'lunch', 'dinner', 'snack']) a.ok(kids.filter(r => r.m.includes(m)).length >= 15, m);
  for (const r of kids) { a.ok(r.per.sod <= 700, r.id); for (const t of R0.toddler(mb, r)) a.ok(!/undefined|Not for under 4/.test(t), r.id + ': ' + t); if (r.ing.some(i => i[0] === 'honey')) a.match(tips(r.id), /baby under 1/, r.id); }
  a.match(tips('kid-ricotta-pea-pasta'), /Squash peas/); a.match(tips('kid-fish-sticks'), /bones/); a.equal(tips('kid-buttery-noodles'), '');
  for (const q of ['toddler', 'kid friendly dinner', 'kids pasta']) { const l = R0.find(mb, { q }).list; a.ok(l.length > 5 && l[0].tags.includes('kids'), q); }
  const own = M.build(mb, { id: 'my-1', v: 1, n: 2, m: ['snack'], t: 'X', min: null, steps: [], kids: true, lines: [L('1 cup grapes'), L('1/4 cup almonds')] }); a.ok(own.tags.includes('kids')); const o = R0.toddler(mb, own).join(' '); a.match(o, /quarters/); a.match(o, /Not for under 4: almonds/);
});
test('own recipes: only safe web links', () => {
  a.equal(M.postBox('https://www.instagram.com/reels/ABC12-_/?x=1'), 'https://www.instagram.com/reel/ABC12-_/embed/captioned/'); a.equal(M.postBox('https://www.instagram.com/some.cook/p/ABC123/'), 'https://www.instagram.com/p/ABC123/embed/captioned/'); for (const x of ['', 'https://www.instagram.com/some.cook/', 'https://instagram.com.evil.com/p/ABC123/', 'https://vm.tiktok.com/ABC123/']) a.equal(M.postBox(x), '');
  a.equal(M.link('see https://www.instagram.com/reel/ABC/?igsh=MT&utm_source=x'), 'https://www.instagram.com/reel/ABC/'); a.equal(M.link('javascript:alert(1)'), ''); a.equal(M.link('https://u:p@evil.com/x'), ''); a.equal(M.link('2.5 cups of milk'), ''); a.equal(M.site('https://vm.tiktok.com/x'), 'TikTok');
});
test('own recipes: a damaged one never breaks the book', () => { const w = console.warn; console.warn = () => {}; const b = M.merge(mb, [{ id: 'my-bad' }]); console.warn = w; a.equal(b.recipes.length, mb.recipes.length); });
// ---- cookbook pages
const Pg = await import('../js/pages.js'), Rd = await import('../js/amounts.js');
// Lays text out like a page: [x, y, 'text', size]
const page = l => l.map(([x, y, t, h = 20]) => { let at = x; return Pg.makeLine(t.split(' ').map(w => { const o = { t: w, x0: at, x1: at + w.length * h * .5, y0: y, y1: y + h, h }; at = o.x1 + h * .25; return o; })); });
const read = l => Pg.one(mb, Pg.order(page(l))), ings = r => r.ing.map(i => i.t);
test('pages: two columns, wrapped lines, steps', () => {
  const r = read([[50, 20, 'Winter Lentil Stew', 40], [50, 80, 'SERVES 6'], [50, 130, 'Ingredients'], [400, 130, 'Method'], [50, 160, '1 tablespoon olive oil'], [400, 160, '1 Heat the oil and brown the sausage for'], [50, 190, '2 carrots, peeled and'], [400, 190, '8 minutes.'], [62, 214, 'sliced'], [400, 220, '2 Add 1 cup water and simmer until soft.'],
    [50, 245, '⅛ teaspoon red pepper'], [62, 269, 'flakes'], [50, 300, 'Salt and pepper'], [50, 330, '6 cups low-sodium'], [62, 354, 'chicken broth'], [50, 385, '2 tbsp red wine vinegar'], [400, 250, '3 Stir in the vinegar.']]);
  a.equal(r.t, 'Winter Lentil Stew'); a.deepEqual(r.info, ['SERVES 6']); a.deepEqual(ings(r), ['1 tablespoon olive oil', '2 carrots, peeled and sliced', '⅛ teaspoon red pepper flakes', 'Salt and pepper', '6 cups low-sodium chicken broth', '2 tbsp red wine vinegar']); a.deepEqual(r.steps, ['Heat the oil and brown the sausage for 8 minutes.', 'Add 1 cup water and simmer until soft.', 'Stir in the vinegar.']);
});
test('pages: what is and is not an ingredient', () => {
  for (const t of ['½ cup sugar', '1 (14.5-ounce) can diced tomatoes', '2 large eggs', '12 ounces spaghetti', '? cup milk']) a.ok(Pg.isIng(mb, t), t);
  for (const t of ['1 Heat the oven to 350°F', 'Serves 4', '45 minutes', '3 Add everything else, cover and roast for 3 hours.', '8 bananas, then stir in the sugar', '107', 'Cook in butter for 3 minutes a side.']) a.ok(!Pg.isIng(mb, t), t);
});
test('pages: a whole book, with a recipe over two pages and an index', () => {
  const rec = (t, x) => page([[50, 20, t, 40], [50, 70, 'I love this one, and 2 cups of it is never enough for anyone.'], [50, 100, 'Serves 4'], [50, 130, '1 cup rice'], [50, 160, '2 cups milk'], ...x]);
  const f = Pg.find(mb, [page([[50, 20, 'Introduction', 40], [50, 70, 'Cooking is a pleasure in the cold months of the year.']]), rec('Rice Pudding', [[50, 200, '1. Simmer the rice in the milk.']]), rec('Milk Rice', []), page([[50, 20, '1. Warm the milk.'], [50, 50, '2. Add the rice.']]), page([[50, 20, 'Index', 40], [50, 70, 'Milk Rice, 3'], [50, 100, 'Rice Pudding, 2']])].map(Pg.order));
  a.deepEqual(f.map(r => [r.t, r.page, r.ing.length, r.steps.length]), [['Rice Pudding', 2, 2, 1], ['Milk Rice', 3, 2, 2]]); const back = M.readPost(mb, Pg.asText(f[0])); a.equal(back.n, 4); a.equal(back.lines.length, 2); a.equal(back.steps.length, 1);
});
test('serves beats makes, and an amount keeps its space', () => { a.equal(M.readPost(mb, 'Banana bread\nMakes 1 loaf, serves 10\n1 cup flour').n, 10); a.equal(M.readPost(mb, 'Cookies\nMakes 12\n1 cup flour').n, 12); a.equal(L('3½ pounds beef chuck').raw, '3 1/2 pounds beef chuck'); a.ok(Math.abs(L('3½ pounds beef chuck').q - 3.5) < .001); });
test('used up: back on the list without an amount, and once only', () => { const l = K.shopping(mb, [], ['milk', 'gone']); a.equal(l.length, 1); a.equal(l[0].qty, ''); a.equal(l[0].k, 'milk'); });

test('links inside an ebook', async () => {
  const { target, plain } = await import('../js/bookread.js');
  assert.deepEqual(target('c%203.xhtml#r2', 'OPS/text/c 1.xhtml'), ['OPS/text/c 3.xhtml', 'r2']); assert.deepEqual(target('../img/a%20b.png', 'OPS/text/c 1.xhtml'), ['OPS/img/a b.png', undefined]); assert.deepEqual(target('#n1', 'a/b.xhtml'), ['a/b.xhtml', 'n1']);
  assert.equal(plain('Crème  Brûlée & Berries'), plain('CREME BRULEE & BERRIES'));
});

test('photos go with the right recipe', async () => {
  const { matchPics } = await import('../js/pics.js'), r = i => ({ r: i }), p = x => ({ p: x, alt: 'image' }), n = x => ({ n: x }), f = { f: 1 }, size = [500, 500, 500];
  const is = (line, want) => a.deepEqual(matchPics([f, ...line], size, ['Plum Cake', 'Lentil Soup', 'Corn Salad']), want);
  is([r(0), p('a'), n(500), r(1), p('b'), n(500), r(2), n(500)], { 0: 'a', 1: 'b' }); // under the name
  is([p('a'), r(0), n(500), p('b'), r(1), n(500), p('c'), r(2), n(500)], { 0: 'a', 1: 'b', 2: 'c' }); // above the name, one long chapter
  is([r(0), n(500), p('a'), r(1), n(500), p('b'), r(2), n(500), p('c')], { 0: 'a', 1: 'b', 2: 'c' }); // at the end of each recipe
  is([p('a'), r(0), n(500), f, p('x'), f, r(1), n(500), f, p('c'), r(2), n(500)], { 0: 'a', 1: 'x', 2: 'c' }); // a page of its own
  is([p('z'), n(3000), r(0), n(500)], {}); // a chapter opener is nobody's
  is([r(0), n(2500), p('z'), n(900)], {}); // long after the recipe ended
  is([r(0), n(500), { p: 'a', alt: 'Corn Salad' }, r(1), n(500), f, r(2), n(500)], { 2: 'a' }); // the book says so itself
});
test('the ISBN page is not a recipe', async () => { const { junk } = await import('../js/pages.js'); for (const t of ['Isbn 9780525611646', 'eISBN: 978-0-525-61164-6', 'Copyright 2021']) a.ok(junk(t), t); for (const t of ['Menemen', 'Baked za’atar tomatoes and mascarpone', '7-Up Cake', '1-2-3-4 Cake']) a.ok(!junk(t), t); });
