// Reads one written amount ("1½", "¾", "12") from a picture. The page reader is good with words but guesses at fractions,
// so this small network, trained on amounts drawn in about 45 book fonts (tools/amounts), checks each one.
const SHAPE = { c0: [3, 3, 1, 12], b0: [12], c1: [3, 3, 12, 24], b1: [24], c2: [3, 3, 24, 40], b2: [40], d: [1440, 64], e: [64], o: [64, 35], q: [35] };
const FR = ['', '1/2', '1/4', '3/4', '1/3', '2/3', '1/8', '3/8', '5/8', '7/8'], H = 32, W = 72; let net;
export function load(buf) { const v = new DataView(buf); let at = 0; net = {}; for (const [k, s] of Object.entries(SHAPE)) { const n = s.reduce((a, b) => a * b), m = v.getFloat32(at, true), a = new Float32Array(n); at += 4; for (let i = 0; i < n; i++) a[i] = v.getInt8(at + i) * m; at += n; while (at % 4) at++; net[k] = a; } }
/** Cuts a box out of a page { d, w, h } (0 dark to 255 light) and fits it to the size the network knows. */
export function fit(pg, x0, y0, x1, y1) {
  x0 = Math.max(0, Math.round(x0)); y0 = Math.max(0, Math.round(y0)); x1 = Math.min(pg.w, Math.round(x1)); y1 = Math.min(pg.h, Math.round(y1)); const w = x1 - x0, h = y1 - y0, out = new Float32Array(H * W); if (w < 3 || h < 4) return null;
  const nw = Math.max(3, Math.min(68, Math.round(w * 28 / h))), sx = w / nw, sy = h / 28, tmp = new Float32Array(28 * nw), ink = (x, y) => 255 - pg.d[(y0 + y) * pg.w + x0 + x];
  const span = (i, s, n) => { if (s <= 1) { const c = Math.max(0, Math.min(n - 1, (i + .5) * s - .5)), a = Math.floor(c), f = c - a; return f ? [[a, 1 - f], [Math.min(n - 1, a + 1), f]] : [[a, 1]]; } const l = [], a = i * s, b = a + s; for (let j = Math.floor(a); j < Math.min(n, Math.ceil(b - 1e-6)); j++) l.push([j, (Math.min(b, j + 1) - Math.max(a, j)) / s]); return l; };
  const X = [...Array(nw)].map((_, i) => span(i, sx, w)); for (let y = 0; y < 28; y++) { const Y = span(y, sy, h); for (let x = 0; x < nw; x++) { let s = 0; for (const [b, q] of Y) for (const [a, p] of X[x]) s += ink(a, b) * p * q; tmp[y * nw + x] = s; } }
  const srt = [...tmp].sort((a, b) => a - b), at = p => { const i = (srt.length - 1) * p, k = Math.floor(i); return srt[k] + ((srt[k + 1] ?? srt[k]) - srt[k]) * (i - k); }, lo = at(.08), d = Math.max(13, at(.99) - lo);
  for (let y = 0; y < 28; y++) for (let x = 0; x < nw; x++) out[(y + 2) * W + x + 2] = Math.max(0, Math.min(1, (tmp[y * nw + x] - lo) / d)); return out;
}
function conv(a, h, w, ci, c, b, co) { // 3x3, relu, then the largest of each 2x2
  const out = new Float32Array(h * w * co), acc = new Float32Array(co), hh = h >> 1, ww = w >> 1, o2 = new Float32Array(hh * ww * co);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { acc.set(b); for (let j = -1; j < 2; j++) { const yy = y + j; if (yy < 0 || yy >= h) continue; for (let i = -1; i < 2; i++) { const xx = x + i; if (xx < 0 || xx >= w) continue; for (let k = 0; k < ci; k++) { const v = a[(yy * w + xx) * ci + k]; if (!v) continue; const p = (((j + 1) * 3 + i + 1) * ci + k) * co; for (let m = 0; m < co; m++) acc[m] += v * c[p + m]; } } } const p = (y * w + x) * co; for (let m = 0; m < co; m++) out[p + m] = acc[m] > 0 ? acc[m] : 0; }
  for (let y = 0; y < hh; y++) for (let x = 0; x < ww; x++) for (let m = 0; m < co; m++) { const f = (j, i) => out[((y * 2 + j) * w + x * 2 + i) * co + m]; o2[(y * ww + x) * co + m] = Math.max(f(0, 0), f(0, 1), f(1, 0), f(1, 1)); } return o2;
}
const dense = (a, w, b) => { const n = b.length, o = Float32Array.from(b); a.forEach((v, i) => { if (v) for (let j = 0; j < n; j++) o[j] += v * w[i * n + j]; }); return o; };
const soft = a => { const m = Math.max(...a), e = [...a].map(x => Math.exp(x - m)), s = e.reduce((x, y) => x + y); return e.map(x => x / s); };
/** { kind: 0 not an amount, 1 a whole number, 2 with a fraction; whole, frac, sure (0 to 1), odds: chance of a fraction } */
export function read(img) {
  let a = conv(img, 32, 72, 1, net.c0, net.b0, 12); a = conv(a, 16, 36, 12, net.c1, net.b1, 24); a = conv(a, 8, 18, 24, net.c2, net.b2, 40); a = dense(a, net.d, net.e).map(x => x > 0 ? x : 0); const o = dense(a, net.o, net.q);
  const p = [[0, 3], [3, 14], [14, 25], [25, 35]].map(([i, j]) => soft(o.slice(i, j))), top = p.map(x => x.indexOf(Math.max(...x))), [kind, d1, d2, fr] = top;
  return { kind, whole: (d1 ? String(d1 - 1) : '') + (d1 && d2 ? String(d2 - 1) : ''), frac: kind === 2 ? FR[fr] : '', sure: Math.min(...p.map((x, i) => x[top[i]])), odds: p[0][2] };
}
