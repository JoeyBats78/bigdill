// Walmart: reading a shared product link, working out how many packs, and the add-to-cart link. No page code here.
/** The product in something shared or pasted: { id, name } or null. Only real walmart.com product pages count. */
export function product(text, title = '') {
  for (const m of String(text).matchAll(/https?:\/\/[^\s<>"']+|(?:www\.)?walmart\.com\/[^\s<>"']+/gi)) {
    let u; try { u = new URL(/^http/i.test(m[0]) ? m[0] : 'https://' + m[0]); } catch { continue; }
    if (!/(^|\.)walmart\.com$/i.test(u.hostname)) continue;
    const p = u.pathname.match(/\/ip\/(?:([^/]+)\/)?(\d{5,14})\/?$/); if (!p) continue;
    let slug = p[1] || ''; try { slug = decodeURIComponent(slug); } catch {}
    slug = slug.replace(/(\d)-(\d)-(?=(fl-)?(oz|lb))/gi, '$1.$2 ').replace(/-+/g, ' ');
    const said = [title, String(text).replace(m[0], ' ')].map(s => s.replace(/\s+/g, ' ').replace(/ ?[|-] ?walmart(\.com)?\b.*$/i, '').trim()).find(s => /[a-z]{3}/i.test(s) && !/^(check|look|hey|i found|walmart)\b/i.test(s));
    return { id: p[2], name: (said || slug || 'Walmart item ' + p[2]).slice(0, 110) };
  }
  return null;
}
/** A pack's size read from its name, in grams of this ingredient. null when the name doesn't say. */
export function packGrams(name, ing) {
  if (!ing) return null; const u = ing.u, m = [...name.matchAll(/(\d+(?:\.\d+)?)[ -]?(fl\.? ?oz|oz|ounces?|lbs?|pounds?|ct|count|cans?)\b/gi)], each = u.e || u.can;
  // "4 pack, 15 oz" and size ranges ("2.25 - 3.2 lb") can be read two ways, so don't guess.
  if (/\b(pack of|\d+[ -]?pack|\d+[ -]?pk)\b/i.test(name) || /\d ?(-|to) ?\d+(\.\d+)? ?(lb|oz)/i.test(name) || m.length > 1) return null;
  if (!m.length) return /\beach\b/i.test(name) && u.e ? u.e : null;
  const n = +m[0][1], k = m[0][2].toLowerCase(); if (!(n > 0)) return null;
  if (/^fl/.test(k)) { const cup = u.c || (u.T ? u.T * 16 : u.t ? u.t * 48 : 0); return cup ? n * cup / 8 : null; }
  if (/^(oz|ou)/.test(k)) return u.can ? n > 6 ? u.can * Math.max(1, Math.round(n / 15)) : null : n * 28.35;
  return /^(lb|po)/.test(k) ? n * 453.6 : each ? n * each : null;
}
/** Packs to buy for the grams needed, or null if that can't be worked out. */
export const packs = (g, pack) => pack ? Math.min(20, Math.max(1, Math.ceil(g / pack - .05))) : null;
/** Format from https://walmart.io/docs/atc/v1/add-to-cart. Two list items can share a product, so their counts are added. */
export function cartUrl(items) {
  const n = new Map(); for (const i of items) n.set(i.id, (n.get(i.id) || 0) + i.q);
  return 'https://www.walmart.com/sc/cart/addToCart?items=' + [...n].map(([id, q]) => `${id}_${q}`).join(',');
}
export const searchUrl = q => 'https://www.walmart.com/search?q=' + encodeURIComponent(q);
export const pageUrl = id => 'https://www.walmart.com/ip/' + id;
/** What to type into Walmart's search box: the name without words that only matter in the kitchen. */
export const searchFor = n => n.replace(/^Canned /, '').replace(/, (peeled|2%|lower sodium|unsalted)$/, (m, x) => x === 'peeled' ? ' peeled raw' : ' ' + x).replace(/,/g, '');
