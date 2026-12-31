// Reads photos, PDFs and ebooks on the phone itself. Nothing is uploaded, and it works with no connection.
import * as A from './amounts.js';
import * as P from './pages.js';
const lib = f => new URL('../lib/' + f, import.meta.url).href;
/** Everything reading needs, so the app can keep it for offline use. */
export const TOOLS = ['tesseract.esm.min.js', 'worker.min.js', 'tesseract-core-simd-lstm.wasm.js', 'eng.traineddata.gz', 'amounts.bin', 'pdf.min.js', 'pdf.worker.min.js', 'wasm/jbig2.wasm', 'wasm/openjpeg.wasm', 'wasm/qcms_bg.wasm'].map(lib);

// ---- photos
let eye, tell = () => {}, rest;
function wake() {
  clearTimeout(rest); return eye ||= (async () => { const [{ default: T }, bin] = await Promise.all([import(lib('tesseract.esm.min.js')), fetch(lib('amounts.bin')).then(r => { if (!r.ok) throw Error('amounts'); return r.arrayBuffer(); })]); A.load(bin);
    return T.createWorker('eng', 1, { workerPath: lib('worker.min.js'), corePath: lib('tesseract-core-simd-lstm.wasm.js'), langPath: lib('').replace(/\/$/, ''), workerBlobURL: false, cacheMethod: 'none', logger: m => m.status === 'recognizing text' && tell(m.progress) }); })().catch(e => { eye = null; throw e; });
}
const doze = () => { clearTimeout(rest); rest = setTimeout(() => { eye?.then(w => w.terminate()); eye = null; }, 90000); }; // gives the memory back
/** Evens out shadows, so the page is dark ink on white: { d, w, h } */
export function even(img) {
  const { width: w, height: h, data } = img, g = new Uint8Array(w * h); for (let i = 0; i < g.length; i++) g[i] = (data[i * 4] * 77 + data[i * 4 + 1] * 150 + data[i * 4 + 2] * 29) >> 8;
  // The paper's brightness around each spot: the light end of each small tile, smoothed
  const s = Math.max(12, Math.round(Math.max(w, h) / 80)), tw = Math.ceil(w / s), th = Math.ceil(h / s); let bg = new Float32Array(tw * th);
  for (let ty = 0; ty < th; ty++) for (let tx = 0; tx < tw; tx++) { const c = new Uint32Array(256); let n = 0; for (let y = ty * s; y < Math.min(h, ty * s + s); y += 2) for (let x = tx * s; x < Math.min(w, tx * s + s); x += 2) { c[g[y * w + x]]++; n++; } let k = 255, m = 0; while (k > 0 && (m += c[k]) < n * .2) k--; bg[ty * tw + tx] = k; }
  for (let r = 0; r < 2; r++) { const o = new Float32Array(bg.length); for (let y = 0; y < th; y++) for (let x = 0; x < tw; x++) { let a = 0, n = 0; for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const yy = y + j, xx = x + i; if (yy >= 0 && yy < th && xx >= 0 && xx < tw) { a += bg[yy * tw + xx]; n++; } } o[y * tw + x] = a / n; } bg = o; }
  const d = new Uint8Array(w * h); for (let y = 0; y < h; y++) { const fy = Math.max(0, Math.min(th - 1, (y + .5) / s - .5)), y0 = Math.floor(fy), y1 = Math.min(th - 1, y0 + 1), b = fy - y0; for (let x = 0; x < w; x++) { const fx = Math.max(0, Math.min(tw - 1, (x + .5) / s - .5)), x0 = Math.floor(fx), x1 = Math.min(tw - 1, x0 + 1), a = fx - x0, p = (bg[y0 * tw + x0] * (1 - a) + bg[y0 * tw + x1] * a) * (1 - b) + (bg[y1 * tw + x0] * (1 - a) + bg[y1 * tw + x1] * a) * b; d[y * w + x] = Math.min(255, g[y * w + x] / Math.max(40, p) * 245); } }
  return { d, w, h };
}
const canvas = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });
const UNIT = /^\(?(?:teaspoons?|tsps?|tablespoons?|tbsps?|tbs|cups?|ounces?|oz|0z|pounds?|lbs?|[Il]bs?|grams?|g|kg|ml|quarts?|pints?|cloves?|slices?|sticks?|cans?|inch|small|medium|large)\b/i, ODD = /[%¥£€§¢½¼¾⅓⅔⅛⅜⅝⅞\/]|^\W?(?:[VY][a-z\d]{0,2}|Ye|Yo)\W?$/;
/** The ink in front of a word, up to the first real gap: the whole amount, even when the page reader only boxed part of it. */
export function before(pg, n, h) {
  const top = Math.max(0, Math.round(n.y0 - h * .95)), bot = Math.min(pg.h, Math.round(n.y1 + h * .3)), dark = (x, y) => pg.d[y * pg.w + x] < 135, col = x => { let c = 0; for (let y = top; y < bot; y++) c += dark(x, y); return c; };
  let x = Math.round(n.x0) - 1, x1 = -1, x0 = -1, gap = 0; const stop = Math.max(0, x - h * 5), edge = x - h * .35; while (x > edge && col(x) > 1) x--; if (x <= edge) x = Math.round(n.x0) - 2; // the word's own first stroke
  for (; x > stop; x--) { if (col(x) > 1) { if (x1 < 0) x1 = x + 1; x0 = x; gap = 0; } else if (++gap > h * (x1 < 0 ? 1 : .42)) break; } if (x1 < 0 || x1 - x0 < h * .12) return null;
  // Rows: grow from the middle, so the lines above and below stay out
  const row = y => { let c = 0; for (let i = x0; i < x1; i++) c += dark(i, y); return c; }, mid = Math.round((n.y0 + n.y1) / 2), run = (d, end) => { let y = mid, last = mid, g = 0; for (; d > 0 ? y < end : y >= end; y += d) if (row(y)) { last = y; g = 0; } else if (++g > h * .45) break; return last; };
  const y0 = run(-1, top), y1 = run(1, bot) + 1; return y1 - y0 < h * .3 ? null : { x0, x1, y0, y1 };
}
/** Checks every amount on a line against its picture, and marks the ones that need a person. */
export function amounts(pg, ws) {
  const hs = ws.map(w => w.y1 - w.y0).sort((a, b) => a - b), h = hs[hs.length >> 1], k = ws.findIndex(w => /^\W?[A-Za-z]{2,}/.test(w.t) && !ODD.test(w.t) || /^g[.,]?$/.test(w.t)), out = each(pg, ws);
  if (k < 0 || k > 2 || k === 0 && !UNIT.test(ws[0].t) || ws.slice(0, k).some(w => /[(°]|\d[-–.]\d/.test(w.t) || w.t.length > 7)) return out;
  const b = before(pg, ws[k], h), kept = b ? out.slice(0, k).filter(w => (w.x0 + w.x1) / 2 < b.x0) : [], img = b && A.fit(pg, b.x0 - h * .05, b.y0 - h * .05, b.x1 + h * .05, b.y1 + h * .05); if (!img) return out; const r = A.read(img), lead = kept.map(w => w.t).join(' '), was = out.slice(0, k).map(w => w.t).join(' '), one = r.frac && !r.whole && /^\d{1,2}$/.test(lead) ? lead : '', now = `${one || r.whole} ${r.frac}`.trim();
  if (kept.length && !one && !/^[^\w]*$/.test(lead)) return out;
  if (now === was) { if (r.sure > .9) out.forEach((w, i) => i < k && delete w.check); else if (r.sure < .75 && out[0]) out[0].check = true; return out; } if (!k && r.kind === 0) return r.sure > .8 ? out : [{ ...b, t: '?', c: 50, check: true }, ...out];
  if (r.kind === 0 || r.kind === 1 && (!now || /^\d{3}$/.test(was) || r.sure < .8 && k)) { if (r.sure < .8 && out[0]) out[0].check = true; return out; }
  const w = { ...b, t: now, c: 90 }; if (r.sure < .93 || r.kind === 1 && /\d/.test(was)) w.check = true; return [w, ...out.slice(k)];
}
function each(pg, ws) {
  const out = []; for (let i = 0; i < ws.length; i++) {
    const w = { ...ws[i] }, t = w.t, next = ws[i + 1]?.t || '', digits = /^\d{1,3}$/.test(t), odd = ODD.test(t); out.push(w);
    const lead = i === 0 || i === 1 && /^\d+$|^[•*·-]$/.test(ws[0].t), look = !/°|\d:\d|[A-Za-z]{3}/.test(t) && t.length < 8 && (odd || digits || lead && (t.length < 3 || UNIT.test(next)) && !/^(?:a|an|to|in|on|of|or|and|as|if|by|for|the|[•*·–—-]+)$/i.test(t)); if (!look) continue;
    const h = w.y1 - w.y0, box = A.fit(pg, w.x0 - h * .06, w.y0 - h * .06, w.x1 + h * .06, w.y1 + h * .06); if (!box) continue; const r = A.read(box), tail = t.match(/[,;.)]$/)?.[0] || '', plain = t.match(/^(?:(\d+) ?)?(\d\/\d)[,;.)]?$/);
    if (plain && r.sure < .97) { if (r.kind !== 2 || r.frac !== plain[2]) w.check = true; continue; }
    if (r.kind === 2 && r.frac && (r.sure > .55 || odd)) { w.t = (r.whole ? r.whole + ' ' : '') + r.frac + tail; if (r.sure < .9) w.check = true; }
    else if (r.kind === 1 && !digits && (lead || odd) && r.sure > .6) { w.t = r.whole + tail; if (r.sure < .9) w.check = true; }
    else if (digits) { if (r.kind === 1 && r.whole !== t.slice(0, 2)) { if (r.sure > .97) w.t = r.whole; w.check = true; } else if (r.odds > .1 || (w.c ?? 100) < 50) w.check = true; }
    else if (/%/.test(t) ? !/^\d+%$/.test(t) : odd && lead && UNIT.test(next)) { w.t = '?'; w.check = true; }
    else if (lead && /\d/.test(t) && !/^\d+(?:[-–]\d+|\.\d+)?[.)]?$/.test(t)) w.check = true;
  }
  return out;
}
const mend = ws => ws.map((w, i) => { let t = w.t; const num = /[\d/]$/.test(ws[i - 1]?.t || ''); if (num && /^[Il1]bs?[.,]?$/.test(t)) t = t.replace(/^./, 'l'); if (num && /^[0Oo][zZ2][.,]?$/.test(t)) t = t.replace(/^../, 'oz'); if (i === 0 && /^[|lI!]$/.test(t) && UNIT.test(ws[1]?.t || '')) t = '1'; return t === w.t ? w : { ...w, t }; });
/** A photo (anything a canvas can draw) -> { lines, page } in reading order, with a cut-out of each line. */
export async function photo(src, onProgress = () => {}) {
  const sw = src.naturalWidth || src.width, sh = src.naturalHeight || src.height, k = Math.min(1, 2800 / Math.max(sw, sh)), c = canvas(Math.round(sw * k), Math.round(sh * k)), g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(src, 0, 0, c.width, c.height);
  const pg = even(g.getImageData(0, 0, c.width, c.height)), im = g.createImageData(pg.w, pg.h); for (let i = 0; i < pg.d.length; i++) { im.data[i * 4] = im.data[i * 4 + 1] = im.data[i * 4 + 2] = pg.d[i]; im.data[i * 4 + 3] = 255; } g.putImageData(im, 0, 0);
  const w = await wake(); tell = onProgress; let r; try { r = await w.recognize(c, {}, { blocks: true }); } finally { tell = () => {}; doze(); }
  const raw = (r.data.blocks || []).flatMap(b => b.paragraphs.flatMap(p => p.lines.map(l => l.words.map(x => ({ t: x.text, c: x.confidence, ...x.bbox }))))).map(ws => ws.filter(x => /[\p{L}\d%½¼¾|]/u.test(x.t))).filter(ws => ws.length && ws.reduce((s, x) => s + x.c, 0) / ws.length > 35);
  const lines = P.order(P.tidyRows(raw).map(l => P.makeLine(mend(amounts(pg, l.words))))), edge = lines.find(l => /^\d{1,3}$/.test(l.t) && (l.y1 < pg.h * .12 || l.y0 > pg.h * .85));
  const words = raw.flat(); return { lines, page: edge ? +edge.t : null, sure: words.length ? words.reduce((s, x) => s + x.c, 0) / words.length : 0, cut: ls => cutout(c, ls) };
}
/** A small picture of one ingredient as printed. */
function cutout(c, ls) {
  const x0 = Math.max(0, Math.min(...ls.map(l => l.x0)) - 10), x1 = Math.min(c.width, Math.max(...ls.map(l => l.x1)) + 10), hs = ls.map(l => l.y1 - l.y0 + 10), H = hs.reduce((a, b) => a + b), k = Math.min(1, 560 / (x1 - x0)), o = canvas(Math.round((x1 - x0) * k), Math.round(H * k)), g = o.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, o.width, o.height); let y = 0;
  ls.forEach((l, i) => { g.drawImage(c, x0, l.y0 - 5, x1 - x0, hs[i], 0, y * k, (x1 - x0) * k, hs[i] * k); y += hs[i]; }); return o.toDataURL('image/webp', .5);
}

// ---- files
const later = () => new Promise(r => setTimeout(r));
/** Every recipe in a PDF or ebook: { t, by, found: [{ t, text, page }], locked }. go() says whether to keep going. */
export async function file(base, f, { onProgress = () => {}, go = () => true } = {}) {
  const buf = await f.arrayBuffer(), h = new Uint8Array(buf, 0, 4), name = f.name.replace(/\.[a-z0-9]+$/i, '').replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (h[0] === 80 && h[1] === 75) return { name, kind: 'epub', ...await epub(base, buf, go) }; if (String.fromCharCode(...h) === '%PDF' || /\.pdf$/i.test(f.name)) return { name, kind: 'pdf', ...await pdf(base, buf, onProgress, go) }; throw Error('kind');
}
const pack = (rs, paged) => rs.map(r => ({ t: r.t, text: P.asText(r), ...(paged ? { page: r.page } : {}), ...(r.ing.some(i => i.check) ? { check: r.ing.filter(i => i.check).map(i => i.t) } : {}) }));
/** Text boxes from PDF.js -> words. A small raised 1 after a big 1 is "1 1/2", never "11/2". */
export function pdfWords(items, H) {
  const out = []; for (const it of items) { if (!it.str?.trim()) continue; const [a, b, c, d, x, y] = it.transform, h = Math.hypot(c, d) || Math.hypot(a, b); if (Math.abs(b) > Math.abs(a)) continue; const cw = it.width / it.str.length; for (const m of it.str.matchAll(/\S+/g)) out.push({ t: m[0], h, x0: x + m.index * cw, x1: x + (m.index + m[0].length) * cw, y0: H - y - h * .8, y1: H - y + h * .2 }); }
  const glued = []; for (const w of out) { const p = glued.at(-1), near = p && w.x0 - p.x1 < Math.min(w.h, p.h) * .12 && w.x0 - p.x1 > -p.h * .3 && Math.abs(w.y1 - p.y1) < p.h * .6; if (near && !(/\d$/.test(p.t) && /^[\d½¼¾⅓⅔⅛⅜⅝⅞]/.test(w.t) && p.h > w.h * 1.15)) { p.t += w.t; p.x1 = w.x1; p.y0 = Math.min(p.y0, w.y0); p.y1 = Math.max(p.y1, w.y1); p.h = Math.max(p.h, w.h); } else glued.push({ ...w }); }
  return glued.map(w => ({ ...w, t: w.t.replace(/(\d)\u2044(\d)/g, '$1/$2') }));
}
export async function pdfjs() { let J; try { J = await import(lib('pdf.min.js')); } catch { throw Error('lib'); } J.GlobalWorkerOptions.workerSrc = lib('pdf.worker.min.js'); return J; }
export const PDFOPT = { wasmUrl: lib('wasm/'), isEvalSupported: false };
async function pdf(base, buf, onProgress, go) {
  const J = await pdfjs(); let doc;
  try { doc = await J.getDocument({ data: buf, ...PDFOPT }).promise; } catch (e) { if (e?.name === 'PasswordException') return { locked: true, found: [] }; throw e; }
  const meta = (await doc.getMetadata().catch(() => null))?.info || {}, pages = []; let scans = 0;
  for (let i = 1; i <= doc.numPages && go(); i++) {
    onProgress(i, doc.numPages, scans > 0); const p = await doc.getPage(i), v = p.getViewport({ scale: 1 }), text = await p.getTextContent(), ws = pdfWords(text.items, v.height);
    if (ws.length > 12) pages.push(P.order(P.rows(ws)));
    else { // a picture of a page: read it like a photo
      const ops = await p.getOperatorList().catch(() => null), img = ops?.fnArray.some(f => [J.OPS.paintImageXObject, J.OPS.paintInlineImageXObject, J.OPS.paintImageMaskXObject].includes(f)); if (img) { scans++; const s = 2200 / Math.max(v.width, v.height), vp = p.getViewport({ scale: s }), c = canvas(vp.width, vp.height); await p.render({ canvas: c, viewport: vp }).promise; pages.push((await photo(c)).lines); c.width = 0; } else pages.push([]);
    }
    p.cleanup(); if (i % 5 === 0) await later();
  }
  const found = pack(P.find(base, pages), true); await doc.loadingTask?.destroy?.(); return { t: meta.Title?.trim(), by: meta.Author?.trim(), found, scans, stopped: !go() };
}
/** Files inside a zip, by name: files[name]() is its text, files[name].bytes() the raw file. */
export async function unzip(buf) {
  const v = new DataView(buf), u = new Uint8Array(buf); let e = buf.byteLength - 22; while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--; if (e < 0) throw Error('zip'); let at = v.getUint32(e + 16, true); const files = {};
  for (let n = v.getUint16(e + 10, true); n--;) { if (v.getUint32(at, true) !== 0x02014b50) break; const how = v.getUint16(at + 10, true), size = v.getUint32(at + 20, true), nl = v.getUint16(at + 28, true), off = v.getUint32(at + 42, true), name = new TextDecoder().decode(u.subarray(at + 46, at + 46 + nl)); at += 46 + nl + v.getUint16(at + 30, true) + v.getUint16(at + 32, true);
    const bytes = async () => { const s = off + 30 + v.getUint16(off + 26, true) + v.getUint16(off + 28, true), b = u.subarray(s, s + size); return how ? new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer()) : b; }; files[name] = Object.assign(async () => new TextDecoder().decode(await bytes()), { bytes }); }
  return files;
}
const BLOCK = 'p,li,h1,h2,h3,h4,h5,h6,div,td,dt,dd,section,article,ul,ol,table,blockquote,figure,aside';
/** The text blocks of an ebook chapter, in order. */
export function blocks(doc) {
  const out = []; for (const e of doc.querySelectorAll('br')) e.replaceWith('\n'); for (const e of doc.querySelectorAll('script,style,img,svg,figure')) e.remove();
  const sup = [...doc.querySelectorAll('sup')]; for (const e of sup) if (/^\d$/.test(e.textContent.trim()) && /\d\s*$/.test(e.previousSibling?.textContent || '')) e.before(' ');
  for (const e of doc.body?.querySelectorAll(BLOCK) || []) { if (e.querySelector(BLOCK)) { for (const n of e.childNodes) if (n.nodeType === 3 && n.textContent.trim().length > 2) out.push([n.textContent, '']); continue; } const h = /^h[1-5]$/i.test(e.tagName) || /title|recipe-?(?:name|head)|\bh[1-3]\b/i.test(e.className) && !/sub/i.test(e.className), num = e.localName === 'li' && e.parentElement.localName === 'ol' ? `${[...e.parentElement.children].indexOf(e) + 1}. ` : ''; e.textContent.split('\n').forEach((t, i) => t.trim() && out.push([(i ? '' : num) + t.trim(), h ? 'h' : ''])); }
  return out.map(([t, kind]) => [t.replace(/\s+/g, ' ').replace(/(\d)\u2044(\d)/g, '$1/$2').trim(), kind]);
}
/** An ebook's parts in reading order, and its own contents list. */
export async function openEpub(buf) {
  const z = await unzip(buf), parse = (s, t = 'application/xhtml+xml') => { const d = new DOMParser().parseFromString(s, t); return d.querySelector('parsererror') ? new DOMParser().parseFromString(s, 'text/html') : d; }; if (!z['META-INF/container.xml']) throw Error('kind');
  const opf = parse(await z['META-INF/container.xml'](), 'text/xml').querySelector('rootfile').getAttribute('full-path'), o = parse(await z[opf](), 'text/xml'), dir = opf.replace(/[^/]*$/, ''), all = n => [...o.getElementsByTagNameNS('*', n)], tag = n => all(n)[0]?.textContent.trim();
  const enc = z['META-INF/encryption.xml'] ? await z['META-INF/encryption.xml']() : '', items = {}; for (const i of all('item')) items[i.getAttribute('id')] = { f: decodeURIComponent(new URL(i.getAttribute('href'), 'http://x/' + dir).pathname.slice(1)), nav: /\bnav\b/.test(i.getAttribute('properties') || ''), face: /cover-image/.test(i.getAttribute('properties') || '') };
  const spine = all('itemref').map(r => items[r.getAttribute('idref')]?.f).filter(f => z[f]), locked = spine.some(f => enc.includes(f.split('/').pop())), toc = [];
  try {
    const nav = Object.values(items).find(i => i.nav && z[i.f]), ncx = items[all('spine')[0]?.getAttribute('toc')], depth = (e, n) => { let d = -1; for (; e; e = e.parentElement) if (e.localName === n) d++; return Math.max(0, d); };
    if (nav) { const d = parse(await z[nav.f]()), l = [...d.querySelectorAll('nav')], n = l.find(x => /toc/.test(x.getAttribute('epub:type') || x.getAttributeNS('http://www.idpf.org/2007/ops', 'type') || '')) || l[0] || d; for (const a of n.querySelectorAll('a[href]')) toc.push({ t: a.textContent, d: depth(a, 'ol'), href: a.getAttribute('href'), from: nav.f }); }
    else if (ncx && z[ncx.f]) for (const p of parse(await z[ncx.f](), 'text/xml').getElementsByTagNameNS('*', 'navPoint')) { const kid = n => [...p.children].find(c => c.localName === n), src = kid('content')?.getAttribute('src'); if (src) toc.push({ t: kid('navLabel')?.textContent || '', d: depth(p, 'navPoint'), href: src, from: ncx.f }); }
  } catch { /* a broken contents list: the book still opens */ }
  const meta = all('meta').find(m => m.getAttribute('name') === 'cover')?.getAttribute('content'), cover = Object.values(items).find(i => i.face)?.f || items[meta]?.f || '';
  return { z, parse, tag, spine, locked, cover, toc: toc.map(x => ({ ...x, t: x.t.replace(/\s+/g, ' ').trim() })).filter(x => x.t) };
}
async function epub(base, buf, go) {
  const { z, parse, tag, spine, locked } = await openEpub(buf), who = { t: tag('title'), by: tag('creator') }; if (locked) return { ...who, found: [], locked: true };
  const pages = []; let n = 0; for (const f of spine) { if (!go()) break; pages.push(blocks(parse(await z[f]())).map(([t, kind]) => ({ t, kind, col: 1, x0: 0, x1: 1, left: 0, right: 1, h: 1, y0: ++n * 10, y1: n * 10 + 1 }))); }
  return { ...who, found: pack(P.find(base, pages), false) };
}
