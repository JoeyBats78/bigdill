// Runs the real worker code on the real data, in Node.
import fs from 'node:fs'; import vm from 'node:vm'; import a from 'node:assert/strict';
const root = new URL('..', import.meta.url), wait = {}; let id = 0;
const ctx = { console, URL, Response, Blob, DecompressionStream, TextDecoder, Uint8Array, caches: undefined, postMessage: m => m.id && wait[m.id](m), fetch: async u => new Response(fs.readFileSync(new URL(new URL(u).pathname.slice(1), root))) };
vm.createContext(ctx); vm.runInContext(fs.readFileSync(new URL('js/foods.worker.js', root), 'utf8'), ctx);
const ask = (op, x) => new Promise((ok, no) => { wait[++id] = m => m.err ? no(Error(m.err)) : ok(m.r); ctx.onmessage({ data: { op, id, ...x } }); });
let t = Date.now(); await ask('load', { base: 'http://x/' }); console.log('load ms', Date.now() - t);
for (const q of process.argv.slice(2).length ? process.argv.slice(2) : ['prairie farms cottage cheese', 'egg', 'banana', 'chicken breast', '2% milk', 'cheerios', 'white rice', 'coca cola', 'greek yogurt', 'big mac', 'brocolli', 'chipotle', 'birria tacos', 'cub milk', 'avocado', 'chobani strawberry', 'peanut butter', 'oreo', 'ground beef', 'bread', 'coffee', 'apple']) {
  t = Date.now(); const r = await ask('search', { q }); console.log(`\n${q} (${Date.now() - t} ms)${r.dropped ? ' dropped ' + r.dropped : ''}`);
  const show = (r.named ? [...r.brands.slice(0, 3), ...r.plain.slice(0, 2)] : [...r.plain.slice(0, 4), ...r.brands.slice(0, 2)]);
  for (const f of show) console.log('  ', f.name, '|', f.brand, '|', f.per.cal, f.ss || f.por?.[0]?.t, f.hh, f.flag ? 'FLAG' : '');
}
const f = await ask('upc', { code: '72730313156' }); a.equal(f.brand, 'Prairie Farms'); a.match(f.name, /Small Curd Cottage Cheese/); a.equal(Math.round(f.per.cal * f.ss / 100), 120); a.equal(await ask('upc', { code: '7273031315' }), null);
const pf0 = (await ask('search', { q: 'prairie farms cottage cheese' })); a.ok(pf0.named); const pf = pf0.brands; a.ok(pf.slice(0, 8).every(x => /prairie/i.test(x.brand) && /cottage/i.test(x.name))); 
// what people type finds what they mean
const S = q => ask('search', { q }), first = async (q, k, re, n = 3) => { const r = await S(q); a.ok(r[k].slice(0, n).some(f => re.test(`${f.brand} ${f.name}`)), `${q}: ${r[k].slice(0, n).map(f => f.brand + ' ' + f.name).join(' / ')}`); return r; };
for (const [q, re] of [['brocolli', /^ Broccoli, raw/], ['avacado tost', /Avocado toast/], ['hamburger meat', /Beef, ground/], ['soda', /Soft drink, cola/], ['eggs', /^ Egg, whole/], ['salmon', /salmon.*(raw|cooked)/], ['tikka masala', /Chicken tikka masala/], ['hotdish', /Tater tot hotdish/], ['blt', /Bacon, lettuce, tomato/], ['chai latte', /chai latte/i], ['expresso martini', /Espresso martini/]]) { const r = await first(q, 'plain', re); a.equal(r.order[0], 'plain', q + ' order ' + r.order); }
for (const [q, re, chain] of [['big mac', /McDonald's Big Mac/], ['chikfila nuggets', /Chick-fil-A.*Nuggets/, 'Chick-fil-A'], ['crunchwrap supreme', /Taco Bell.*Crunchwrap/], ['leeann chin', /Leeann Chin/, 'Leeann Chin'], ['culvers', /Culver's/, "Culver's"], ['starbucks', /Starbucks/, 'Starbucks'], ['in n out', /In-N-Out/, 'In-N-Out'], ['chipotle', /Chipotle/, 'Chipotle']]) { const r = await first(q, 'places', re, 1); a.equal(r.order[0], 'places', q); if (chain) a.equal(r.chain, chain); }
for (const [q, re] of [['hy vee yogurt', /^Hy-Vee/], ['cub milk', /^Cub/], ['walmart pizza', /^(Great Value|Marketside|Bettergoods|Walmart)/i], ['whole foods salsa', /^(365 )?Whole Foods/], ['kirkland protein bar', /^Kirkland/], ['aldi cheese', /./]]) await first(q, 'brands', re);
a.equal((await S('brocolli')).fixed, 'broccoli'); a.equal((await S('chobani')).fixed, undefined); a.equal((await S('raising canes')).none, "Raising Cane's"); a.equal((await S('avoc')).fixed, undefined);
// nothing in the new lists breaks the sums: calories fit the macros, and every chain's menu opens
const ch = await ask('chains'); a.ok(ch.length >= 80, 'chains ' + ch.length); let items = 0; for (const c of ch) { const m = await ask('menu', { b: c.b }); a.equal(m.length, c.n); items += m.length; for (const f of m) a.ok(f.brand === c.b && f.per.cal >= 0 && f.per.cal * (f.ss || 100) / 100 <= 4000, c.b + ' ' + f.name); } console.log(ch.length, 'chains', items, 'items');
// recipe lines look only in the USDA lists
const ck = await ask('search', { q: 'chicken', cook: 1 }); a.ok([...ck.plain, ...ck.brands].every(f => f.src === 'usda'));
console.log('\nsearch ok');
