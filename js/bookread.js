// Reads a cookbook on the phone: PDF pages as printed, ebooks laid out in pages that fit the screen.
// The way an ebook is paged and its place kept (the first letter on the page) comes from Chess Shelf.
import { pdfjs, PDFOPT, openEpub } from './reader.js';

const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), still = () => matchMedia('(prefers-reduced-motion:reduce)').matches;
export const plain = s => String(s ?? '').normalize('NFKD').toLowerCase().replace(/[^a-z0-9]/g, '');
const slide = (el, d, by) => !still() && el?.animate?.([{ transform: `translateX(${d * by}px)` }, { transform: 'none' }], { duration: 170, easing: 'ease-out' });

/** Fingers on a page: tap(x, y), swipe(1 or -1), drag(dx, dy) -> true if it moved the page, pinch(scale, x, y, dx, dy), rest() */
function hands(el, h) {
  const on = new Map(); let a = null, two = null, moved = false;
  const xy = e => { const r = el.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }, pair = () => { const [p, q] = on.values(); return { d: Math.hypot(p.x - q.x, p.y - q.y) || 1, x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 }; };
  el.onpointerdown = e => { if (e.button) return; on.set(e.pointerId, xy(e)); if (on.size === 1) { a = { ...xy(e), t: e.timeStamp, picked: !getSelection().isCollapsed, pan: false }; moved = false; } if (on.size === 2) { two = pair(); moved = true; } if (h.drag) try { el.setPointerCapture(e.pointerId); } catch { /* the finger already left */ } };
  el.onpointermove = e => { const was = on.get(e.pointerId); if (!was || !a) return; const p = xy(e); on.set(e.pointerId, p); if (on.size === 2 && two) { const n = pair(); h.pinch?.(n.d / two.d, n.x, n.y, n.x - two.x, n.y - two.y); two = n; return; } if (on.size > 1) return; if (Math.hypot(p.x - a.x, p.y - a.y) > 10) moved = true; if (moved && h.drag?.(p.x - was.x, p.y - was.y)) a.pan = true; };
  const off = e => { if (!on.delete(e.pointerId)) return; if (on.size) return; const p = xy(e), s = a, dx = p.x - s.x, dy = p.y - s.y, pinched = two; a = two = null; h.rest?.(); if (e.type !== 'pointerup' || pinched || s.pan || s.picked || !getSelection().isCollapsed) return; if (!moved) { if (e.timeStamp - s.t < 700) h.tap(p.x, p.y, e); } else if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.3) h.swipe(dx < 0 ? 1 : -1); };
  el.onpointerup = el.onpointercancel = off;
}

// ---- PDF
async function pdfBook(el, o) {
  const J = await pdfjs(), f = o.file; let src;
  if (f.size < 4e6) src = { data: await f.arrayBuffer() }; else { const t = new J.PDFDataRangeTransport(f.size, new Uint8Array(await f.slice(0, 262144).arrayBuffer())); t.requestDataRange = (a, b) => f.slice(a, b).arrayBuffer().then(x => t.onDataRange(a, new Uint8Array(x)), o.fail); src = { range: t, rangeChunkSize: 262144, disableAutoFetch: true, disableStream: true }; } // a big book is read a piece at a time, so it opens fast
  const doc = await J.getDocument({ ...src, ...PDFOPT }).promise, total = doc.numPages, kept = new Map(); let n = 1, to = 1, tok = 0, cur = null, z = 1, x = 0, y = 0, tapT = 0;
  const sheet = document.createElement('div'); sheet.className = 'rsheet'; const box = () => ({ W: el.clientWidth, H: el.clientHeight });
  async function make(i, zoom = 1) {
    const p = await doc.getPage(i), v0 = p.getViewport({ scale: 1 }), { W, H } = box(), fit = W > H ? Math.min(W, 1000) / v0.width : Math.min(W / v0.width, H / v0.height), w = v0.width * fit, h = v0.height * fit, k = Math.min(Math.min(devicePixelRatio || 1, 3) * zoom, Math.sqrt(14e6 / (w * h))), v = p.getViewport({ scale: fit * k }), cv = Object.assign(document.createElement('canvas'), { width: Math.round(v.width), height: Math.round(v.height) });
    cv.style.cssText = `width:${w}px;height:${h}px`; await p.render({ canvas: cv, viewport: v }).promise;
    const links = zoom > 1 ? null : (await p.getAnnotations().catch(() => [])).filter(a => a.subtype === 'Link' && a.dest).map(a => { const r = p.getViewport({ scale: fit }).convertToViewportRectangle(a.rect); return { dest: a.dest, x0: Math.min(r[0], r[2]), x1: Math.max(r[0], r[2]), y0: Math.min(r[1], r[3]), y1: Math.max(r[1], r[3]) }; });
    return { cv, w, h, links };
  }
  const page = i => { if (!kept.has(i)) { const m = make(i); m.catch(() => kept.delete(i)); kept.set(i, m); } return kept.get(i); };
  const toss = m => m.then(c => { if (c !== cur) c.cv.width = 0; }, () => {}), tidy = () => { for (const [i, m] of kept) if (Math.abs(i - n) > 1) { kept.delete(i); toss(m); } };
  const put = () => { const { W, H } = box(), w = cur.w * z, h = cur.h * z; x = w <= W ? (W - w) / 2 : clamp(x, W - w, 0); y = h <= H ? (H - h) / 2 : clamp(y, H - h, 0); cur.cv.style.transform = `translate(${x}px,${y}px) scale(${z})`; };
  let sharp = 1; async function sharpen() { if (!cur || z <= sharp * 1.15) return; const c = cur, t = tok, zoom = z; let m; try { m = await make(n, zoom); } catch { return; } if (t !== tok || c !== cur) { m.cv.width = 0; return; } const old = c.cv; c.cv = m.cv; sheet.replaceChildren(c.cv); old.width = 0; kept.delete(n); sharp = zoom; put(); }
  const zoom = (k, px, py) => { const zz = clamp(z * k, 1, 5), r = zz / z; x = px - (px - x) * r; y = py - (py - y) * r; z = zz; put(); };
  async function go(w, how = 'jump') {
    const i = clamp(Math.round(w?.page) || 1, 1, total), t = ++tok, d = i - n; to = i; const m = await page(i); if (t !== tok || o.gone()) return; n = i; cur = m; z = sharp = 1; x = 0; y = d < 0 && how === 'turn' ? -1e6 : 0; sheet.replaceChildren(m.cv); if (!sheet.parentNode) el.replaceChildren(sheet); put();
    if (how === 'turn') slide(sheet, d, 60); tidy(); o.moved(how); for (const j of [n + 1, n - 1]) if (j >= 1 && j <= total) { if (t !== tok || o.gone()) return; await page(j).catch(() => {}); }
  }
  const turn = d => to + d >= 1 && to + d <= total ? go({ page: to + d }, 'turn').catch(o.fail) : null; // from the page asked for, so quick taps add up
  const dest = async d => { const a = typeof d === 'string' ? await doc.getDestination(d) : d; if (!a) return 0; return (typeof a[0] === 'number' ? a[0] : await doc.getPageIndex(a[0])) + 1; };
  hands(el, {
    drag: (dx, dy) => { if (!cur || cur.w * z <= box().W + 1 && cur.h * z <= box().H + 1) return false; if (z === 1 && Math.abs(dx) > Math.abs(dy)) return false; x += dx; y += dy; put(); return true; },
    pinch: (k, px, py, dx, dy) => { if (!cur) return; x += dx; y += dy; zoom(k, px, py); }, rest: sharpen, swipe: turn,
    tap: async (px, py) => {
      const lx = (px - x) / z, ly = (py - y) / z, l = cur?.links?.find(a => lx >= a.x0 - 4 && lx <= a.x1 + 4 && ly >= a.y0 - 4 && ly <= a.y1 + 4); if (l) { const p = await dest(l.dest).catch(() => 0); if (p) return go({ page: p }, 'jump'); }
      const { W } = box(); if (px < W * .28) return turn(-1); if (px > W * .72) return turn(1); if (tapT) { clearTimeout(tapT); tapT = 0; if (z > 1) { z = 1; put(); } else { zoom(2.4, px, py); sharpen(); } return; } tapT = setTimeout(() => { tapT = 0; o.tap(); }, 260);
    }
  });
  const toc = []; (async () => { const walk = async (l, d) => { for (const i of l || []) { const p = await dest(i.dest).catch(() => 0); if (p && i.title?.trim()) toc.push({ t: i.title.trim(), d, w: { page: p } }); if (d < 2) await walk(i.items, d + 1); } }; await walk(await doc.getOutline(), 0); })().catch(() => {});
  return {
    go, turn, toc, where: () => ({ page: n }), same: m => m.page === n, pct: () => total < 2 ? 100 : (n - 1) / (total - 1) * 100, label: () => `Page ${n} of ${total}`, mark: () => `Page ${n}`,
    slider: () => ({ min: 1, max: total, value: n }), sliderText: v => `Page ${v} of ${total}`, slideTo: v => go({ page: +v }), here: () => o.found.flatMap((r, i) => r.t && r.page === n ? [i] : []), recipe: i => go({ page: o.found[i].page }), ends: () => [n <= 1, n >= total],
    size() { if (!cur) return; for (const m of kept.values()) toss(m); kept.clear(); cur = null; go({ page: to }, 'size').catch(o.fail); }, look() {},
    async shot() { const p = await doc.getPage(n), v = p.getViewport({ scale: 1 }), vp = p.getViewport({ scale: 2400 / Math.max(v.width, v.height) }), cv = Object.assign(document.createElement('canvas'), { width: Math.round(vp.width), height: Math.round(vp.height) }); await p.render({ canvas: cv, viewport: vp }).promise; return cv; },
    close() { tok++; clearTimeout(tapT); doc.loadingTask?.destroy?.(); }
  };
}

// ---- Ebooks
const KEEP = new Set('p div span section article h1 h2 h3 h4 h5 h6 b strong i em u sup sub small br hr ul ol li blockquote pre table thead tbody tr td th img a figure figcaption dl dt dd aside'.split(' ')), DROP = new Set('script style iframe object embed link meta form input button select textarea audio video head title template noscript math'.split(' '));
/** Copies a chapter, keeping only its words, structure and pictures. Nothing in a book can run or load from the internet. */
export function clean(from, to, pic) {
  for (const c of from.childNodes) {
    if (c.nodeType === 3 || c.nodeType === 4) { to.append(c.nodeValue); continue; } if (c.nodeType !== 1) continue; const tag = c.localName.toLowerCase(); if (DROP.has(tag)) continue;
    if (tag === 'img' || tag === 'image') { const e = document.createElement('img'), s = c.getAttribute('src') || c.getAttributeNS('http://www.w3.org/1999/xlink', 'href') || c.getAttribute('xlink:href') || c.getAttribute('href'); e.alt = c.getAttribute('alt') || ''; if (c.id) e.dataset.at = c.id; if (s) pic(s, e); to.append(e); continue; }
    if (!KEEP.has(tag)) { clean(c, to, pic); continue; } const e = document.createElement(tag), id = c.getAttribute('id'), h = tag === 'a' && c.getAttribute('href'); if (id) e.dataset.at = id; if (h) { if (/^https?:/i.test(h)) { e.href = h; e.target = '_blank'; e.rel = 'noopener noreferrer'; } else if (!/^[a-z][a-z\d+.-]*:/i.test(h)) { e.href = '#'; e.dataset.to = h; } }
    for (const k of ['colspan', 'rowspan', 'start']) if (/^\d+$/.test(c.getAttribute(k) || '')) e.setAttribute(k, c.getAttribute(k)); clean(c, e, pic); to.append(e);
  }
}
/** Where a link inside a book points: [file, anchor] */
export const target = (href, from) => { const [p, a] = href.split('#'), dec = s => { try { return decodeURIComponent(s); } catch { return s; } }; return [p ? dec(new URL(p, 'http://x/' + from.split('/').map(encodeURIComponent).join('/')).pathname.slice(1)) : from, a && dec(a)]; };

async function epubBook(out, o) {
  const el = document.createElement('div'); el.className = 'rscroll'; // slides as one screen, so a long chapter stays quick
  const E = await openEpub(await o.file.arrayBuffer()), sp = E.spine, X = E.parse; if (!sp.length) throw Error('empty'); const bodies = new Map(); let ch = 0, pg = 0, pages = 1, W = 1, doc = null, urls = [], tok = 0, busy = false, text = null, len = 0, at = null, cum = null, sum = 1, recs = null;
  const MIME = { svg: 'image/svg+xml', jpg: 'image/jpeg', png: 'image/png', gif: 'image/gif', webp: 'image/webp' };
  const body = async i => { const d = X(await E.z[sp[i]]()); return d.body || d.getElementsByTagName('body')[0] || d.documentElement; };
  const letters = () => { if (!text) { len = 0; text = []; const w = document.createTreeWalker(doc, 4); while (w.nextNode()) { text.push({ t: w.currentNode, s: len }); len += w.currentNode.data.length; } } return text; };
  const xPage = r => clamp(Math.floor((r.left - doc.getBoundingClientRect().left + 1) / W), 0, pages - 1), elPage = e => xPage(e.getClientRects()[0] || e.getBoundingClientRect());
  function pageOf(off) { // the page a letter is on
    const l = letters(); if (!l.length) return 0; off = clamp(off, 0, Math.max(0, len - 1)); let a = 0, b = l.length - 1; while (a < b) { const m = (a + b + 1) >> 1; if (l[m].s <= off) a = m; else b = m - 1; } const g = document.createRange();
    for (let j = Math.max(0, off - l[a].s); a < l.length; a++, j = 0) { const s = l[a].t.data; for (; j < s.length; j++) { if (/\s/.test(s[j])) continue; g.setStart(l[a].t, j); g.setEnd(l[a].t, j + 1); const r = g.getClientRects()[0]; if (r) return xPage(r); break; } } return pages - 1;
  }
  function where() { letters(); let a = 0, b = len; while (a < b) { const m = (a + b) >> 1; if (pageOf(m) >= pg) b = m; else a = m + 1; } const off = Math.min(a, Math.max(0, len - 1)); return { ch, off, plus: len ? pg - pageOf(off) : pg }; }
  const back = p => pageOf(p.off || 0) + (p.plus || 0), show = p => { pg = clamp(p, 0, pages - 1); el.scrollLeft = pg * W; el.scrollTop = 0; };
  function lay() {
    W = el.clientWidth; const H = el.clientHeight, pad = Math.max(22, Math.round((W - 640) / 2)), cw = W - 2 * pad; Object.assign(doc.style, { width: W + 'px', height: H + 'px', padding: `18px ${pad}px 6px`, columnWidth: cw + 'px', columnGap: 2 * pad + 'px' }); doc.style.setProperty('--ph', H - 40 + 'px'); el.querySelector('.rend')?.remove();
    for (const t of doc.querySelectorAll('table')) { t.style.zoom = ''; if (t.offsetWidth > cw + 1) t.style.zoom = Math.max(.45, cw / t.offsetWidth); } pages = Math.max(1, Math.ceil((doc.scrollWidth - pad - 2) / W)); const end = document.createElement('i'); end.className = 'rend'; end.style.left = pages * W - 1 + 'px'; el.append(end); text = null;
  }
  const look = () => { const k = o.look(); if (doc) doc.style.fontSize = 18 * k.size / 100 + 'px'; }, reflow = () => { if (!doc || !el.clientWidth) return; look(); lay(); show(at ? back(at) : pg); o.moved('size'); };
  // Recipes in this chapter, by their printed names
  const named = d => { const by = new Map(); o.found.forEach((r, i) => { const k = plain(r.t); if (k.length > 2 && !by.has(k)) by.set(k, i); }); const out = [], seen = new Set(); for (const e of d.querySelectorAll('h1,h2,h3,h4,h5,h6,p,div,td,dt')) { if (e.textContent.length > 160) continue; const i = by.get(plain(e.textContent)); if (i == null || seen.has(i) || !/^h/i.test(e.localName) && e.querySelector('a') || e.closest('a,nav')) continue; seen.add(i); out.push({ i, e }); } return out; };
  async function load(i, w = {}, how = 'jump') {
    i = clamp(i, 0, sp.length - 1); const t = ++tok; busy = true; try {
      const d = document.createElement('div'), jobs = [], made = []; d.className = 'rdoc'; let b; try { b = await body(i); } catch { b = null; } if (t !== tok || o.gone()) return;
      if (b) clean(b, d, (s, e) => { if (/^data:image\/(?!svg)/i.test(s)) { e.src = s; return; } const f = !/^[a-z][a-z\d+.-]*:/i.test(s) && E.z[target(s, sp[i])[0]]; if (!f) { e.remove(); return; } jobs.push(f.bytes().then(u => new Promise(ok => { const url = URL.createObjectURL(new Blob([u], { type: MIME[s.split('.').pop().toLowerCase()] || 'image/jpeg' })); made.push(url); e.onload = ok; e.onerror = () => { e.remove(); ok(); }; e.src = url; }))); });
      const all = Promise.allSettled(jobs); if (jobs.length) { let late = false; await Promise.race([all, new Promise(ok => setTimeout(() => { late = true; ok(); }, 1500))]); if (late) all.then(() => t === tok && !o.gone() && reflow()); } if (t !== tok || o.gone()) { made.forEach(URL.revokeObjectURL); return; } if (!el.parentNode) out.replaceChildren(el);
      urls.forEach(URL.revokeObjectURL); urls = made; ch = i; doc = d; el.replaceChildren(d); look(); lay(); recs = named(d); const a = w.at && d.querySelector(`[data-at="${CSS.escape(w.at)}"]`), r = w.rec != null && recs.find(x => x.i === w.rec);
      show(w.end ? pages - 1 : r ? elPage(r.e) : a ? elPage(a) : w.off != null ? back(w) : w.frac ? Math.floor(w.frac * pages) : 0); settle(how, w.off != null ? { ch: i, off: w.off, plus: w.plus || 0 } : null);
    } finally { if (t === tok) busy = false; }
  }
  const settle = (how, p) => { at = p || where(); o.moved(how); };
  async function turn(d) { if (busy || !doc) return; const p = pg + d; if (p >= 0 && p < pages) { show(p); settle('turn'); } else if (ch + d >= 0 && ch + d < sp.length) await load(ch + d, d < 0 ? { end: true } : {}, 'turn'); else return; slide(el, d, W * .5); }
  const follow = (href, from) => { const [f, a] = target(href, from), i = sp.indexOf(f); return i < 0 ? null : { ch: i, at: a }; };
  hands(out, { swipe: turn, tap: (px, py, e) => { const a = document.elementFromPoint(e.clientX, e.clientY)?.closest('a'); if (a && el.contains(a)) { const w = a.dataset.to && follow(a.dataset.to, sp[ch]); if (w) load(w.ch, w); return; } if (px < el.clientWidth * .28) turn(-1); else if (px > el.clientWidth * .72) turn(1); else o.tap(); } });
  el.onclick = e => { if (e.target.closest('a[data-to]')) e.preventDefault(); }; el.onscroll = () => { if (doc && Math.abs(el.scrollLeft - pg * W) > 1) el.scrollLeft = pg * W; }; // picking out text near the edge must not slide the page away
  const toc = E.toc.map(x => ({ t: x.t, d: x.d, w: follow(x.href, x.from) })).filter(x => x.w);
  // How much text each part holds, so the slider and percentage are honest
  (async () => { const c = []; let n = 0; for (let i = 0; i < sp.length; i++) { if (o.gone()) return; const s = (await E.z[sp[i]]().catch(() => '')).replace(/<(head|style|script)[\s\S]*?<\/\1>/gi, ''); c.push(n); n += 40 + s.replace(/<[^>]+>/g, '').length + 300 * (s.match(/<(?:img|image)\b/gi) || []).length; } sum = n; cum = c; if (doc) o.moved('size'); })();
  const size = i => (i + 1 < sp.length ? cum[i + 1] : sum) - cum[i], part = () => { let c = null; for (const x of toc) { if (x.w.ch > ch) break; if (x.w.ch < ch) { c = x; continue; } const e = x.w.at && doc.querySelector(`[data-at="${CSS.escape(x.w.at)}"]`); if (!e || elPage(e) <= pg) c = x; } return c?.t || ''; };
  const pct = () => !cum ? null : ch >= sp.length - 1 && pg >= pages - 1 ? 100 : (cum[ch] + size(ch) * pg / pages) / sum * 100, spot = v => { const c = v / 1000 * sum; let i = sp.length - 1; while (i > 0 && cum[i] > c) i--; return { i, frac: clamp((c - cum[i]) / size(i), 0, .999) }; };
  return {
    go: (w, how) => load(w?.ch || 0, w || {}, how), turn, toc, where: () => at || { ch, off: 0, plus: 0 }, same: m => m.ch === ch && doc && back(m) === pg, pct, label: () => pct() == null ? '' : Math.floor(pct()) + '%', mark: () => part() || (pct() == null ? 'Bookmark' : Math.floor(pct()) + '%'), part,
    slider: () => cum && { min: 0, max: 1000, value: Math.round(pct() * 10) }, sliderText: v => { const s = spot(v), c = toc.filter(x => x.w.ch <= s.i).pop(); return [Math.floor(v / 10) + '%', c?.t].filter(Boolean).join(', '); }, slideTo: v => { const s = spot(+v); return load(s.i, { frac: s.frac }); },
    here: () => { const on = recs?.filter(r => elPage(r.e) === pg) || []; if (on.length) return on.map(r => r.i); const l = recs?.filter(r => elPage(r.e) < pg).pop(); return l ? [l.i] : []; },
    async recipe(i) { const k = plain(o.found[i].t), order = [...sp.keys()]; for (const c of order) { if (o.gone()) return; const s = await E.z[sp[c]]().catch(() => ''); if (!plain(s.replace(/<[^>]+>/g, '').replace(/&(?:amp|#38);/g, '&').replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n))).includes(k)) continue; const d = document.createElement('div'); clean(await body(c), d, () => {}); if (named(d).some(r => r.i === i)) { await load(c, { rec: i }); return true; } } return false; },
    ends: () => [ch === 0 && pg === 0, ch >= sp.length - 1 && pg >= pages - 1], size: reflow, look: reflow, close() { tok++; urls.forEach(URL.revokeObjectURL); }
  };
}

// ---- The screen around the page
const PAGES = [['white', 'White'], ['cream', 'Cream'], ['dark', 'Dark']];
/** Opens a book inside `host`. o: { book, file, found, start, look, ui: { esc, ic, sheet, shut, toast }, save(), back(), recipe(i), added(i), scan(canvas) } */
export async function reader(host, o) {
  const { esc, ic } = o.ui, b = o.book(), $ = s => host.querySelector(s); let gone = false, k = null, bars = !o.look().hint, hint = bars, ret = null, turns = 0, lock = null;
  host.innerHTML = `<div class="rpage" tabindex="0" aria-label="Page"></div><div class="rfoot"><button class="rwhere" data-r="bars"></button><span id="rx"></span></div>
  <div class="rtop"><button class="rnd lt" data-r="back" aria-label="Close the book">${ic('back')}</button><span class="grow"><b class="d cut" style="display:block;font-size:18px">${esc(b.t)}</b><span class="sm cut" id="rpart" style="display:block"></span></span><button class="rnd lt" data-r="mark" aria-label="Bookmark this page">${ic('mark')}</button><button class="rnd lt" data-r="toc" aria-label="Contents and bookmarks">${ic('list')}</button>${b.kept === 'epub' ? '<button class="rnd lt d" data-r="aa" aria-label="Text size and page colour" style="font-size:20px">Aa</button>' : ''}</div>
  <div class="rbot"><div class="row"><button class="rnd lt" data-r="prev" aria-label="Previous page">${ic('back')}</button><label class="grow"><span class="vh">Place in the book</span><input type="range" id="rs"></label><button class="rnd lt" data-r="next" aria-label="Next page">${ic('next')}</button></div>${b.kept === 'pdf' ? `<button class="big lt" data-r="scan">${ic('cam', 22)}Scan a recipe on this page</button>` : ''}</div>`;
  const el = $('.rpage'), paint = () => { host.classList.toggle('bars', bars); host.dataset.pg = b.kept === 'epub' ? o.look().pg : 'white'; for (const e of host.querySelectorAll('.rtop,.rbot')) e.inert = !bars; };
  const marks = () => o.book()?.marks || [], here = () => marks().find(m => k.same(m));
  function draw() {
    if (gone || !k) return; const rs = k.here(), s = k.slider(), [a, z] = k.ends(), m = !!here(); $('.rwhere').textContent = k.label(); $('#rpart').textContent = k.part?.() || k.label(); const l = $('[data-r=mark]'); l.setAttribute('aria-pressed', m); l.setAttribute('aria-label', m ? 'Remove the bookmark' : 'Bookmark this page');
    $('#rx').innerHTML = (ret ? `<button class="pill lt" data-r="ret">${ic('back', 18, 3)}Go back</button>` : '') + (rs.length ? `<button class="pill rec1" data-r="rec">${rs.length === 1 && o.added(rs[0]) ? ic('check', 18, 3) + 'My recipe' : ic('plus', 18, 3) + 'Add recipe'}</button>` : ''); if (s) Object.assign($('#rs'), s); $('#rs').disabled = !s; $('#rs').setAttribute('aria-valuetext', k.label()); $('[data-r=prev]').disabled = a; $('[data-r=next]').disabled = z;
  }
  let before = null; const moved = how => {
    if (!k) return; const w = k.where(); if (how === 'jump' && before && !k.same(before)) { ret = before; turns = 0; } if (how === 'turn' && ret && ++turns > 2) ret = null; if (how === 'turn' && bars) { bars = false; paint(); } if (how === 'turn' && hint) { hint = false; o.ui.toast(''); } if (how !== 'size') { before = w; const x = o.book(); if (x) { x.read = { ...w, pct: k.pct() == null ? x.read?.pct || 0 : Math.round(k.pct()) }; o.save(); } } draw();
  };
  const jump = w => k.go(w).catch(oops), oops = e => { console.warn('read', e); if (!gone) o.ui.toast('That page wouldn’t open'); };
  function contents(tab) {
    const has = [k.toc.length && ['toc', 'Contents'], o.found.length && ['rec', 'Recipes'], marks().length && ['marks', 'Bookmarks']].filter(Boolean); if (!has.length) return o.ui.toast('This book has no contents list. Tap the bookmark to save a page.'); tab = has.some(x => x[0] === tab) ? tab : has[0][0];
    o.ui.sheet(has.length > 1 ? 'Go to' : has[0][1], '', [['Close', 'lt']], `${has.length > 1 ? `<div class="seg">${has.map(([v, t]) => `<button data-tab="${v}" aria-pressed="${v === tab}">${t}</button>`).join('')}</div>` : ''}<div class="box" id="rqb"><span>${ic('search')}</span><label class="vh" for="rq2">Search</label><input id="rq2" type="search" autocomplete="off" placeholder="Search"></div><div id="rl" class="rl"></div>`);
    const sh = document.querySelector('#sheet'), q = sh.querySelector('#rq2'); let rows = []; const list = () => {
      rows = tab === 'toc' ? k.toc.map(x => ({ t: x.t, d: x.d, s: x.w.page ? x.w.page : '', go: () => jump(x.w) })) : tab === 'rec' ? o.found.flatMap((r, i) => !r.t ? [] : ({ t: r.t, s: r.page || '', go: async () => { if (await k.recipe(i) === false) o.ui.toast('Couldn’t find that recipe’s page'); } })) : marks().map(m => ({ t: m.label, s: m.page || m.label.endsWith('%') ? '' : m.pct + '%', m, go: () => jump(m) }));
      sh.querySelector('#rqb').hidden = rows.length < 9; const w = q.value.toLowerCase().split(/\s+/).filter(Boolean); sh.querySelector('#rl').innerHTML = rows.map((r, i) => w.every(x => r.t.toLowerCase().includes(x)) ? `<div class="row" style="gap:4px"><button class="rli grow" data-go="${i}" style="padding-left:${4 + (r.d || 0) * 18}px"><span class="grow">${esc(r.t)}</span><span class="sm">${r.s}</span></button>${r.m ? `<button class="rnd" data-rm="${i}" aria-label="Remove ${esc(r.t)}">${ic('x', 20)}</button>` : ''}</div>` : '').join('') || '<p>Nothing matches that.</p>';
    }; q.blur(); // no keyboard until it is wanted
    list(); q.oninput = list;
    sh.addEventListener('click', e => { const t = e.target.closest('[data-tab]'), g = e.target.closest('[data-go]'), x = e.target.closest('[data-rm]'); if (t) { tab = t.dataset.tab; q.value = ''; sh.querySelectorAll('[data-tab]').forEach(n => n.setAttribute('aria-pressed', n === t)); list(); } if (g) { o.ui.shut(); bars = false; paint(); Promise.resolve(rows[g.dataset.go].go()).catch(oops); } if (x) { const y = o.book(); y.marks = y.marks.filter(m => m !== rows[x.dataset.rm].m); o.save(); draw(); if (y.marks.length) list(); else o.ui.shut(); } });
  }
  function aa() {
    o.ui.sheet('Text and page', '', [['Done', '']], `<div class="qty"><button class="rnd" data-z="-10" aria-label="Smaller text"><b class="d" style="font-size:16px">A</b></button><output class="grow b8" style="text-align:center" id="rz"></output><button class="rnd" data-z="10" aria-label="Bigger text"><b class="d" style="font-size:26px">A</b></button></div><div class="seg" role="group" aria-label="Page colour">${PAGES.map(([v, t]) => `<button data-pg="${v}">${t}</button>`).join('')}</div>`);
    const sh = document.querySelector('#sheet'), d = () => { const l = o.look(); sh.querySelector('#rz').textContent = l.size + '%'; sh.querySelectorAll('[data-pg]').forEach(x => x.setAttribute('aria-pressed', x.dataset.pg === l.pg)); }; d();
    sh.addEventListener('click', e => { const z = e.target.closest('[data-z]'), p = e.target.closest('[data-pg]'), l = o.look(); if (z) l.size = clamp(l.size + +z.dataset.z, 70, 220); if (p) l.pg = p.dataset.pg; if (z || p) { o.save(); paint(); if (z) k.look(); d(); } });
  }
  const does = {
    back: o.back, bars: () => { bars = !bars; paint(); }, toc: () => contents(), aa, prev: () => k.turn(-1), next: () => k.turn(1), ret: () => { const w = ret; ret = null; before = null; jump(w); },
    mark: () => { const x = o.book(), m = here(); x.marks = m ? marks().filter(y => y !== m) : [...marks(), { ...k.where(), label: k.mark(), pct: Math.round(k.pct() || 0) }].sort((p, q) => (p.page ?? p.ch) - (q.page ?? q.ch) || (p.off || 0) - (q.off || 0)); o.save(); draw(); o.ui.toast(m ? 'Bookmark removed' : 'Page bookmarked'); },
    rec: () => { const rs = k.here(); if (rs.length === 1) return o.recipe(rs[0]); o.ui.sheet('Which recipe?', '', [...rs.map(i => [o.found[i].t, 'lt', () => { o.recipe(i); }]), ['Cancel', '']]); }, scan: async e => { e.disabled = true; try { o.scan(await k.shot(), k.where().page); } catch (x) { oops(x); e.disabled = false; } }
  };
  host.onclick = e => { const x = e.target.closest('[data-r]'); if (x && !x.disabled && (k || x.dataset.r === 'back')) does[x.dataset.r](x); };
  $('#rs').oninput = e => { const t = k.sliderText(e.target.value); $('.rwhere').textContent = $('#rpart').textContent = t; }; $('#rs').onchange = e => Promise.resolve(k.slideTo(e.target.value)).catch(oops);
  const keys = e => { if (!k || document.querySelector('#sheet') || e.target.closest?.('input')) return; if (['ArrowRight', 'PageDown'].includes(e.key)) k.turn(1); else if (['ArrowLeft', 'PageUp'].includes(e.key)) k.turn(-1); else if (e.key === 'Escape') does.bars(); }; addEventListener('keydown', keys);
  const awake = async () => { if (document.hidden || gone) return; try { lock = await navigator.wakeLock?.request('screen'); if (gone) lock?.release(); } catch { /* the phone said no: the screen dims as usual */ } }; document.addEventListener('visibilitychange', awake); awake(); // a cook with messy hands
  const close = () => { gone = true; lock?.release?.().catch?.(() => {}); lock = null; removeEventListener('keydown', keys); document.removeEventListener('visibilitychange', awake); eye?.disconnect(); k?.close(); }; let eye;
  paint(); const self = { close, draw };
  const wait = setTimeout(() => { if (!k && !gone) el.innerHTML = '<p class="rwait">Opening the book…</p>'; }, 250);
  const opts = { ...o, gone: () => gone, moved, tap: does.bars, fail: oops };
  try { k = await (b.kept === 'epub' ? epubBook : pdfBook)(el, opts); if (gone) { k.close(); return self; } clearTimeout(wait); before = null; if (o.start?.rec != null) { if (await k.recipe(o.start.rec) === false) { await k.go(b.read, 'open'); o.ui.toast('Couldn’t find that recipe’s page'); } } else await k.go(o.start?.page ? o.start : b.read, 'open'); } catch (e) { clearTimeout(wait); close(); throw e; }
  if (gone) return self; if (bars) { o.look().hint = 1; o.save(); o.ui.toast('Tap the sides or swipe to turn the page. Tap the middle for the menu.'); }
  let w = el.clientWidth, h = el.clientHeight, t; eye = new ResizeObserver(() => { if (el.clientWidth === w && el.clientHeight === h) return; w = el.clientWidth; h = el.clientHeight; clearTimeout(t); t = setTimeout(() => !gone && k.size(), 120); }); eye.observe(el); document.fonts?.ready.then(() => !gone && b.kept === 'epub' && k.size()); el.focus({ preventScroll: true }); return self;
}
