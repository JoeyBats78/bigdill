// Holds the USDA food list in memory and searches it. Runs off the main thread, works offline after the first load.
const chunks = []; let man, base, loading;
const COL = ['cal', 'p', 'c', 'f', 'fib', 'sug', 'sod', 'fe'];
const norm = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f'’®™]/g, '').replace(/[^a-z0-9%\n]+/g, ' ');
const STOP = new Set(['of', 'the', 'a', 'an', 'with', 'and', 'in', 'some']);
const stem = t => t.length > 4 && t.endsWith('ies') ? t.slice(0, -3) : t.length > 4 && t.endsWith('oes') ? t.slice(0, -2) : t.length > 3 && /[^s]s$/.test(t) ? t.slice(0, -1) : t;

async function get(x) {
  const url = new URL(`data/${x.f}?v=${man.version}-${x.bytes}`, base).href;
  let c, r; try { c = await caches.open('bigdill-foods'); r = await c.match(url); } catch {}
  if (!r) {
    r = await fetch(url); if (!r.ok) throw Error('HTTP ' + r.status);
    if (c) { try { await c.put(url, r.clone()); } catch {} }
  }
  let b = await r.arrayBuffer(); const h = new Uint8Array(b, 0, 2);
  // Some hosts unpack .gz on the way: only unpack if it is still packed.
  if (h[0] === 31 && h[1] === 139) b = await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const p = new TextDecoder().decode(b).split('\f');
  const n = norm(p[0]).split('\n'), br = norm(p[1]).split('\n');
  return { generic: x === man.generic, name: p[0].split('\n'), brand: p[1].split('\n'), n: n.map(s => ' ' + s.trim() + ' '), b: br.map(s => ' ' + s.trim() + ' '), raw: p, cols: {}, f: x.f };
}
const cell = (c, i, k) => (c.cols[k] ||= c.raw[k].split('\n'))[i];
function food(c, i) {
  const per = {}; COL.forEach((k, j) => { const v = cell(c, i, 5 + j); per[k] = v === '' ? null : +v; });
  const name = c.name[i].replace(/, NFS\b/g, '').replace(/, NS as to [^,]+/g, '');
  const ss = +cell(c, i, 3) || null, por = cell(c, i, 15);
  const f = { name, brand: c.brand[i], unit: cell(c, i, 2), ss, hh: cell(c, i, 4), per, flag: !!cell(c, i, 14), src: 'usda' };
  if (por) f.por = por.split('|').map(x => { const j = x.lastIndexOf('~'); return { t: x.slice(0, j), g: +x.slice(j + 1) }; });
  f.key = 'u' + hash([c.name[i], f.brand, f.unit, ss, f.hh, ...COL.map(k => per[k])].join('|'));
  return f;
}
function hash(s) { let a = 5381, b = 52711; for (let i = 0; i < s.length; i++) { const x = s.charCodeAt(i); a = Math.imul(a, 33) ^ x; b = Math.imul(b, 31) ^ x; } return (a >>> 0).toString(36) + (b >>> 0).toString(36); }

function run(tok, limit) {
  const plain = rank(tok, 12, true), brands = rank(tok, limit, false);
  // A brand in the search ("chobani strawberry") puts brands first; otherwise everyday foods lead.
  const pre = tok.map(t => ' ' + stem(t)), named = brands.slice(0, 3).some(f => pre.some(t => norm(' ' + f.brand).includes(t) && !norm(' ' + f.name).includes(t))) && !(plain[0] && norm(plain[0].name).startsWith(tok.join(' ')));
  return { plain, brands, named };
}
function rank(tok, limit, generic) {
  const pre = tok.map(t => ' ' + stem(t)), full = tok.map(t => ' ' + t + ' '), phrase = ' ' + tok.join(' ') + ' ', hits = [];
  for (const c of chunks) if (c.generic === generic) for (let i = 0; i < c.n.length; i++) {
    const n = c.n[i], b = c.b[i]; let s = 0, ok = true, inName = 0;
    for (let j = 0; j < pre.length; j++) {
      const x = n.includes(pre[j]); if (x) inName++;
      if (!x && !b.includes(pre[j])) { ok = false; break; }
      const w = full[j], st = pre[j] + ' ', pl = pre[j] + 's ';
      if ((x ? n : b).includes(w) || (x ? n : b).includes(st) || (x ? n : b).includes(pl)) s += 7;
    }
    if (!ok) continue;
    if (!c.generic && n.startsWith(pre[0])) s += 14;
    if (n === phrase) s += 25; else if (!c.generic && (b + n.slice(1)).includes(phrase) || (!c.generic && n.includes(phrase))) s += 12;
    if (!inName) s -= 12;
    if (b.length > 2 && b.startsWith(pre[0])) s += 16;
    s -= Math.min(30, (n.split(' ').length - 2 - inName) * 2.5);
    if (c.generic) {
      // USDA writes "Rice, white, cooked": word order says nothing, but the first words are what the food is.
      const head = n.split(' ').slice(1, pre.length + 2).join(' '); s += pre.some(t => n.startsWith(t)) ? 16 : 0; if (pre.every(t => (' ' + head).includes(t))) s += 14; if (/ (cooked|grilled|baked) /.test(n)) s += 3; if (/ (raw|white|whole|brewed|plain|regular) /.test(n)) s += 6; if (n.includes(' nfs ')) s += 9; if (/ baby food | infant /.test(n)) s -= 25; }
    hits.push([s, c, i]);
  }
  hits.sort((x, y) => y[0] - x[0]);
  const out = [], seen = new Set();
  for (const [, c, i] of hits) {
    const f = food(c, i), k = [f.name.toLowerCase(), f.brand.toLowerCase(), Math.round(f.per.cal / 5), f.ss].join('|');
    if (seen.has(k)) continue; seen.add(k); out.push(f); if (out.length >= limit) break;
  }
  // Data that doesn't add up goes last.
  return [...out.filter(f => !f.flag), ...out.filter(f => f.flag)];
}
function search(q) {
  const tok = norm(q).trim().split(' ').filter(t => t && !STOP.has(t)), any = r => r.plain.length + r.brands.length;
  if (!tok.length) return { plain: [], brands: [] };
  const r = run(tok, 40); if (any(r) || tok.length < 2) return r;
  // Nothing has every word: leave out one word at a time and say so.
  for (let i = tok.length - 1; i >= 0; i--) { const x = run(tok.filter((_, j) => j !== i), 25); if (any(x)) return { ...x, dropped: tok[i] }; }
  return r;
}
function upc(code) {
  for (const c of chunks) {
    if (c.generic) continue; const s = c.raw[13]; let i = -1;
    while ((i = s.indexOf(code, i + 1)) >= 0) {
      const a = s[i - 1], z = s[i + code.length];
      if ((!a || a === ',' || a === '\n') && (!z || z === ',' || z === '\n')) { let r = 0; for (let j = s.indexOf('\n'); j >= 0 && j < i; j = s.indexOf('\n', j + 1)) r++; return food(c, r); }
    }
  }
  return null;
}
async function load() {
  man = await (await fetch(new URL('data/manifest.json', base), { cache: 'no-cache' })).json().catch(() => null)
  const all = [man.generic, ...man.branded], sum = all.reduce((s, x) => s + x.bytes, 0); let got = 0, bad;
  // One missing file never holds back the ones already on the phone.
  for (const x of all) try { if (!chunks.some(c => c.f === x.f)) chunks.push(await get(x)); got += x.bytes; postMessage({ progress: got / sum }); } catch (e) { bad = e; }
  if (bad) throw bad;
}
/** Is every food file really saved on this phone? Fetches again any that didn't stick. */
async function saved() {
  const c = await caches.open('bigdill-foods'), urls = [man.generic, ...man.branded].map(x => new URL(`data/${x.f}?v=${man.version}-${x.bytes}`, base).href);
  for (const u of urls) if (!await c.match(u)) { try { await c.add(u); } catch { return false; } }
  for (const k of await c.keys()) if (!urls.includes(k.url)) await c.delete(k); // an older food list
  return true;
}
onmessage = async ({ data: m }) => {
  try {
    if (m.op === 'load') { base = m.base; loading ||= load(); try { await loading; } catch (e) { loading = null; throw e; } postMessage({ id: m.id, r: true }); }
    else if (m.op === 'saved') postMessage({ id: m.id, r: man ? await saved() : false });
    else if (m.op === 'search') postMessage({ id: m.id, r: search(m.q) });
    else if (m.op === 'upc') { if (loading) await loading; postMessage({ id: m.id, r: upc(m.code) }); }
  } catch (e) { postMessage({ id: m.id, err: String(e?.message || e) }); }
};
