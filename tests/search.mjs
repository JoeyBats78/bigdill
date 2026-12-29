// Runs the real worker code on the real data, in Node.
import fs from 'node:fs'; import vm from 'node:vm'; import a from 'node:assert/strict';
const root = new URL('..', import.meta.url), wait = {}; let id = 0;
const ctx = { console, URL, Response, Blob, DecompressionStream, TextDecoder, Uint8Array, caches: undefined, postMessage: m => m.id && wait[m.id](m), fetch: async u => new Response(fs.readFileSync(new URL(new URL(u).pathname.slice(1), root))) };
vm.createContext(ctx); vm.runInContext(fs.readFileSync(new URL('js/foods.worker.js', root), 'utf8'), ctx);
const ask = (op, x) => new Promise((ok, no) => { wait[++id] = m => m.err ? no(Error(m.err)) : ok(m.r); ctx.onmessage({ data: { op, id, ...x } }); });
let t = Date.now(); await ask('load', { base: 'http://x/' }); console.log('load ms', Date.now() - t);
for (const q of process.argv.slice(2).length ? process.argv.slice(2) : ['prairie farms cottage cheese', 'egg', 'banana', 'chicken breast', '2% milk', 'cheerios', 'white rice', 'coca cola', 'greek yogurt', 'big mac', 'avocado', 'chobani strawberry', 'peanut butter', 'oreo', 'ground beef', 'bread', 'coffee', 'apple']) {
  t = Date.now(); const r = await ask('search', { q }); console.log(`\n${q} (${Date.now() - t} ms)${r.dropped ? ' dropped ' + r.dropped : ''}`);
  const show = (r.named ? [...r.brands.slice(0, 3), ...r.plain.slice(0, 2)] : [...r.plain.slice(0, 4), ...r.brands.slice(0, 2)]);
  for (const f of show) console.log('  ', f.name, '|', f.brand, '|', f.per.cal, f.ss || f.por?.[0]?.t, f.hh, f.flag ? 'FLAG' : '');
}
const f = await ask('upc', { code: '72730313156' }); a.equal(f.brand, 'Prairie Farms'); a.match(f.name, /Small Curd Cottage Cheese/); a.equal(Math.round(f.per.cal * f.ss / 100), 120); a.equal(await ask('upc', { code: '7273031315' }), null);
const pf0 = (await ask('search', { q: 'prairie farms cottage cheese' })); a.ok(pf0.named); const pf = pf0.brands; a.ok(pf.slice(0, 8).every(x => /prairie/i.test(x.brand) && /cottage/i.test(x.name))); console.log('\nsearch ok');
