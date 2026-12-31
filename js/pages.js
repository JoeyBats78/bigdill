// Turns the words on a cookbook page (from a photo, a PDF or an ebook) into recipes. No page code here, so it can be tested on its own.
// A word is { t, x0, y0, x1, y1 }; a line is { t, x0, y0, x1, y1, h, words }.
import { match, readLine } from './mine.js';

const med = a => a.length ? [...a].sort((x, y) => x - y)[a.length >> 1] : 0;
export function makeLine(words) {
  const l = { t: words.map(w => w.t).join(' ').replace(/ {2,}/g, ' ').trim(), x0: Math.min(...words.map(w => w.x0)), x1: Math.max(...words.map(w => w.x1)), y0: Math.min(...words.map(w => w.y0)), y1: Math.max(...words.map(w => w.y1)), words };
  l.h = words[0].h ? Math.max(...words.map(w => w.h)) : med(words.map(w => w.y1 - w.y0)); if (words.some(w => w.check || w.c < 45 && /[a-z]{3}|\d/i.test(w.t))) l.check = true; return l;
}
/** Words that share a row -> lines, split where a gap is too wide to be a space. */
export function rows(words) {
  const out = [], ws = words.filter(w => w.t.trim() && w.x1 > w.x0).sort((a, b) => (a.y0 + a.y1) - (b.y0 + b.y1));
  for (const w of ws) { const mid = (w.y0 + w.y1) / 2, r = out.findLast(r => mid > r.y0 && mid < r.y1 && Math.abs((r.y0 + r.y1) / 2 - mid) < (r.y1 - r.y0) * .45); if (r) r.w.push(w); else out.push({ y0: w.y0, y1: w.y1, w: [w] }); }
  return out.flatMap(r => cutRow(r.w));
}
export function cutRow(ws) {
  ws = [...ws].sort((a, b) => a.x0 - b.x0); const h = med(ws.map(w => w.h || w.y1 - w.y0)), out = [[ws[0]]];
  for (let i = 1; i < ws.length; i++) ws[i].x0 - Math.max(...out.at(-1).map(w => w.x1)) > h * 1.25 ? out.push([ws[i]]) : out.at(-1).push(ws[i]);
  return out.map(makeLine);
}
/** Rows as the photo reader gives them -> lines: drops words read twice and specks at the page edge, and rejoins a row it split. */
export function tidyRows(rs) {
  const all = rs.flat(), h = med(all.map(w => w.y1 - w.y0)), area = w => (w.x1 - w.x0) * (w.y1 - w.y0), twice = new Set();
  all.forEach((a, i) => { for (let j = i + 1; j < all.length; j++) { const b = all[j], w = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0), v = Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0); if (w > 0 && v > 0 && w * v > .5 * Math.min(area(a), area(b))) twice.add((a.c ?? 0) + a.t.length * 3 < (b.c ?? 0) + b.t.length * 3 ? a : b); } });
  let ls = rs.map(r => r.filter(w => !twice.has(w) && !(w.t.length < 3 && (w.y1 - w.y0 > h * 2.2 || w.x1 - w.x0 < (w.y1 - w.y0) * .3 && r.length === 1)))).filter(r => r.length).flatMap(cutRow).sort((a, b) => a.x0 - b.x0);
  for (let again = true; again;) { again = false; for (let i = 0; i < ls.length && !again; i++) for (let j = 0; j < ls.length; j++) { const a = ls[i], b = ls[j]; if (i === j) continue; const e = a.words.at(-1), f = b.words[0], g = f.x0 - e.x1, v = Math.min(e.y1, f.y1) - Math.max(e.y0, f.y0), k = Math.min(e.y1 - e.y0, f.y1 - f.y0); if (g > -h * .3 && g < h * .9 && v > k * .5) { ls[i] = makeLine([...a.words, ...b.words]); ls.splice(j, 1); again = true; break; } } }
  return ls;
}
/** Reading order: down each column, with full-width lines in between. Each line learns its column. */
let cid = 0;
export function order(lines) {
  const n = lines.length, one = () => { const c = ++cid, right = Math.max(...lines.map(l => l.x1)), left = Math.min(...lines.map(l => l.x0)); return [...lines].sort((a, b) => a.y0 + a.y1 - b.y0 - b.y1).map(l => Object.assign(l, { col: c, right, left })); };
  if (n < 5) return n ? one() : []; let best = null; const h = med(lines.map(l => l.h));
  for (const x of new Set(lines.map(l => l.x0 - h * .3))) {
    const over = lines.filter(l => l.x0 < x && l.x1 > x), L = lines.filter(l => l.x1 <= x), R = lines.filter(l => l.x0 >= x); if (L.length < 2 || R.length < 2) continue;
    // both sides have to run next to each other, not one under the other
    const y0 = Math.max(Math.min(...L.map(l => l.y0)), Math.min(...R.map(l => l.y0))), y1 = Math.min(Math.max(...L.map(l => l.y1)), Math.max(...R.map(l => l.y1))), side = l => l.y1 > y0 && l.y0 < y1;
    const a = L.filter(side).length, b = R.filter(side).length, cross = over.filter(side).length; if (a < 2 || b < 2 || cross > Math.min(a, b) * .4) continue;
    const s = Math.min(a, b) - cross * 2; if (!best || s > best.s) best = { s, x };
  }
  if (!best) return one(); const out = []; let band = [];
  const flush = () => { if (band.length) out.push(...order(band.filter(l => l.x1 <= best.x)), ...order(band.filter(l => l.x0 >= best.x))); band = []; };
  let wide = []; const flushWide = () => { if (wide.length) { const w = wide; wide = []; const c = ++cid, right = Math.max(...w.map(l => l.x1)), left = Math.min(...w.map(l => l.x0)); out.push(...w.map(l => Object.assign(l, { col: c, right, left }))); } };
  for (const l of [...lines].sort((a, b) => a.y0 + a.y1 - b.y0 - b.y1)) if (l.x0 < best.x && l.x1 > best.x) { flush(); wide.push(l); } else { flushWide(); band.push(l); }
  flush(); flushWide(); return out;
}

// ---- what each line is
const AMT = /^(?:about |approx\.? )?(?:\d|\? |[½¼¾⅓⅔⅛⅜⅝⅞]|(?:one|two|three|four|five|six|eight|ten|twelve|half)\b(?= [a-z(]))/i;
const UNITS = /^(?:about )?(?:[?\d./ ½¼¾⅓⅔⅛⅜⅝⅞-]|to |heaping |packed |scant |level |fluid |fl\.? )*\(?(?:teaspoons?|tsps?|tablespoons?|tbsps?|tbs|cups?|ounces?|oz|pounds?|lbs?|grams?|kilograms?|kg|g|ml|millilit(?:er|re)s?|lit(?:er|re)s?|quarts?|pints?|cloves?|slices?|sticks?|pinch(?:es)?|dash(?:es)?|cans?|jars?|packages?|packets?|bunch(?:es)?|heads?|sprigs?|stalks?|handfuls?|sheets?|inch(?:es)?)\b/i;
const LOOSE = /^(?:(?:kosher |sea |table |fine |coarse |flaky |freshly |ground |black |some |a )*(?:salt|pepper)\b|a? ?(?:pinch|dash|handful|few|small|large|big)\b|(?:juice|zest|grated zest) of\b|(?:cooking|nonstick|olive|vegetable|canola|neutral) (?:spray|oil)\b|oil\b|butter\b|water\b)|\b(?:to taste|for (?:serving|garnish|the pan|greasing|dusting|sprinkling|drizzling|frying)|to serve|optional\)?|as needed)\s*$/i;
const HEAD = /^(?:the )?(?:ingredients?|what you(?:'|’)?ll need|you will need|shopping list)\s*:?$/i, HOW = /^(?:method|directions?|instructions?|preparation|steps?|to (?:make|prepare)\b.{0,30}|how to make\b.{0,30})\s*:?$/i;
const TAIL = /^(?:notes?|tips?|variations?|nutrition.*|storage|make ahead|to store|per serving|cook(?:'|’)s note|did you know)\s*[:.]?\s*/i;
const YIELD = /^(?:serves|makes|yields?|servings?|feeds|portions?)\b.{0,40}$|^\d+(?:\s*(?:-|–|to)\s*\d+)? (?:servings|portions|people)\b.{0,20}$/i, TIME = /^(?:(?:prep|cook|total|active|hands-on|baking|chill|ready)\w*(?: in)?(?: time)?\s*:?\s*(?:about )?\d.{0,24}(?:min|hour|hr)|\d+ (?:min|hour|hr)\w*(?: \w+){0,2}$)/i;
const STEPNO = /^(?:[Ss]tep |STEP )?(\d{1,2})\s*[.):]?\s+(?=[A-Z“"])/;
const DOES = /^(?:(?:then|now|next|first|finally|meanwhile|once|when|while|in an?|in the|using|on a|on the|with|to|let|allow|after|for the|working|as)\b|(?:pre-?heat|heat|mix|add|cook|bake|combine|whisk|stir|place|pour|season|slice|chop|dice|cut|boil|simmer|blend|toss|serve|top|drizzle|spread|roll|fold|remove|transfer|sear|saut[eé]|fry|roast|grill|bring|drain|melt|brush|sprinkle|layer|assemble|cover|refrigerate|chill|freeze|line|grease|butter|prepare|make|marinate|coat|rub|pat|flip|repeat|garnish|beat|knead|shape|form|scoop|divide|arrange|set|turn|reduce|shred|warm|microwave|toast|wash|rinse|soak|press|start|put|take|spray|cream|lay|fill|wrap|brown|steam|crack|broil|crush|mash|squeeze|dip|dredge|finish|sift|scrape|peel|trim|process|pulse|strain|stuff|thread|bash|dust|gently|carefully|lightly|cool|stand)\b)/i;
const clean = t => t.replace(/^(\d{1,2})(?=[A-Z][a-z])/, '$1 ').replace(/^[•·▪◦●○\-–—*|~_.,'"‘’“”«»]+\s*(?=\S)/, '').replace(/\s+/g, ' ').trim();
/** Does this read like one ingredient with an amount? */
export function isIng(base, t) {
  t = clean(t); if (!AMT.test(t) || t.length > 130 || YIELD.test(t) || TIME.test(t) || /°|\bminutes?\b|\bhours?\b/i.test(t.slice(0, 60)) && !/\bminute (?:rice|steak|oats)/i.test(t)) return false; if (UNITS.test(t) && !/^\d+ (?:inch|g|oz)\w*$/i.test(t)) return true;
  if (/\b(?:then|stir|until|bowl|skillet|oven|saucepan)\b/i.test(t)) return false; const n = t.match(STEPNO); if (n && DOES.test(t.slice(n[0].length))) return false; if (/[.!?]$/.test(t) && t.split(' ').length > 7) return false;
  const name = readLine(t).name.replace(/^(?:large|small|medium|extra-large|ripe|fresh|whole)\s+/i, ''); return !!match(base, name) || !n && !/^\d{3,}/.test(t) && /[a-z]{3}/.test(t) && t.split(' ').length <= 9 && !/^\d+\s*$/.test(t);
}
const KEEP = /(?:^|[\s-])(?:low|all|extra|semi|half|self|non|full|one|two|three|bite|bone|skin|store|sun|stir|pre|well|whole|long|short|cold|old|by|\d+)-$/i;
const glue = (a, b) => /[a-z]-$/.test(a) && /^[a-z]/.test(b) ? (KEEP.test(a) ? a + b : a.slice(0, -1) + b) : `${a} ${b}`;
/** Lines that wrapped on the page go back together: "2 carrots, peeled and" + "sliced". */
export function join(base, lines) {
  const out = []; let last = null; const body = med(lines.map(l => l.h));
  for (const l of lines) {
    const t = clean(l.t); if (!/[\p{L}\d½¼¾⅓⅔⅛]/u.test(t)) continue; const p = out.at(-1);
    if (p && last && l.col === last.col && l.kind === last.kind && !l.kind && l.h < body * 1.6) {
      const h = Math.max(last.h, l.h), gap = l.y0 - last.y1, first = l.words?.[0], full = last.x1 + h * .3 + (first ? first.x1 - first.x0 : h * 2) > l.right - h * .4, ing = p.ing, hang = l.x0 > p.x + h * .35, alike = Math.abs(l.h - last.h) < h * (hang ? .5 : .3);
      const starts = isIng(base, t) || STEPNO.test(t) || HEAD.test(t) || HOW.test(t) || TAIL.test(t) || YIELD.test(t) || TIME.test(t), titled = YIELD.test(p.t) || TIME.test(p.t) || HEAD.test(p.t) || HOW.test(p.t);
      const close = gap < h * (ing ? hang ? 2.3 : .75 : 1.1), low = /^[a-z(&,]/.test(t);
      if (!starts && !titled && alike && close && (ing ? (full || hang && last === p.first) && !LOOSE.test(t) || low && /(?:,|-|\b(?:and|or|of|with|in|into|for|the|a|plus|about))$/i.test(p.t) || low && full : full || low || !/[.!?:”"]$/.test(p.t) && t.split(' ').length > 2 && p.t.split(' ').length > 5)) { p.t = glue(p.t, t); p.lines.push(l); p.y1 = l.y1; if (l.check) p.late = true; last = l; continue; }
    }
    const x = { t, x: l.x0, h: l.h, col: l.col, kind: l.kind, lines: [l], first: l, check: l.check, page: l.page }; x.ing = isIng(base, t); out.push(x); last = l;
  }
  return out;
}
const titleish = (t, page) => t.length > 2 && t.length < 80 && /[A-Za-z]{3}/.test(t) && !HEAD.test(t) && !HOW.test(t) && !YIELD.test(t) && !TIME.test(t) && !/^(?:chapter|contents|index|introduction|page)\b/i.test(t) && !/^for the\b/i.test(t) && !/[.,;]$/.test(t);
const SHOUT = t => t.length > 4 && t === t.toUpperCase() && /[A-Z]/.test(t), nice = t => { t = t.replace(/\s+/g, ' ').replace(/[\s:|.~_-]+$/, ''); return SHOUT(t) ? t.toLowerCase().replace(/(^|[\s(-])([a-z])/g, (m, a, b) => a + b.toUpperCase()).replace(/ (And|Or|Of|The|With|In|A|An|For|To|On) /g, m => m.toLowerCase()) : t; };
/** One recipe from its lines in reading order: { t, ing: [{ t, check, lines }], steps, info } */
export function one(base, lines, titled) {
  const js = join(base, lines), body = med(js.filter(j => j.ing || j.t.length > 30).map(j => j.h)) || med(js.map(j => j.h)); const out = { t: '', ing: [], steps: [], info: [] };
  const at = js.findIndex(j => j.ing), cand = js.slice(0, at < 0 ? js.length : at).filter(j => titleish(j.t) && !j.ing); let title = titled && js.find(j => j.t === titled) || null;
  if (!title) { const top = Math.max(0, ...cand.map(j => j.h)); title = cand.find(j => j.kind === 'h') || cand.find(j => j.h > body * 1.2 && j.h >= top * .85) || cand.find(j => SHOUT(j.t)) || cand[0]; }
  // A big title often runs over two lines
  if (title) { let i = js.indexOf(title); out.t = title.t; while (js[i + 1] && js[i + 1].col === title.col && js[i + 1].h > body * 1.3 && Math.abs(js[i + 1].h - title.h) < title.h * .22 && titleish(js[i + 1].t) && js[i + 1].kind === title.kind && title.kind !== 'h' && out.t.length < 60) { out.t = glue(out.t, js[++i].t); js[i].used = true; } title.used = true; }
  let mode = '', stop = false; const near = (i, d) => { for (let k = i + d; js[k] && js[k].col === js[i].col; k += d) if (!js[k].used) return js[k].ing; return false; };
  js.forEach((j, i) => {
    if (j.used) return; let t = j.t; if (YIELD.test(t) || TIME.test(t)) return out.info.push(t); if (HEAD.test(t)) { mode = 'ing'; stop = false; return; } if (HOW.test(t)) { mode = 'step'; stop = false; return; } if (/^\d{1,4}$/.test(t)) return;
    if (TAIL.test(t) && t.length < 400 && !j.ing) { stop = true; return; }
    if (j.ing) { stop = false; return out.ing.push({ t, check: j.check, lines: j.lines }); }
    if (/^for (?:the|an?)\b.{2,40}$/i.test(t) && !/[.]$/.test(t) || /:$/.test(t) && t.length < 45) return; if (stop) return;
    const no = t.match(STEPNO), rest = no ? t.slice(no[0].length) : t, does = DOES.test(rest), words = rest.split(' ').length;
    if (!no && !does && t.length < 70 && !/[.!?]$/.test(t) && (out.ing.length || mode === 'ing') && mode !== 'step' && (LOOSE.test(t) || near(i, -1) && (near(i, 1) || match(base, readLine(t).name)) || mode === 'ing' && match(base, readLine(t).name))) return out.ing.push({ t, check: j.check, lines: j.lines });
    if (words < 2 || !/[a-z]{3}/i.test(rest) || !no && !does && !out.ing.length && mode !== 'step') return; // the introduction
    if (no || does || mode === 'step' || /[.!]$/.test(t) && words > 5) { if (no || !out.steps.length || /[.!?”")]$/.test(out.steps.at(-1)) || does && /^[A-Z]/.test(rest)) out.steps.push(rest); else out.steps[out.steps.length - 1] = glue(out.steps.at(-1), rest); }
  });
  out.t = nice(out.t).replace(/^[a-z]/, c => c.toUpperCase()); return out;
}
/** Not a recipe: the page with the ISBN and copyright. */
export const junk = t => /^(?:e-?)?isbn\b|\d[\d -]{8,}\d|copyright|library of congress|all rights reserved/i.test(t);
/** Every recipe in a book, from pages of lines already in reading order. */
export function find(base, pages) {
  const all = pages.flatMap((ls, i) => ls.map(l => Object.assign(l, { page: l.page ?? i + 1 }))), body = med(all.filter(l => l.t.length > 25).map(l => l.h)) || med(all.map(l => l.h)), parts = []; let cur = null;
  const big = l => (l.kind === 'h' || l.h > body * 1.28) && titleish(clean(l.t)) && !isIng(base, l.t) && !STEPNO.test(l.t);
  all.forEach((l, i) => {
    if ((l.kind === 'h' || l.h > body * 1.2) && /^(?:recipe |general )?(?:index|(?:table of )?contents|introduction|foreword|acknowledge?ments|glossary|about the authors?|conversions?.*)$/i.test(clean(l.t))) { cur = { lines: [l], head: 1, page: l.page, skip: true }; parts.push(cur); return; } if (cur?.skip && !(big(l) && l.page !== cur.page)) return;
    const prev = all[i - 1], more = cur && prev && cur.lines.length === cur.head && big(l) && l.page === prev.page && l.kind === prev.kind && Math.abs(l.h - prev.h) < l.h * .22 && l.kind !== 'h';
    if (big(l) && !more) { cur = { lines: [l], head: 1, page: l.page }; parts.push(cur); return; } if (!cur) { cur = { lines: [], head: 0, page: l.page }; parts.push(cur); } cur.lines.push(l); if (more) cur.head++;
  });
  const n = p => p.n ??= p.skip ? 0 : p.lines.filter(l => isIng(base, l.t)).length, out = []; let last = null, hold = null;
  for (const p of parts) {
    if (p.skip) { last = hold = null; continue; }
    const sub = p.head && /^(?:for |to (?:make|serve)|the )|^(?:sauce|dressing|marinade|filling|topping|glaze|frosting|icing|crust|dough|batter|garnish|assembly|salad|slaw|rub)$/i.test(clean(p.lines[0].t));
    if (last && p.page - last.end <= 1 && (sub || n(p) < 2)) { last.lines.push(...p.lines.slice(sub ? 0 : p.head)); last.end = p.lines.at(-1).page; if (n(p) < 2 && !sub) hold = p; continue; }
    if (n(p) >= 2) { const lead = !p.head && hold?.head && p.page - hold.page <= 1 ? hold : null; last = { title: p.head ? null : lead && lead.lines[0].t, lines: p.lines, page: lead ? lead.page : p.page, end: p.lines.at(-1).page }; out.push(last); hold = null; } else { hold = p; last = null; }
  }
  return out.map(p => { const r = one(base, p.lines); if (p.title) r.t = nice(clean(p.title)); return { ...r, page: p.page }; }).filter(r => r.t && !junk(r.t) && r.ing.length >= 2 && r.steps.length);
}
/** The recipe as plain text, for keeping and for reading again. */
export const asText = r => [r.t, ...r.info, '', 'Ingredients:', ...r.ing.map(i => i.t), '', 'Steps:', ...r.steps.map((s, i) => `${i + 1}. ${s}`)].join('\n');
