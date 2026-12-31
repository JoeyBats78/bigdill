// Recipes people add themselves: reading a pasted post, matching each ingredient to a USDA food, and adding it up.
// Rule: never guess silently. A line with no match or no amount says so, and the totals say what they leave out.
import { portions, KEYS } from './nutrition.js';
import { frac, ALLERGENS } from './recipes.js';

// ---- the link
/** A safe web link from shared or pasted text, without tracking tags. '' if there is none. */
export function link(text) {
  const m = String(text || '').match(/https?:\/\/[^\s<>"']+|\b(?:www\.)?(?:[a-z0-9-]+\.)+(?:com|net|org|co|tv|be|it|app|me|recipes|kitchen|food|blog|uk|ca|au)\/[^\s<>"']*/i); if (!m) return '';
  let u; try { u = new URL(/^http/i.test(m[0]) ? m[0] : 'https://' + m[0]); } catch { return ''; }
  if (!/^https?:$/.test(u.protocol) || u.username || u.password) return '';
  for (const k of [...u.searchParams.keys()]) if (/^(utm_|ig|fbclid|gclid|si$|_r$|_t$|is_from|sender|share|feature|mibextid)/i.test(k)) u.searchParams.delete(k);
  return u.href.replace(/[).,!]+$/, '').replace(/\?$/, '');
}
const SITES = { 'instagram.com': 'Instagram', 'tiktok.com': 'TikTok', 'youtube.com': 'YouTube', 'youtu.be': 'YouTube', 'pinterest.com': 'Pinterest', 'pin.it': 'Pinterest', 'facebook.com': 'Facebook', 'fb.watch': 'Facebook', 'threads.net': 'Threads', 'threads.com': 'Threads', 'reddit.com': 'Reddit' };
export function site(url) { try { const h = new URL(url).hostname.replace(/^(www|m|vm|vt)\./, ''); return SITES[h] || h; } catch { return ''; } }
/** The address of Instagram's own box for showing a post in another app. '' for any other link. */
export function postBox(url) { try { const u = new URL(url), m = /^(?:www\.|m\.)?instagram\.com$/.test(u.hostname) && u.pathname.match(/^\/(?:[\w.]+\/)?(p|reel|reels|tv)\/([\w-]{5,})(?:\/|$)/); return m ? `https://www.instagram.com/${m[1] === 'reels' ? 'reel' : m[1]}/${m[2]}/embed/captioned/` : ''; } catch { return ''; } }
export const shortLink = url => { try { const u = new URL(url), s = u.hostname.replace(/^www\./, '') + u.pathname.replace(/\/$/, ''); return s.length > 44 ? s.slice(0, 43) + '…' : s; } catch { return ''; } };

// ---- names
const stem = w => w.length > 3 ? w.replace(/(l|r)eaves$/, '$1eaf').replace(/^leaves$/, 'leaf').replace(/ies$/, 'y').replace(/(sh|ch|x|o)es$/, '$1').replace(/([^s])s$/, '$1') : w;
const plain = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f'’]/g, '').replace(/half[- ](and|&|n|\+)[- ]half/g, 'halfandhalf').replace(/half[- ]?half/g, 'halfandhalf');
export const toks = s => (plain(s).replace(/-/g, ' ').match(/\d+\/\d+|\d+%|[a-z0-9]+/g) || []).filter(w => !/^(of|the|a|an|and|or|to|for|s)$/.test(w)).map(stem);
const set = s => new Set(s.split(' '));
// Words that don't change which food it is.
export const LOOK = set('fresh freshly chopped diced minced sliced slice thinly thin finely fine roughly coarsely grated shredded crushed cubed cube halved quartered peeled deveined trimmed rinsed drained washed ripe large medium small extra jumbo big organic raw uncooked boneless skinles skinless good quality favorite your store bought homemade room temperature temp softened melted cold warm toasted roasted unsalted salted packed heaping plus more into cut canned can tin jar bag box package packet block torn crumbled pitted seeded deseeded juiced zested stemmed leaf sprig floret piece strip chunk bite size sized divided each plain unsweetened smashed pressed mashed about approx approximately optional in on with cooked leftover long short hard boiled hardboiled soft beaten whisked lightly pure natural pasteurized wild caught tail off removed squeezed squeeze juice bulb container carton bottle bunch head stalk rib clove handful wedge spear half very well patted dry patty link loose ball premade ready made creamy smooth steamed cleaned instant jarred tightly loosely firmly old fashioned stone meal shelled hulled seedless artisan rustic split butterflied tender woody end frenched flaked crisp vacuum preferably slab log round bone skin center outer inner stem core scrubbed strained sifted lump tart local thickly unsulphured unsulfured unbleached bleached enriched prepared range grass fed raised thawed shaved unpeeled best super regular standard');
// Words worth a second look: the match is close, not exact.
const SOFT = set('mild small italian style low lower reduced sodium salt added no less style blend mix mini baby thick lean');
// Endings that say little about what the food is ("goose egg" is close, "pumpkin butter" is not), and words that change it.
const LONE = set('butter milk cream oil water sugar bread roll bun cheese juice sauce wing breast spray chip cake pie jam jelly liver veal wrap shell trout stevia protein salt pepper vinegar chocolate syrup'), BLOCK = /\b(candied|crystalli[sz]ed|fermented|pickled|fried|smoked|condensed|powdered|dried|dehydrated|vegan|imitation|flavou?red|substitute|free|sugarless|diet)\b/;
let names, namesOf, short;
export function lexicon(base) {
  if (namesOf === base) return names; namesOf = base; names = new Map(); const put = (s, k) => { const t = toks(s).join(' '); if (t && !names.has(t)) names.set(t, k); };
  for (const [k, s] of Object.entries(base.also)) for (const x of s.split(', ')) put(x, k);
  for (const [k, v] of [...Object.entries(base.ing), ...Object.entries(base.more)]) { put(v.n, k); put(v.n.split(',')[0], k); }
  short = new Map(); for (const [t, k] of names) { const x = t.split(' ').filter(w => !LOOK.has(w)).join(' '); if (x.includes(' ') && !names.has(x) && !short.has(x)) short.set(x, k); }
  return names;
}
export const foodOf = (base, k) => base.ing[k] || base.more[k];
/** { k, sure } for the food a phrase names, or null. Every word has to be accounted for. */
export function match(base, phrase) {
  phrase = phrase.replace(/\blite\b/gi, 'light'); const L = lexicon(base), tries = [phrase, phrase.split(',')[0], phrase.split(/ or |\/(?=[a-z])/i)[0].split(',')[0]];
  for (const cut of [null, LOOK]) for (const p of tries) { const t = toks(p).filter(w => !cut?.has(w)).join(' '); if (t && L.has(t)) return { k: L.get(t), sure: true }; const lf = t.replace(/\blight\b/, 'low fat'); if (lf !== t && L.has(lf)) return { k: L.get(lf), sure: true }; if (cut && short.has(t)) return { k: short.get(t), sure: true }; }
  const t = toks(tries[2]).filter(w => !LOOK.has(w) && !SOFT.has(w)).join(' '); if (t && L.has(t)) return { k: L.get(t), sure: false };
  // "dried spaghetti", "dry lentils": sold dry anyway. Dried fruit and herbs are other foods.
  if (/\bdr(?:ied|y)\b/i.test(phrase)) { const m = match(base, phrase.replace(/\bdr(?:ied|y)\b/gi, ' ')); if (m && foodOf(base, m.k)?.a === 'Pantry') return m; }
  // "Urfa or Aleppo chile flakes", "walnuts or pecans": the first choice that is a food here
  const or = phrase.split(',')[0].split(/\s+(?:or|and\/or)\s+/i); if (or.length > 1 && or.length < 4) { const end = or.at(-1).split(' '); for (const o of or) for (let i = 0; i < Math.min(4, end.length); i++) { const m = match(base, i || o === or.at(-1) ? `${o === or.at(-1) ? '' : o + ' '}${end.slice(o === or.at(-1) ? i : -i).join(' ')}` : o); if (m) return { ...m, sure: m.sure && i < 2 }; } }
  return null;
}
/** The end of a name that is a food by itself: "stone-ground Carolina grits" -> grits. Never sure. */
export function tail(base, phrase) {
  const L = lexicon(base), w = toks(phrase.split(',')[0]).filter(x => !LOOK.has(x)); if (BLOCK.test(plain(phrase))) return null;
  for (let i = 1; i < w.length; i++) { const t = w.slice(i).join(' '); if (L.has(t) && (w.length - i > 1 || !LONE.has(t))) return { k: L.get(t), sure: false }; } return null;
}
/** Foods to offer by name while someone fixes a line. */
export function suggest(base, q) {
  const w = toks(q); if (!w.length) return []; const out = new Map();
  const add = (k, name, extra) => { const t = toks(name); if (!w.every(x => t.some(y => y.startsWith(x)))) return; const s = extra + (t[0].startsWith(w[0]) ? 4 : 0) - t.length; if (!(out.get(k) >= s)) out.set(k, s); };
  for (const [k, v] of [...Object.entries(base.ing), ...Object.entries(base.more)]) add(k, v.n, 2); for (const [k, s] of Object.entries(base.also)) for (const x of s.split(', ')) add(k, x, 0);
  return [...out].sort((a, b) => b[1] - a[1]).slice(0, 5).map(x => x[0]);
}

// ---- amounts
const VOL = { t: 1, T: 3, c: 48 }, WT = { g: 1, oz: 28.35, lb: 453.6 };
const UNIT = [['T', /^(?:tablespoons?|tbsps?|tbs?|tblsp|T)(?![a-zA-Z])/], ['t', /^(?:teaspoons?|tsps?|t)(?![a-zA-Z])/], ['c', /^(?:cups?|C|c)(?![a-zA-Z])/], ['floz', /^(?:fl\.? ?oz|fluid ounces?)\b/i], ['oz', /^(?:ounces?|oz)\b/i], ['lb', /^(?:pounds?|lbs?)\b/i], ['kg', /^(?:kilograms?|kilos?|kgs?)\b/i], ['g', /^(?:grams?|grm?s?|g)(?![a-zA-Z])/i], ['ml', /^(?:millilit(?:er|re)s?|mls?)\b/i], ['l', /^(?:lit(?:er|re)s?|l)(?![a-zA-Z])/i],
  ['leaf', /^lea(?:f|ves)\b/i], ['quart', /^(?:quarts?|qts?)\b/i], ['pint', /^pints?\b/i],
  ...'clove slice stick pinch dash handful scoop bunch head sprig stalk rib fillet filet piece link strip sheet block packet package pkg pack box bag jar bottle container carton tub can tin knob drizzle splash square envelope rack'.split(' ').map(u => [{ filet: 'fillet', rib: 'stalk', pkg: 'package', pack: 'package', packet: 'package', envelope: 'package', container: 'tub', carton: 'tub', tin: 'can' }[u] || u, new RegExp(`^${u}(?:e?s)?\\b`, 'i')])];
const PACKS = new Set(['can', 'jar', 'package', 'box', 'bag', 'block', 'bottle', 'tub', 'stick', 'piece', 'fillet', 'link', 'sheet', 'head', 'bunch']);
const N1 = '(?:\\d+\\s+\\d{1,2}/\\d{1,2}|\\d{1,2}/\\d{1,2}|\\d+(?:\\.\\d+)?|\\.\\d+)';
const val = s => { const p = s.trim().split(/\s+/).map(x => x.includes('/') ? x.split('/')[0] / x.split('/')[1] : +x); return p.reduce((a, b) => a + b, 0); };
const isFrac = s => !s.includes('/') || /^(\d+\s+)?\d{1,2}\/(2|3|4|5|6|8|16)$/.test(s.trim()) && val(s.split(/\s+/).pop()) < 1; // 80/20 beef is not an amount
const FR = { '½': '1/2', '¼': '1/4', '¾': '3/4', '⅓': '1/3', '⅔': '2/3', '⅛': '1/8', '⅜': '3/8', '⅝': '5/8', '⅞': '7/8', '⅕': '1/5' };
const WORDS = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, eight: 8, ten: 10, twelve: 12, half: .5, quarter: .25 };
export const tidy = s => String(s).normalize('NFKC').replace(/(\d)\u2044(\d)/g, '$1/$2').replace(/(\d)\uFE0F?\u20E3/g, '$1. ').replace(/[\u200B-\u200F\uFE0F\u2060]/g, '').replace(/[\p{Extended_Pictographic}\p{Regional_Indicator}\u{1F3FB}-\u{1F3FF}]/gu, ' ').replace(/[–—−]/g, '-').replace(/[’‘]/g, "'").replace(/[ \t\u00A0]+/g, ' ').trim();
const fractions = s => Object.entries(FR).reduce((t, [a, b]) => t.replaceAll(a, ' ' + b), String(s)).replace(/ {2,}/g, ' ').trim();
const clean = s => tidy(fractions(s)).replace(/^[\s\-*•·▪▢□◦●○➡→>✓✔☑~|]+/, '').replace(/\s+/g, ' ').trim();
const unitAt = s => { for (const [u, re] of UNIT) { const m = s.match(re); if (m) return [u, s.slice(m[0].length).replace(/^\.?\s*(?:of (?:the )?)?/, '')]; } return null; };
const numAt = s => { const m = s.match(new RegExp(`^(${N1})(?:\\s*(?:-|to)\\s*(${N1}))?(?![\\d/%])`)); if (!m || !isFrac(m[1]) || m[2] && !isFrac(m[2])) return null; const x = val(m[1]), y = m[2] ? val(m[2]) : x; return [y > x ? (x + y) / 2 : x, s.slice(m[0].length)]; };
const SIZE = /^(?:heaping|heaped|level|scant|rounded|generous|packed|large|small|big|medium|thick|thin)\s+/i;
const toG = (q, u) => WT[u] ? q * WT[u] : u === 'kg' ? q * 1000 : null;
const weightIn = s => { const two = s.match(new RegExp(`(${N1})\\s*(?:pounds?|lbs?)\\s*(${N1})\\s*(?:ounces?|oz)\\b`, 'i')); if (two) return val(two[1]) * 453.6 + val(two[2]) * 28.35; const m = s.match(new RegExp(`(${N1})\\s*-?\\s*(ounces?|oz|pounds?|lbs?|kgs?|grams?|g|ml)\\b`, 'i')); if (!m || !isFrac(m[1])) return null; const u = unitAt(m[2]); return u[0] === 'ml' ? val(m[1]) : toG(val(m[1]), u[0]); };
const TAIL = /[,(]?\s*\b(?:to taste|with (?:their|its|the) (?:juices?|liquid|oil|skins?|leaves|greens|tops)|in (?:their|its) (?:own )?(?:juices?|liquid|shells?)|white (?:and light green )?parts? only|(?:light |pale )?green parts? only|for (?:garnish|garnishing|serving|topping|dipping|the top|frying|drizzling|dusting|the pan|greasing)|to (?:serve|garnish|top)|as needed|if needed|if desired|optional|(?:of|or)(?: your)? choice|of your choosing|any (?:kind|colou?r|brand).*|mixed with .*|or more|or to taste|plus more.*|plus extra.*|at room temp(?:erature)?)\b.*$/i;
/** One written ingredient -> what it says. Nothing is looked up here. */
export function readLine(raw) {
  let s = clean(raw).replace(/^(?:about|approx\.?|approximately|around|~)\s*/i, ''), q = null, u = null, w = null, tot = null, m, r;
  if ((m = s.match(/^(?:the )?(?:finely )?(?:grated )?(zest|juice) (?:of|from) (.+?)\s+(lemon|lime|orange)s?\b/i)) && !(m[1][0] === 'j' && m[3][0] === 'o')) s = `${m[2]} ${m[3]} ${m[1]}`.replace('lime zest', 'lemon zest');
  if ((m = s.match(/^(?:the )?(?:zest|juice)(?: (?:and|&) (?:zest|juice))? (?:of|from) (.+)$/i))) s = m[1];
  s = s.replace(/^(\d[^:]*[a-z]):\s.*$/i, '$1'); // "2 lemons: grate the zest, then juice them"
  s = s.replace(/^half (?:a|an|of an?) /i, '1/2 ').replace(/^an? (?:few|little|bit of)\b/i, '');
  if ((m = s.match(/^([a-z]+) (?=[a-z(])/i)) && WORDS[m[1].toLowerCase()] && !/^half (?:and|&|n) half/i.test(s)) s = WORDS[m[1].toLowerCase()] + ' ' + s.slice(m[0].length);
  if (/^(?:big |small |large |good )?(?:pinch|dash|handful|drizzle|splash|knob|bunch|squeeze)(?:es|s)?\b/i.test(s)) s = '1 ' + s;
  if ((r = numAt(s))) {
    q = r[0]; let x = r[1].replace(/^\s*(?:x|×)\s*(?=\d)/i, ' ').replace(/^\s*x\s+/i, ' ').trim(), had = false;
    // "2 (6 oz) fillets", "1 15-oz can", "2 x 400g tins": a count and the size of each
    if ((m = x.match(new RegExp(`^\\(?\\s*(?:about )?(${N1})\\s*-?\\s*(ounces?|oz|pounds?|lbs?|kgs?|grams?|g|ml)\\b\\.?\\s*(?:each)?\\s*\\)?\\s*(?=[a-z])`, 'i')))) { w = weightIn(m[0]); x = x.slice(m[0].length); had = true; }
    x = x.replace(/^-\s*(?=[a-z])/i, '').replace(/^(?:inch|in|")(?:es)?\.?[- ](?:(?:piece|knob|chunk|nub)s?\b)?\s*(?=(?:of )?(?:fresh )?ginger)/i, 'piece ');
    const y = x.replace(SIZE, ''); r = unitAt(y) && !/^(?:sticks?|squares?|heads?|links?) (?:of )?(?:cinnamon)?$/i.test(y) ? unitAt(y) : unitAt(x); if (r) { u = r[0]; x = r[1]; }
    if (u === 'lb' && (m = x.match(new RegExp(`^(?:and )?(${N1})\\s*(?:ounces?|oz)\\b\\.?\\s*`, 'i')))) { q += val(m[1]) / 16; x = x.slice(m[0].length); }
    if (WT[u]) x = x.replace(/^(?:bag|box|package|pkg|pack|can|jar|block|tub|container|carton|tube|log|bottle)s?\s+(?:of )?(?=[a-z])/i, '');
    if (u && (m = x.match(new RegExp(`^(?:\\+|plus|and|&)\\s*(${N1})\\s*`))) && VOL[u]) { const z = unitAt(x.slice(m[0].length)); if (z && VOL[z[0]] && isFrac(m[1])) { q += val(m[1]) * VOL[z[0]] / VOL[u]; x = z[1]; } }
    if (u && (m = x.match(new RegExp(`^[/|,]\\s*(${N1})\\s*`)))) { const z = unitAt(x.slice(m[0].length)); if (z) { tot = toG(val(m[1]), z[0]); x = z[1]; } }
    x = x.replace(/^of\s+/i, ''); if (!u) { const z = unitAt(x.replace(/^(?:whole|large|small|medium)\s+(?=(?:heads?|bunch(?:es)?|cloves?|sprigs?|stalks?|cans?|jars?)\b)/i, '')); if (z && !VOL[z[0]] && !WT[z[0]] && /^(?:whole|large|small|medium)\s/i.test(x) && x !== z[1]) [u, x] = z; } s = x; if (had && !u) u = 'e';
  } else if ((m = s.match(new RegExp(`^(.*?[a-z)])\\s*(?:[-:,(]|\\s)\\s*(${N1}(?:\\s*(?:-|to)\\s*${N1})?)\\s*([a-z]+\\.?)?\\s*\\)?$`, 'i'))) && (r = numAt(m[2]))) {
    const z = m[3] ? unitAt(m[3]) : null; if (z ? !z[1] : !m[3] && /[-:(]\s*[\d./ ]+\)?$/.test(s)) { q = r[0]; u = z ? z[0] : null; s = m[1].replace(/[-:(,\s]+$/, ''); }
  }
  // "(240g)" after the unit or the name: the whole amount, unless it says each
  for (const p of s.matchAll(/\(([^)]*)\)/g)) { const g = weightIn(p[1]); if (g == null || q == null) continue; if (/\beach\b/i.test(p[1]) || PACKS.has(u)) w ??= g; else if (!toG(1, u) && !/calorie|protein/i.test(p[1])) tot ??= g; }
  // "1 preserved lemon (2 tbsp)": the measure in brackets, for when the count alone isn't enough
  let alt = null; if (q != null && !VOL[u] && !WT[u]) for (const p of raw.matchAll(/\(([^)]*)\)/g)) { const n = numAt(clean(p[1]).replace(/^(?:about|approx\.?|from|roughly|scant|generous|heaping|heaped)\s+/i, '')), z = n && unitAt(n[1].trim()); if (z && VOL[z[0]] && !/juice|zest|liquid/i.test(p[1])) { alt = { q: n[0], u: z[0] }; break; } }
  if (q != null && u === 'kg') { q *= 1000; u = 'g'; } if (q != null && ['floz', 'ml', 'l', 'quart', 'pint'].includes(u)) { q *= { floz: 2, ml: 1 / 14.787, l: 67.63, quart: 64, pint: 32 }[u]; u = 'T'; }
  let name = s.replace(/\([^)]*\)?/g, ' ').replace(TAIL, '').replace(/\s+/g, ' ').replace(/^(?:of|the)\s+/i, '').replace(/^\d+(?:\.\d+)?[- ]?(?:inch|in\.?|")[- ](?:thick |wide |long |round |deep[- ]dish )?/i, '').replace(/^[\s,.:;-]+|[\s,.:;*-]+$/g, '');
  if (q != null && !u) u = 'e';
  if (/^(?:salt|pepper)$/i.test(name)) name = name.toLowerCase();
  return { name: name || clean(raw), q, u, ...(w ? { w } : {}), ...(tot ? { tot } : {}), ...(alt ? { alt } : {}), ...(/\b(?:can|canned|tins?|tinned)\b/i.test(raw) && /drained/i.test(raw) ? { dr: 1 } : {}), ...(/\b(?:cooked|leftover|steamed)\b/i.test(raw) && !/uncooked/i.test(raw) ? { ck: 1 } : {}), ...(/\b(?:mini|baby)\b/i.test(name) ? { sm: 1 } : {}) };
}
// Typical sizes, for foods USDA lists only by weight. Shown as "about" so people can fix them.
const TYP = {
  chxbreast: { e: 200, c: 140 }, chxthigh: { e: 115 }, rotis: { e: 135 }, turkeybreast: { e: 115 }, salmon: { e: 170 }, cod: { e: 170 }, trout: { e: 170 }, mahi: { e: 170 }, sirloin: { e: 227 }, flank: { e: 680 }, ribeye: { e: 316 }, nystrip: { e: 283 }, skirt: { e: 268 }, porktend: { e: 454 }, shrimp: { e: 12, c: 145 }, scallops: { e: 30 }, tsausage: { e: 85 }, kielbasa: { e: 85, package: 396 }, chorizo: { e: 85 }, ham: { c: 140 }, bacon: { package: 340 }, wings: { c: 150 }, breastskin: { e: 290 },
  tofu: { block: 397, package: 397, e: 397, c: 252 }, silkentofu: { block: 340, package: 340, c: 248 }, tempeh: { block: 227, package: 227 }, creamch: { block: 227, package: 227, tub: 227 }, fullcreamch: { block: 227, package: 227, tub: 227 }, feta: { block: 200, package: 170 }, freshmozz: { e: 113, package: 227 }, mozz: { bag: 227, package: 227 }, cheddar: { bag: 227, block: 227, package: 227 }, fullricotta: { tub: 425 }, ricotta: { tub: 425 }, cottage: { tub: 454 }, fullcottage: { tub: 454 }, whippedtop: { tub: 227 }, goat: { c: 135, e: 113 },
  butter: { stick: 113.4, knob: 14 }, unsalted: { stick: 113.4, knob: 14 }, pasta: { c: 100, box: 454, package: 454, e: 57 }, wwpasta: { c: 100, box: 454, package: 454 }, eggnoodles: { c: 38, bag: 340, package: 340 }, orzo: { c: 200, box: 454 }, gnocchi: { package: 454, c: 150 }, ricenoodles: { package: 227 }, chips: { c: 26, bag: 283, e: 2.2 }, granola: { c: 110 }, tacoseas: { package: 28 }, ricepaper: { sheet: 15 },
  marinara: { jar: 680 }, alfredo: { jar: 425 }, pesto: { jar: 180, c: 256 }, salsa: { jar: 454 }, enchilada: { jar: 283 }, sundried: { jar: 120, e: 3 }, chxbroth: { box: 907, tub: 907 }, fullchxbroth: { box: 907, tub: 907 }, corn: { bag: 340, e: 90, can: 255 }, peas: { bag: 340, can: 255 }, greenbeans: { bag: 340, can: 240, e: 5.5 }, broccoli: { e: 350, head: 350, bag: 340, floret: 11 }, cauliflower: { e: 575, head: 575, bag: 340 }, cauli: { bag: 340 }, cabbage: { e: 900, head: 900, bag: 397 }, redcabbage: { e: 840, head: 840 }, napa: { e: 840, head: 840 }, bokchoy: { e: 140, head: 140 },
  romaine: { bag: 255, head: 350, leaf: 10 }, greens: { bag: 142 }, spinach: { bag: 142, tub: 142, bunch: 340 }, arugula: { bag: 142 }, kale: { bunch: 180, bag: 283 }, cilantro: { bunch: 50, sprig: 1 }, parsley: { bunch: 60, sprig: 1 }, basil: { bunch: 40, e: .5, package: 20 }, dill: { bunch: 30, sprig: 1 }, mint: { bunch: 40, sprig: 1, c: 45, e: .5 }, thyme: { sprig: .3 }, rosemary: { sprig: .7 }, scallion: { bunch: 90, c: 100 }, asparagus: { e: 16, bunch: 400, c: 134 }, mushroom: { e: 18, package: 227, tub: 227 }, cherry: { e: 17, tub: 284 }, sprouts: { e: 19, bag: 454 }, garlic: { head: 40, T: 8.5, t: 2.8 }, ginger: { e: 15, piece: 15, knob: 15 }, celery: { c: 101, bunch: 450 },
  avocado: { c: 150 }, onion: { slice: 14, T: 10 }, redonion: { slice: 14, T: 10 }, tomato: { slice: 20 }, lemon: { slice: 8, wedge: 7 }, lime: { slice: 7, wedge: 5 }, cucumber: { slice: 7 }, eggplant: { slice: 20 }, butternut: { e: 900 }, pickle: { slice: 7, c: 155 }, olives: { e: 3.8, can: 170 }, greenolives: { e: 3.8, jar: 160 }, strawberries: { e: 12 }, blueberries: { e: 1.4 }, raspberries: { e: 1.9 }, grapes: { e: 5 }, banana: { c: 150 }, apple: { c: 110 }, almonds: { e: 1.2 }, walnuts: { e: 4 }, pecans: { e: 3 }, cashews: { e: 1.6 }, darkchoc: { square: 10, c: 170, T: 10.6, e: 85 }, milkchoc: { e: 44 }, chocchips: { bag: 340 }, oreo: { package: 405 }, hashbrown: { bag: 850, c: 100 }, potato: { slice: 10, baby: 50 }, cinnamon: { stick: 2.6, e: 2.6 }, raisins: { box: 43 }, vanilla: { e: 4.2 }, egg: { c: 243 }, whey: { scoop: 31 }, chia: { c: 168 }, spaghetti: {}, canolaspray: { splash: 1 }, oliveoil: { splash: 7 }, soy: { splash: 8 }, fullsoy: { splash: 8 }, biscuitdough: { can: 454 }, puffpastry: { sheet: 245, package: 490 }, velveeta: { c: 260, block: 454 }, fries: { bag: 850 }, coffee: { shot: 30 }, espresso: { shot: 30 }, yeast: { package: 7.2 }, gelatin: { package: 7 }, creamchx: { e: 305 }, creammush: { e: 305 }, marshmallows: { bag: 283, e: 7.2 }, tortilla: {}, shortribs: { e: 85 }, porkbelly: { slice: 60 }, stewbeef: { c: 225 }, gbeef: { c: 225 }, beef80: { c: 225 }, gturkey: { c: 225 }, gchx: { c: 225 }, tuna: { package: 74 }, lobster: { e: 150 } };
Object.assign(TYP, { romaine: { ...TYP.romaine, leaf: 10 }, cabbage: { ...TYP.cabbage, leaf: 23 }, napa: { ...TYP.napa, leaf: 25 }, collards: { bunch: 300, leaf: 36 }, basil: { ...TYP.basil, leaf: .5 }, mint: { ...TYP.mint, leaf: .3 }, whitebread: { c: 40 }, sourdough: { c: 40 }, duckleg: { e: 170 }, duckbreast: { e: 166 }, lambchop: { e: 80 }, lambshould: { e: 300 }, lambleg: { e: 2000 }, lemongrass: { stalk: 15, e: 15 }, radish: { bunch: 115 }, chard: { bunch: 300, c: 36, leaf: 48 }, mustgreens: { bunch: 300 }, turnipgreens: { bunch: 300 }, watercress: { bunch: 85 }, rapini: { bunch: 450 }, freshbeets: { bunch: 330 }, radicchio: { e: 230, head: 230 }, belgian: { head: 53 }, endive: { head: 513 }, celeriac: { e: 500 }, roastpepper: { jar: 340, e: 70, tub: 340 }, chives: { bunch: 25, e: .5 }, fennel: { bunch: 234 }, kohlrabi: { e: 200 }, nori: { sheet: 2.6 }, phyllo: { sheet: 19, package: 454 }, puffpastry: { sheet: 245, package: 490, e: 245 }, vanilla: { e: 4.2 }, sourdoughloaf: {}, squid: { c: 225 }, smokedsalmon: { slice: 20 }, hotsauce: { e: 10, can: 198 }, lemonzest: { e: 6, strip: 1, piece: 1 }, orangezest: { e: 12, strip: 1.5, piece: 1.5 }, shiitake: { e: 19 }, driedmush: { c: 28 }, anchovy: { fillet: 4 }, bakingchoc: { square: 29 }, bitterchoc: { c: 170, e: 100, T: 10.6 }, tamarind: { block: 200 }, bay: { e: .6, leaf: .2 }, allspice: { e: .1 }, cloves: { e: .1 }, pepper: { e: .03 }, nutmeg: { e: 6 }, cardamompod: { e: .2 }, fennelseed: { e: .7 }, freshthyme: { sprig: .5, bunch: 20 }, freshrosemary: { sprig: 2, bunch: 25 }, sage: { e: .5, leaf: .5 }, tarragon: { sprig: .5 }, oregano: { sprig: .3 }, croutons: { bag: 142 }, tenderloin: { e: 170 }, hamhock: { e: 85 }, chxliver: { c: 225 }, spareribs: { rack: 1100 }, babyback: { rack: 700, e: 700 }, rawcran: { bag: 340, package: 340 }, sprouts: { e: 19, bag: 454, c: 88 }, sweetcoco: { bag: 397 }, whitewine: { splash: 15 }, paneer: { block: 226, package: 226 }, gochujang: {} });
// Shells and bones: how much of what you buy is food.
const EDIBLE = { mussels: .25, rawclams: .15, chxwhole: .61, duckleg: .63, oxtail: .56 };
// Weight of a cooked cup, and how much heavier it is cooked than dry (from the calories USDA gives for each).
const COOKED = { whiterice: [158, 2.8], brownrice: [195, 3], quinoa: [185, 3.1], pasta: [130, 2.35], wwpasta: [130, 2.4], orzo: [150, 2.35], eggnoodles: [160, 2.8], ricenoodles: [176, 3.4], lentils: [198, 3], couscous: [157, 3.4], barley: [157, 2.9], bulgur: [182, 4.1], grits: [242, 5.6], oats: [234, 5.3] };
const SMALL = { redpepper: 28, carrot: 10, potato: 50, cucumber: 100, bokchoy: 100, marshmallows: .7, mushroom: 14, portobello: 14, naan: 45, chocchips: .3, eggplant: 90 };
// How much of a can is left after draining.
const DRAIN = { chickpeas: .6, blackbeans: .6, kidney: .6, whitebeans: .6, pinto: .6, corn: .6, peas: .6, greenbeans: .55, olives: .55, beets: .6, tuna: .8, tunaoil: .8, cansalmon: .8, crab: .75, clams: .55, sardines: .8, canchx: .7 };
const byVolume = (t, q, u) => { const near = Object.keys(VOL).filter(v => t[v]).sort((a, b) => Math.abs(VOL[a] - VOL[u]) - Math.abs(VOL[b] - VOL[u]))[0]; return near ? q * VOL[u] / VOL[near] * t[near] : null; };
/** Grams for a line of a known food: { g, about } or null when the amount isn't clear. */
export function weigh(ing, k, l) {
  const { q, u, w, tot, ck } = l, own = ing.u, typ = TYP[k] || {}, all = { ...typ, ...own }, dry = ck && COOKED[k];
  const ok = (g, about = false) => g > 0 && g < 20000 ? { g: dry ? g / dry[1] : g, about } : null;
  if ((tot || WT[u]) && /\bbone[- ]in\b/i.test(l.raw) && ing.a === 'Meat and fish') return ok((tot || q * WT[u]) * .8, true); // about a fifth is bone
  if (EDIBLE[k] && (tot || WT[u]) && !/shelled|boneless|\bmeat\b/i.test(l.name)) return ok((tot || q * WT[u]) * EDIBLE[k], true);
  // "14 oz/400g canned chickpeas, drained": the weight on the can, before draining
  if (tot > 370 && l.dr && DRAIN[k]) return ok(tot * DRAIN[k], true);
  if (tot) return ok(tot); if (!(q > 0)) return null;
  if (u === 'e' && !w && k === 'pasta' && /lasagn/i.test(l.name)) return ok(q * 20, true);
  if (u === 'e' && !w && k === 'sourdough' && (/baguette|ciabatta|loaf|boule/i.test(l.name) || !/slice|toast/i.test(l.name))) return ok(q * (/baguette|ciabatta/i.test(l.name) ? 250 : 454), true);
  if (w) return ok(q * w * (u === 'can' && DRAIN[k] || 1)); if (WT[u]) return ok(q * WT[u]);
  if (dry && VOL[u]) return ok(q * VOL[u] / 48 * dry[0]);
  if (VOL[u]) { const g = byVolume(own, q, u); return g != null ? ok(g) : ok(byVolume(typ, q, u), true); }
  if (u === 'pinch' || u === 'dash') return ok(byVolume(all, q / (u === 'dash' ? 8 : 16), 't'), true);
  if (u === 'e' && l.sm && (SMALL[k] || all.e)) return ok(q * (SMALL[k] || all.e * .4), true);
  if (own[u]) return ok(q * own[u]); if (typ[u]) return ok(q * typ[u], true);
  if (u === 'handful') return ok(byVolume(all, q / 2, 'c'), true); if (u === 'splash') return ok(byVolume(all, q, 't'), true);
  if (l.alt && (own.c || own.T || own.t || typ.c)) { const g = byVolume({ ...typ, ...own }, l.alt.q, l.alt.u); if (g) return ok(g); }
  if (['clove', 'stalk', 'fillet', 'piece', 'link', 'strip', 'sheet', 'scoop', 'head', 'package', 'jar', 'slice', 'can'].includes(u)) { if (u === 'slice' && ing.a === 'Produce') return null; if (['package', 'jar', 'can'].includes(u)) return null; return own.e ? ok(q * own.e) : typ.e && u !== 'slice' && u !== 'strip' ? ok(q * typ.e, true) : null; }
  return null;
}
/** The same, for a food from the big USDA list. */
export function weighFood(f, l) {
  const { q, u, w, tot } = l, ok = (g, about = false) => g > 0 && g < 20000 ? { g, about } : null, P = portions(f); if (tot) return ok(tot); if (!(q > 0)) return null; if (w) return ok(q * w); if (WT[u]) return ok(q * WT[u]);
  const at = re => P.find(p => re.test(p.t))?.g, t = { c: at(/^(1 )?cups?\b/i), T: at(/^(1 )?(tbsp|tablespoons?)\b/i), t: at(/^(1 )?(tsp|teaspoons?)\b/i) }; if (f.unit === 'ml') t.T ||= 14.787;
  const serv = f.hh && f.ss && f.hh.match(/^([\d./ ]+) (cups?|tbsp|tsp)\b/i); if (serv) { const v = val(serv[1]), n = { c: 'c', 't': /^tb/i.test(serv[2]) ? 'T' : 't' }[serv[2][0].toLowerCase()]; if (v > 0) t[n] ||= f.ss / v; }
  if (!VOL[u] && l.alt) { const g = byVolume(t, l.alt.q, l.alt.u) || l.alt.q * VOL[l.alt.u] * 5; return ok(g, true); }
  // No spoon size listed: most spoonable foods weigh about what water does. Only used when it can't matter much.
  if (VOL[u]) { const g = byVolume(t, q, u), n = q * VOL[u] * 5; return g != null ? ok(g) : n * (f.per.cal ?? 900) / 100 < 100 ? ok(n, true) : null; } if (u === 'pinch' || u === 'dash') return ok(byVolume(t, q / 12, 't'), true); if (u === 'handful') return ok(byVolume(t, q / 2, 'c'), true);
  if (u !== 'e') { const g = at(new RegExp(`^(1 )?${u}`, 'i')); if (g) return ok(q * g); }
  if (['e', 'slice', 'piece', 'scoop', 'link', 'fillet', 'strip'].includes(u)) { const g = at(/^1 (medium|regular|large|each|item|piece|whole|slice|scoop)\b/i) || (f.hh && /^1 (?!cup|tbsp|tsp|oz)/i.test(f.hh) ? f.ss : null); return ok(q * g, true); }
  return null;
}

// Extra words that don't make it another food ("celery root 100% juice" and "lemongrass chicken" do).
const LEAD = set('gochujang harissa mirin ssamjang furikake ajvar mole chamoy chimichurri tkemali pesto aioli');
const PLUS = set('cheese noodle pasta fillet style mexican italian spanish greek korean thai japanese indian chinese imported traditional classic authentic premium pure select no nf not further specified regular type whole sheet spice variety kind hot mild 100% product brand gourmet');
/** The best food in a search of the big list, or null when nothing really fits. The person still has to say yes. */
export function pickFood(r, q) {
  if (!r || r.dropped) return null; const w = toks(q).filter(x => !LOOK.has(x)); if (!w.length) return null;
  const fits = f => { const t = toks(f.name); return f.per.cal != null && !f.flag && w.every(x => t.includes(x)) && t.every(x => w.includes(x) || LOOK.has(x) && x !== 'juice' || PLUS.has(x) || LEAD.has(w.join(' ')) && /^(sauce|seasoning|paste|aji|kikkoman|chili|chile|pepper|condiment|cooking|wine)$/.test(x)); }, by = (a, b) => toks(a.name).length - toks(b.name).length;
  return r.plain.filter(fits).sort(by)[0] || r.brands.filter(fits).sort(by)[0] || null;
}
export const lookFor = l => toks(l.name.replace(/\brose harissa/i, 'harissa').replace(/\bharissa paste/i, 'harissa').replace(/\([^)]*\)/g, '').split(',')[0]).filter(x => !LOOK.has(x)).join(' ');

// ---- one line, matched
/** Reads a line and matches it. A line keeps what was written; f is a food from the big list. */
export function line(base, raw) { const l = { raw: tidy(fractions(raw)).slice(0, 200), ...readLine(raw) }, m = match(base, l.ck ? 'cooked ' + l.name.replace(/\bcooked\b/i, '') : l.name) || match(base, l.name) || tail(base, l.name); return m ? { ...l, k: m.k, ...(m.sure ? {} : { ask: 1 }) } : l; }
export const grams = (base, l) => l.own ? { g: l.own, about: false } : l.k ? weigh(foodOf(base, l.k), l.k, l) : l.f ? weighFood(l.f, l) : null;
/** A cup or more of oil to fry in: most of it stays in the pan. */
export const frying = l => (/\boil\b/i.test(l.name) || /oil$/.test(l.k || '')) && /\bfor (?:the )?(?:pan[- ]|deep[- ]|shallow[- ])*(?:fry|frying|deep)/i.test(l.raw) && l.q * (VOL[l.u] || 0) >= 32;
// Small amounts of something unknown that can't move the numbers: a pinch of a spice, a few leaves.
const TINY = l => l.q != null && !/salt|bouillon|stock cube|\boil\b|butter|\bfat\b|sauce|syrup|sugar|paste|honey|nut\b|nuts\b/i.test(l.name) && (l.u === 'pinch' || l.u === 'dash' || l.u === 't' && l.q <= 2 || l.u === 'sprig' || l.u === 'leaf' || l.u === 'e' && l.q <= 12 && /\b(?:leaf|leaves|pods?|anise|garni|berries|petals|flowers|blossoms|rind)\b/i.test(l.name));
const GARNISH = set('basil cilantro parsley dill mint chives scallion freshthyme freshrosemary sage tarragon lemon lime lemonzest orangezest watercress canolaspray bay jalapeno redchile greenchile lemonjuice limejuice');
/** Anything a person has to look at is yellow. The rest is said quietly: a match that isn't certain only asks when it could change the numbers.
 *  ok, chk (check the amount), ask (check the match), amt (no amount), food (no match), none (the recipe gives no amount), little (too little to matter), free (water), skip */
export function state(base, l) {
  if (l.skip) return 'skip'; if (l.k === 'water') return 'free'; if (!l.own && frying(l)) return 'none'; const open = l.q == null && !l.own && !/^\?/.test(l.raw); if (!l.k && !l.f) return TINY(l) ? 'little' : open ? 'none' : 'food';
  if (!grams(base, l)) return l.k && (foodOf(base, l.k).a === 'Spices' && !['salt', 'tacoseas'].includes(l.k) || open && GARNISH.has(l.k) || l.k === 'canolaspray') || TINY(l) ? 'little' : open ? 'none' : 'amt'; return l.chk ? 'chk' : l.ask && !(lineCal(base, l) < 100) ? 'ask' : 'ok';
}
const PER = (base, l) => l.k ? foodOf(base, l.k).per : KEYS.map(k => l.f.per[k]);
export const lineCal = (base, l) => { const g = grams(base, l), c = g && PER(base, l)[0]; return c == null ? null : c * g.g / 100; };
/** Splits "salt and pepper" and "1 tsp each: cumin, paprika" into separate ingredients. */
export function split(base, raw) {
  const s = clean(raw), sure = x => x && match(base, x)?.sure, parts = x => x.split(/\s*(?:,|&|\+|\band\b)\s*/i).map(y => y.replace(TAIL, '').trim()).filter(Boolean); let m;
  if ((m = s.match(/^(.*?)\s*\beach\b\s*(?:of\s*)?:?\s*(.+)$/i)) && numAt(m[1])) { const p = parts(m[2]); if (p.length > 1) return p.map(x => `${m[1]} ${x}`); }
  const l = readLine(s); if (!l.name.includes(',') && sure(l.name)) return [raw];
  const p = parts(l.name.replace(/\([^)]*\)/g, '')), head = l.q != null ? s.slice(0, Math.max(0, s.toLowerCase().indexOf(l.name.toLowerCase()))) : ''; // the amount is for each
  return p.length > 1 && p.every(sure) && !/half (and|&) half/i.test(s) ? p.map(x => (head + x).trim()) : [raw];
}

// ---- a whole post
const ING = /^(?:the\s+)?(?:ingredients?|what you(?:'|)ll need|what you need|you(?:'|)ll need|you will need|shopping list|grocery list)\b[^:]{0,40}:?\s*/i;
const STEP = /^(?:instructions?|directions?|method|steps|preparation|how to(?: make)?(?: it| this)?|to make(?: it)?|what to do|recipe steps|let's make it)\b[^:.]{0,30}(?::\s*|$)/i;
const STOP = /^(?:notes?|tips?|storage|macros?|nutrition(?:al)?(?: info| facts| information)?|per serving|swaps?|substitutions?|serving suggestions?|meal prep tips?)\b[^:]{0,30}(?::|$)/i;
const VERB = /^(?:then |now |next,? |first,? |finally,? |once |when |while |meanwhile,? |in a |in the |to a |using |on a |let |allow |after )|^(?:pre-?heat|heat|mix|add|cook|bake|combine|whisk|stir|place|pour|season|slice|chop|dice|cut|boil|simmer|blend|toss|serve|top|drizzle|spread|roll|fold|remove|transfer|sear|saut[eé]|fry|air fry|roast|grill|bring|drain|melt|brush|sprinkle|layer|assemble|cover|refrigerate|chill|freeze|line|grease|prep|prepare|make|marinate|coat|rub|pat|flip|repeat|garnish|enjoy|beat|knead|shape|form|scoop|divide|arrange|set|turn|reduce|shred|warm|microwave|toast|wash|rinse|soak|press|start|build|store|put|take|spray|cream|lay|fill|wrap|brown|steam|crack|dump|broil|crush|mash|squeeze|dip|dredge)\b/i;
const NUT = /\d+\s*g?\s*(?:of )?(?:protein|carbs?|fats?|fiber|net carbs)\b(?! (?:powder|pasta|bar|bread|shake|milk|yogurt|cheese|cream|free|tortilla|wrap))|\bcalories\b|\bk?cals?\b|^macros?\b/i;
const JUNK = /^(?:#|@\w+\s*$|follow (?:me|@|along|for)|save (?:this|it)|share (?:this|with)|comment\b|tag (?:a|your|someone)|like (?:and|&|this)|link in|recipe (?:below|in|by)|dm me|double tap|full recipe|get the recipe|\.+$|[-_=*]{3,}$)/i;
const has = (t, re) => re.test(t);
const PICS = [[/smoothie|shake|latte|frapp/, 'smoothie'], [/overnight oat|oatmeal|\boats?\b/, 'oats'], [/pancake|waffle|french toast/, 'pancake'], [/muffin|cupcake/, 'muffin'], [/ramen|pho\b|noodle soup/, 'noodlesoup'], [/soup|stew|chili|chowder|bisque/, 'soup'], [/curry|masala|tikka|dal\b/, 'curry'], [/taco|enchilada|quesadilla|fajita|tostada|nacho/, 'taco'], [/burrito|wrap|roll-?up|shawarma|gyro/, 'wrap'], [/burger|slider|sloppy/, 'burger'], [/pizza|flatbread/, 'pizza'], [/lasagna|casserole|bake\b|gratin|enchilada|ziti/, 'bake'], [/pasta|spaghetti|penne|alfredo|noodle|mac and|mac &|gnocchi|orzo|linguine|carbonara/, 'pasta'], [/skewer|kebab|kabob/, 'skewer'], [/salad|slaw/, 'salad'], [/sandwich|panini|sub\b|grilled cheese|melt\b/, 'sandwich'], [/toast/, 'toast'], [/omelet|frittata|quiche|egg bite/, 'omelet'], [/\begg/, 'egg'], [/yogurt|parfait|chia|pudding|mousse|cheesecake|ice cream/, 'yog'], [/bites|balls|truffle|cookie|brownie|\bbars?\b|fudge|donut/, 'bites'], [/popcorn|chips|dip\b/, 'snack'], [/fried rice|risotto|\brice\b/, 'rice'], [/potato|fries/, 'potato'], [/bowl/, 'bowl'], [/salmon|shrimp|fish|cod|tuna|tilapia/, 'fish'], [/chicken|turkey/, 'chicken'], [/beef|steak|meatball|meatloaf/, 'beef'], [/pork|ham\b|ribs/, 'pork'], [/fruit|berry|apple/, 'fruit']];
export const picture = (t, tags = []) => (PICS.find(([re]) => re.test(t.toLowerCase())) || [0, tags.includes('fish') ? 'fish' : tags.find(x => ['chicken', 'beef', 'pork'].includes(x)) || (tags.includes('turkey') ? 'chicken' : 'bowl')])[1];
export function mealsFor(t) { t = t.toLowerCase(); return has(t, /breakfast|pancake|waffle|oats|oatmeal|granola|omelet|french toast|smoothie|bagel|breakfast/) ? ['breakfast'] : has(t, /snack|cookie|brownie|\bbites\b|balls|dessert|cake|muffin|\b(?:banana|zucchini|pumpkin|corn) ?bread|scone|\bpies?\b|fudge|donut|\bdip\b|ice cream|pudding|\bbars?\b|candy/) && !has(t, /meatball/) ? ['snack'] : has(t, /salad|sandwich|wrap|panini/) ? ['lunch', 'dinner'] : ['dinner']; }
/** A pasted caption, web recipe or typed notes -> a draft to check. */
export function readPost(base, text) {
  let s = String(text || '').replace(/\r/g, '').replace(/https?:\/\/\S+/g, ' ').replace(/(^|\s)#[\p{L}\d_]+/gu, '$1');
  // Some apps drop the line breaks when you copy
  if (s.trim().split('\n').filter(x => x.trim()).length < 4 && s.length > 120) s = s.replace(/\s*([•▪●✅☑▢])\s*/g, '\n$1 ').replace(/\s+((?:ingredients|instructions|directions|method|steps)\s*:)/gi, '\n$1').replace(/\s+(\d{1,2}[.)]\s+[A-Z])/g, '\n$1');
  const rows = s.split('\n').map(x => tidy(fractions(x))).filter(x => /[\p{L}\d]/u.test(x)), whole = rows.join('\n'), out = { t: '', n: null, min: null, lines: [], steps: [], said: null }; let mode = '', m;
  if ((m = whole.match(/\b(?:serves|servings?|feeds)\s*:?\s*(?:about |up to )?(\d{1,2})\b(?!\s*(?:g|oz|cup|cal|min|\/))/i) || whole.match(/\b(?:serves|servings?|makes|yields?|feeds|portions?)\b(?: size)?\s*:?\s*(?:about |up to )?(\d{1,2})\b(?!\s*(?:g|oz|cup|cal|min|\/))/i) || whole.match(/\b(\d{1,2})\s*(?:-\s*\d+ )?(?:servings|portions|people)\b/i)) && +m[1] > 0) out.n = +m[1];
  if ((m = whole.match(/\b(?:total|ready in|done in|takes)\b[^\n\d]{0,15}(\d{1,3})\s*(min|hours?|hrs?)/i) || whole.match(/\b(\d{1,3})[- ]min(?:ute)?s?\b(?= (?:meals?|recipes?|dinners?|lunch(?:es)?|breakfasts?|prep|total)\b)/i) || whole.match(/\((\d{1,3}) ?min(?:ute)?s?\)/i))) out.min = Math.min(999, +m[1] * (/^h/i.test(m[2] || '') ? 60 : 1));
  if (!out.min) { const pc = ['prep', 'cook'].map(w => whole.match(new RegExp(`\\b${w}(?:ping|ing)?(?: time)?\\s*[:-]?\\s*(\\d{1,3})\\s*min`, 'i'))); if (pc[0] && pc[1]) out.min = +pc[0][1] + +pc[1][1]; }
  if ((m = whole.match(/\b(?:calories|cals?|kcal)\s*(?:per serving)?\s*[:-]\s*(\d{2,4})\b/i) || whole.match(/\b(\d{2,4})\s*(?:calories|k?cals?)\b/i)) && +m[1] >= 40 && +m[1] <= 2500) out.said = +m[1];
  const ingredient = r => { for (const x of split(base, r)) if (out.lines.length < 60) out.lines.push(line(base, x)); };
  for (let r of rows) {
    const bare = clean(r), numbered = /^(?:step\s*)?\d{1,2}\s*[.):]\s*(?=\D)/i.test(bare) && !/^\d+\.\d/.test(bare), txt = numbered ? bare.replace(/^(?:step\s*)?\d{1,2}\s*[.):]\s*/i, '') : bare; if (!txt || JUNK.test(txt)) continue;
    if (ING.test(txt) && (txt.length < 45 || /:/.test(txt.slice(0, 40)))) { mode = 'ing'; const rest = txt.replace(ING, '').trim(); if (rest.length > 8 && !/^\(?(?:serves|makes|for)\b/i.test(rest)) rest.split(/[,;](?![^(]*\))\s*/).filter(Boolean).forEach(ingredient); continue; }
    if (STEP.test(txt)) { mode = 'step'; const rest = txt.replace(STEP, '').trim(); if (rest.length > 8) out.steps.push(rest); continue; }
    if (STOP.test(txt)) { mode = 'stop'; continue; }
    const l = readLine(txt), measured = l.q != null && l.name.length < 70 && (l.u !== 'e' || !!match(base, l.name)), told = numbered || VERB.test(txt) && txt.length > 24;
    if (NUT.test(txt) && !(measured && match(base, l.name)) || /^(?:serves|servings?|makes|yields?|prep(?: time)?|cook(?: time)?|total(?: time)?|time)\b\s*:?\s*\d/i.test(txt)) { if (!out.t && !out.lines.length && !/^\d/.test(txt)) out.t = txt; continue; }
    if (!out.t && !mode && !(measured && l.u !== 'e')) { out.t = txt; continue; }
    if (mode === 'stop') { if (!numbered) continue; mode = 'step'; }
    if (/:$/.test(txt) && txt.length < 45) continue; // "For the sauce:"
    if (measured && !numbered && txt.length < 90 && !(mode === 'step' && VERB.test(txt))) { ingredient(txt); mode ||= 'ing'; continue; }
    if (told && (mode || out.lines.length)) { mode = 'step'; out.steps.push(txt); continue; }
    if (mode === 'ing' && txt.length < 80 && !/[.!?]\s+\S/.test(txt)) ingredient(txt); else if (mode) { if (mode === 'ing') mode = 'step'; out.steps.push(txt); }
  }
  if (out.steps.length === 1 && out.steps[0].length > 160) out.steps = out.steps[0].split(/(?<=[.!])\s+(?=[A-Z])/);
  let t = out.t.split(/(?<=[!?.])\s|\s[|~]\s/)[0].replace(/^(?:recipe|title)\s*:\s*/i, '').replace(/[\s.!:|-]+$/, '').trim(); if (t.length > 70) t = t.slice(0, 70).replace(/\s+\S*$/, ''); if (t && t === t.toUpperCase()) t = t[0] + t.slice(1).toLowerCase();
  out.t = t; out.m = mealsFor(t); out.steps = out.steps.map(x => x.slice(0, 1500)).slice(0, 40); return out;
}

// ---- allergens in words, for foods the ingredient list doesn't cover
const SAYS = { M: /milk|cheese|butter|cream|yogurt|whey|casein|ghee|custard|parmesan|mozzarella|cheddar|ricotta|queso|paneer|labneh|kefir|half and half/, E: /\begg|mayo|aioli|meringue/, F: /\bfish|salmon|tuna|anchov|\bcod\b|tilapia|sardine|trout|halibut|caesar/, S: /shrimp|prawn|crab|lobster|scallop|clam|mussel|oyster|crawfish/, T: /almond|cashew|walnut|pecan|pistachio|hazelnut|macadamia|pine nut|nutella|praline|marzipan|mixed nuts/, P: /peanut/, W: /wheat|flour|bread|pasta|noodle|cracker|tortilla|couscous|panko|\bbun|\broll|pizza|dough|biscuit|cookie|cake|seitan|semolina|croissant|pastry|crouton|ramen|gnocchi/, Y: /\bsoy|tofu|edamame|tempeh|\bmiso|teriyaki/, N: /sesame|tahini|everything bagel|za'?atar|hummus/ };
const NOT = /\b(?:coconut|almond|oat|soy|cashew|rice|peanut|nut|apple|cocoa|shea|sunflower|seed|vegan|dairy[- ]free) (?:milk|butter|cream|cheese|yogurt)\b|butternut|butter ?(?:bean|lettuce)s?|cream of tartar|egg ?plants?|(?:almond|coconut|rice|oat|corn|chickpea|cassava|tapioca) (?:flour|noodles?)|corn tortillas?|egg roll/gi;
export function allergens(text, nutsOnly) { const all = plain(text), t = all.replace(NOT, ' '); return Object.keys(ALLERGENS).filter(k => nutsOnly ? 'TPN'.includes(k) && SAYS[k].test(all) : SAYS[k].test('TPYN'.includes(k) ? all : t)).join(''); }

/** Is this just the food's own name? If not ("shrimp stock", "udon"), its own words are checked for allergens too. */
export const isName = (f, t) => { const n = new Set([...toks(f.n), 'cheese']); return toks(t).every(x => n.has(x) || LOOK.has(x) || SOFT.has(x)); };

/** Lines saved by an older release, matched again with today's list. What the person picked or weighed stays as it is. */
export function again(base, lines) {
  return lines.map(l => {
    if (l.skip || l.own || !['chk', 'ask', 'amt', 'food'].includes(state(base, l))) return l; const n = line(base, l.raw), picked = (l.k || l.f) && !l.ask;
    if (picked || !n.k && l.f) { for (const k of ['k', 'f', 'ask']) if (l[k]) n[k] = l[k]; else delete n[k]; } if (l.chk) n.chk = l.chk; if (l.img) n.img = l.img;
    return n;
  });
}
// ---- the finished recipe, in the same shape as the built-in ones
const UNITS = { c: ['cup', 'cups'], T: ['tbsp', 'tbsp'], t: ['tsp', 'tsp'], e: ['', ''], box: ['box', 'boxes'], bunch: ['bunch', 'bunches'], pinch: ['pinch', 'pinches'], dash: ['dash', 'dashes'], splash: ['splash', 'splashes'], oz: ['oz', 'oz'], lb: ['lb', 'lb'], g: ['g', 'g'] };
export function amountText(l, times = 1) {
  if (l.q == null) return l.own ? `${Math.round(l.own * times)} g` : ''; let q = l.q * times, u = l.u;
  if (VOL[u]) { const t = q * VOL[u]; if (u === 't' && t >= 3 && times !== 1) { q = t / 3; u = 'T'; } if (u === 'T' && q >= 8 || u === 'c' && q < .2) { u = u === 'c' ? 'T' : 'c'; q = t / VOL[u]; } }
  const [one, many] = UNITS[u] || [u, u + 's'], name = q > 1.06 ? many : one, size = l.w && l.w !== 1 ? ` (${Math.abs(l.w / 14.175 - Math.round(l.w / 14.175)) < .02 ? Math.round(l.w / 14.175) / 2 + ' oz' : Math.round(l.w) + ' g'}${u === 'e' ? ' each' : ''})` : '';
  return `${u === 'g' ? Math.round(q) : frac(q)}${name ? ' ' + name : ''}${size}`;
}
export function build(base, r) {
  const some = [], fry = [], tot = KEYS.map(() => 0), miss = KEYS.map(() => 0), ing = [], extra = {}, al = new Set(), off = [], show = [], unk = [], tags = new Set(); let known = true, full = true, veg = true, honey = false;
  for (const l of r.lines) {
    const st = state(base, l), f = l.k && foodOf(base, l.k), g = st === 'free' ? null : grams(base, l), k = l.k || (l.f ? 'f:' + l.f.key : 't:' + l.name.toLowerCase()), nice = l.name[0].toUpperCase() + l.name.slice(1);
    show.push({ n: nice, l, k }); if (st === 'free') continue;
    if (!f) { const caps = allergens(l.raw + ' ' + (l.f ? l.f.name : '')); extra[k] = { n: l.f ? l.f.name : nice, a: 'Other', u: {}, al: [...Object.keys(ALLERGENS)].map(x => caps.includes(x) ? x : x.toLowerCase()).join(''), per: l.f ? PER(base, l) : null }; known = false; unk.push(nice); if (/chicken|beef|pork|bacon|ham\b|turkey|sausage|fish|shrimp|meat/i.test(l.raw)) veg = false; }
    else { if (!base.ing[l.k]) extra[k] = f; if (f.mt) tags.add(f.mt); if (f.fl?.includes('x')) veg = false; if (f.fl?.includes('h')) honey = true; for (const c of allergens(l.raw, isName(f, l.name))) al.add(c); }
    for (const c of (f || extra[k]).al) al.add(c);
    if (st === 'none') { (frying(l) ? fry : some).push(nice); if (l.k === 'salt') miss[KEYS.indexOf('sod')] += 99; else full = false; } else if (st === 'skip' || st === 'amt' || st === 'food') { off.push(nice); if (st !== 'skip') full = false; } else if (g) PER(base, l).forEach((v, j) => v == null ? miss[j] += g.g / r.n : tot[j] += v * g.g / 100);
    const u = ['clove', 'slice', 'stalk', 'fillet', 'piece', 'link'].includes(l.u) && f?.u.e ? 'e' : l.u;
    ing.push([k, l.q, u, g?.g || 0, amountText(l) && { l }]);
  }
  const per = Object.fromEntries(KEYS.map((k, j) => [k, Math.round(tot[j] / r.n * 10) / 10])), snack = r.m.join() === 'snack';
  if (known && veg) { tags.add('vegetarian'); if (!honey && !al.has('M') && !al.has('E')) tags.add('vegan'); }
  if (r.min && r.min <= 20) tags.add('quick'); if (r.kids) tags.add('kids');
  if (full && !off.length) { if (per.cal <= (snack ? 250 : 550) && per.sod <= (snack ? 300 : 700) && (per.fib >= (snack ? 3 : 5) || per.p >= (snack ? 8 : 25))) tags.add('healthy'); if (per.p >= (snack ? 12 : 30)) tags.add('protein'); }
  const caps = [...al].filter(x => x === x.toUpperCase());
  return { id: r.id, t: r.t, m: r.m, min: r.min, n: r.n, link: r.link, said: r.said, v: r.v, mine: true, book: r.book || '', page: r.page || '', src: r.src, at: r.at, was: r.was, seek: r.seek, dup: r.dup, pic: picture(r.t, [...tags]), tags: [...tags], al: caps.sort().join(''), chk: [...al].filter(x => x !== x.toUpperCase() && !caps.includes(x.toUpperCase())).sort().join(''), gap: full ? KEYS.filter((_, j) => miss[j] >= 15) : [...KEYS], per, ing, steps: r.steps, show, off, some, fry, unk, extra };
}
/** Someone's own recipes, then the built-in ones in keep (all of them without it). A damaged one is left out rather than breaking the rest. */
export function merge(base, mine, keep) {
  const ing = { ...base.ing, ...base.more }, own = []; for (const r of mine) { try { const b = build(base, r); Object.assign(ing, b.extra); own.push(b); } catch (e) { console.warn('recipe skipped', r?.id, e); } }
  return { ...base, ing, recipes: [...own, ...(keep ? base.recipes.filter(r => keep.has(r.id)) : base.recipes)], common: base.recipes, own };
}
