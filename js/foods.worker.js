// Holds the food lists in memory and searches them. Runs off the main thread, works offline after the first load.
// Lists: USDA everyday foods, dishes worked out from USDA ingredients, restaurant menus, and packaged foods (USDA, then Open Food Facts).
const chunks = []; let man, base, loading, vocab, W = { also: [], rank: [], nice: [], pick: [], dish: [] };
const COL = ['cal', 'p', 'c', 'f', 'fib', 'sug', 'sod', 'fe'];
const norm = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f'’®™]/g, '').replace(/\b([a-z])\.(?=[a-z]\b)/g, '$1').replace(/[^a-z0-9%\n]+/g, ' ');
const STOP = new Set(['of', 'the', 'a', 'an', 'with', 'and', 'in', 'some']);
const stem = t => t.length > 4 && t.endsWith('ies') ? t.slice(0, -3) : t.length > 4 && t.endsWith('oes') ? t.slice(0, -2) : t.length > 3 && /[^s]s$/.test(t) ? t.slice(0, -1) : t;
// A store's own brands answer to the store's name.
const STORE = [[/^(great value|marketside|bettergoods|sams choice|equate|freshness guaranteed|parents choice)\b/, 'walmart'], [/^(essential everyday|wild harvest|culinary circle|equaline|super chill)\b/, 'cub foods'], [/^(good gather|market pantry|favorite day|archer farms|simply balanced)\b/, 'target'], [/^(365|whole foods)\b/, 'whole foods'],
  [/^members mark\b/, 'sams club'], [/^kirkland\b/, 'costco'], [/^(simply nature|millville|specially selected|clancys|friendly farms|fit active|happy farms|bentons|seasons choice|kirkwood|livegfree|live g free|mama cozzis|burmans|savoritz|countryside creamery|lovenfresh|l oven fresh|park street deli|emporium selection|elevation)\b/, 'aldi']];

async function bytes(x) {
  const url = new URL(`data/${x.f}?v=${man.version}-${x.bytes}`, base).href;
  let c, r; try { c = await caches.open('bigdill-foods'); r = await c.match(url); } catch {}
  if (!r) {
    r = await fetch(url); if (!r.ok) throw Error('HTTP ' + r.status);
    if (c) { try { await c.put(url, r.clone()); } catch {} }
  }
  let b = await r.arrayBuffer(); const h = new Uint8Array(b, 0, 2);
  // Some hosts unpack .gz on the way: only unpack if it is still packed.
  if (h[0] === 31 && h[1] === 139) b = await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  return new TextDecoder().decode(b).split('\f');
}
async function get(x, k) {
  const raw = await bytes(x), n = norm(raw[0]).split('\n'), b = norm(raw[1]).split('\n'), also = k === 'plain' ? W.also : k === 'dish' ? W.dish : null, rows = Array(n.length);
  for (let i = 0; i < n.length; i++) { let y = b[i].trim(); if (y && k !== 'place') for (const [re, s] of STORE) if (re.test(y)) { y += ' ' + s; break; } const o = also?.[i]; rows[i] = ' ' + n[i].trim() + ' |' + (y ? ' ' + y + ' ' : ' ') + (o ? '|; ' + norm(o.replace(/[;,]/g, '\n')).split('\n').map(x => x.trim()).join(' ; ') + ' ;' : ''); }
  return { k, f: x.f, raw, ...lines(rows.join('\n')), pop: '' };
}
// One long string searches far faster than hundreds of thousands of short ones, and takes less memory. `at` holds where each line starts.
function lines(text) { const at = [0]; for (let j = text.indexOf('\n'); j >= 0; j = text.indexOf('\n', j + 1)) at.push(j + 1); at.push(text.length + 1); return { text, starts: Uint32Array.from(at) }; }
const lineAt = (s, p) => { let a = 0, b = s.length - 1; while (b - a > 1) { const m = (a + b) >> 1; s[m] <= p ? a = m : b = m; } return a; };
const rowOf = (c, i) => c.text.slice(c.starts[i], c.starts[i + 1] - 1);
const cell = (c, i, k) => { const s = (c.col ||= {})[k] ||= lines(c.raw[k]).starts; return c.raw[k].slice(s[i], s[i + 1] - 1); };
function food(c, i) {
  const per = {}; COL.forEach((k, j) => { const v = cell(c, i, 5 + j); per[k] = v === '' ? null : +v; });
  const raw = cell(c, i, 0), plain = c.k === 'plain', name = raw.replace(/, NFS\b/g, '').replace(/, NS as to [^,]+/g, '');
  const ss = +cell(c, i, 3) || null, por = cell(c, i, 15);
  const f = { name, brand: cell(c, i, 1), unit: cell(c, i, 2), ss, hh: cell(c, i, 4), per, flag: !!cell(c, i, 14), src: c.raw[16] ? cell(c, i, 16) : 'usda' };
  if (por) f.por = por.split('|').map(x => { const j = x.lastIndexOf('~'); return { t: x.slice(0, j), g: +x.slice(j + 1) }; });
  f.key = 'u' + hash([raw, f.brand, f.unit, ss, f.hh, ...COL.map(k => per[k])].join('|'));
  if (plain && W.pick[i]) f.pick = W.pick[i]; if (c.k === 'place' && cell(c, i, 17)) f.drink = 1;
  return f;
}
function hash(s) { let a = 5381, b = 52711; for (let i = 0; i < s.length; i++) { const x = s.charCodeAt(i); a = Math.imul(a, 33) ^ x; b = Math.imul(b, 31) ^ x; } return (a >>> 0).toString(36) + (b >>> 0).toString(36); }

/** Calls f(chunk, row number, row text) for every row that has all the words, each from its start. */
function each(pre, kinds, f) {
  const seed = pre.reduce((a, b) => b.length > a.length ? b : a);
  for (const c of chunks) if (kinds.includes(c.k)) for (let p = c.text.indexOf(seed), i; p >= 0; p = c.text.indexOf(seed, c.starts[i + 1] - 1)) {
    i = lineAt(c.starts, p); const t = rowOf(c, i); if (pre.every(x => x === seed || t.includes(x))) f(c, i, t);
  }
}
// Words that make a food something else: "salmon" is not salmon salad, "steak" is not steak sauce.
const OTHER = / (candies|sauce|salad|seasoning|dressing|mix|candy|cereal|flavored|flavor|spread|dip|chips|snack|soup|sandwich|cake|bits|crumbles|substitute|imitation|meatless|powder|concentrate|babyfood|infant|toddler|leaves|glaze|marinade|jerky|gravy|topping|dry|dehydrated|berries|extract|creamer|filling|rinds|peels|skin|bran|flour|oil|tartare|teriyaki|loaf|pudding|juice|wrapped|stuffed) /g;
const ODD = / (alaska native|navajo|hopi|shoshone|apache|northern plains|southwest|puerto rican|unprepared|institutional|unenriched|low sodium|no salt|without salt|reduced|restructured|mechanically|separable|imported|new zealand|australian|uncooked|canned|frozen|dehydrated|fat free|from school|school lunch|breakfast type|extra lean) /g;
const count = (re, s) => { let n = 0; re.lastIndex = 0; while (re.test(s)) { n++; re.lastIndex--; } return n; };
function score(c, i, t, q) {
  const [n, b, also] = t.split('|'), name = ' ' + n.trim() + ' ', k = c.k, words = name.split(' ').length - 2; let s = 0, inName = 0;
  for (let j = 0; j < q.pre.length; j++) { const x = name.includes(q.pre[j]); if (x) inName++; const y = x ? name : t, w = q.pre[j]; if (y.includes(q.full[j]) || y.includes(w + ' ') || y.includes(w + 's ') || y.includes(w + 'es ')) s += 9; }
  const first = q.pre.some(w => name.startsWith(w)), extra = words - inName, other = count(OTHER, name) - count(OTHER, q.phrase);
  if (name === q.phrase || name === q.one) s += k === 'brand' || k === 'shop' ? 16 + Math.min(4, +c.pop[i] || 0) * 3.5 : 30; else if (name.startsWith(q.phrase) || name.startsWith(q.one)) s += 16; else if (name.includes(q.phrase)) s += 9;
  if (k === 'plain') {
    const r = +W.rank[i] || 0, head = name.split(' ').slice(1, q.pre.length + 2).join(' '), exact = also?.includes(';' + q.phrase + ';');
    if (first) s += 14; if (q.pre.length === 1 && !(name.includes(q.full[0]) || name.includes(q.pre[0] + ' ') || name.includes(q.pre[0] + 's ') || name.includes(q.pre[0] + 'es '))) s -= 12; if (q.pre.every(x => (' ' + head).includes(x))) s += 12; s -= Math.min(30, extra * 2.2) + Math.max(0, other) * 13 + count(ODD, name) * 7;
    if (/ (cooked|grilled|baked|roasted|brewed|scrambled|boiled) /.test(name)) s += 4; if (/ (raw|white|whole|plain|regular) /.test(name)) s += 6; if (name.includes(' nfs ')) s += 12;
    if (!inName) s -= 8; if (r) { const own = ' ' + norm(W.nice[i]).trim() + ' '; if (q.pre.every(x => own.includes(x))) s += 8 * r + (own.startsWith(q.pre[0]) ? 12 : 0) + (own === q.phrase || own === q.one ? 14 : 0) - (own.split(' ').length - 2 - q.pre.length) * 3; }
    if (exact) s += 26; else if (inName < q.pre.length && also?.includes(q.phrase)) s += 16;
  } else if (k === 'dish') {
    if (first) s += 12; if (also?.includes(';' + q.phrase + ';')) s += 50; else if (also?.includes(q.phrase)) s += 24; s += 6 - Math.min(24, extra * 3) - Math.max(0, other) * 10 - (q.pre.length === 1 && extra && !also?.includes(';' + q.phrase + ';') ? 22 : 0);
  } else if (k === 'place') {
    const chain = q.pre.filter(x => b.includes(x)).length; s += chain * 6 + (q.chain && cell(c, i, 1) === q.chain ? 45 : 0); if (first) s += 10; s -= Math.min(26, extra * 2); if (cell(c, i, 16) !== 'old') s += 9; if (q.pre.length > chain && !inName) s -= 20;
    if (chain && cell(c, i, 17)) s -= 5; if (/ (kids|senior|half|catering|party|tray|no bun|without) /.test(name)) s -= 7;
  } else {
    const brand = q.pre.filter(x => b.includes(x)).length; if (first) s += 10; if (!inName) s -= 8; if (b.length > 2 && b.startsWith(q.pre[0])) s += 14; if ((b.trimEnd() + name).includes(q.phrase)) s += 10;
    s += (+c.pop[i] || 0) * 3.2 - Math.min(26, Math.max(0, extra - (brand ? 1 : 0)) * 2.2) - (brand ? 0 : Math.max(0, other) * 9); if (b.length < 3) s -= 10; if (name.trim() === b.trim()) s -= 18; if (c.k === 'shop') s += 2;
    if (cell(c, i, 14)) s -= 40;
  }
  return s;
}
const ask = tok => ({ tok, pre: tok.map(t => ' ' + stem(t)), full: tok.map(t => ' ' + t + ' '), phrase: ' ' + tok.join(' ') + ' ', one: ' ' + tok.map(stem).join(' ') + ' ' });
function rank(q, kinds, limit) {
  let hits = []; each(q.pre, kinds, (c, i, t) => { if (c.k !== 'plain' || W.rank[i] !== '-') hits.push([score(c, i, t, q), c, i]); });
  hits.sort((x, y) => y[0] - x[0]); const out = [], seen = new Set(); out.best = hits[0]?.[0] ?? -99; out.all = hits.length;
  for (const [, c, i] of hits) {
    // The same product in another size of package is one product.
    const f = food(c, i), g = f.ss || 100, w = norm(f.name).trim(), k = c.k === 'place' ? [w, f.brand, Math.round(f.per.cal * g / 1000)].join('|') : f.brand ? [w, norm(f.brand).trim(), Math.round(f.per.cal / 12)].join('|') : [w, Math.round(f.per.cal / 8)].join('|');
    if (seen.has(k)) continue; seen.add(k); if (c.k === 'plain' && W.nice[i]) { f.say = W.nice[i]; } out.push(f); if (out.length >= limit) break;
  }
  return out;
}

// ---- what people type
const SAY = [[/\bchi(?:ck|k|c)[ -]?fil+[ -]?(?:a|et|ay|le)?\b/g, 'chick fil'], [/\b(mc ?donalds?|mickey ds|mcds)\b/g, 'mcdonalds'], [/\bin ?(?:n|and) ?out\b/g, 'in n out'], [/\b(b ?dubs|bww)\b/g, 'buffalo wild wings'], [/\bpf changs?\b/g, 'p f changs'], [/\bjimmy johns?\b/g, 'jimmy johns'], [/\bhy ?vee\b/g, 'hy vee'],
  [/\b(pb ?(?:&|and|n) ?j|pbj|peanut butter (?:&|and|n) jelly)\b/g, 'peanut butter jelly sandwich'], [/\bbahn mi\b/g, 'banh mi'], [/\bcapp?uc+h?ino\b/g, 'cappuccino'], [/^blt$/g, 'bacon lettuce tomato sandwich'], [/\b(hamburger|burger) meat\b|^hamburger$(?=x)/g, 'ground beef'], [/\bground chuck\b/g, 'ground beef'], [/\bmac (?:&|and|n) cheese\b|\bmac ?n ?cheese\b/g, 'macaroni cheese'], [/\bexpresso\b/g, 'espresso'], [/\bcauliflour\b/g, 'cauliflower'],
  [/^(a |some )?(?:glass|cup|bowl|can|bottle|shot|plate|order|side|piece|slice|scoop|handful) of /g, ''], [/^(coke|coca ?cola)$/g, 'coca cola'], [/\boj\b/g, 'orange juice'], [/^(fries|french fry|fry)$/g, 'french fries'], [/^(pop|soda|soda pop)$/g, 'soft drink'], [/\bhot ?dish\b/g, 'hotdish'], [/\bsunny side up eggs?\b|\beggs? sunny side up\b/g, 'fried egg'], [/^(chix|chx)\b/g, 'chicken'], [/\bveggies?\b/g, 'vegetables'],
  [/\bquarter ?pounder\b/g, 'quarter pounder'], [/\bliquid ?iv\b/g, 'liquid iv'], [/\bmich ultra\b/g, 'michelob ultra'], [/\bspag\b/g, 'spaghetti'], [/\bparm\b/g, 'parmesan'], [/\bmozz\b/g, 'mozzarella'], [/\bcourgettes?\b/g, 'zucchini'], [/\baubergines?\b/g, 'eggplant'], [/\byoghurt\b/g, 'yogurt'], [/\bbar ?b ?q(ue)?\b|\bbarbeque\b/g, 'bbq'], [/\bjello\b/g, 'jell o'], [/\bwhopper junior\b/g, 'whopper jr'], [/\bmcnuggets?\b|\bmc nuggets?\b/g, 'mcnuggets']];
// Two ways to write one thing: the second is searched as well.
const TOO = [[/\bdonuts?\b/, 'doughnut'], [/\bdoughnuts?\b/, 'donut'], [/\bmacaroni\b/, 'mac'], [/\bbbq\b/, 'barbecue'], [/\bbarbecue\b/, 'bbq'], [/\bcoca cola\b/, 'coke'], [/\bmayo\b/, 'mayonnaise'], [/\bchili\b/, 'chile'], [/^wine$/, 'wine table'], [/^steak$/, 'beef steak'], [/^salad$/, 'lettuce salad'], [/^ground beef$/, 'beef ground'], [/\btater tots?\b/, 'potato puffs'], [/\brotisserie chicken\b/, 'chicken rotisserie'], [/\bhash ?browns?\b/, 'potato hash brown'], [/^soft drink$/, 'soft drink cola'], [/\bavo\b/, 'avocado'], [/\bchoc\b/, 'chocolate'], [/\bveg\b/, 'vegetable']];
const tokens = s => { const a = norm(s).trim().split(' ').filter(Boolean), b = a.filter(t => !STOP.has(t)); return b.length ? [...new Set(b)] : a; };

// ---- spelling (the rules follow Fareloch's, MIT, see tools/NOTICE-fareloch.txt)
const undouble = w => w.replace(/(.)\1+/g, '$1');
function readVocab(s) { const m = new Map(), und = new Map(); for (const x of s.split(' ')) { const [, w, t, n] = x.match(/^([a-z]+)(\*?)(\d+)$/) || []; if (!w) continue; m.set(w, { n: +n / 2, t: !!t }); const u = undouble(w); if (!und.has(u)) und.set(u, []); und.get(u).push(w); } const list = [...m.keys()].sort(); return { m, und, list }; }
/** Does an everyday word begin with this? Then it is a word half typed. */
function starts(w) { const l = vocab.list; let a = 0, b = l.length; while (a < b) { const m = (a + b) >> 1; l[m] < w ? a = m + 1 : b = m; } for (; l[a]?.startsWith(w); a++) if (l[a] !== w && vocab.m.get(l[a]).t && vocab.m.get(l[a]).n > 4) return true; return false; }
const AZ = 'abcdefghijklmnopqrstuvwxyz';
function near(w, far) {
  const out = new Map(), take = x => { const v = vocab.m.get(x); if (v?.t && x !== w) out.set(x, v.n - (x[0] === w[0] ? 0 : 3)); };
  for (const x of vocab.und.get(undouble(w)) || []) { take(x); if (out.has(x)) out.set(x, out.get(x) + 2); }
  const one = s => { const a = []; for (let i = 0; i <= s.length; i++) { const p = s.slice(0, i), r = s.slice(i); if (r) a.push(p + r.slice(1)); if (r.length > 1) a.push(p + r[1] + r[0] + r.slice(2)); for (const c of AZ) { if (r) a.push(p + c + r.slice(1)); a.push(p + c + r); } } return a; };
  const first = one(w); first.forEach(take);
  if (!out.size && far && w.length > 6) for (const x of new Set(first.filter(y => y[0] === w[0]))) one(x).forEach(take);
  return [...out].sort((a, b) => b[1] - a[1]);
}
/** The word that was meant, or null if this one is fine as it is. */
function respell(w, last) {
  if (!vocab || w.length < 4 || !/^[a-z]+$/.test(w)) return null;
  const v = vocab.m.get(w), sing = vocab.m.get(stem(w)); if (v?.t || sing?.t) return null; const part = last && starts(w);
  if (part) return null; // still being typed
  const has = Math.max(v?.n || 0, sing?.n || 0), best = near(w, !has)[0] || near(stem(w), false)[0]; if (!best) return null;
  return !has || best[1] >= has + 3.5 ? best[0] : null;
}

/** A chain named in the search, so that its own menu comes first. */
function chainIn(tok) {
  const s = ' ' + tok.join(' ') + ' '; let best = '';
  for (const c of chains().keys()) { const w = norm(c).trim().split(' ').filter(x => !STOP.has(x)), n = w.join(' '), short = w.filter(x => !EXTRA.test(x)).join(' '); if ([n, short].some(x => x.length > 2 && (s.includes(' ' + x + ' ') || s.includes(' ' + x.replace(/s$/, '') + ' ') && x.length > 5 && x !== 'chilis')) && c.length > best.length) best = c; }
  return best;
}
const EXTRA = /^(restaurant|brewhouse|pizza|bread|donuts|grill|steakhouse|subs|deli|sandwich|shop|company|coffee|cafe|bros|southwest|italian|barbeque|pit|general|store|seafood)$/;
// Big names whose menus are in no open list, so there is nothing true to show.
const NONE = { 'raising cane': "Raising Cane's", 'buffalo wild wings': 'Buffalo Wild Wings', 'texas roadhouse': 'Texas Roadhouse', 'dutch bros': 'Dutch Bros', crumbl: 'Crumbl', caribou: 'Caribou Coffee', davanni: "Davanni's", 'kwik trip': 'Kwik Trip', 'punch pizza': 'Punch Pizza' };
function run(tok) {
  const q = ask(tok); q.chain = chainIn(tok); const chain = q.chain, plain = rank(q, ['plain', 'dish'], 24), places = rank(q, ['place'], 60), brands = rank(q, ['brand', 'shop'], 80);
  const pre = q.pre, has = (s, t) => (' ' + norm(s)).includes(t);
  const named = brands.slice(0, 3).some(f => pre.some(t => has(f.brand, t) && !has(f.name, t))) && !(plain[0] && norm(plain[0].say || plain[0].name).startsWith(tok.join(' ')));
  return { plain, places, brands, named, chain: places.length ? chain : '', best: Math.max(plain.best, places.best, brands.best - 6), at: [plain.best + 14, places.best + (chain && places.length ? 200 : 0), brands.best + (named ? 16 : -8)] };
}
const any = r => r.plain.length + r.brands.length + r.places.length;
const merge = (a, b) => { const j = (x, y, n) => { const s = new Set(x.map(f => f.key)); return [...x, ...y.filter(f => !s.has(f.key))].slice(0, n); }, [p, q] = b.best > a.best ? [b, a] : [a, b]; return { ...a, best: p.best, at: a.at.map((x, i) => Math.max(x, b.at[i])), chain: a.chain || b.chain, plain: j(p.plain, q.plain, 24), places: j(p.places, q.places, 60), brands: j(p.brands, q.brands, 80) }; };
/** Which group goes on top: the one with the best match. */
const order = (r, fixed, s) => ({ ...r, fixed, none: NONE[Object.keys(NONE).find(k => s?.startsWith(k))], order: ['plain', 'places', 'brands'].filter(k => r[k].length).sort((a, b) => { const i = { plain: 0, places: 1, brands: 2 }; return (r.at?.[i[b]] ?? 0) - (r.at?.[i[a]] ?? 0); }) });
function search(text) {
  let s = ' ' + text.toLowerCase().replace(/[’']/g, '').replace(/[.,!?]+(?= |$)/g, ' ').replace(/\s+/g, ' ').trim() + ' '; s = s.trim(); for (const [re, to] of SAY) s = s.replace(re, to); s = s.trim(); if (!s) s = text;
  let tok = tokens(s); const none = { plain: [], places: [], brands: [], named: false, chain: '' }; if (!tok.length) return none;
  let r = run(tok), fixed;
  const alt = tok.map((t, i) => respell(t, i === tok.length - 1)); if (alt.some(Boolean)) { const t2 = tok.map((t, i) => alt[i] || t), r2 = run(t2); if (any(r2)) { fixed = t2.join(' '); r = r2; tok = t2; } }
  // The last word may be half typed or misspelled: look for the second only when the first finds no everyday food.
  const end = tok.length - 1, t3 = !r.plain.length && !r.places.length && respell(tok[end]); if (t3) { const r2 = run([...tok.slice(0, end), t3]); if (r2.plain.length || r2.places.length) { tok = [...tok.slice(0, end), t3]; fixed = tok.join(' '); r = merge(r2, r); } }
  for (const [re, to] of TOO) if (re.test(s)) { const x = run(tokens(s.replace(re, to))); if (any(x)) r = merge(r, x); }
  if (any(r) >= 3 || any(r) && tok.length < 2) return order(r, fixed, s);
  // "peanutbutter" and "pop tarts": split a word, or join two.
  for (let i = 0; i < tok.length; i++) {
    const w = tok[i], tries = []; if (tok[i + 1]) tries.push([...tok.slice(0, i), w + tok[i + 1], ...tok.slice(i + 2)]);
    if (vocab && !vocab.m.has(w)) for (let c = 3; c <= w.length - 3; c++) if (vocab.m.get(w.slice(0, c))?.t && vocab.m.get(w.slice(c))?.t) tries.push([...tok.slice(0, i), w.slice(0, c), w.slice(c), ...tok.slice(i + 1)]);
    for (const t of tries) { const x = run(t); if (any(x)) r = any(r) ? merge(r, x) : x; }
  }
  if (any(r) || tok.length < 2) return order(r, fixed, s);
  // Nothing has every word: leave out the one that loses least, and say so.
  let best; tok.forEach((t, i) => { const x = run(tok.filter((_, j) => j !== i)); if (any(x)) { const known = vocab?.m.get(t) || vocab?.m.get(stem(t)), v = x.best + (known ? -known.n : 12) + (x.chain ? 60 : 0); if (!best || v > best.v) best = { v, x, t }; } });
  if (best && order(r, fixed, s).none) return order(r, fixed, s);
  return best ? { ...order(best.x, fixed, s), dropped: best.t } : r;
}
let menus; function chains() {
  if (menus) return menus; const m = new Map(), c = chunks.find(x => x.k === 'place'); if (!c) return m;
  for (let i = 0; i < c.starts.length - 1; i++) { const b = cell(c, i, 1), x = m.get(b) || { n: 0, at: i, src: cell(c, i, 16) }; x.n++; m.set(b, x); } return menus = m;
}
const menu = b => { const c = chunks.find(x => x.k === 'place'), m = chains().get(b); return m ? Array.from({ length: m.n }, (_, j) => food(c, m.at + j)) : []; };

/** For recipe lines: the two USDA lists alone, in the order the matching in js/mine.js was made for. */
function cook(text) {
  const tok = norm(text).trim().split(' ').filter(t => t && !STOP.has(t)); if (!tok.length) return { plain: [], brands: [] };
  const go = tok => ({ plain: old(tok, 12, 'plain'), brands: old(tok, 40, 'brand') }), full = r => r.plain.length + r.brands.length; const r = go(tok); if (full(r) || tok.length < 2) return r;
  for (let i = tok.length - 1; i >= 0; i--) { const x = go(tok.filter((_, j) => j !== i)); if (full(x)) return { ...x, dropped: tok[i] }; } return r;
}
function old(tok, limit, kind) {
  const q = ask(tok), generic = kind === 'plain', hits = [];
  each(q.pre, [kind], (c, i, t) => {
    const [a, y] = t.split('|'), n = a, b = y.length > 1 ? y.split(' cub foods')[0] : ' '; if (generic && !q.pre.every(x => n.includes(x))) return; let s = 0, inName = 0;
    for (let j = 0; j < q.pre.length; j++) { const x = n.includes(q.pre[j]); if (x) inName++; const z = x ? n : b; if (z.includes(q.full[j]) || z.includes(q.pre[j] + ' ') || z.includes(q.pre[j] + 's ')) s += 7; }
    if (!generic && n.startsWith(q.pre[0])) s += 14; if (n === q.phrase) s += 25; else if (!generic && ((b + n.slice(1)).includes(q.phrase) || n.includes(q.phrase))) s += 12;
    if (!inName) s -= 12; if (b.length > 2 && b.startsWith(q.pre[0])) s += 16; s -= Math.min(30, (n.split(' ').length - 2 - inName) * 2.5);
    if (generic) { const head = n.split(' ').slice(1, q.pre.length + 2).join(' '); s += q.pre.some(x => n.startsWith(x)) ? 16 : 0; if (q.pre.every(x => (' ' + head).includes(x))) s += 14; if (/ (cooked|grilled|baked) /.test(n)) s += 3; if (/ (raw|white|whole|brewed|plain|regular) /.test(n)) s += 6; if (n.includes(' nfs ')) s += 9; if (/ baby food | infant /.test(n)) s -= 25; }
    hits.push([s, c, i]);
  });
  hits.sort((x, y) => y[0] - x[0]); const out = [], seen = new Set();
  for (const [, c, i] of hits) { const f = food(c, i), k = [f.name.toLowerCase(), f.brand.toLowerCase(), Math.round(f.per.cal / 5), f.ss].join('|'); if (seen.has(k)) continue; seen.add(k); delete f.pick; out.push(f); if (out.length >= limit) break; }
  return [...out.filter(f => !f.flag), ...out.filter(f => f.flag)]; // data that doesn't add up goes last
}

function upc(code) {
  for (const c of chunks) {
    if (c.k !== 'brand' && c.k !== 'shop') continue; const s = c.raw[13]; let i = -1;
    while ((i = s.indexOf(code, i + 1)) >= 0) {
      const a = s[i - 1], z = s[i + code.length];
      if ((!a || a === ',' || a === '\n') && (!z || z === ',' || z === '\n')) return food(c, lineAt((c.col ||= {})[13] ||= lines(s).starts, i));
    }
  }
  return null;
}
// Small files first, so everyday foods and menus are there while the packaged foods still come down.
const files = () => [...(man.words ? [[man.words, 'words'], [man.pop, 'pop']] : []), [man.generic, 'plain'], ...(man.more || []).filter(x => x.k !== 'shop').map(x => [x, x.k]), ...man.branded.map(x => [x, 'brand']), ...(man.more || []).filter(x => x.k === 'shop').map(x => [x, 'shop'])];
let pops = null;
async function load() {
  man ||= await (await fetch(new URL('data/manifest.json', base), { cache: 'no-cache' })).json().catch(() => null);
  const all = files(), sum = all.reduce((s, [x]) => s + x.bytes, 0), packs = [...man.branded, ...(man.more || []).filter(x => x.k === 'shop')]; let got = 0, bad;
  // One missing file never holds back the ones already on the phone.
  for (const [x, k] of all) try {
    if (k === 'words') { if (!vocab) { const [also, rank, nice, pick, dish, v] = await bytes(x); W = { also: also.split('\n'), rank: rank.split('\n'), nice: nice.split('\n'), pick: pick.split('\n'), dish: dish.split('\n') }; vocab = readVocab(v); } }
    else if (k === 'pop') pops ||= (await bytes(x));
    else if (!chunks.some(c => c.f === x.f)) { const c = await get(x, k), j = packs.findIndex(y => y.f === x.f); if (j >= 0 && pops) c.pop = pops[j] || ''; chunks.push(c); }
    got += x.bytes; postMessage({ progress: got / sum });
  } catch (e) { bad = e; }
  if (bad) throw bad;
}
/** Is every food file really saved on this phone? Fetches again any that didn't stick. */
async function saved() {
  const c = await caches.open('bigdill-foods'), urls = files().map(([x]) => new URL(`data/${x.f}?v=${man.version}-${x.bytes}`, base).href);
  for (const u of urls) if (!await c.match(u)) { try { await c.add(u); } catch { return false; } }
  for (const k of await c.keys()) if (!urls.includes(k.url)) await c.delete(k); // an older food list
  return true;
}
onmessage = async ({ data: m }) => {
  try {
    if (m.op === 'load') { base = m.base; loading ||= load(); try { await loading; } catch (e) { loading = null; throw e; } postMessage({ id: m.id, r: true }); }
    else if (m.op === 'saved') postMessage({ id: m.id, r: man ? await saved() : false });
    else if (m.op === 'search') postMessage({ id: m.id, r: m.cook ? cook(m.q) : search(m.q) });
    else if (m.op === 'chains') postMessage({ id: m.id, r: [...chains()].map(([b, x]) => ({ b, n: x.n, src: x.src })) });
    else if (m.op === 'menu') postMessage({ id: m.id, r: menu(m.b) });
    else if (m.op === 'upc') { if (loading) await loading; postMessage({ id: m.id, r: upc(m.code) }); }
  } catch (e) { postMessage({ id: m.id, err: String(e?.message || e) }); }
};
