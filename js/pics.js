// Pictures from an imported book: its cover, and the photo that goes with each recipe. All made on the phone.
import { pdfjs, PDFOPT, openEpub } from './reader.js';
import { clean, target, plain } from './bookread.js';

const canvas = (w, h) => Object.assign(document.createElement('canvas'), { width: Math.round(w), height: Math.round(h) });
/** Fills a w by h picture from part of another one. */
export function cut(img, w, h, [x, y, iw, ih] = [0, 0, img.width, img.height], q = .75) {
  const k = Math.max(w / iw, h / ih), sw = w / k, sh = h / k, c = canvas(w, h), g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.imageSmoothingQuality = 'high'; g.drawImage(img, x + (iw - sw) / 2, y + (ih - sh) / 2, sw, sh, 0, 0, w, h); return c.toDataURL('image/webp', q);
}
const TYPE = { svg: 'image/svg+xml', png: 'image/png', gif: 'image/gif', webp: 'image/webp' };
const bitmap = async (E, f) => createImageBitmap(new Blob([await E.z[f].bytes()], { type: TYPE[f.split('.').pop().toLowerCase()] || 'image/jpeg' }));
const openPdf = async f => { const J = await pdfjs(); return { J, doc: await J.getDocument({ data: await f.arrayBuffer(), ...PDFOPT }).promise }; };
const chapter = async (E, f) => { const d = E.parse(await E.z[f]()), out = document.createElement('div'); clean(d.body || d.getElementsByTagName('body')[0] || d.documentElement, out, (s, e) => { if (/^[a-z][a-z\d+.-]*:/i.test(s)) return; const p = target(s, f)[0]; if (E.z[p]) e.dataset.pic = p; }); return out; };

/** The book's front cover as a small picture, or '' */
export async function coverOf(f, kind) {
  if (kind === 'pdf') { const { doc } = await openPdf(f); try { const p = await doc.getPage(1), v0 = p.getViewport({ scale: 1 }), v = p.getViewport({ scale: 480 / v0.width }), c = canvas(v.width, v.height); await p.render({ canvas: c, viewport: v }).promise; return cut(c, 240, 320); } finally { doc.loadingTask?.destroy?.(); } }
  const E = await openEpub(await f.arrayBuffer()), tries = [E.cover]; for (const s of E.spine.slice(0, 3)) tries.push((await chapter(E, s).catch(() => null))?.querySelector('[data-pic]')?.dataset.pic);
  for (const t of tries) if (t && E.z[t]) try { const i = await bitmap(E, t); if (i.width > 150 && i.height > i.width * .8) return cut(i, 240, 320); } catch { /* try the next one */ } return '';
}

/** Which photo goes with which recipe. `line` is the book in order: { r } a recipe's name, { p, alt } a photo, { n } that many letters, { f } a new file.
    A photo inside a recipe is that recipe's. One between two recipes could be either's, so it follows what the rest of the book does. */
export function matchPics(line, size, names = []) {
  const got = {}, unsure = []; let before = 0, after = 0; const give = (r, p, rank) => { if (!got[r] || rank < got[r].rank) got[r] = { p, rank }; };
  line.forEach((x, at) => {
    if (x.p == null) return; const alt = plain(x.alt), said = alt.length > 5 ? names.findIndex(n => plain(n).length > 5 && (alt.includes(plain(n)) || plain(n) === alt)) : -1; if (said >= 0) return give(said, x.p, 0);
    const look = d => { let n = 0, files = 0, pics = 0; for (let i = at + d; line[i]; i += d) { const y = line[i]; if (y.n) n += y.n; if (y.f) files++; if (y.p != null) pics++; if (y.r != null) return { r: y.r, n, files }; } return null; }; let a = look(-1), b = look(1);
    const inA = a && !a.files, inB = b && !b.files, body = a ? size[a.r] || 400 : 0; if (inA && a.n < body * .6) return give(a.r, x.p, 1); if (a && (a.files > 1 || a.n > body * 1.3 + 200)) a = null; if (b && (b.files > 2 || b.n > 600)) b = null; // too far away
    if (inA && !inB) { if (!a) return; after++; return give(a.r, x.p, 2); } if (inB && !inA) { if (!b) return; if (b.n < 80) before++; return give(b.r, x.p, 2); }
    if (inA && inB && !b && a) return give(a.r, x.p, 2); if (a || b) unsure.push({ p: x.p, a: a?.r, b: b?.r });
  });
  for (const u of unsure) { const l = after > before ? [u.a, u.b] : [u.b, u.a], r = l.find(i => i != null && !got[i]); if (r != null) give(r, u.p, 3); }
  return Object.fromEntries(Object.entries(got).map(([r, g]) => [r, g.p]));
}

async function epubPics(f, found, go) {
  const E = await openEpub(await f.arrayBuffer()), by = new Map(), first = found.map(r => plain((r.text.split('Ingredients:\n')[1] || '').split('\n')[0])); found.forEach((r, i) => { const k = plain(r.t); if (k.length > 2) by.set(k, [...by.get(k) || [], i]); });
  const line = [], uses = {}, seen = {};
  for (const s of E.spine) {
    if (!go()) return null; let d; try { d = await chapter(E, s); } catch { continue; } line.push({ f: 1 }); const names = new Map(); let last = null;
    for (const e of d.querySelectorAll('h1,h2,h3,h4,h5,h6,p,div,td,dt')) { if (last?.contains(e) || e.textContent.length > 160) continue; const l = by.get(plain(e.textContent)); if (!l || !/^h/i.test(e.localName) && e.querySelector('a[data-to]') || e.closest('nav')) continue; names.set(e, l); last = e; }
    const w = document.createTreeWalker(d, 5); while (w.nextNode()) { const n = w.currentNode; if (n.nodeType === 3) { const t = plain(n.data); if (t) line.push({ n: t.length, t }); continue; } if (names.has(n)) line.push({ l: names.get(n) }); if (n.dataset.pic) { line.push({ p: n.dataset.pic, alt: n.alt }); uses[n.dataset.pic] = (uses[n.dataset.pic] || 0) + 1; } }
  }
  // A name also stands in lists and on other pages: the real one has the ingredients after it
  line.forEach((x, at) => { if (!x.l) return; let t = ''; for (let i = at + 1; line[i] && !line[i].l && t.length < 6000; i++) t += line[i].t || ''; const i = x.l.find(i => seen[i] == null && first[i] && t.includes(first[i])); if (i != null) { x.r = i; seen[i] = at; } });
  const small = {}; for (const p of Object.keys(uses)) { if (!go()) return null; if (uses[p] > 3 || p === E.cover) continue; try { const i = await bitmap(E, p); if (i.width >= 200 && i.height >= 150 && Math.max(i.width / i.height, i.height / i.width) < 3) small[p] = cut(i, 216, 216); i.close(); } catch { /* not a picture this phone can open */ } }
  const m = matchPics(line.filter(x => x.p == null ? x.r != null || x.n || x.f : small[x.p]), found.map(r => plain(r.text).length), found.map(r => r.t)); return found.map((_, i) => small[m[i]] || '');
}

/** The photos printed on a PDF page: [x, y, w, h], as parts of the page */
async function boxes(J, p) {
  const v = p.getViewport({ scale: 1 }), { fnArray: F, argsArray: G } = await p.getOperatorList(), O = J.OPS, T = J.Util.transform, keep = []; let m = v.transform, out = [];
  F.forEach((f, i) => { if (f === O.save) keep.push(m); else if (f === O.restore) m = keep.pop() || m; else if (f === O.transform) m = T(m, G[i]); else if (f === O.paintFormXObjectBegin) { keep.push(m); if (G[i][0]) m = T(m, G[i][0]); } else if (f === O.paintFormXObjectEnd) m = keep.pop() || m;
    else if (f === O.paintImageXObject || f === O.paintInlineImageXObject) { const X = [m[4], m[4] + m[0], m[4] + m[2], m[4] + m[0] + m[2]], Y = [m[5], m[5] + m[1], m[5] + m[3], m[5] + m[1] + m[3]], x0 = Math.max(0, Math.min(...X)), y0 = Math.max(0, Math.min(...Y)), x1 = Math.min(v.width, Math.max(...X)), y1 = Math.min(v.height, Math.max(...Y)); if (x1 > x0 && y1 > y0) out.push([x0, y0, x1, y1]); } });
  for (let again = true; again;) { again = false; for (let i = 0; i < out.length && !again; i++) for (let j = i + 1; j < out.length; j++) { const a = out[i], b = out[j]; if (Math.abs(a[0] - b[0]) < 3 && Math.abs(a[2] - b[2]) < 3 && b[1] <= a[3] + 2 && a[1] <= b[3] + 2) { out[i] = [a[0], Math.min(a[1], b[1]), a[2], Math.max(a[3], b[3])]; out.splice(j, 1); again = true; break; } } } // some books cut a photo into strips
  return out.map(([x0, y0, x1, y1]) => [x0 / v.width, y0 / v.height, (x1 - x0) / v.width, (y1 - y0) / v.height]).filter(b => b[2] > .15 && b[3] > .1 && b[2] * b[3] > .04);
}
async function pdfPics(f, found, go) {
  const { J, doc } = await openPdf(f), out = found.map(() => ''), on = {}; found.forEach((r, i) => r.page && (on[r.page] ||= []).push(i));
  try {
    const shot = async (n, b) => { const p = await doc.getPage(n), v0 = p.getViewport({ scale: 1 }), v = p.getViewport({ scale: Math.min(3, 260 / Math.min(b[2] * v0.width, b[3] * v0.height)) }), c = canvas(v.width, v.height); await p.render({ canvas: c, viewport: v }).promise; const u = cut(c, 216, 216, [b[0] * c.width, b[1] * c.height, b[2] * c.width, b[3] * c.height]); c.width = 0; p.cleanup(); return u; };
    const big = l => [...l].sort((a, b) => b[2] * b[3] - a[2] * a[3])[0], none = [], photo = {};
    for (const n of Object.keys(on).map(Number)) { if (!go()) return null; if (n > doc.numPages) continue; const l = (await boxes(J, await doc.getPage(n)).catch(() => [])).filter(b => b[2] * b[3] < .8), rs = on[n]; if (rs.length === 1 && l.length) out[rs[0]] = await shot(n, big(l)).catch(() => ''); else if (rs.length > 1 && l.length === rs.length) { l.sort((a, b) => a[1] - b[1] || a[0] - b[0]); for (const [k, i] of rs.entries()) out[i] = await shot(n, l[k]).catch(() => ''); } if (!out[rs[0]]) none.push(n); await new Promise(r => setTimeout(r)); }
    // A photo on a page of its own, beside the recipe
    for (const n of none) for (const q of [n - 1, n + 1]) if (q >= 1 && q <= doc.numPages && !on[q] && !(q in photo)) { if (!go()) return null; const p = await doc.getPage(q), t = (await p.getTextContent()).items.map(i => i.str).join(''); photo[q] = t.length > 250 ? null : big((await boxes(J, p).catch(() => [])).filter(b => b[2] * b[3] > .3)) || null; }
    const pages = Object.keys(photo).filter(q => photo[q]).map(Number), left = pages.filter(q => on[q + 1] && !on[q - 1]).length, right = pages.filter(q => on[q - 1] && !on[q + 1]).length, order = right > left ? [1, -1] : [-1, 1], used = new Set();
    for (const d of order) for (const n of none) { const q = n + d, i = on[n][d < 0 ? 0 : on[n].length - 1]; if (photo[q] && !used.has(q) && !out[i]) { if (!go()) return null; used.add(q); out[i] = await shot(q, photo[q]).catch(() => ''); } }
    return out;
  } finally { doc.loadingTask?.destroy?.(); }
}
/** A small photo for each found recipe, '' where the book has none. null if go() said stop. */
export const recipePics = (f, kind, found, go = () => true) => (kind === 'epub' ? epubPics : pdfPics)(f, found, go);
