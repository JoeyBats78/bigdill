import { ic, art } from './art.js';
import * as N from './nutrition.js';
import * as R from './recipes.js';
import { pic } from './plates.js';
import * as K from './kitchen.js';
import * as W from './walmart.js';
import * as M from './mine.js';
import * as P from './pages.js';
import { TOOLS, photo, file } from './reader.js';
import { reader } from './bookread.js';
import { coverOf, recipePics, cut } from './pics.js';
import * as Fam from './family.js';
import { db, save, reload, dayKey, toDate, shift, dayNo, restore, backup, shelfFile, bookFile, bookPics } from './store.js';

const $ = s => document.querySelector(s), app = $('#app');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const MEALS = [['breakfast', 'Breakfast', 'var(--y)', 'egg'], ['lunch', 'Lunch', 'var(--r)', 'bowl'], ['dinner', 'Dinner', 'var(--b)', 'beef'], ['snack', 'Snacks', 'var(--p)', 'yog']];
const S = { day: dayKey(), view: 'today', meal: guessMeal(), q: '', res: null, food: null, pick: null, from: null, edit: null, progress: 0, goalForm: null, preset: null, rq: '', more: 0, ys: {}, rid: '', serves: 0, tick: [], kall: false, kshow: 'all' };
function guessMeal() { const h = new Date().getHours(); return h < 10 ? 'breakfast' : h < 15 ? 'lunch' : h < 17 ? 'snack' : h < 21 ? 'dinner' : 'snack'; }
const mealName = m => MEALS.find(x => x[0] === m)[1];
const n0 = x => Math.round(x).toLocaleString('en-US'), n1 = x => (Math.round(x * 10) / 10).toLocaleString('en-US');
const show = (k, v) => v == null ? '–' : k === 'cal' || k === 'sod' ? n0(v) : k === 'fe' || v < 10 ? n1(v) : n0(v);

// ---- food list worker
const worker = new Worker(new URL('./foods.worker.js', import.meta.url)); let mid = 0; const wait = {};
worker.onmessage = ({ data: m }) => {
  if (m.progress) { S.progress = m.progress; drawOffline(); if (S.view === 'add') { drawProgress(); if (S.q) search(); } return; }
  const w = wait[m.id]; delete wait[m.id]; m.err ? w[1](Error(m.err)) : w[0](m.r);
};
const ask = (op, x) => new Promise((a, b) => { wait[++mid] = [a, b]; worker.postMessage({ op, id: mid, ...x }); });
let loadErr = false;
let foodsReady; const loadFoods = () => { loadErr = false; return foodsReady = ask('load', { base: new URL('../', import.meta.url).href }).then(() => { if (S.view === 'add') drawProgress(); checkOffline(); if (S.view === 'fix' && base) lookUp(); }, () => { loadErr = true; if (S.view === 'add') drawProgress(); drawOffline(); }); };
// Ready offline = the app, the recipes and every food file are saved on this phone.
let offline = false, checked = false;
async function checkOffline() {
  try { await loaded; const app = await Promise.race([navigator.serviceWorker?.ready, new Promise(r => setTimeout(r, 30000))]); offline = !!app && !!base && await ask('saved') && await keepTools(); } catch { offline = false; }
  checked = true;  drawOffline(); if (offline && !localStorage.getItem('bigdill.offline')) { localStorage.setItem('bigdill.offline', '1'); if ($('#toast').hidden) toast('Big Dill is ready to use offline'); }
}
/** The page reader (about 9 MB) is kept apart from the app files, so a new release doesn't download it again. */
async function keepTools() { const c = await caches.open('bigdill-lib-1'); for (const [i, u] of TOOLS.entries()) if (!await c.match(u)) { S.tools = i / TOOLS.length; drawOffline(); await c.add(u); } S.tools = 0; return true; }
const offText = () => offline ? 'Ready. Everything is saved on this phone.' : loadErr ? 'Not ready. The food list didn’t finish downloading.' : S.progress < 1 ? `Saving the food list, ${Math.round(S.progress * 100)}%. Keep Big Dill open.` : S.tools ? `Saving the page reader, ${Math.round(S.tools * 100)}%. Keep Big Dill open.` : checked ? 'Not ready. Connect to the internet, then close and reopen Big Dill.' : 'Checking…';
function drawOffline() { const el = $('#off'); if (el) el.innerHTML = `<h3>Use offline</h3><p>${offText()}</p>${offline ? '<p class="sm mut">Scanning recipes works offline too. Walmart, recipe links and voice still need the internet. So do barcodes that aren’t in the food list.</p>' : loadErr ? '<button class="pill" style="margin-top:8px" data-a="retry">Try again</button>' : ''}`; }
loadFoods(); addEventListener('online', () => loadErr ? loadFoods() : offline || checkOffline());

// ---- log helpers
const entries = (d = S.day) => db.log[d] || [];
const nut = e => N.scale(db.foods[e.k].per, e.g * e.q);
const dayTotal = d => N.total(entries(d).map(nut));
function commit(msg, undo, act) { if (!save()) toast('This phone is out of space, so that wasn’t saved'); else if (msg) toast(msg, undo, act); }
let tt; function toast(m, undo, act = 'Undo') {
  const t = $('#toast'); t.innerHTML = `<span class="grow">${esc(m)}</span>${undo ? `<button>${act}</button>` : ''}`; t.hidden = !m; clearTimeout(tt); S.undo = !!undo;
  if (undo) t.querySelector('button').onclick = () => { t.hidden = true; S.undo = false; undo(); commit(); redraw(); };
  tt = setTimeout(() => { t.hidden = true; S.undo = false; }, undo ? 6000 : 3500);
}
const snap = d => { const old = structuredClone(db.log[d]); return () => { old ? db.log[d] = old : delete db.log[d]; }; };
const latest = () => { const k = Object.keys(db.weights).sort().pop(); return k ? db.weights[k] : db.goal?.lb; };

// ---- navigation: the phone's back button works
function go(v, x = {}) { Object.assign(S, x); if (location.hash.slice(1) === v) draw(); else location.hash = v; }
const back = () => history.length > 1 ? history.back() : go('today');
/** A short choice at the bottom of the screen: [[label, style, what it does]] */
function closeSheet() { $('#sheet')?.remove(); }
function sheet(title, sub, btns, extra = '') {
  closeSheet(); const d = document.createElement('div'), was = document.activeElement; d.id = 'sheet'; d.innerHTML = `<div role="dialog" aria-modal="true" aria-label="${esc(title)}" class="col"><h2>${esc(title)}</h2>${sub ? `<p>${esc(sub)}</p>` : ''}${extra}${btns.map(([t, c], i) => `<button class="big ${c}" data-x="${i}">${esc(t)}</button>`).join('')}</div>`;
  const shut = () => { closeSheet(); was?.isConnected && was.focus({ preventScroll: true }); }; d.onclick = e => { if (e.target === d) return shut(); const b = e.target.closest('[data-x]'); if (b) { const f = btns[b.dataset.x][2]; if (f?.() !== false) shut(); } }; d.onkeydown = e => e.key === 'Escape' && shut();
  document.body.append(d); (d.querySelector('input') || d.querySelector('button')).focus({ preventScroll: true });
}
const VIEWS = { book: bookPage, read: () => '<div id="reader"></div>', editbook, snap: snapPage, today, add, places, place, food, meal, goal, weight, custom, meals, recipe, allergies, kitchen, stock, say, list: shop, walmart, mine, post, fix, family };
function route() {
  if (location.hash.startsWith('#join/')) { S.invite = Fam.codeIn(location.hash); history.replaceState(null, '', '#family'); }
  let [v, x] = (location.hash.slice(1) || 'today').split('/'); const tab = v, was = S.view; if (v !== 'family') S.invite = '';
  if (v === 'read' && !bookOf(x)) v = 'meals'; if (S.rd && (v !== 'read' || S.rd.id !== x)) shutReader(); if (v === 'book' || v === 'editbook' || v === 'read') S.bid = x || ''; if (v !== 'editbook') S.bf = null; if (v !== 'snap') S.snap = null;
  if (v === 'recipe' && (S.rid !== x || was !== 'food')) { S.rid = x; S.serves = onList(x)?.n || 0; }
  if (!VIEWS[v] || (v === 'food' && !S.food) || (v === 'place' && !S.chain)) v = 'today'; if (v === 'fix' && !db.draft?.lines) v = 'mine';
  if (was === 'recipe' && v !== 'recipe') remix(); S.view = v; S.tab = tab; draw(); if (v !== was && !['recipe', 'allergies', 'stock', 'say', 'book', 'editbook', 'snap', 'fix', 'read'].includes(was)) S.more = 0;
  scrollTo(0, ['recipe', 'allergies', 'stock', 'say', 'book', 'editbook', 'snap', 'fix', 'read', 'place'].includes(was) && S.ys[v] || was === 'food' && v === 'place' && S.ys.place || 0);
}
addEventListener('hashchange', () => { stopScan(); hush(); closeSheet(); route(); });
addEventListener('storage', () => { reload(); remix(); draw(); });
let today0 = dayKey();
document.addEventListener('visibilitychange', () => { if (document.hidden) return stopScan(); const d = dayKey(); if (d !== today0) { if (S.day === today0) S.day = d; today0 = d; if (S.view === 'today') draw(); } });

const tabs = () => `<nav aria-label="Main">${[['today', 'home', 'Today'], ['meals', 'meals', 'Meals'], ['add', 'plus', ''], ['kitchen', 'kit', 'Kitchen'], ['list', 'list', 'List']].map(([v, i, t]) =>
  v === 'add' ? `<button class="plus" data-a="add" aria-label="Add food"><span style="display:grid;place-items:center;height:100%">${ic(i, 28, 3)}</span></button>` : `<button data-a="tab" data-v="${v}" class="${S.tab === v || (v === 'meals' && ['mine', 'book'].includes(S.view)) || (v === 'today' && ['meal', 'weight'].includes(S.view)) ? 'on' : ''}">${ic(i, 22)}${t}</button>`).join('')}</nav>`;
function draw() {
  if (S.view === 'read' && S.rd && $('#reader')) return S.rd.at?.draw();
  if (book && shelfKey !== bookKey()) remix();
  const nav = ['today', 'weight', 'meal', 'meals', 'kitchen', 'list', 'mine', 'book'].includes(S.view); app.className = nav ? '' : 'full';
  // A playing post stays put when the screen is drawn again
  const ig = $('#igp'), park = ig?.querySelector('iframe') && document.body.moveBefore; if (park) document.body.moveBefore(ig, null);
  app.innerHTML = VIEWS[S.view]() + (nav ? tabs() : '');
  if (park) { const to = app.querySelector('#igp'); if (to?.dataset.link === ig.dataset.link) { to.parentElement.moveBefore(ig, to); to.remove(); } else ig.remove(); } fillPost();
  if (S.view === 'add') { drawProgress(); drawResults(); } if (S.view === 'food') drawFood(); if (S.view === 'places') drawPlaces(); if (S.view === 'place') drawMenu(); if (S.view === 'goal') drawGoal(); if (S.view === 'meals') { drawMeals(); fillCovers(); } if (S.view === 'fix') drawSum(); if (S.view === 'say') drawSay(); if (S.view === 'snap') drawSnap(); if (S.view === 'book') { drawFound(); fillCovers(); } if (S.view === 'read') openReader(); if (S.view === 'goal') drawOffline();
}
const top = (t, a = 'back') => `<div class="row"><button class="rnd" data-a="${a}" aria-label="Back">${ic('back')}</button><h1 class="grow" style="font-size:25px">${esc(t)}</h1></div>`;
const bar = (v, goal, c) => `<div class="bar"><i style="width:${goal ? Math.min(100, v / goal * 100) : 0}%;background:${c}"></i></div>`;

// ---- Today
function dayTitle() { const t = dayKey(); return S.day === t ? 'Today' : S.day === shift(t, -1) ? 'Yesterday' : S.day === shift(t, 1) ? 'Tomorrow' : toDate(S.day).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }); }
function today() {
  const t = dayTotal(S.day), g = db.goal, sun = shift(S.day, -toDate(S.day).getDay()), now = dayKey(), eaten = Math.round(t.cal), left = g ? g.cal - eaten : 0;
  const per = MEALS.map(([m, name, c, a]) => { const l = entries().filter(e => e.m === m); return { m, name, c, a, l, cal: N.total(l.map(nut)).cal }; });
  const C = 2 * Math.PI * 80, whole = Math.max(g?.cal || 0, t.cal) || 1; let at = 0;
  const arcs = per.map(x => { const p = x.cal / whole * C, s = at; at += p; return p > 4 ? `<circle cx="105" cy="105" r="80" fill="none" stroke="${x.c}" stroke-width="25" stroke-dasharray="${p - 3} ${C}" stroke-dashoffset="${-s}" transform="rotate(-90 105 105)"/>` : ''; }).join('');
  const mac = (n, k, c) => `<div><span class="sm b8">${n}</span><span class="sm"><b class="d" style="font-size:21px">${n0(t[k])}</b>${g ? ` / ${g[k]}` : ''} g</span>${bar(t[k], g?.[k], c)}</div>`;
  const tg = N.targets(g?.sex, g?.age || 30), known = g?.sex;
  const mini = (n, k, c, goal, u) => `<div class="col" style="gap:5px"><div class="row" style="gap:4px"><b class="sm b8 grow">${n}</b><span style="font-size:13px;white-space:nowrap">${show(k, t[k])}${t.gaps[k] ? '+' : ''}${goal ? ` / ${n0(goal)}` : ''} ${u}</span></div>${goal ? bar(t[k], goal, c) : ''}</div>`;
  const cups = db.water[S.day] || 0, w = latest();
  return `<header><div class="row"><h1 class="grow">${dayTitle()}</h1>${S.day !== now ? '<button class="pill" data-a="now">Today</button>' : ''}<button class="pill dark" data-a="goal">${g ? 'Goal ' + n0(g.cal) : 'Set goal'}</button></div>
  <div class="row" style="gap:0"><button data-a="week" data-n="-7" aria-label="Last week" style="padding:16px 4px;margin-left:-14px">${ic('back', 18, 3)}</button><div class="days grow" style="margin-inline:0">${[...Array(7)].map((_, i) => { const d = shift(sun, i), x = toDate(d); return `<button data-a="day" data-d="${d}" class="${d === S.day ? 'on' : ''} ${d === now ? 'now' : ''}" aria-label="${x.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}" style="width:14%"><span>${'SMTWTFS'[i]}</span><span>${x.getDate()}</span></button>`; }).join('')}</div><button data-a="week" data-n="7" aria-label="Next week" style="padding:16px 4px;margin-right:-14px">${ic('next', 18, 3)}</button></div>
  <div class="row" style="gap:20px"><div class="ring"><svg viewBox="0 0 210 210" aria-hidden="true"><circle cx="105" cy="105" r="101" fill="#fff"/><circle cx="105" cy="105" r="80" fill="none" stroke="#E3F1E2" stroke-width="25"/>${arcs}</svg><div><span class="d">${n0(g ? Math.abs(left) : eaten)}</span><span class="sm b7">${g ? left < 0 ? 'calories over' : 'calories left' : 'calories eaten'}</span></div></div>
  <div class="col">${per.map(x => `<div class="row" style="gap:9px"><span class="dot" style="background:${x.c}"></span><div><div class="sm b8">${x.name}</div><div class="d" style="font-size:17px;line-height:1.1">${n0(x.cal)}</div></div></div>`).join('')}</div></div></header>
  <main>${g ? '' : `<button class="big yel" data-a="goal">Set your calorie goal</button>`}
  <div class="macs">${mac('Protein', 'p', 'var(--b)')}${mac('Carbs', 'c', 'var(--y)')}${mac('Fat', 'f', 'var(--r)')}</div>
  <div class="row"><h2 class="grow">Meals</h2><span class="b7">${n0(eaten)} eaten</span></div>
  <div class="col" style="gap:9px">${per.map(x => `<button class="meal" style="background:${x.c}" data-a="${x.l.length ? 'meal' : 'add'}" data-m="${x.m}">${art(x.a, 54)}<span class="grow"><h3>${x.name}</h3><span class="sm cut" style="display:block">${x.l.length ? esc(x.l.map(e => db.foods[e.k].name).join(', ')) : 'Tap to add food'}</span></span>${x.l.length ? `<b class="d" style="font-size:18px">${n0(x.cal)}</b>` : `<span class="rnd">${ic('plus')}</span>`}</button>`).join('')}</div>
  <div class="card two">${mini('Fiber', 'fib', 'var(--g)', tg.fib, 'g')}${mini('Iron', 'fe', 'var(--r)', known ? tg.fe : 0, 'mg')}${mini('Sodium', 'sod', t.sod > tg.sod ? 'var(--r)' : 'var(--b)', tg.sod, 'mg')}${mini('Sugar', 'sug', '', 0, 'g')}</div>
  ${Object.keys(t.gaps).length ? '<p class="sm mut">A + means some foods don’t list that nutrient, so the real total is higher.</p>' : ''}
  <div class="card row" style="padding:10px 12px 10px 16px"><span style="color:#1477B8">${ic('drop', 28)}</span><div class="grow"><h3>Water</h3><span class="sm">${cups} of 8 cups</span></div><button class="rnd lt" data-a="water" data-n="-1" aria-label="One cup less">${ic('minus')}</button><button class="rnd" style="background:var(--b)" data-a="water" data-n="1" aria-label="One cup more">${ic('plus')}</button></div>
  <button class="card row" style="padding:10px 16px;text-align:left" data-a="weight">${ic('scale', 28)}<span class="grow"><h3>Weight</h3><span class="sm">${w ? n1(w) + ' lb' : 'Log your weight'}</span></span>${ic('next')}</button>${credit(entries().map(e => db.foods[e.k]))}</main>`;
}

// ---- One meal
function meal() {
  const l = entries().filter(e => e.m === S.meal), t = N.total(l.map(nut)), m = MEALS.find(x => x[0] === S.meal);
  return `<header style="background:${m[2]}">${top(m[1])}<p class="b7" style="margin-top:10px">${n0(t.cal)} calories, ${n0(t.p)} g protein, ${n0(t.c)} g carbs, ${n0(t.f)} g fat</p></header>
  <main>${l.map(e => { const f = db.foods[e.k]; return `<button class="res" data-a="edit" data-id="${e.id}"><span class="grow"><span class="b8" style="display:block">${esc(f.name)}</span><span class="sm">${esc([f.brand, amount(e)].filter(Boolean).join(', '))}</span></span><b class="d" style="font-size:18px">${n0(nut(e).cal)}</b>${ic('edit', 20)}</button>`; }).join('') || '<p>Nothing here yet.</p>'}
  <button class="big yel" data-a="add" data-m="${S.meal}">${ic('plus')}Add food</button>${credit(l.map(e => db.foods[e.k]))}</main>`;
}
const amount = e => /^(g|ml|oz|fl oz)$/.test(e.t) ? `${n1(e.q)} ${e.t}` : e.q === 1 ? e.t : `${n1(e.q)} × ${e.t}`;

// ---- Add food
function add() {
  return `<header class="b"><div class="row"><h1 class="grow" style="font-size:27px">Add food</h1><button class="rnd" data-a="close" aria-label="Close">${ic('x')}</button></div>
  <div class="seg" style="margin-top:14px" role="group" aria-label="Meal">${MEALS.map(([m, t]) => `<button data-a="setmeal" data-m="${m}" aria-pressed="${S.meal === m}">${t}</button>`).join('')}</div>
  <form class="box" style="margin-top:12px" data-f="search">${ic('search')}<label class="vh" for="q">Search foods</label><input id="q" type="search" enterkeyhint="search" autocomplete="off" autocapitalize="off" placeholder="Search a food or brand" value="${esc(S.q)}"><button type="button" class="rnd" style="visibility:${S.q ? 'visible' : 'hidden'}" id="clr" data-a="clear" aria-label="Clear">${ic('x', 20)}</button></form>
  <div class="row" style="margin-top:12px"><button class="act dark" id="mic" data-a="mic">${ic('mic', 26)}<span>Say it</span></button><button class="act" style="background:var(--y)" data-a="scan">${ic('bar', 26)}Scan barcode</button></div></header>
  <main><button class="card row eat" data-a="places">${ic('meals', 26)}<span class="grow"><h3>Restaurants</h3><span class="sm">Pick a place and see its menu</span></span>${ic('next')}</button><div id="prog"></div><div class="col" id="res"></div></main>`;
}
function drawProgress() {
  const el = $('#prog'); if (!el) return;
  el.innerHTML = loadErr ? `<div class="note warn"><p>The food list didn’t download. Check your connection.</p><button class="pill" style="margin-top:8px" data-a="retry">Try again</button></div>` : S.progress < 1 ? `<div class="note"><p class="b7" style="margin-bottom:8px">Getting the food list, ${Math.round(S.progress * 100)}%. This happens once.</p>${bar(S.progress, 1, 'var(--g)')}</div>` : '';
}
const calOf = f => { const o = N.portions(f)[0]; const p = pickPortion(f); if (/^(g|ml)$/.test(p.t)) return { cal: f.per.cal, t: '100 ' + p.t }; return { cal: f.per.cal * p.g / 100, t: p.t.replace(/^serving \((.+)\)$/, '$1') || o.t }; };
/** One short word on how sure a number is, only where it matters. */
const sure = f => ({ dish: 'estimate', old: 'older menu' })[f.src];
const resRow = (f, i, src) => { const c = calOf(f); return `<button class="res" data-a="open" data-i="${i}" data-s="${src}"><span class="grow"><span class="b8" style="display:block">${esc(f.name)}</span><span class="sm">${esc([f.brand, c.t, sure(f)].filter(Boolean).join(', '))}</span></span><b class="d" style="font-size:18px">${n0(c.cal)}</b><span class="rnd lt" style="width:44px;height:44px">${ic('plus')}</span></button>`; };
let shown = [];
function drawResults() {
  const el = $('#res'); if (!el) return; const own = `<button class="big lt" data-a="custom">Add your own food</button>`; shown = [];
  const list = (t, l, s, n = 99, k = '') => { if (!l.length) return ''; const max = S.open?.[k] || n, some = l.slice(0, max); return `<h2 style="margin-top:4px">${t}</h2>` + some.map(f => resRow(f, shown.push(f) - 1, s)).join('') + (l.length > max ? `<button class="big lt" data-a="morefood" data-k="${k}">Show more</button>` : ''); };
  const prev = db.recent.map(k => db.foods[k]).filter(Boolean);
  if (S.q.trim().length < 2) { el.innerHTML = list('Recent', prev.slice(0, 15), 'r') + (prev.length ? '' : '<p>Type a food, say it, or scan the package.</p>') + own + credit(prev.slice(0, 15)); return; }
  if (!S.res) { el.innerHTML = '<p>Searching…</p>'; return; }
  const w = S.q.toLowerCase().split(/\s+/).filter(Boolean), mine = prev.filter(f => w.every(x => (f.name + ' ' + f.brand).toLowerCase().includes(x))).slice(0, 4), keys = new Set(mine.map(f => f.key));
  const [pl, at, br] = ['plain', 'places', 'brands'].map(k => (S.res[k] || []).filter(f => !keys.has(f.key))), top = S.res.order || [], first = top[0], chain = S.res.chain;
  const group = { plain: () => list('Everyday foods', pl, 's', first === 'plain' ? 6 : 3, 'plain'), brands: () => list('Packaged', br, 's', first === 'brands' ? 12 : 5, 'brands'), places: () => (chain ? `<button class="card row eat" data-a="place" data-b="${esc(chain)}">${ic('meals', 26)}<span class="grow"><h3>${esc(chain)}</h3><span class="sm">See the whole menu</span></span>${ic('next')}</button>` : '') + list('Restaurants', at, 's', first === 'places' ? 6 : 3, 'places') };
  el.innerHTML = (S.res.dropped ? `<p class="note">No match for “${esc(S.res.dropped)}”, so these leave it out.</p>` : '') + (S.res.fixed ? `<p>Showing results for <b class="b8">${esc(S.res.fixed)}</b></p>` : '') + (S.res.none ? `<p class="note">${esc(S.res.none)} doesn’t let apps copy its nutrition numbers. Look it up on their site, then add it below as your own food. You only do that once.</p>` : '') + list('You’ve had', mine, 'r') + top.map(k => group[k]()).join('') + (S.res.none || mine.length + pl.length + at.length + br.length ? '' : '<p>No match. Try fewer words, or add it yourself from the label.</p>') + own + credit(shown);
}
/** The open lists ask for a credit wherever their numbers show. */
const CREDIT = { on: '<a href="https://www.opennutrition.app" target="_blank" rel="noopener">OpenNutrition</a>', off: '(c) <a href="https://world.openfoodfacts.org" target="_blank" rel="noopener">Open Food Facts</a> contributors' };
function credit(l) { const k = new Set(l.map(f => f.src === 'old' ? 'off' : f.src)), c = ['on', 'off'].filter(x => k.has(x)).map(x => CREDIT[x]); return c.length ? `<p class="sm mut cr">Some numbers from ${c.join(' and ')}</p>` : ''; }
let sq = 0; async function search() {
  const my = ++sq; if (S.q.trim().length < 2) { S.res = null; return drawResults(); }
  const r = await ask('search', { q: S.q }).catch(() => ({ plain: [], brands: [] })); if (my !== sq) return; S.res = r; if (S.view === 'add') drawResults();
}
let deb;
app.addEventListener('input', e => {
  const t = e.target;
  if (t.id === 'rq') { S.rq = t.value; S.more = 0; drawMeals(); }
  else if (t.id === 'kq') drawKs();
  else if (t.id === 'plq') { S.plq = t.value; drawPlaces(); }
  else if (t.id === 'mq') { S.mq = t.value; drawMenu(); }
  else if (t.id === 'fq') { S.fq = t.value; S.fm = 0; drawFl(); }
  else if (t.id === 'lf') lineSearch(t.value);
  else if (t.id === 'pl' || t.id === 'pt') { db.draft = { ...db.draft, link: $('#pl').value, text: $('#pt').value }; keep(); if (t.id === 'pl') { $('#igp').dataset.link = M.link(t.value); fillPost(); } }
  else if (t.dataset.d) { const k = t.dataset.d; db.draft[k] = k === 'n' || k === 'min' ? (num(t.value) > 0 ? num(t.value) : null) : t.value; if (k === 'book') { delete db.draft.src; delete db.draft.at; $('#inbook')?.remove(); } keep(); if (k === 'n') drawSum(); }
  else if (t.id === 'st') { const e = ears; if (e) { e.typed = true; hush(); } sayS().text = t.value; clearTimeout(deb); deb = setTimeout(() => { db.heard = sayS().text; save(); drawSay(); }, 200); }
  else if (t.id === 'q') { S.q = t.value; S.preset = null; S.open = null; $('#clr').style.visibility = S.q ? 'visible' : 'hidden'; clearTimeout(deb); deb = setTimeout(search, 160); }
  else if (t.id === 'qty') { S.pick.q = t.value; drawFood(true); }
  else if (t.id === 'por') { S.pick.i = +t.value; drawFood(true); }
  else if (t.form?.dataset.f === 'goal') { readGoal(); drawGoal(); }
});

// ---- voice
const typeIt = () => { ($('#q') || $('#rq'))?.focus(); toast('Voice needs the internet. Try the microphone on your keyboard.'); };
let rec; function mic() {
  const Rec = window.SpeechRecognition || window.webkitSpeechRecognition; if (!Rec) return toast('Voice needs Chrome. Open Big Dill in Chrome to use it.');
  if (rec) return rec.stop(); if (!navigator.onLine) return typeIt(); rec = new Rec(); rec.lang = 'en-US'; rec.interimResults = true; let final = '', err = '';
  const label = t => { const s = $('#mic span'); if (s) s.textContent = t; $('#mic')?.classList.toggle('live', t !== 'Say it'); };
  rec.onresult = e => { final = [...e.results].map(r => r[0].transcript).join(' '); const q = $('#q') || $('#rq'); if (q) q.value = final; };
  rec.onerror = e => err = e.error;
  rec.onend = () => { rec = null; label('Say it'); if (final && S.view === 'meals') { S.rq = $('#rq').value = R.words(final).join(' ') || final; S.more = 0; drawMeals(); } else if (final && S.view === 'add') { const s = N.spoken(final); S.q = s.q; S.preset = s.qty ? s : null; $('#q').value = s.q; $('#clr').style.visibility = 'visible'; search(); } else if (err === 'network') typeIt(); else if (err) toast(err === 'not-allowed' ? 'Allow the microphone in Chrome’s site settings to use voice' : 'Didn’t catch that. Try again.'); };
  try { rec.start(); label('Listening'); } catch { rec = null; toast('Voice didn’t start. Try again.'); }
}

// ---- barcode
let stream, scanOn = 0;
function stopScan() { scanOn++; stream?.getTracks().forEach(t => t.stop()); stream = null; $('#scan')?.remove(); }
async function scan() {
  stopScan(); const my = scanOn, d = document.createElement('div'); d.id = 'scan'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-label', 'Scan barcode');
  d.innerHTML = `<video playsinline muted></video><div class="frame"></div><div class="top row"><button class="rnd" data-x="close" aria-label="Close">${ic('x')}</button><span class="grow"></span><button class="rnd" data-x="torch" aria-label="Light" hidden>${ic('torch')}</button></div>
  <div class="bot col"><p class="b8" id="smsg">Point the camera at the barcode</p><form class="box" style="background:var(--l)"><label class="vh" for="code">Barcode number</label><input id="code" inputmode="numeric" autocomplete="off" placeholder="Or type the number"><button class="pill dark">Find</button></form></div>`;
  document.body.append(d); const msg = t => { const m = $('#smsg'); if (m) m.textContent = t; }; let light = false;
  d.querySelector('[data-x=close]').onclick = stopScan;
  d.querySelector('form').onsubmit = e => { e.preventDefault(); const c = $('#code').value.replace(/\D/g, ''); if (!N.validCode(c)) return msg('That number doesn’t look right. Check every digit, including the small ones at each end.'); found(c.length === 8 && !c.startsWith('2') && /^[01]/.test(c) && N.validCode(N.expandUpcE(c)) ? N.expandUpcE(c) : c); };
  if (!('BarcodeDetector' in window)) return msg('This browser can’t read barcodes. Use Chrome, or type the number.');
  let s; try { s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1920 }, height: { ideal: 1080 } } }); } catch { return my === scanOn && msg('Allow the camera in Chrome’s site settings, or type the number.'); }
  if (my !== scanOn) return s.getTracks().forEach(t => t.stop()); stream = s;
  const v = d.querySelector('video'); v.srcObject = s; v.play().catch(() => {}); // not awaited: detection starts as soon as frames arrive
  const tr = s.getVideoTracks()[0]; if (tr.getCapabilities?.().torch) { const b = d.querySelector('[data-x=torch]'); b.hidden = false; b.onclick = () => tr.applyConstraints({ advanced: [{ torch: light = !light }] }).catch(() => {}); }
  let det, last = ''; try { det = new BarcodeDetector({ formats: ['upc_a', 'upc_e', 'ean_13', 'ean_8'] }); } catch { return msg('Barcode reading isn’t ready on this phone. Type the number.'); }
  while (my === scanOn) {
    const r = await det.detect(v).catch(() => []); if (my !== scanOn) return;
    // Two matching reads in a row, so a blurry frame can't log the wrong food.
    if (r[0]) { const c = r[0].format === 'upc_e' ? N.expandUpcE(r[0].rawValue) : r[0].rawValue; if (c === last && N.validCode(c)) { navigator.vibrate?.(60); return found(c); } last = c; }
    await new Promise(a => setTimeout(a, 90));
  }
}
async function found(code) {
  const c = N.normUpc(code); scanOn++; const my = scanOn; const msg = t => { const m = $('#smsg'); if (m) m.textContent = t; }; msg('Looking it up…');
  let f = Object.values(db.foods).find(x => x.upc === c && !x.old), failed = false;
  if (!f) { if (loadErr) await loadFoods(); f = await ask('upc', { code: c }).catch(() => null); }
  if (!f) try { f = await openFacts(code); } catch { failed = true; }
  if (my !== scanOn) return; stopScan();
  if (f) return openFood(f);
  go('custom', { cust: { upc: c, why: failed ? 'We couldn’t look this one up online. Copy the label and we’ll remember it.' : 'This one isn’t in the food lists yet. Copy the label and we’ll remember it.' } });
}
async function openFacts(code) {
  const r = await fetch(`https://world.openfoodfacts.org/api/v2/product/${code}.json?fields=product_name,brands,nutriments,serving_size,serving_quantity,serving_quantity_unit`, { signal: AbortSignal.timeout(9000) });
  if (r.status === 404) return null; if (!r.ok) throw Error(r.status); const p = (await r.json()).product, n = p?.nutriments; if (!p?.product_name || n?.['energy-kcal_100g'] == null) return null;
  const g = (k, x = 1) => { const v = n[k + '_100g']; return v == null || v === '' || !(+v >= 0) ? null : +v * x; };
  const per = { cal: g('energy-kcal'), p: g('proteins'), c: g('carbohydrates'), f: g('fat'), fib: g('fiber'), sug: g('sugars'), sod: g('sodium', 1000), fe: g('iron', 1000) };
  if (!(per.cal <= 905) || (per.p || 0) + (per.c || 0) + (per.f || 0) > 108) return null;
  const ss = +p.serving_quantity > 0 ? +p.serving_quantity : null;
  return { key: 'o' + N.normUpc(code), upc: N.normUpc(code), name: p.product_name.slice(0, 120), brand: (p.brands || '').split(',')[0].slice(0, 50), unit: p.serving_quantity_unit === 'ml' ? 'ml' : 'g', ss, hh: ss ? String(p.serving_size || '').slice(0, 40).toLowerCase() : '', per, src: 'off' };
}

// ---- Food detail
const pickPortion = N.usual;
function openFood(f, e) {
  const o = N.portions(f); let i = o.indexOf(o.find(x => x.t === pickPortion(f).t)), q = 1; const p = S.preset;
  if (e) { i = o.findIndex(x => x.t === e.t); if (i < 0) i = 0; q = e.q; }
  else {
    const prev = Object.keys(db.log).sort().reverse().slice(0, 40).flatMap(d => [...db.log[d]].reverse()).find(x => x.k === f.key);
    if (p) { q = p.qty; if (p.unit) { const j = o.findIndex(x => x.t.replace(/^1 /, '').split(/[ ,(]/)[0].replace('tablespoon', 'tbsp').replace('teaspoon', 'tsp') === p.unit); if (j >= 0) i = j; else if (p.unit !== 'serving') { q = 1; toast(`This food has no ${p.unit} measure, so check the amount`); } } }
    else if (prev) { const j = o.findIndex(x => x.t === prev.t); if (j >= 0) { i = j; q = prev.q; } }
    if (o[i].t === 'g' && !p && !prev) q = 100;
  }
  go('food', { food: f, edit: e || null, pick: { i, q: String(Math.round(q * 1000) / 1000) } });
}
function food() {
  const f = S.food, o = N.portions(f);
  return `<header class="b">${top(S.edit ? 'Change food' : 'Add food')}<div class="seg" style="margin-top:14px" role="group" aria-label="Meal">${MEALS.map(([m, t]) => `<button data-a="setmeal" data-m="${m}" aria-pressed="${S.meal === m}">${t}</button>`).join('')}</div></header>
  <main><div class="card col" style="gap:13px"><div><h2>${esc(f.name)}</h2>${f.brand ? `<p class="b7" style="margin-top:3px">${esc(f.brand)}</p>` : ''}</div>
  <div class="qty"><button class="rnd" data-a="step" data-n="-1" aria-label="Less">${ic('minus')}</button><label class="vh" for="qty">How many</label><input id="qty" inputmode="decimal" autocomplete="off" value="${esc(S.pick.q)}"><button class="rnd" data-a="step" data-n="1" aria-label="More">${ic('plus')}</button></div>
  <label class="vh" for="por">Measure</label><select class="sel" id="por">${o.map((x, i) => `<option value="${i}" ${i === S.pick.i ? 'selected' : ''}>${esc(x.t)}${/^(g|ml|oz|fl oz)$/.test(x.t) || f.unit === 'serving' ? '' : ` = ${n1(x.g)} ${f.unit}`}</option>`).join('')}</select>
  <div id="fd" class="col" style="gap:13px"></div></div>
  ${f.flag ? '<p class="note warn">The calories and macros USDA lists for this don’t add up. Check it against the package.</p>' : ''}
  <p class="sm mut">${{ usda: f.brand ? 'From the USDA food database, as reported by the brand. Recipes change, so check the label if it matters.' : 'From the USDA food database.', off: 'From ' + CREDIT.off + '. Anyone can edit it, so check it against the package.', on: `From ${CREDIT.on}’s copy of the restaurant’s own numbers, March 2025. Menus change. Not connected with ${esc(f.brand)}.`, old: `From an older menu saved in ${CREDIT.off.replace('(c) ', '')}, so treat it as an estimate. Not connected with ${esc(f.brand)}.`, lee: 'From the restaurant’s own nutrition page, January 2027. Not connected with Leeann Chin.', dish: 'Our estimate, added up from USDA figures for a typical recipe. Restaurants often use more oil and salt.', me: 'You added this food.', recipe: 'Added up from USDA figures for each ingredient. Swaps and bigger servings change it.' }[f.src]}</p></main>`;
}
function drawFood() {
  const f = S.food, p = N.portions(f)[S.pick.i], q = N.parseQty(S.pick.q), ok = q > 0 && q * p.g <= 20000, t = N.scale(f.per, ok ? q * p.g : 0), v = k => f.per[k] == null ? '–' : show(k, t[k]);
  const fact = (n, k, c) => `<div style="background:var(--${c})"><b>${v(k)}${k === 'cal' || f.per[k] == null ? '' : ' g'}</b>${n}</div>`, nt = (n, k, u) => `<div class="nut"><span>${n}</span><b>${v(k)}${f.per[k] == null ? '' : ' ' + u}</b></div>`;
  $('#fd').innerHTML = `<div class="facts">${fact('Calories', 'cal', 'y')}${fact('Protein', 'p', 'b')}${fact('Carbs', 'c', 'r')}${fact('Fat', 'f', 'p')}</div><div class="two" style="gap:6px 24px">${nt('Fiber', 'fib', 'g')}${nt('Sugar', 'sug', 'g')}${nt('Sodium', 'sod', 'mg')}${nt('Iron', 'fe', 'mg')}</div>
  <button class="big" data-a="log" ${ok ? '' : 'disabled style="opacity:.55"'}>${ok ? S.edit ? 'Save' : `Add ${n0(t.cal)} calories` : 'Enter an amount'}</button>${S.edit ? `<button class="big lt" data-a="del">${ic('trash', 20)}Remove</button>` : ''}`;
}
function logFood() {
  const f = S.food, p = N.portions(f)[S.pick.i], q = N.parseQty(S.pick.q); if (!(q > 0) || q * p.g > 20000) return;
  const undo = snap(S.day); db.foods[f.key] ||= f;
  if (S.edit) Object.assign(entries().find(x => x.id === S.edit.id) || {}, { m: S.meal, q, t: p.t, g: p.g });
  else (db.log[S.day] ||= []).push(entry(f, p, q));
  db.recent = [f.key, ...db.recent.filter(k => k !== f.key)].slice(0, 60); navigator.storage?.persist?.();
  // With other things ticked on a menu, go back to it so they aren't lost.
  if (!S.edit && S.tick.length && history.length > 1) { S.food = null; commit(`Added to ${mealName(S.meal).toLowerCase()}`, undo); return history.back(); }
  const edited = S.edit; Object.assign(S, { q: '', res: null, preset: null, edit: null, food: null }); home(); commit(edited ? 'Saved' : `Added to ${mealName(S.meal).toLowerCase()}`, undo);
}
// Back to Today without leaving finished screens behind the back button.
function home() { history.replaceState(null, '', '#today'); route(); }

// ---- Restaurants: pick a place, tick what you had, add it all at once
function places() {
  return `<header class="r">${top('Restaurants')}<form class="box" style="margin-top:14px" data-f="find">${ic('search')}<label class="vh" for="plq">Find a restaurant</label><input id="plq" type="search" enterkeyhint="search" autocomplete="off" placeholder="Find a restaurant" value="${esc(S.plq || '')}"></form></header><main><div id="pls" class="col"></div></main>`;
}
const flat = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f'’®™]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
const TOP = ["McDonald's", 'Chipotle', 'Chick-fil-A', 'Taco Bell', 'Subway', "Culver's", 'Leeann Chin', 'Starbucks', "Dunkin'", 'Panera Bread', "Wendy's", 'Burger King', "Domino's", 'Dairy Queen', "Jimmy John's", 'Noodles & Company'];
async function drawPlaces() {
  if (!S.chains?.length) { S.chains = await ask('chains').catch(() => []); } const el = $('#pls'); if (!el) return;
  if (!S.chains.length) { el.innerHTML = `<p>${loadErr ? 'The food list didn’t download. Check your connection.' : 'Getting the menus. One moment.'}</p>`; if (!loadErr) setTimeout(() => S.view === 'places' && drawPlaces(), 700); return; }
  const q = flat(S.plq || ''), row = c => `<button class="res" data-a="place" data-b="${esc(c.b)}"><span class="grow"><span class="b8" style="display:block">${esc(c.b)}</span><span class="sm">${c.n} items${c.src === 'old' ? ', older menu' : ''}</span></span>${ic('next')}</button>`;
  const had = [...new Set(db.recent.map(k => db.foods[k]).filter(f => f && ['on', 'old', 'lee'].includes(f.src)).map(f => f.brand))], all = [...S.chains].sort((a, b) => a.b.localeCompare(b.b)), by = n => n.map(b => S.chains.find(c => c.b === b)).filter(Boolean);
  const hit = all.filter(c => (' ' + flat(c.b)).includes(' ' + q) || flat(c.b).replace(/ /g, '').startsWith(q.replace(/ /g, '')));
  el.innerHTML = q ? hit.map(row).join('') || `<p>That one isn’t here yet. Some restaurants don’t let apps copy their numbers. You can still add what you ate as your own food.</p><button class="big lt" data-a="custom">Add your own food</button>` : (had.length ? '<h2>Your places</h2>' + by(had.slice(0, 5)).map(row).join('') : '') + '<h2>Popular</h2>' + by(TOP.filter(b => !had.slice(0, 5).includes(b))).map(row).join('') + `<h2>All ${all.length}</h2>` + all.map(row).join('');
}
function place() {
  return `<header class="r">${top(S.chain)}<form class="box" style="margin-top:14px" data-f="find">${ic('search')}<label class="vh" for="mq">Find on the menu</label><input id="mq" type="search" enterkeyhint="search" autocomplete="off" placeholder="Find on the menu" value="${esc(S.mq || '')}"></form></header><main><div id="menu" class="col"></div></main><div id="tray"></div>`;
}
async function drawMenu() {
  if (S.menu?.b !== S.chain) { const b = S.chain, l = await ask('menu', { b }).catch(() => []); if (S.chain !== b) return; S.menu = { b, l }; }
  const el = $('#menu'); if (!el) return; const l = S.menu.l, w = flat(S.mq || '').split(' ').filter(Boolean), has = l.filter(f => w.every(x => (' ' + flat(f.name)).includes(' ' + x.replace(/s$/, ''))));
  if (!l.length) { el.innerHTML = '<p>Getting the menu. One moment.</p>'; setTimeout(() => { if (S.view === 'place') { S.menu = null; drawMenu(); } }, 700); return; }
  const row = f => { const i = l.indexOf(f), on = S.tick.includes(i), c = calOf(f); return `<div class="res tk"><button class="row grow" data-a="open" data-i="${i}" data-s="m"><span class="grow"><span class="b8" style="display:block">${esc(f.name)}</span><span class="sm">${esc(c.t)}</span></span><b class="d" style="font-size:18px">${n0(c.cal)}</b></button><button class="rnd lt" data-a="tick" data-i="${i}" aria-pressed="${on}" aria-label="${on ? 'Remove' : 'Pick'} ${esc(f.name)}">${ic(on ? 'check' : 'plus')}</button></div>`; };
  const eat = has.filter(f => !f.drink), drink = has.filter(f => f.drink);
  el.innerHTML = (l[0].src === 'old' ? '<p class="sm mut">This menu is a few years old, so treat the numbers as estimates.</p>' : '') + eat.map(row).join('') + (drink.length ? '<h2>Drinks</h2>' + drink.map(row).join('') : '') + (has.length ? '' : '<p>Nothing by that name. Try fewer words.</p>') + credit(l); drawTray();
}
function drawTray() {
  const el = $('#tray'), l = S.tick.map(i => S.menu.l[i]), cal = l.reduce((s, f) => s + calOf(f).cal, 0), m = mealName(S.meal).toLowerCase(); if (!el) return;
  el.innerHTML = l.length ? `<div class="foot"><button class="big" data-a="addtray">Add ${l.length} item${l.length > 1 ? 's' : ''} to ${m}, ${n0(cal)} calories</button></div>` : '';
}
const entry = (f, p, q) => ({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), m: S.meal, k: f.key, q, t: p.t, g: p.g });
function addTray() {
  const l = S.tick.map(i => S.menu.l[i]); if (!l.length) return; const undo = snap(S.day);
  for (const f of l) { db.foods[f.key] ||= f; (db.log[S.day] ||= []).push(entry(f, pickPortion(f), 1)); db.recent = [f.key, ...db.recent.filter(k => k !== f.key)].slice(0, 60); }
  Object.assign(S, { tick: [], q: '', res: null, mq: '' }); home(); commit(`Added ${l.length} item${l.length > 1 ? 's' : ''} to ${mealName(S.meal).toLowerCase()}`, undo);
}

// ---- Your own food
function custom() {
  const c = S.cust || {}, f = (id, t, u, req) => `<label class="fld"><span>${t}${u ? `, ${u}` : ''}</span><input name="${id}" inputmode="decimal" autocomplete="off" ${req ? 'required' : ''} placeholder="${req ? '' : 'Skip if unknown'}"></label>`;
  return `<header class="b">${top('Your own food')}</header><main>${c.why ? `<p class="note">${esc(c.why)}</p>` : ''}<form data-f="custom" class="col">
  <label class="fld"><span>Name</span><input name="name" required maxlength="100" autocomplete="off" value="${esc(S.q)}"></label><label class="fld"><span>One serving is</span><input name="hh" maxlength="40" autocomplete="off" placeholder="1 bowl, 2 cookies"></label>
  <h2>In one serving</h2><div class="two" style="gap:10px">${f('cal', 'Calories', '', 1)}${f('p', 'Protein', 'g')}${f('c', 'Carbs', 'g')}${f('f', 'Fat', 'g')}${f('fib', 'Fiber', 'g')}${f('sug', 'Sugar', 'g')}${f('sod', 'Sodium', 'mg')}${f('fe', 'Iron', 'mg')}</div><button class="big">Next</button></form></main>`;
}
function saveCustom(form) {
  const d = new FormData(form), per = {}; for (const k of N.KEYS) { const s = d.get(k).trim(), v = s === '' ? null : parseFloat(s.replace(/,/g, '')); if (v !== null && !(v >= 0 && v < 20000 && /^[\d.,]+$/.test(s))) return toast('Use plain numbers, like 12.5'); per[k] = v; }
  if (per.cal === null) return toast('Calories are needed');
  openFood({ key: 'm' + Date.now().toString(36), name: d.get('name').trim(), brand: '', unit: 'serving', ss: 100, hh: d.get('hh').trim(), per, src: 'me', ...(S.cust?.upc ? { upc: S.cust.upc } : {}) }); S.cust = null;
}

// ---- Goal
const blankGoal = () => ({ mode: 'auto', lb: latest() || '', goalLb: '', ft: '', inch: '', age: '', sex: '', act: 1, pace: 1, cal: '', p: '', c: '', f: '', ...(db.goal?.form || {}), ...(db.goal && latest() ? { lb: latest() } : {}) });
const seg = (n, o, v) => `<div class="seg" role="group">${o.map(([x, t]) => `<button type="button" data-a="gset" data-n="${n}" data-v="${x}" aria-pressed="${String(v) === String(x)}">${t}</button>`).join('')}</div>`;
function goal() {
  const g = S.goalForm ||= blankGoal(), f = (id, t, m = 'decimal') => `<label class="fld"><span>${t}</span><input name="${id}" inputmode="${m}" autocomplete="off" value="${esc(g[id])}"></label>`;
  return `<header>${db.goal ? top('Your daily goal') : `<div class="row">${art('pickle', 84)}<div><h1>Welcome to Big Dill</h1><p class="b7" style="margin-top:4px">First, your daily calorie goal.</p></div></div>`}<div id="gbig"></div></header>
  <main><form data-f="goal" class="col" style="gap:13px">${seg('mode', [['auto', 'Work it out'], ['own', 'Set my own']], g.mode)}
  ${g.mode === 'auto' ? `<div class="two" style="gap:10px">${f('lb', 'Weight now, lb')}${f('goalLb', 'Goal weight, lb')}${f('ft', 'Height, feet', 'numeric')}${f('inch', 'Height, inches')}${f('age', 'Age', 'numeric')}<div class="fld" style="padding:0">${`<div class="seg" style="height:100%;align-items:center">${[['f', 'Female'], ['m', 'Male']].map(([x, t]) => `<button type="button" style="flex:1 1 auto" data-a="gset" data-n="sex" data-v="${x}" aria-pressed="${g.sex === x}">${t}</button>`).join('')}</div>`}</div></div>
  <h2>How active are you?</h2><div class="col" style="gap:7px">${[['Mostly sitting', 'Desk job, little exercise'], ['Lightly active', 'Light exercise 1 to 3 days a week'], ['Active', 'Moderate exercise 3 to 5 days a week'], ['Very active', 'Hard exercise 6 or 7 days a week']].map(([t, s], i) => `<button type="button" class="res ${+g.act === i ? 'dark' : ''}" data-a="gset" data-n="act" data-v="${i}" aria-pressed="${+g.act === i}"><span><span class="b8" style="display:block">${t}</span><span class="sm">${s}</span></span></button>`).join('')}</div>
  <h2>How fast, per week?</h2>${seg('pace', [[0.5, '½ lb'], [1, '1 lb'], [1.5, '1½ lb'], [2, '2 lb']], g.pace)}` : `<div class="two" style="gap:10px">${f('cal', 'Calories', 'numeric')}${f('p', 'Protein, g', 'numeric')}${f('c', 'Carbs, g', 'numeric')}${f('f', 'Fat, g', 'numeric')}</div><p class="sm mut">Leave protein, carbs and fat blank to split them for you.</p>`}</form><div id="gout" class="col" style="gap:13px"></div>
  <h2 style="margin-top:8px">Allergies</h2>${allergyCard()}<div class="note" id="off" style="margin-top:8px"></div><h2 style="margin-top:8px">Family sharing</h2><button class="card row" style="padding:12px 16px;text-align:left;width:100%" data-a="family"><span class="grow"><h3>${Fam.fam.on ? 'Sharing is on' : 'Share with family'}</h3><span class="sm">${Fam.fam.on ? phones() : 'Kitchen, shopping list and recipes on both phones'}</span></span>${ic('next')}</button><h2 style="margin-top:8px">Your data</h2><p class="sm mut">${Fam.fam.on ? 'Your food log, weight and goal stay on this phone.' : 'Everything stays on this phone.'} Save a backup now and then.</p><div class="row"><button class="big lt" data-a="backup">Save backup</button><button class="big lt" data-a="restore">Load backup</button></div></main>`;
}
// ---- family sharing
const phones = () => `${Fam.fam.phones} phone${Fam.fam.phones === 1 ? '' : 's'}`;
const famText = () => !navigator.onLine ? 'You’re offline. Changes are sent when you’re back online.' : Fam.fam.err === 'room' ? 'This phone is out of space, so it can’t get the latest changes.' : Fam.fam.err === 'full' ? 'There’s too much to share. Some changes stay on this phone.' : Fam.fam.err ? 'Can’t reach sharing right now. Changes are kept here and sent later.' : Fam.fam.last ? 'Up to date.' : 'Checking for changes.';
function family() {
  const what = '<div class="note"><p class="b8">Shared</p><p>Kitchen, shopping list, My recipes and cookbooks (without the book files)</p><p class="b8" style="margin-top:8px">Stays on each phone</p><p>Food log, calories, weight, water, goal, favorites and allergies</p></div><p class="sm mut">What you share is kept online with Supabase, so both phones can get it.</p>', on = Fam.fam.on, dis = S.fbusy ? 'disabled' : '';
  if (on) return `<header>${top('Family sharing')}<p class="b7" style="margin-top:10px">${Fam.fam.phones > 1 ? phones() + ' are sharing' : 'Send the link to your family to start'}</p></header><main>${S.invite ? '<p class="note">This phone is already sharing. To use the link you opened, stop sharing first, then open it again.</p>' : ''}<p id="famst" role="status">${famText()}</p><button class="big" data-a="faminvite" ${dis}>${S.fbusy ? 'One moment' : 'Send an invite link'}</button><p class="sm mut">Works for 7 days. A new link ends the one before it.</p>${Fam.fam.link ? `<button class="big lt" data-a="famoff" ${dis}>Turn off the link</button>` : ''}${what}${Fam.fam.phones > 1 ? `<button class="big lt" data-a="famonly" ${dis}>Remove the other phone${Fam.fam.phones > 2 ? 's' : ''}</button>` : ''}<button class="big lt" data-a="famquit" ${dis}>Stop sharing</button></main>`;
  if (S.invite) return `<header>${top('Join your family')}</header><main><p>You’ll see the same kitchen, shopping list and recipes, and either of you can change them. What’s already on this phone is added to theirs.</p><button class="big" data-a="famjoin" ${dis}>${S.fbusy ? 'Joining' : 'Join'}</button>${what}</main>`;
  return `<header>${top('Family sharing')}</header><main><p>Use the same kitchen, shopping list and recipes on both phones. No account needed.</p><button class="big" data-a="famstart" ${dis}>${S.fbusy ? 'One moment' : 'Share with family'}</button>${what}<h2>Got a link?</h2><form class="col" data-f="famlink"><label class="fld"><span>Invite link</span><input class="lnk" id="fl0" autocomplete="off" placeholder="Paste it here"></label><button class="big lt">Next</button></form></main>`;
}
async function famDo(f, done) { if (S.fbusy) return; if (!navigator.onLine) return toast('You’re offline. Connect and try again.'); S.fbusy = true; if (S.view === 'family') redraw(); let r, bad; try { r = await f(); } catch (e) { bad = Fam.why(e); } S.fbusy = false; if (S.view === 'family') redraw(); if (bad) toast(bad); else await done?.(r); }
const sendLink = async url => { const text = 'Join my Big Dill kitchen, shopping list and recipes. Open this in Chrome: ' + url; try { if (navigator.share) return await navigator.share({ title: 'Big Dill', text }); } catch (e) { if (e.name === 'AbortError') return; } try { await navigator.clipboard.writeText(url); toast('Link copied'); } catch { sheet('Invite link', 'Copy it and send it to your family.', [['Done', '']], `<label class="fld lt"><span>Link</span><input class="lnk" readonly value="${esc(url)}"></label>`); } };
/** Another phone changed something: show it, without getting in the way of typing or an open choice. */
function famDraw() {
  S.stale = true; const e = document.activeElement, typing = e && /^(INPUT|TEXTAREA|SELECT)$/.test(e.tagName) && e.type !== 'checkbox'; if ($('#sheet') || typing && e.id !== 'lq') return; S.stale = false;
  if (!['kitchen', 'list', 'walmart', 'meals', 'mine', 'book', 'recipe', 'stock', 'family'].includes(S.view)) return; const v = typing && [e.value, e.selectionStart]; redraw(); if (v) { const n = $('#lq'); if (n) { n.value = v[0]; n.focus({ preventScroll: true }); n.setSelectionRange(v[1], v[1]); } }
}
document.addEventListener('focusout', () => setTimeout(() => S.stale && famDraw(), 300));
const num = s => { const v = parseFloat(String(s).replace(',', '.')); return isNaN(v) ? NaN : v; };
function readGoal() { const f = $('form[data-f=goal]'); if (f) for (const [k, v] of new FormData(f)) S.goalForm[k] = v; }
function person(g) { return { lb: num(g.lb), goalLb: num(g.goalLb), inches: num(g.ft) * 12 + (String(g.inch).trim() === '' ? 0 : num(g.inch)), age: num(g.age), sex: g.sex, act: +g.act, pace: +g.pace }; }
function burnFromLogs(p) { return N.learnedBurn(Object.entries(db.weights).map(([d, lb]) => ({ day: dayNo(d), lb })), Object.keys(db.log).map(d => ({ day: dayNo(d), cal: dayTotal(d).cal })), N.bmr(p) * N.ACTIVITY[p.act]); }
function solve(g) {
  if (g.mode === 'own') {
    const cal = Math.round(num(g.cal)); if (!(cal >= 500 && cal <= 10000)) return { error: 'own' };
    const inches = person(g).inches, lb = num(g.lb), auto = N.macros(cal, lb > 60 ? lb : 160, inches > 48 ? inches : 66), m = {}; for (const k of 'pcf') { const v = num(g[k]); m[k] = v >= 0 && v < 2000 ? Math.round(v) : null; }
    // Fill only the blanks, from whatever calories the typed ones leave.
    const K = { p: 4, c: 4, f: 9 }, open = ['p', 'c', 'f'].filter(k => m[k] === null), left = Math.max(0, cal - ['p', 'c', 'f'].reduce((s, k) => s + (m[k] || 0) * K[k], 0)), wt = open.reduce((s, k) => s + auto[k] * K[k], 0) || 1;
    for (const k of open) m[k] = Math.round(left * (auto[k] * K[k] / wt) / K[k]);
    return { cal, macros: m, sum: m.p * 4 + m.c * 4 + m.f * 9 };
  }
  const p = person(g); if (p.age >= 18 && p.lb > 60 && p.inches >= 48 && p.sex) { const b = burnFromLogs(p); if (b) p.burn = b; }
  return { ...N.plan(p), learned: !!p.burn, p };
}
function drawGoal() {
  const g = S.goalForm, r = S.goalRes = solve(g), out = $('#gout'); if (!out) return;
  $('#gbig').innerHTML = r.cal ? `<div style="width:190px;height:190px;border-radius:50%;background:var(--y);margin:14px auto 0;display:flex;flex-direction:column;align-items:center;justify-content:center"><span class="d" style="font-size:52px;line-height:1">${n0(r.cal)}</span><span class="b8">calories a day</span></div>` : '';
  if (r.error) { out.innerHTML = `<p class="note ${r.error === 'fill' || r.error === 'own' ? '' : 'warn'}">${{ fill: 'Fill in every box to see your number.', own: 'Enter your daily calories, at least 500.', minor: 'This calculation is for adults. For anyone under 18, ask a doctor for a number, then use Set my own.', low: `That goal weight is under the healthy range for your height. The lowest this will plan for is ${r.minLb} lb.` }[r.error]}</p>`; return; }
  const m = r.macros, fact = (n, v, c) => `<div style="background:var(--${c})"><b>${v} g</b>${n}</div>`, l = (a, b) => `<div class="nut"><span>${a}</span><b>${b}</b></div>`;
  const wk = Math.abs(r.weekly || 0), when = r.weeks ? `about ${r.weeks} weeks, around ${toDate(shift(dayKey(), r.weeks * 7)).toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}` : '';
  out.innerHTML = `<div class="facts" style="grid-template-columns:repeat(3,1fr)">${fact('Protein', m.p, 'b')}${fact('Carbs', m.c, 'y')}${fact('Fat', m.f, 'r')}</div>
  ${g.mode === 'auto' ? `<div class="note col" style="gap:6px"><h3>How we got there</h3>${l('Your body at rest', n0(r.rest))}${l(r.learned ? 'Daily activity, from your logs' : 'Plus daily activity', '+ ' + n0(r.burn - r.rest))}${r.rate || r.floored ? l(r.cal < r.burn ? 'Minus to lose weight' : 'Plus to gain weight', (r.cal < r.burn ? '− ' : '+ ') + n0(Math.abs(r.change))) : ''}
  ${r.rate ? `<p class="sm" style="margin-top:4px">${r.weeks ? `At this number, your goal is ${when}. That allows for burning less as you get lighter.` : 'At this number you’d level off before reaching your goal weight.'}</p>` : ''}<p class="sm">It’s an estimate. About 1 in 5 people burn over 10% more or less, so it learns from your weigh-ins and logs after two weeks.</p></div>
  ${r.floored ? `<p class="note warn">That pace would go under ${n0(N.FLOOR[g.sex])} calories, which isn’t safe without a doctor. We stopped there, so expect about ${n1(wk)} lb a week.</p>` : ''}` : ''}
  ${g.mode === 'own' && r.cal < 1200 ? '<p class="note warn">Under 1,200 calories a day should only be done with a doctor.</p>' : ''}${g.mode === 'own' && Math.abs(r.sum - r.cal) > r.cal * .05 ? `<p class="note warn">Your protein, carbs and fat add up to ${n0(r.sum)} calories, not ${n0(r.cal)}.</p>` : ''}
  <p class="sm mut">Pregnant, breastfeeding, managing a health condition or recovering from an eating disorder? Get your number from a doctor and use Set my own.</p><button class="big" data-a="savegoal">Use this goal</button>`;
}
function saveGoal() {
  readGoal(); const g = S.goalForm, r = solve(g); if (!r.cal) return; const p = person(g), first = !db.goal;
  db.goal = { cal: r.cal, ...r.macros, sex: g.sex || null, age: p.age || null, lb: p.lb || null, form: { ...g } };
  if (g.mode === 'auto' && latestLogged() !== p.lb) db.weights[dayKey()] = p.lb;
  S.goalForm = null; first ? home() : back(); commit('Goal saved');
}
const latestLogged = () => { const k = Object.keys(db.weights).sort().pop(); return k && db.weights[k]; };

// ---- Weight
function weight() {
  const ks = Object.keys(db.weights).sort(), v = ks.slice(-60), W = 340, H = 170; let svg = '';
  if (v.length > 1) {
    const y = v.map(k => db.weights[k]), a = dayNo(v[0]), z = dayNo(v.at(-1)), lo = Math.min(...y) - 1, hi = Math.max(...y) + 1, X = k => 14 + (dayNo(k) - a) / (z - a) * (W - 28), Y = n => 24 + (hi - n) / (hi - lo) * (H - 50);
    svg = `<div class="card"><svg viewBox="0 0 ${W} ${H}" style="width:100%" role="img" aria-label="Weight from ${n1(y[0])} to ${n1(y.at(-1))} pounds"><polyline points="${v.map(k => `${X(k)},${Y(db.weights[k])}`).join(' ')}" fill="none" stroke="#2BD576" stroke-width="5" stroke-linejoin="round" stroke-linecap="round"/>${v.length < 25 ? v.map(k => `<circle cx="${X(k)}" cy="${Y(db.weights[k])}" r="5" fill="#0C3B25"/>`).join('') : ''}<g font-size="14" font-weight="800" fill="#0C3B25"><text x="14" y="${Y(y[0]) - 11}">${n1(y[0])}</text><text x="${W - 14}" y="${Y(y.at(-1)) - 11}" text-anchor="end">${n1(y.at(-1))}</text></g></svg></div>`;
  }
  let tip = ''; const g = db.goal; if (g?.form.mode === 'auto' && latest()) { const r = solve({ ...g.form, lb: latest() }); if (r.cal && Math.abs(r.cal - g.cal) >= 20) tip = `<div class="note row"><span class="grow">Your numbers now point to <b>${n0(r.cal)}</b> calories a day.</span><button class="pill dark" data-a="goal">Look</button></div>`; }
  return `<header>${top('Weight')}<form class="box" style="margin-top:14px" data-f="weight"><label class="vh" for="w">Weight today in pounds</label><input id="w" inputmode="decimal" autocomplete="off" placeholder="Today, in pounds" value="${db.weights[dayKey()] ?? ''}"><button class="pill dark">Save</button></form></header>
  <main>${tip}${svg}${ks.reverse().slice(0, 30).map(k => `<div class="res"><span class="grow b7">${toDate(k).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })}</span><b class="d" style="font-size:18px">${n1(db.weights[k])} lb</b><button class="rnd lt" style="width:44px;height:44px" data-a="delw" data-d="${k}" aria-label="Remove">${ic('trash', 18)}</button></div>`).join('') || '<p>Weigh in once or twice a week, at the same time of day.</p>'}</main>`;
}

// ---- Meals: recipe ideas
let base = null, book = null, bookErr = false; // book = the built-in recipes plus your own
const keepers = () => new Set([...db.saved, ...db.list.meals.map(m => m.id)]); // built-in recipes someone saved or put on their list
// 2026-12-31: many more ingredients are known, so lines that were left open get another look, once.
const relook = () => { if (!base || db.re >= 1) return; db.mine.forEach(m => m.lines = M.again(base, m.lines)); if (db.draft?.lines) db.draft.lines = M.again(base, db.draft.lines); db.re = 1; if (db.mine.length || db.draft) save(); };
const remix = () => { relook(); if (base) book = M.merge(base, mineHere = Fam.placed(db), keepers()); shelfKey = bookKey(); };
let mineHere = [], shelfKey = ''; const bookKey = () => db.books.map(b => [b.id, b.t, b.from, b.kept, b.f, b.file, b.cov]).join('|'), shelfBooks = () => db.books.filter(b => !Fam.hidden(db.books, b));
/** Which recipes found in a book are already saved, as { place in the book: recipe }. Ones another phone added count too. */
const savedFrom = (id, found) => { const o = new Map(); for (const r of mineHere) if (r.book === id) { const i = r.src ?? (r.seek ? (found || []).findIndex(x => Fam.sameName(x.t, r.seek)) : -1); if (i >= 0 && !o.has(i)) o.set(i, r); } return o; };
const loadBook = () => { bookErr = false; return fetch(new URL('../data/recipes.json', import.meta.url)).then(r => { if (!r.ok) throw r.status; return r.json(); }).then(d => { base = d; remix(); }, () => { bookErr = true; }).then(() => { if (['say', 'meals', 'recipe', 'kitchen', 'stock', 'list', 'walmart', 'mine', 'post', 'fix', 'book', 'snap', 'editbook'].includes(S.view)) draw(); }); };
const loaded = loadBook(); addEventListener('online', () => bookErr && loadBook());
const avoid = () => db.allergy.on ? db.allergy.set : '';
const mins = r => !r.min ? '' : `${r.min} min${r.tags.includes('ahead') ? ', plus time ahead' : ''}`;
const r0 = id => base?.recipes.some(r => r.id === id); // built in
const heart = r => `<button class="rnd" data-a="save" data-id="${r.id}" aria-pressed="${db.saved.includes(r.id)}" aria-label="Favorite">${ic('heart')}</button>`;
const allergyCard = () => `<div class="card row" style="padding:4px 8px 4px 0"><button type="button" class="grow" style="text-align:left;padding:10px 0 10px 16px" data-a="allergies"><h3>Allergy filter</h3><span class="sm">${db.allergy.set ? (db.allergy.on ? 'Warning about ' : 'Off: ') + esc(R.allergyText(db.allergy.set)) : 'Tap to choose what to watch for'}</span></button><button type="button" class="sw" role="switch" aria-checked="${!!avoid()}" aria-label="Allergy filter" data-a="allergy"><i></i></button></div>`;
const loose = () => book ? book.recipes.filter(r => !r.book || !bookOf(r.book)) : []; // recipes outside any cookbook
const inOrder = l => [...l].sort((a, b) => db.saved.includes(b.id) - db.saved.includes(a.id)); // hearts first
const bookOf = id => db.books.find(b => b.id === id), inBook = id => book ? inOrder(book.recipes.filter(r => r.book === id && !r.dup)) : [], count = n => `${n} recipe${n === 1 ? '' : 's'}`;
const INKS = ['g', 'b', 'r', 'p', 'y'], cover = b => b.pic ? `<span class="bk"><img src="${esc(b.pic)}" alt=""></span>` : `<span class="bk" style="background:var(--${INKS[b.c % 5]})"><b class="d">${esc(b.t)}</b><span class="sm">${esc(b.by)}</span></span>`;
function meals() {
  const any = shelfBooks().length || (book ? book.recipes.length : db.mine.length);
  return `<header class="y"><h1>Your cookbooks</h1>${any ? `<form class="box" style="margin-top:14px" data-f="recipes">${ic('search')}<label class="vh" for="rq">Search your recipes</label><input id="rq" type="search" enterkeyhint="search" autocomplete="off" placeholder="Search your recipes" value="${esc(S.rq)}"><button type="button" class="rnd" id="mic" data-a="mic" aria-label="Say it">${ic('mic')}</button></form>` : '<p class="b7" style="margin-top:6px">Every recipe you own, with the macros worked out.</p>'}</header><main id="rl"></main>`;
}
const recCard = a => (r, i) => `<button class="rec" style="background:var(--${'gbrp'[i % 4]})" data-a="recipe" data-id="${r.id}">${pic(r.pic, 118, art)}<h3>${esc(r.t)}</h3><span class="sm b7">${n0(r.per.cal)} cal, ${n0(r.per.p)} g protein</span>${r.min ? `<span class="sm b7 row" style="gap:5px">${ic('clock', 17)}${mins(r)}</span>` : ''}${R.risk(r, a) === 'has' ? `<span class="chk">Contains ${esc(R.allergyText([...a].filter(x => r.al.includes(x)).join('')))}</span>` : R.risk(r, a) === 'check' ? `<span class="chk">Check labels for ${esc(R.allergyText([...a].filter(x => r.chk.includes(x.toLowerCase())).join('')))}</span>` : ''}</button>`;
const draftCard = () => { const d = db.draft; return d ? `<div class="card row" style="padding:10px 10px 10px 16px"><button class="grow" style="text-align:left;min-height:48px" data-a="resume"><h3>${esc(d.t || 'Unfinished recipe')}</h3><span class="sm">Not saved yet. Tap to finish.</span></button><button class="rnd lt" data-a="dropdraft" aria-label="Throw away unfinished recipe">${ic('trash', 20)}</button></div>` : ''; };
function drawMeals() {
  const el = $('#rl'); if (!el) return; if (!book) { el.innerHTML = waitBook(); return; }
  if (S.rq.trim()) { const { list } = R.find({ ...book, recipes: book.recipes.filter(r => !r.dup) }, { q: S.rq, seed: dayKey() }), max = 24 + S.more; el.innerHTML = list.length ? `<div class="recs">${list.slice(0, max).map(recCard(avoid())).join('')}</div>${list.length > max ? '<button class="big lt" data-a="more">Show more</button>' : ''}` : '<p>None of your recipes match that.</p>'; return; }
  const n = loose().length, shelf = (t, l, edit) => `<div class="row" style="min-height:48px;margin-bottom:-8px"><h2 class="grow">${esc(t)}</h2>${edit ? `<button class="rnd" data-a="cat" data-t="${esc(t)}" aria-label="Change ${esc(t)}">${ic('edit', 20)}</button>` : ''}</div><div class="shelf">${l.map(b => { const k = inBook(b.id).length; return `<button data-a="openbook" data-id="${b.id}" aria-label="${esc(b.t)}, ${count(k)}">${cover(b)}<span class="sm b8 cut">${esc(b.t)}</span><span class="sm">${count(k)}</span></button>`; }).join('')}</div>`;
  const cats = db.cats.map(c => [c, shelfBooks().filter(b => b.cat === c)]).filter(x => x[1].length), rest = shelfBooks().filter(b => !db.cats.includes(b.cat));
  el.innerHTML = `${draftCard()}<button class="meal" style="background:var(--l)" data-a="mine">${pic('taco', 54, art)}<span class="grow"><h3>My recipes</h3><span class="sm">${n ? count(n) : 'From Instagram, a website or your own head'}</span></span>${ic('next')}</button>
  ${cats.map(([c, l]) => shelf(c, l, true)).join('')}${rest.length ? shelf(cats.length ? 'No category yet' : 'Cookbooks', rest) : ''}
  ${shelfBooks().length ? '' : `<div class="note"><h3 style="margin-bottom:8px">Bring in your cookbooks</h3><ol style="margin:0;padding-left:20px;display:grid;gap:6px"><li>Add a book from your shelf, or import a PDF or ebook.</li><li>Scan a page. Big Dill reads the recipe and works out the macros.</li><li>Log it as a meal, or send what it needs to your shopping list.</li></ol></div>`}<button class="big yel" data-a="newbook">${ic('plus', 20, 3)}Add a cookbook</button>`;
}
function recipe() {
  if (!book) return `<header>${top('Recipe')}</header><main>${bookErr ? '<p>The recipes didn’t load. Check your connection.</p><button class="big yel" data-a="rebook">Try again</button>' : '<p>Getting the recipe…</p>'}</main>`;
  const r = book.recipes.find(x => x.id === S.rid); if (!r) return `<header>${top('Recipe')}</header><main><p>That recipe isn’t here any more.</p></main>`;
  const n = S.serves ||= r.n, a = avoid(), v = (k, u) => `${show(k, r.per[k])}${r.gap.includes(k) ? '+' : ''}${u}`, has = [...a].filter(x => r.al.includes(x)).join(''), look = R.labels(book, r, a);
  const fact = (t, x, c) => `<div style="background:var(--${c})"><b>${x}</b>${t}</div>`, nt = (t, x) => `<div class="nut"><span>${t}</span><b>${x}</b></div>`;
  return `<header style="text-align:center"><div class="row" style="justify-content:space-between;position:relative"><button class="rnd" data-a="back" aria-label="Back">${ic('back')}</button><span class="row">${r.mine ? `<button class="rnd" data-a="editmine" aria-label="Change recipe">${ic('edit')}</button>` : ''}${heart(r)}</span></div><div style="display:grid;place-items:center;margin:-34px 0 10px">${pic(r.pic, 210, art)}</div><h1 style="font-size:28px">${esc(r.t)}</h1><p class="b7" style="margin-top:6px">${r.min ? `${r.min} minutes${r.tags.includes('ahead') ? ', plus time ahead' : ''}, serves` : 'Serves'} ${r.n}</p></header>
  <main>${has ? `<p class="note bad b7">Contains ${esc(R.allergyText(has))}, which your allergy filter watches for.</p>` : ''}${look.length ? `<div class="note warn"><p class="b8">Check these labels</p>${look.map(l => `<p>${esc(l.n)}: some have ${esc(R.allergyText(l.x.toUpperCase()))}</p>`).join('')}</div>` : ''}
  ${r.mine ? ownTop(r) : ''}<div class="facts">${fact('Calories', v('cal', ''), 'y')}${fact('Protein', v('p', ' g'), 'b')}${fact('Carbs', v('c', ' g'), 'r')}${fact('Fat', v('f', ' g'), 'p')}</div>
  <div class="card"><div class="two" style="gap:6px 24px">${nt('Fiber', v('fib', ' g'))}${nt('Sugar', v('sug', ' g'))}${nt('Sodium', v('sod', ' mg'))}${nt('Iron', v('fe', ' mg'))}</div><p class="sm mut" style="margin-top:8px">For 1 serving, added up from USDA figures for each ingredient.${r.gap.length ? r.mine && (r.off.length || r.some?.length || r.fry?.length) ? ' A + means the real number is higher.' : ' A + means USDA doesn’t list part of it.' : ''}</p></div>
  <div class="row"><button class="big dark" style="color:#fff" data-a="tolist">${!onList(r.id) ? 'Add to list' : onList(r.id).n === n ? ic('check', 20, 3) + 'On your list' : 'Update list'}</button><button class="big" data-a="logrecipe">Log this meal</button></div>
  <div class="row" style="gap:8px"><h2 class="grow">Ingredients</h2><button class="rnd" data-a="serves" data-n="-1" aria-label="Fewer servings" ${n < 2 ? 'disabled style="opacity:.4"' : ''}>${ic('minus')}</button><span class="b8" id="sv" aria-live="polite" style="min-width:84px;text-align:center">${n} serving${n === 1 ? '' : 's'}</span><button class="rnd" data-a="serves" data-n="1" aria-label="More servings" ${n > 23 ? 'disabled style="opacity:.4"' : ''}>${ic('plus')}</button></div>
  <ul class="ings">${r.mine ? r.show.map(x => `<li><span class="grow">${esc(x.n)}</span>${onHand().length > 2 && onHand().includes(x.k) ? `<span class="got" title="You have this">${ic('check', 18, 3)}<span class="vh">You have this</span></span>` : ''}<b>${esc(M.amountText(x.l, n / r.n))}</b></li>`).join('') : r.ing.map(i => `<li><span class="grow">${esc(book.ing[i[0]].n)}</span>${onHand().length > 2 && onHand().includes(i[0]) ? `<span class="got" title="You have this">${ic('check', 18, 3)}<span class="vh">You have this</span></span>` : ''}<b>${R.amount(i, n / r.n)}</b></li>`).join('')}</ul>
  ${r.tags.includes('kids') ? `<div class="note"><h3 style="margin-bottom:6px">For toddlers</h3><ul style="margin:0;padding-left:20px;display:grid;gap:4px"><li>Cut food into pieces of ½ inch or less, cook it soft, and let it cool.</li>${R.toddler(book, r).map(t => `<li>${esc(t)}</li>`).join('')}${r.unk?.length ? `<li>Big Dill can’t check ${esc(R.list(r.unk))}.</li>` : ''}${r.m.join() === 'snack' ? '' : '<li>Start with about ¼ of a serving.</li>'}<li>Sit with them while they eat.</li></ul></div>` : ''}
  <h2>Steps</h2>${r.steps.length ? '' : `<p>No steps saved${r.link ? '. Open the link to see how it’s made' : ''}.</p>`}${n !== r.n && r.steps.length ? `<p class="note">Amounts written in the steps are for ${r.n} servings.</p>` : ''}<ol class="steps">${r.steps.map((s, i) => `<li><b class="d" style="background:var(--y)">${i + 1}</b><span>${esc(s)}</span></li>`).join('')}</ol>
  <p class="sm mut">${r.al ? `Contains ${esc(R.allergyText(r.al))}. ` : r.unk?.length ? '' : 'No common allergens in the main ingredients. '}${r.unk?.length ? `Big Dill can’t check ${esc(R.list(r.unk))} for allergens. ` : ''}${r.chk && !r.unk?.length ? `Some brands also add ${esc(R.allergyText(r.chk))}. ` : ''}Always read the label if someone has an allergy.</p></main>`;
}
function allergies() {
  return `<header class="y">${top('Allergy filter')}<p class="b7" style="margin-top:10px">Pick what Big Dill should warn you about.</p></header><main><div class="two" style="gap:10px">${Object.entries(R.ALLERGENS).map(([k, t]) => `<button class="big ${db.allergy.set.includes(k) ? 'dark' : ''}" style="${db.allergy.set.includes(k) ? 'color:#fff' : 'background:#fff'}" data-a="allergen" data-k="${k}" aria-pressed="${db.allergy.set.includes(k)}">${db.allergy.set.includes(k) ? ic('check', 20, 3) : ''}${t}</button>`).join('')}</div>
  <p class="note">This checks the ingredients in each recipe. It can’t see what’s in the brand you buy, or whether it was made near an allergen, so always read the label. Recipes where that matters most say “Check labels”.</p><button class="big" data-a="back">Done</button></main>`;
}

// ---- My recipes: yours, from a pasted post
const inFile = r => { const b = r.book && bookOf(r.book); return !!b && !(b.from && !b.kept) && (r.src != null || !!r.at || !!r.seek); }; // its page can be opened in the book
const seeBook = r => { const t = bookOf(r.book).t; return `<button class="card row" id="inbook" style="padding:12px 16px;text-align:left;background:var(--y);width:100%" data-a="readbook" data-id="${r.book}" ${r.at ? `data-at="${r.at}"` : r.src != null ? `data-i="${r.src}"` : `data-t="${esc(r.seek)}"`}>${ic('book', 26)}<span class="grow"><h3>Open the book to this page</h3><span class="sm cut" style="display:block">${esc(t)}${r.page ? `, page ${esc(r.page)}` : ''}</span></span>${ic('next')}</button>`; };
// An Instagram post, shown in Instagram's own box. Offline, or if the box never loads, only the link shows.
const postSlot = link => `<div id="igp" data-link="${esc(link || '')}" hidden></div>`;
let igt; function fillPost() {
  const el = $('#igp'); if (!el) return; const src = navigator.onLine ? M.postBox(el.dataset.link) : ''; clearTimeout(igt); el.hidden = !src; if (!src) { el.innerHTML = ''; return; } if (el.querySelector('iframe')?.src === src) return;
  el.innerHTML = `<div class="ig"><p class="sm mut">Getting the post</p><iframe title="Instagram post" src="${esc(src)}" sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox" allow="encrypted-media; fullscreen; picture-in-picture" allowfullscreen scrolling="no"></iframe></div><button type="button" class="big lt" data-a="igall" hidden>Show the whole post</button>`;
  igt = setTimeout(() => { el.hidden = true; el.innerHTML = ''; }, 15000);
}
addEventListener('message', e => {
  const f = $('#igp iframe'); if (!f || e.source !== f.contentWindow || e.origin !== 'https://www.instagram.com') return; let d; try { d = JSON.parse(e.data); } catch { return; }
  const h = d?.type === 'MEASURE' && Math.round(+d.details?.height); if (!(h > 60 && h < 6000)) return; clearTimeout(igt); f.style.height = h + 'px'; const box = f.parentElement; box.classList.add('on'); if (h <= 380) box.classList.add('all'); $('#igp [data-a=igall]').hidden = box.classList.contains('all');
});
addEventListener('online', fillPost);
const ownTop = r => (r.link ? postSlot(r.link) : '') + (inFile(r) ? seeBook(r) : r.book && bookOf(r.book) ? `<button class="card row" style="padding:10px 16px;text-align:left" data-a="openbook" data-id="${r.book}"><span class="grow"><h3>${esc(bookOf(r.book).t)}</h3>${r.page ? `<span class="sm">Page ${esc(r.page)}</span>` : ''}</span>${ic('next')}</button>` : r.was ? `<p class="sm b7">From ${esc(r.was)}${r.page ? `, page ${esc(r.page)}` : ''}</p>` : '') + (r.link ? `<a class="card row" style="padding:10px 16px;text-decoration:none;color:inherit" href="${esc(r.link)}" target="_blank" rel="noopener noreferrer"><span class="grow"><h3>See it on ${esc(M.site(r.link))}</h3><span class="sm" style="text-decoration:underline;overflow-wrap:anywhere">${esc(M.shortLink(r.link))}</span></span>${ic('next')}</a>` : '') +
  (r.off.length ? `<div class="note warn"><p><b>Not counted:</b> ${esc(R.list(r.off))}.</p><button class="pill" style="margin-top:8px" data-a="editmine">Fix it</button></div>` : '') + (r.some?.length ? `<p class="sm mut">The recipe gives no amount for ${esc(R.list(r.some))}, so ${r.some.length > 1 ? 'they aren’t' : 'it isn’t'} counted.</p>` : '') + (r.fry?.length ? '<p class="sm mut">The oil for frying isn’t counted. Most of it stays in the pan, but the food soaks up some.</p>' : '') +
  (r.said && Math.abs(r.said - r.per.cal) > Math.max(40, r.said * .1) ? `<p class="note">The ${r.book ? 'book' : 'post'} says ${n0(r.said)} calories. Big Dill gets ${n0(r.per.cal)} from the ingredients.</p>` : '');
function mine() {
  if (!book) return `<header>${top('My recipes')}</header><main>${waitBook()}</main>`; const l = inOrder(loose());
  return `<header>${top('My recipes')}<div class="row" style="margin-top:14px"><button class="big yel" data-a="scanpage">${ic('cam', 22)}Scan</button><button class="big yel" data-a="newmine">${ic('edit', 20)}Type or paste</button></div></header><main>
  ${draftCard()}${l.length ? `<div class="recs">${l.map(recCard(avoid())).join('')}</div>` : `<div class="note"><h3 style="margin-bottom:8px">From Instagram, TikTok or any site</h3><ol style="margin:0;padding-left:20px;display:grid;gap:6px"><li>Tap Share, then Big Dill, to save the link.</li><li>Copy the caption and paste it in.</li><li>Check the ingredients. Big Dill adds up the nutrition.</li></ol></div>`}</main>`;
}

// ---- Cookbooks
const isFile = b => !!(b.file || b.kept); // came from a PDF or ebook
function bookPage() {
  const b = bookOf(S.bid); if (!b) return `<header>${top('Cookbook')}</header><main><p>That cookbook isn’t here any more.</p></main>`; if (!book) return `<header>${top(b.t)}</header><main>${waitBook()}</main>`;
  const l = inBook(b.id);
  return `<header class="${{ y: 'y', b: 'b', r: 'r' }[INKS[b.c % 5]] || ''}"><div class="row" style="justify-content:space-between;margin-bottom:14px"><button class="rnd" data-a="back" aria-label="Back">${ic('back')}</button><button class="rnd" data-a="editbook" data-id="${b.id}" aria-label="Change cookbook">${ic('edit')}</button></div><div class="row" style="gap:16px">${isFile(b) ? `<button data-a="readbook" data-id="${b.id}" aria-label="Read ${esc(b.t)}">${cover(b)}</button>` : cover(b)}<div class="grow" style="min-width:0;overflow-wrap:anywhere"><h1 style="font-size:${b.t.length > 40 ? 20 : 25}px">${esc(b.t)}</h1>${b.by ? `<p class="b7" style="margin-top:4px">${esc(b.by)}</p>` : ''}<p class="sm b7" style="margin-top:4px">${esc([b.cat, count(l.length)].filter(Boolean).join(', '))}</p></div></div>
  ${isFile(b) ? `<div class="row" style="margin-top:16px"><button class="big dark grow" style="color:#fff" data-a="readbook" data-id="${b.id}">${ic('book', 24)}${b.read ? 'Keep reading' : 'Read'}</button><button class="big grow" style="background:#fff;padding:8px;white-space:nowrap" data-a="scanpage" data-id="${b.id}">${ic('cam', 22)}Scan recipe</button></div>` : `<button class="big dark" style="margin-top:16px;color:#fff" data-a="scanpage" data-id="${b.id}">${ic('cam', 24)}Scan a recipe</button>`}</header>
  <main>${draftCard()}${l.length ? `<div class="recs">${l.map(recCard(avoid())).join('')}</div>` : isFile(b) ? '' : '<p>Open the book to a recipe you like and scan the page. Ingredients, steps and macros end up here.</p>'}
  <button class="big lt" data-a="newmine" data-id="${b.id}">${ic('edit', 20)}Type or paste a recipe</button><div id="found" class="col"></div></main>`;
}
// ---- Reading a book
const keepFile = async (id, f) => { try { await bookFile.set(id, new Blob([f], { type: f.type })); return true; } catch (e) { console.warn('keep', e); return false; } };
// The cover and the recipe photos come from the file. Books kept before this get theirs the first time they are on screen.
const busyPics = new Set();
async function fillCovers() {
  for (const b of db.books.filter(b => b.kept && !b.pic && !b.cov)) { if (busyPics.has('c' + b.id)) continue; busyPics.add('c' + b.id); let u = ''; try { const f = await bookFile.get(b.id); if (!f) continue; u = await coverOf(f, b.kept); } catch (e) { console.warn('cover', e); if (e?.message === 'lib') continue; } finally { busyPics.delete('c' + b.id); } const x = bookOf(b.id); if (!x || x.pic) continue; Object.assign(x, { pic: u, cov: 'book' }); if (!save()) x.pic = ''; if (u && ['meals', 'book'].includes(S.view)) redraw(); }
}
async function fillPics(id) {
  if (busyPics.has(id)) return; busyPics.add(id); let l = null; try { const b = bookOf(id), [f, found] = await Promise.all([bookFile.get(id), shelfFile.get(id)]); if (f && b?.kept) l = found?.length ? await recipePics(f, b.kept, found, () => bookOf(id)) : []; if (l && bookOf(id)) await bookPics.set(id, l); } catch (e) { console.warn('pictures', e); l = []; if (e?.message !== 'lib') bookPics.set(id, l).catch(() => {}); } finally { busyPics.delete(id); }
  if (S.fid === id) { S.px = l || []; if (S.view === 'book' && $('#fl')) drawFl(); }
}
const newFile = id => { const x = bookOf(id); if (x.cov === 'book') x.pic = ''; delete x.cov; if (S.fid === id) S.fid = ''; return bookPics.del(id).catch(() => {}); }; // a different file: look for its pictures again
function shutReader() { S.rd?.at?.close(); S.rd = null; }
async function openReader() {
  const id = S.bid, start = S.rs, me = S.rd = { id }; S.rs = null; const b = bookOf(id), [f, found] = await Promise.all([bookFile.get(id).catch(() => null), shelfFile.get(id).catch(() => null)]); if (S.rd !== me) return;
  const leave = () => { if (S.rd === me) shutReader(); if (S.view === 'read') { history.replaceState(null, '', '#book/' + id); route(); } }; if (!f || !b.kept) { leave(); return askFile(id, start); }
  const mine = i => savedFrom(id, found).get(i);
  try { const at = await reader($('#reader'), { book: () => bookOf(id), file: f, found: (found || []).map(x => P.junk(x.t) ? { ...x, t: '' } : x), start, look: () => db.look, ui: { esc, ic, sheet, shut: closeSheet, toast }, save: keep, back, added: i => !!mine(i),
    recipe: async i => { const m = mine(i); if (m) return go('recipe/' + m.id); if (db.draft?.lines && db.draft.book === id && db.draft.src === i) return go('fix'); // already being checked: keep the changes
      await loaded; if (!base) return toast('Still getting the food list. Try again in a moment.'); addFrom(found[i], id, i); },
    scan: (img, page) => { setDraft({ book: id, page, at: page }, 'Started a new recipe'); S.snap = { q: [], img, view: null, drawn: false, crop: [0, 0, 1, 1], busy: false, pct: 0 }; go('snap'); } });
    if (S.rd === me) me.at = at; else at.close();
  } catch (e) { console.warn('open', e); if (S.rd !== me) return; leave(); toast(e?.message === 'lib' ? 'The PDF reader isn’t on this phone yet. Connect once to download it.' : 'That book wouldn’t open. Try choosing its file again.'); }
}
const askFile = (id, start) => sheet('Choose the book file once more', 'Big Dill needs the PDF or ebook itself to open it here. After this it stays on this phone.', [['Choose the file', '', () => { attach(id, start || {}); }], ['Not now', 'lt']]);
/** Keeps the file for a book that is already here. `start`: open it when done. */
async function attach(id, start) {
  const [f] = await pick('.pdf,.epub,application/pdf,application/epub+zip'), b = bookOf(id); if (!f || !b) return; const h = new Uint8Array(await f.slice(0, 5).arrayBuffer()), kind = h[0] === 80 && h[1] === 75 ? 'epub' : String.fromCharCode(...h.slice(0, 4)) === '%PDF' ? 'pdf' : ''; if (!kind) return toast('Big Dill can read PDF and EPUB files');
  if (!b.file) { S.bid = id; go('editbook/' + id); return importBook(f, b); }
  toast('Saving the book'); if (!await keepFile(id, f)) return toast('There’s no room on this phone for that book'); const x = bookOf(id); if (!x) return; Object.assign(x, { kept: kind, read: null, marks: [] }); await newFile(id); commit('Saved. It stays on this phone.'); navigator.storage?.persist?.(); if (start) { S.rs = start; go('read/' + id); } else redraw();
}
// Recipes Big Dill found in an imported file, waiting to be added
function addFrom(x, book, src) { const r = P.one(base, x.text.split('\n').filter(Boolean).map((t, i) => ({ t, col: 1, x0: 0, x1: 1, left: 0, right: 1, h: 1, y0: i * 10, y1: i * 10 + 1 }))); r.t = x.t; if (x.check) r.check = x.check; setDraft({ book, page: x.page || '', src }, 'Started a new recipe'); addPage(r); go('fix'); lookUp(); }
async function drawFound() {
  const b = bookOf(S.bid), el = $('#found'); if (!el || !b?.file) return; if (S.fid !== b.id) { const [l, px] = await Promise.all([shelfFile.get(b.id).catch(() => null), bookPics.get(b.id).catch(() => null)]); S.fl = l || []; S.px = px || (b.kept ? null : []); S.fid = b.id; if (!S.px) fillPics(b.id); S.fq = ''; S.fm = 0; } if (S.view !== 'book' || S.bid !== b.id || !$('#found')) return;
  const done = savedFrom(b.id, S.fl), left = S.fl.filter((x, i) => !done.has(i) && !P.junk(x.t)).length; if (!left) return;
  $('#found').innerHTML = `<h2>${done.size ? 'More in this book' : 'Recipes in this book'}</h2><p class="sm mut">Tap one to check it and add it.</p>${left > 8 ? `<div class="box">${ic('search')}<label class="vh" for="fq">Search this book</label><input id="fq" type="search" autocomplete="off" placeholder="Search ${left} recipes" value="${esc(S.fq)}"></div>` : ''}<div id="fl" class="col" style="gap:8px"></div>`; drawFl();
}
function drawFl() {
  const done = savedFrom(S.bid, S.fl), w = R.words(S.fq), l = S.fl.map((x, i) => ({ ...x, i })).filter(x => !done.has(x.i) && !P.junk(x.t) && w.every(q => R.words(x.t + ' ' + (S.fq.length > 2 ? x.text : '')).some(y => y.startsWith(q)))).sort((a, b) => w.length ? w.every(q => R.words(b.t).some(y => y.startsWith(q))) - w.every(q => R.words(a.t).some(y => y.startsWith(q))) || a.i - b.i : 0), max = 40 + S.fm;
  const some = S.px?.some(Boolean), th = x => S.px?.[x.i] ? `<img class="th" src="${esc(S.px[x.i])}" alt="">` : !S.px ? '<span class="th"></span>' : some ? `<span class="th">${M.picture(x.t) === 'bowl' ? ic('meals', 30) : pic(M.picture(x.t), 64, art)}</span>` : '';
  $('#fl').innerHTML = l.slice(0, max).map(x => `<button class="res${S.px && !some ? '' : ' ph'}" data-a="addfound" data-i="${x.i}">${th(x)}<span class="grow"><span class="b8" style="display:block">${esc(x.t)}</span>${x.page ? `<span class="sm">Page ${x.page}</span>` : ''}</span>${ic('plus')}</button>`).join('') + (l.length > max ? '<button class="big lt" data-a="morefound">Show more</button>' : '') || '<p>Nothing in this book matches that.</p>';
}
const IDEAS = ['Dinner', 'Baking', 'Healthy', 'Quick and easy', 'Kid friendly', 'Slow cooker'];
function editbook() {
  const b = S.bid && bookOf(S.bid); if (S.bid && !b) return `<header class="y">${top('Cookbook')}</header><main><p>That cookbook isn’t here any more.</p></main>`; const f = S.bf ||= b ? { ...b } : { t: '', by: '', cat: '', pic: '', c: db.books.length }, cats = [...new Set([...db.cats, ...(f.cat ? [f.cat] : []), ...IDEAS])];
  if (S.imp) return `<header class="y">${top('Reading your cookbook', 'stopimp')}</header><main><div class="card col"><h3 class="cut">${esc(S.imp.name)}</h3><div id="imp"></div></div><button class="big lt" data-a="stopimp">Stop here</button><p class="sm mut">Keep Big Dill open. It all happens on your phone, so nothing is uploaded.</p></main>`;
  return `<header class="y">${top(b ? 'About this book' : 'Add a cookbook')}${b ? '' : `<button class="big" style="background:#fff;margin-top:14px" data-a="importbook">${ic('file', 22)}Import a PDF or ebook</button>`}</header><main>
  ${b ? '' : '<h2>Or one from your shelf</h2>'}<form class="col" style="gap:14px" data-f="book"><div class="row" style="gap:16px;align-items:stretch"><button type="button" data-a="coverpic" aria-label="Take a picture of the cover" style="position:relative">${cover({ ...f, t: f.t || 'Cover' })}<span class="rnd" style="position:absolute;right:-8px;bottom:-8px;background:var(--y)">${ic('cam', 22)}</span></button><div class="col grow" style="justify-content:center"><label class="fld"><span>Name</span><input name="t" class="lnk" maxlength="80" autocomplete="off" value="${esc(f.t)}"></label><label class="fld"><span>Author</span><input name="by" class="lnk" maxlength="60" autocomplete="off" placeholder="Skip" value="${esc(f.by)}"></label></div></div>
  ${f.pic ? '<button type="button" class="pill lt" style="align-self:flex-start" data-a="nocover">Remove cover picture</button>' : ''}<h2>Category</h2><div class="chips" role="group" aria-label="Category">${cats.map(c => `<button type="button" class="pill chip pickme" data-a="pickcat" data-t="${esc(c)}" aria-pressed="${f.cat === c}">${esc(c)}</button>`).join('')}<button type="button" class="pill chip lt" data-a="newcat">${ic('plus', 16, 3)}New</button></div>
  <button class="big">${b ? 'Save' : 'Add cookbook'}</button></form>${b ? `<button class="big lt" data-a="bookfile" data-id="${b.id}">${ic('file', 20)}${b.kept ? 'Change the book file' : 'Add its PDF or ebook'}</button><button class="big lt" data-a="delbook">${ic('trash', 20)}Delete cookbook</button>` : ''}</main>`;
}
const readBook = () => { const f = $('form[data-f=book]'); if (f && S.bf) { S.bf.t = f.t.value; S.bf.by = f.by.value; } };
const askCat = (title, val, ok, more = []) => sheet(title, '', [[val ? 'Save' : 'Add', '', () => { const t = $('#cat').value.trim().replace(/\s+/g, ' '); if (!t) { $('#cat').focus(); return false; } const same = db.cats.find(c => c.toLowerCase() === t.toLowerCase()); return ok(same && same !== val ? same : t); }], ...more, ['Cancel', 'lt']], `<label class="fld lt"><span>Name</span><input id="cat" class="lnk" maxlength="30" autocomplete="off" value="${esc(val)}"></label>`);
function saveBook() {
  readBook(); const f = S.bf, t = f.t.trim(); if (!t) { $('[name=t]').focus(); return toast('Give it a name first'); }
  const old = structuredClone({ books: db.books, cats: db.cats }), id = f.id || 'b' + Date.now().toString(36), b = { ...bookOf(id), id, t, by: f.by.trim(), cat: f.cat, pic: f.pic, c: f.c, ...(f.id && f.pic !== bookOf(id)?.pic ? { cov: 'own' } : {}) }; db.books = db.books.some(x => x.id === id) ? db.books.map(x => x.id === id ? b : x) : [...db.books, b]; if (b.cat && !db.cats.includes(b.cat)) db.cats.push(b.cat); db.cats = db.cats.filter(c => db.books.some(x => x.cat === c));
  if (!save()) { Object.assign(db, old); return toast('This phone is out of space, so that wasn’t saved'); } if (f.id && !f.fresh) history.back(); else { history.replaceState(null, '', '#book/' + id); route(); }
}
const pick = (accept, { many, cam } = {}) => new Promise(r => { const i = document.createElement('input'); i.type = 'file'; i.accept = accept; i.multiple = !!many; if (cam) i.setAttribute('capture', 'environment'); i.onchange = () => r([...i.files]); i.click(); });
async function importBook(f, to) {
  f ||= (await pick('.pdf,.epub,application/pdf,application/epub+zip'))[0]; if (!f) return; if (!base) return toast('Still getting the food list. Try again in a moment.');
  const job = S.imp = { name: f.name, go: true }; draw(); const bar1 = (i, n, scan) => { const el = $('#imp'); if (el) el.innerHTML = `<p class="b7" style="margin-bottom:8px">${scan ? 'Reading the pictures on page' : 'Page'} ${i} of ${n}</p>${bar(i, n, 'var(--g)')}${scan ? '<p class="sm mut" style="margin-top:8px">This book is made of pictures, so it takes a few seconds a page.</p>' : ''}`; };
  let r; try { r = await file(base, f, { onProgress: bar1, go: () => job.go }); } catch (e) { console.warn('import', e); S.imp = null; if (S.view === 'editbook') draw(); return toast(e?.message === 'kind' ? 'Big Dill can import PDF and EPUB files' : e?.message === 'lib' ? 'The PDF reader isn’t on this phone yet. Connect once to download it.' : 'That file wouldn’t open. It may be damaged.'); }
  S.imp = null; const no = r.locked ? 'That book is copy-protected, so apps can’t open it. Scan its pages instead.'  : ''; if (no) { if (S.view === 'editbook') draw(); return toast(no); }
  if (to) { const kept = await keepFile(to.id, f), b = bookOf(to.id); if (!b) return bookFile.del(to.id); try { await shelfFile.set(b.id, r.found); } catch { /* the book still opens */ } Object.assign(b, { file: r.found.length }, kept ? { kept: r.kind, read: null, marks: [] } : {}); await newFile(b.id); S.fid = ''; S.bf = null; navigator.storage?.persist?.(); commit(!kept ? 'There’s no room on this phone for that book' : r.found.length ? `Found ${count(r.found.length)}` : 'No recipes found, but you can read it'); history.replaceState(null, '', '#book/' + b.id); return route(); }
  const id = 'b' + Date.now().toString(36), t = (r.t && !/untitled|\.(?:indd|docx?|pdf)|microsoft|^\W*$/i.test(r.t) ? r.t : r.name).slice(0, 80); try { await shelfFile.set(id, r.found); } catch { return toast('This phone is out of space, so that wasn’t saved'); }
  const kept = await keepFile(id, f), face = await coverOf(f, r.kind).catch(() => ''); db.books.push({ id, t, by: (r.by || '').slice(0, 60), cat: '', pic: face, cov: 'book', c: db.books.length, file: r.found.length, ...(kept ? { kept: r.kind } : {}) }); if (!save()) { db.books.pop(); shelfFile.del(id); bookFile.del(id).catch(() => {}); return toast('This phone is out of space, so that wasn’t saved'); }
  navigator.storage?.persist?.(); toast(!kept ? `Found ${count(r.found.length)}, but there’s no room to keep the book for reading` : r.found.length ? `Found ${count(r.found.length)}` : 'No recipes found, but you can read it'); S.bf = { ...bookOf(id), fresh: true }; history.replaceState(null, '', '#editbook/' + id); const keep = S.bf; route(); S.bf = keep; if (kept) fillPics(id);
}
function delBook() {
  const b = bookOf(S.bid), ids = db.mine.filter(r => r.book === b.id).map(r => r.id), gone = async all => {
    const old = structuredClone({ books: db.books, cats: db.cats, mine: db.mine, saved: db.saved, list: db.list, draft: db.draft }), fl = b.file ? await shelfFile.get(b.id).catch(() => null) : null, bf = b.kept ? await bookFile.get(b.id).catch(() => null) : null;
    db.books = db.books.filter(x => x !== b); db.cats = db.cats.filter(c => db.books.some(x => x.cat === c)); if (all) { db.mine = db.mine.filter(r => r.book !== b.id); db.saved = db.saved.filter(x => !ids.includes(x)); db.list.meals = db.list.meals.filter(m => !ids.includes(m.id)); } else db.mine = db.mine.map(r => r.book === b.id ? { ...r, book: '', src: undefined } : r); if (db.draft?.book === b.id) db.draft = { ...db.draft, book: '', src: undefined };
    shelfFile.del(b.id).catch(() => {}); bookFile.del(b.id).catch(() => {}); bookPics.del(b.id).catch(() => {}); S.fid = ''; remix(); history.replaceState(null, '', '#meals'); route(); commit('Cookbook deleted', () => { Object.assign(db, old); if (fl) shelfFile.set(b.id, fl); if (bf) bookFile.set(b.id, bf).catch(() => {}); remix(); });
  };
  sheet(`Delete ${b.t}?`, '', ids.length ? [[`Delete it and ${count(ids.length)}`, 'yel', () => { gone(true); }], ['Keep the recipes', 'lt', () => { gone(false); }], ['Cancel', 'lt']] : [['Delete', 'yel', () => { gone(true); }], ['Cancel', 'lt']]);
}

// ---- Scanning a page
function snapPage() {
  const s = S.snap ||= { q: [] }, b = db.draft?.book && bookOf(db.draft.book);
  if (!s.img) return `<header class="y">${top(db.draft?.lines ? 'Scan the next page' : 'Scan a recipe')}${b ? `<p class="b7" style="margin-top:10px">${esc(b.t)}</p>` : ''}</header><main><button class="big" style="min-height:96px;font-size:20px" data-a="takepic">${ic('cam', 30)}Take a photo</button><button class="big lt" data-a="choosepic">Choose photos</button>
  <div class="note"><h3 style="margin-bottom:8px">For the best read</h3><ul style="margin:0;padding-left:20px;display:grid;gap:6px"><li>Lay the book flat in good light.</li><li>Fill the screen with the page, straight on.</li><li>Tap the screen to focus before you shoot.</li></ul></div></main>`;
  return `<header class="y">${top(s.busy ? 'Reading the page' : 'Fit the box to one recipe', 'resnap')}</header><main><div id="stage"></div>${s.busy ? '<div class="card" id="rd"></div>' : `<div class="row"><button class="big lt" style="flex:1" data-a="turn">${ic('turn', 22)}Turn</button><button class="big" style="flex:2" data-a="readpic">Read it</button></div><p class="sm mut">Drag the corners to leave out other recipes. If it runs onto another page, you can scan that next.</p>`}</main>`;
}
function drawSnap() {
  const s = S.snap, el = $('#stage'); if (!el || !s?.img) return; const w = Math.min(480, innerWidth - 40), k = Math.min(w / s.img.width, innerHeight * .62 / s.img.height), c = s.view ||= Object.assign(document.createElement('canvas'), { width: Math.round(s.img.width * k * 2), height: Math.round(s.img.height * k * 2) }); if (!s.drawn) { c.getContext('2d').drawImage(s.img, 0, 0, c.width, c.height); s.drawn = true; } c.style.cssText = `width:${s.img.width * k}px;display:block;border-radius:14px`; el.style.width = `${s.img.width * k}px`; el.append(c); if (s.busy) return drawRead();
  const box = document.createElement('div'); box.className = 'crop'; el.append(box); const at = () => { const [a, b, c1, d] = s.crop; Object.assign(box.style, { left: a * 100 + '%', top: b * 100 + '%', right: (1 - c1) * 100 + '%', bottom: (1 - d) * 100 + '%' }); }; at();
  box.innerHTML = [[0, 1, 'top left'], [2, 1, 'top right'], [0, 3, 'bottom left'], [2, 3, 'bottom right']].map(([x, y, t]) => `<button data-x="${x}" data-y="${y}" aria-label="Move the ${t} corner" style="${x ? 'right' : 'left'}:-24px;${y > 1 ? 'bottom' : 'top'}:-24px"></button>`).join('');
  const move = (x, y, fx, fy) => { const lim = (i, v) => i > 1 ? Math.max(s.crop[i - 2] + .12, Math.min(1, v)) : Math.min(s.crop[i + 2] - .12, Math.max(0, v)); s.crop[x] = lim(x, fx); s.crop[y] = lim(y, fy); at(); };
  for (const h of box.children) { const x = +h.dataset.x, y = +h.dataset.y; h.onpointerdown = e => { h.setPointerCapture(e.pointerId); h.onpointermove = m => { const r = c.getBoundingClientRect(); move(x, y, (m.clientX - r.left) / r.width, (m.clientY - r.top) / r.height); }; }; h.onpointerup = h.onpointercancel = () => { h.onpointermove = null; }; h.onkeydown = e => { const d = { ArrowLeft: [-.02, 0], ArrowRight: [.02, 0], ArrowUp: [0, -.02], ArrowDown: [0, .02] }[e.key]; if (d) { e.preventDefault(); move(x, y, s.crop[x] + d[0], s.crop[y] + d[1]); } }; }
}
function drawRead() { const el = $('#rd'); if (el) el.innerHTML = `<p class="b7" style="margin-bottom:8px">${S.snap.pct ? 'Reading the words' : 'Getting ready'}</p>${bar(S.snap.pct || .04, 1, 'var(--g)')}`; }
async function nextPic(files) {
  const s = S.snap; if (files) s.q = files; const f = s.q.shift(); if (!f) return; let img; try { img = await createImageBitmap(f); } catch { return toast('That picture wouldn’t open. Try a JPG or a new photo.'); }
  if (S.snap !== s) return; Object.assign(s, { img, view: null, drawn: false, crop: [0, 0, 1, 1], busy: false, pct: 0 }); draw(); scrollTo(0, 0);
}
const turned = (img, a) => { const q = a % 180, c = Object.assign(document.createElement('canvas'), { width: q ? img.height : img.width, height: q ? img.width : img.height }), g = c.getContext('2d'); g.translate(c.width / 2, c.height / 2); g.rotate(a * Math.PI / 180); g.drawImage(img, -img.width / 2, -img.height / 2); return c; };
async function readPic() {
  const s = S.snap; if (!s || s.busy) return; if (!base) return toast('Still getting the food list. Try again in a moment.'); s.busy = true; draw(); scrollTo(0, 0);
  const [a, b, c, d] = s.crop, w = s.img.width, h = s.img.height, cut = Object.assign(document.createElement('canvas'), { width: Math.round((c - a) * w), height: Math.round((d - b) * h) }); cut.getContext('2d').drawImage(s.img, a * w, b * h, cut.width, cut.height, 0, 0, cut.width, cut.height);
  let best = null; try { for (const t of [0, 90, 270]) { const p = await photo(t ? turned(cut, t) : cut, x => { if (S.snap === s) { s.pct = x; drawRead(); } }), r = P.one(base, p.lines); if (S.snap !== s) return; if (!best || r.ing.length + r.steps.length > best.r.ing.length + best.r.steps.length) best = { p, r }; if (best.r.ing.length > 1 || best.r.ing.length + best.r.steps.length > 0 && p.sure > 70) break; } } catch (e) { console.warn('scan', e); if (S.snap !== s) return; s.busy = false; draw(); return toast(navigator.onLine ? 'The page reader didn’t start. Try again.' : 'The page reader isn’t on this phone yet. Connect once to download it.'); }
  const { p, r } = best; s.busy = false; if (!r.ing.length && !r.steps.length) { draw(); return toast('Couldn’t find a recipe there. Try closer, flatter and in more light.'); }
  addPage(r, p); if (s.q.length) return nextPic(); S.snap = null; history.replaceState(null, '', '#fix'); route(); lookUp();
}
/** Adds what was read on a page to the recipe being made. Each ingredient keeps a picture of its line until the recipe is saved. */
function addPage(r, p) {
  const lines = r.ing.flatMap(x => { const img = p?.cut ? p.cut(x.lines) : ''; return M.split(base, x.t).map(t => { const l = M.line(base, t.replace(/^\? /, '')); if (img) l.img = img; if (x.check || r.check?.includes(x.t)) l.chk = 1; return l; }); }), d = db.draft ||= {};
  if (d.lines) { d.lines.push(...lines); d.steps = [d.steps, ...r.steps].filter(Boolean).join('\n'); } else { const x = M.readPost(base, P.asText(r)); Object.assign(d, { t: r.t, link: d.link || '', n: x.n, min: x.min, m: r.t ? M.mealsFor(r.t) : [guessMeal()], said: x.said, lines, steps: r.steps.join('\n'), page: d.page || p?.page || '', scan: !!p }); }
  if (r.t && !d.t) d.t = r.t; if (d.n == null || !d.min) { const x = M.readPost(base, P.asText(r)); d.n ??= x.n; d.min ||= x.min; } S.ln = null; keep();
}
function post() {
  const d = db.draft || {};
  return `<header class="y">${top('Add a recipe')}</header><main><form class="col" style="gap:14px" data-f="post"><label class="fld"><span>Link</span><input class="lnk" id="pl" inputmode="url" autocomplete="off" placeholder="Paste a link, or skip" value="${esc(d.link)}"></label>${postSlot(M.link(d.link || ''))}
  <label class="fld"><span>Caption or recipe</span><textarea id="pt" rows="9" placeholder="Paste the ingredients and steps here">${esc(d.text)}</textarea></label><button type="button" class="big lt" data-a="paste">Paste what I copied</button><button class="big">Next</button></form><p class="sm mut">Instagram doesn’t let Big Dill read or copy the caption, so it has to be pasted or typed here. If the recipe is only spoken in the video, type it or use the microphone on your keyboard.</p></main>`;
}
const SAY = { chk: 'Check this line', ask: 'Is this right?', amt: 'How much?', food: 'Pick a food' };
const lineFood = l => l.k ? M.foodOf(base, l.k).n : l.f ? l.f.name + (l.f.brand ? ` (${l.f.brand})` : '') : '';
function lineRow(l, i) {
  const st = M.state(base, l), g = M.grams(base, l), cal = st === 'skip' || st === 'free' ? null : M.lineCal(base, l), open = S.ln === i, odd = SAY[st];
  const sub = st === 'skip' ? 'Not counted' : st === 'free' ? 'No calories' : st === 'little' ? 'Too little to matter' : st === 'none' ? M.frying(l) ? 'Most of it stays in the pan, so it isn’t counted' : 'No amount given, so it isn’t counted' : st === 'food' ? l.wait ? 'Looking it up…' : 'No match yet' : `${lineFood(l)}${g ? `, ${g.about ? 'about ' : ''}${g.g < 10 ? n1(g.g) : n0(g.g)} g` : ''}`;
  return `<div class="card ln ${odd ? 'odd' : ''}"><button class="row" style="width:100%;text-align:left;min-height:52px" data-a="ln" data-i="${i}" aria-expanded="${open}"><span class="grow"><span class="b8" style="display:block">${esc(l.raw)}</span><span class="sm">${esc(sub)}</span>${l.img ? `<img class="strip" src="${esc(l.img)}" alt="As printed in the book">` : ''}${odd ? `<span class="chk" style="display:table;margin-top:4px;background:var(--y)">${odd}</span>` : ''}</span>${cal == null ? '' : `<b class="d" style="font-size:18px">${n0(cal)}</b>`}${ic('edit', 18)}</button>${open ? `<div class="col" style="margin-top:10px">
    ${st === 'ask' || st === 'chk' ? '<button type="button" class="big yel" data-a="lnyes">Yes, that’s right</button>' : ''}
    <label class="fld lt"><span>Amount and ingredient</span><input id="lr" class="lnk" autocomplete="off" value="${esc(l.raw)}"></label>
    <label class="fld lt"><span>Weight, in grams</span><input id="lg" inputmode="decimal" autocomplete="off" value="${g ? Math.round(g.g * 10) / 10 : ''}" placeholder="Like 28"></label>
    <label class="fld lt"><span>Count it as a different food</span><input id="lf" class="lnk" type="search" autocomplete="off" autocapitalize="off" placeholder="Search foods and brands"></label><div id="lfr" class="col" style="gap:6px"></div>
    <div class="row"><button class="big lt" data-a="lnskip">${l.skip ? 'Count it' : 'Don’t count it'}</button><button class="big lt" data-a="lndel">${ic('trash', 18)}Remove</button></div></div>` : ''}</div>`;
}
function fix() {
  if (!book) return `<header class="y">${top('Check your recipe')}</header><main>${waitBook()}</main>`; const d = db.draft, here = Fam.placed({ books: db.books, mine: [d] })[0];
  return `<header class="y">${top(d.id ? 'Change recipe' : 'Check your recipe')}</header><main>${inFile(here) ? seeBook(here) : ''}
  <label class="fld"><span>Name</span><input data-d="t" maxlength="90" autocomplete="off" value="${esc(d.t)}"></label><label class="fld"><span>Link</span><input class="lnk" data-d="link" inputmode="url" autocomplete="off" placeholder="None" value="${esc(d.link)}"></label>
  <div class="two" style="gap:10px"><label class="fld"><span>Serves</span><input data-d="n" id="dn" inputmode="numeric" autocomplete="off" placeholder="How many?" value="${d.n || ''}"></label><label class="fld"><span>Minutes</span><input data-d="min" inputmode="numeric" autocomplete="off" placeholder="Skip" value="${d.min || ''}"></label></div>
  <div class="seg" role="group" aria-label="Good for">${MEALS.map(([m, t]) => `<button data-a="dmeal" data-m="${m}" aria-pressed="${d.m.includes(m)}">${t}</button>`).join('')}</div>
  ${shelfBooks().length ? `<div class="two" style="gap:10px;grid-template-columns:2fr 1fr"><label class="fld"><span>Cookbook</span><select data-d="book" class="lnk"><option value="">My recipes</option>${shelfBooks().map(b => [b, here.book === b.id]).map(([b, on]) => `<option value="${on ? d.book : b.id}" ${on ? 'selected' : ''}>${esc(b.t)}</option>`).join('')}</select></label><label class="fld"><span>Page</span><input data-d="page" inputmode="numeric" maxlength="6" autocomplete="off" placeholder="Skip" value="${esc(d.page)}"></label></div>` : ''}
  <button class="pill" style="align-self:flex-start" data-a="dkids" aria-pressed="${!!d.kids}">Kid friendly</button>
  <h2>Ingredients</h2>${d.scan ? `<p class="sm mut">Big Dill found ${d.lines.length}. Check each one against the page, then add any it missed.</p>` : ''}<div class="col" style="gap:8px">${d.lines.map(lineRow).join('')}</div><form class="box" data-f="addline">${ic('plus')}<label class="vh" for="la">Add an ingredient</label><input id="la" autocomplete="off" enterkeyhint="done" placeholder="Add one, like 2 tbsp olive oil"></form>
  <div id="dsum" class="col"></div>
  <h2>Steps</h2><label class="fld"><span class="vh">Steps</span><textarea data-d="steps" rows="${Math.max(5, Math.min(16, d.steps.split('\n').length + Math.round(d.steps.length / 38)))}" placeholder="One step on each line">${esc(d.steps)}</textarea></label>
  ${d.scan ? `<button class="big yel" data-a="nextpage">${ic('cam', 22)}Scan the next page</button>` : ''}<button class="big" data-a="savemine">Save recipe</button>${d.id ? `<button class="big lt" data-a="delmine">${ic('trash', 20)}Delete recipe</button>` : ''}</main>`;
}
function drawSum() {
  const el = $('#dsum'), d = db.draft; if (!el || !base) return; const n = +d.n, left = d.lines.filter(l => SAY[M.state(base, l)]).length; if (!d.lines.length) { el.innerHTML = ''; return; }
  const r = M.build(base, { ...d, id: 'x', n: n > 0 ? n : 1, steps: [] }), fact = (t, k, c) => `<div style="background:var(--${c})"><b>${show(k, r.per[k])}${r.gap.includes(k) ? '+' : ''}${k === 'cal' ? '' : ' g'}</b>${t}</div>`;
  el.innerHTML = `<h2>${n > 0 ? 'For 1 serving' : 'For the whole recipe'}</h2><div class="facts">${fact('Calories', 'cal', 'y')}${fact('Protein', 'p', 'b')}${fact('Carbs', 'c', 'r')}${fact('Fat', 'f', 'p')}</div>${left ? `<p class="note warn">${left} ingredient${left === 1 ? ' needs' : 's need'} a look. Tap the yellow label${left === 1 ? '' : 's'}.</p>` : ''}${n > 0 && d.said ? `<p class="sm mut">The ${d.scan || d.src != null ? 'book' : 'post'} says ${n0(d.said)} calories.</p>` : ''}`;
}
const keep = () => { if (!save()) toast('This phone is out of space, so that wasn’t saved'); };
function setDraft(d, msg) { const old = db.draft; db.draft = d; S.ln = null; if (msg && old && (old.lines?.length || old.text)) commit(msg, () => { db.draft = old; }); else keep(); }
/** Starts a recipe from something shared or typed. */
function startPost(text) {
  const link = M.link(text), rest = text.replace(/https?:\/\/\S+/g, ' ').trim(), d = db.draft; if (d && !d.lines && !d.link && link) { d.link = link; if (!d.text && rest.length > 60) d.text = rest; keep(); } else setDraft({ link, text: rest.length > 60 ? rest : '' }, 'Started a new recipe');
}
async function lookUp() {
  const d = db.draft, l = (d?.lines || []).filter(x => M.state(base, x) === 'food' && !x.tried); if (!l.length) return; l.forEach(x => { x.wait = 1; });
  if (S.view === 'fix') redraw(); try { await foodsReady; } catch {}
  for (const x of l) { const q = M.lookFor(x), name = x.name, r = q.length > 1 ? await ask('search', { q, cook: 1 }).catch(() => null) : null, f = M.pickFood(r, q); delete x.wait; if (!loadErr) x.tried = 1; if (f && !x.k && !x.f && x.name === name) x.f = f; }
  if (db.draft === d) { keep(); if (S.view === 'fix' && !['lr', 'lg', 'lf', 'la'].includes(document.activeElement?.id) && !document.activeElement?.dataset?.d) redraw(); else later = true; }
}
let later = false; // a redraw that waits until nobody is typing
function readDraft() {
  const d = db.draft; if (d.text?.trim()) { const p = M.readPost(base, d.text); Object.assign(d, { t: p.t, n: p.n, min: p.min, m: p.m, said: p.said, lines: p.lines, steps: p.steps.join('\n') }); } else Object.assign(d, { t: '', n: null, min: null, m: [guessMeal()], lines: [], steps: '' });
  S.ln = null; keep(); history.replaceState(null, '', '#fix'); route(); lookUp();
}
let lft; function lineSearch(q) {
  clearTimeout(lft); lft = setTimeout(async () => {
    const el = $('#lfr'); if (!el) return; if (q.trim().length < 2) { el.innerHTML = ''; return; } const own = M.suggest(base, q), r = await ask('search', { q }).catch(() => ({ plain: [], brands: [] })); if ($('#lf')?.value !== q) return;
    S.lf = [...own.map(k => ({ k, n: M.foodOf(base, k).n, c: M.foodOf(base, k).per[0] })), ...[...r.plain.slice(0, 5), ...r.brands.slice(0, 10)].filter(f => f.per.cal != null).map(f => ({ f, n: f.name + (f.brand ? ` (${f.brand})` : ''), c: f.per.cal }))];
    $('#lfr').innerHTML = S.lf.map((x, i) => `<button class="res lt" data-a="lnfood" data-i="${i}"><span class="grow"><span class="b8">${esc(x.n)}</span><span class="sm" style="display:block">${n0(x.c)} calories in 100 ${x.f?.unit === 'ml' ? 'ml' : 'g'}</span></span></button>`).join('') || '<p>No match. Try fewer words.</p>';
  }, 180);
}
const cur = () => db.draft.lines[S.ln], lineDone = () => { S.ln = null; keep(); redraw(); };
function saveMine() {
  const d = db.draft, link = d.link ? M.link(d.link) : ''; if (!d.t?.trim()) return toast('Give it a name first'); if (!(+d.n >= 1 && +d.n <= 60)) { $('#dn')?.focus(); return toast('How many does it serve? The nutrition depends on it.'); }
  if (!d.lines.length) return toast('Add at least one ingredient'); if (!d.m.length) return toast('Pick a meal it’s good for'); if (d.link && !link) return toast('That link doesn’t look right');
  const lines = d.lines.map(({ wait, tried, img, ...l }) => l), id = d.id || 'my-' + Date.now().toString(36), r = { id, v: Date.now().toString(36), t: d.t.trim(), link, m: MEALS.map(x => x[0]).filter(m => d.m.includes(m)), min: +d.min > 0 ? Math.round(+d.min) : null, n: Math.round(+d.n), kids: !!d.kids, said: d.said || null, lines, steps: d.steps.split('\n').map(x => x.trim()).filter(Boolean), ...(d.book && bookOf(d.book) ? { book: d.book, page: String(d.page || '').trim(), ...(d.src != null ? { src: d.src } : {}), ...(d.at ? { at: d.at } : {}) } : {}) };
  const old = structuredClone({ mine: db.mine, draft: d }); db.mine = db.mine.some(x => x.id === id) ? db.mine.map(x => x.id === id ? r : x) : [r, ...db.mine]; db.draft = null; if (!save()) { Object.assign(db, old); return toast('This phone is out of space, so that wasn’t saved'); }
  navigator.storage?.persist?.(); remix(); S.rid = id; S.serves = onList(id)?.n || 0; if (d.id) history.back(); else { history.replaceState(null, '', '#recipe/' + id); route(); } toast(`Saved to ${r.book ? bookOf(r.book).t : 'My recipes'}`);
}

// ---- Kitchen
const nameOf = k => book.ing[k].n, low = k => { const n = nameOf(k).split(',')[0]; return /^(Brussels|Dijon|Greek|Italian|Medjool|Monterey|Parmesan|Swiss|Worcestershire)/.test(n) ? n : n[0].toLowerCase() + n.slice(1); };
const waitBook = () => bookErr ? '<p>The recipes didn’t load. Check your connection.</p><button class="big yel" data-a="rebook">Try again</button>' : '<p>Getting the recipes…</p>';
// Foods are in db.kit by key. Anything else, or a kind of food ("Spaghetti", which counts as pasta), is in db.kown under the name it was given. db.at remembers what was moved.
const onHand = () => [...new Set([...db.kit, ...db.kown.map(x => x.k).filter(k => k && book?.ing[k])])];
const placeOf = k => db.at[k] || K.place(book, k), brief = k => nameOf(k).split(',')[0];
const inKit = () => [...db.kit.filter(k => book.ing[k]).map(k => ({ id: k, key: true, k, t: brief(k), full: nameOf(k), p: placeOf(k) })), ...db.kown.map(x => ({ ...x, full: x.t }))];
const keepKit = () => { const old = structuredClone({ kit: db.kit, kown: db.kown, at: db.at, list: db.list, heard: db.heard }); return () => { Object.assign(db, old); }; };
const setAt = (k, p) => { if (p === K.place(book, k)) delete db.at[k]; else db.at[k] = p; };
/** Puts things in the Kitchen. x: { id, key, k, t, p } with p empty for "where it usually goes". */
function stow(xs) {
  for (const x of xs) if (x.key) { if (!db.kit.includes(x.k)) db.kit.push(x.k); if (x.p) setAt(x.k, x.p); }
    else { const old = db.kown.find(y => y.id === x.id), p = x.p || old?.p || db.at[x.id] || (x.k ? K.place(book, x.k) : 'pantry'); db.kown = [...db.kown.filter(y => y !== old), { id: x.id, t: x.t, p, ...(x.k ? { k: x.k } : {}) }]; }
}
const lowT = x => x.key ? low(x.k) : /^[A-Z][a-z]/.test(x.t) ? x.t[0].toLowerCase() + x.t.slice(1) : x.t;
const added = xs => xs.length > 4 ? `Added ${xs.length} things` : 'Added ' + R.list(xs.map(lowT));
const spots = (p, a) => `<div class="seg" role="group" aria-label="Where it goes">${K.PLACES.map(([k, t]) => `<button type="button" data-${a}="${k}" aria-pressed="${p === k}">${t}</button>`).join('')}</div>`;
function kitchen() {
  if (!book) return `<header class="r"><h1>What have you got?</h1></header><main>${waitBook()}</main>`; const all = inKit().reverse();
  const chip = x => `<button class="pill chip" style="background:#fff" data-a="unhave" data-id="${esc(x.id)}" aria-label="Used up ${esc(x.full)}"><span class="cut">${esc(x.t)}</span>${ic('x', 16)}</button>`;
  return `<header class="r"><h1>What have you got?</h1><form class="box" style="margin:14px 0 12px" data-f="kitchen">${ic('plus')}<label class="vh" for="kq">Add something</label><input id="kq" enterkeyhint="done" autocomplete="off" autocapitalize="off" placeholder="Type something you have"></form>
  <div id="ks" class="chips"></div><div class="row"><button class="big yel" data-a="say">${ic('mic', 22)}Say a list</button><button class="big yel" data-a="stock">${ic('check', 20, 3)}Check off</button></div></header>
  <main>${K.PLACES.map(([p, t, c]) => { const l = all.filter(x => x.p === p), open = S.kall === p, few = open || l.length < 13 ? l : l.slice(0, 10); return `<section class="aisle" data-place="${p}" style="background:${c}"><h2>${t}${l.length ? ` <span class="sm b7">${l.length}</span>` : ''}</h2>${l.length ? `<div class="chips">${few.map(chip).join('')}${l.length > 12 ? `<button class="pill dark chip" data-a="kall" data-p="${p}">${open ? 'Show fewer' : `Show all ${l.length}`}</button>` : ''}</div>` : '<p class="sm">Nothing here yet</p>'}</section>`; }).join('')}
  <h2>What you can make</h2>${book.recipes.length ? `<div class="tags" role="group" aria-label="Show">${[['all', 'All'], ['meals', 'Meals'], ['snacks', 'Snacks'], ['quick', 'Quick']].map(([k, t]) => `<button class="pill" data-a="kshow" data-k="${k}" aria-pressed="${S.kshow === k}">${t}</button>`).join('')}</div>${kitchenIdeas()}` : '<p>Add recipes to your cookbooks, and Big Dill shows which ones you can make with what you have.</p><button class="big yel" data-a="tab" data-v="meals">Open cookbooks</button>'}</main>`;
}
function kitchenIdeas() {
  const a = avoid(), x = K.ideas({ ...book, recipes: book.recipes.filter(r => !r.dup) }, onHand(), { show: S.kshow, avoid: a });
  const sub = m => (m.miss.length ? m.miss.length < 4 ? 'Missing ' + R.list(m.miss.map(low)) : `Has ${m.have} of ${m.total} things you need` : 'You have everything') + (m.swaps.length ? `. Swap in your ${R.list(m.swaps.map(s => low(s[1])))}` : '');
  const row = c => m => `<button class="res pick" data-a="recipe" data-id="${m.r.id}">${pic(m.r.pic, 76, art)}<span class="grow col" style="gap:5px"><h3>${esc(m.r.t)}</h3><span class="sm">${esc(sub(m))}</span>${R.risk(m.r, a) === 'check' ? '<span class="chk" style="align-self:flex-start">Check labels for allergies</span>' : ''}${bar(m.have, m.total, c)}</span></button>`;
  const part = (t, l, c, n) => l.length ? `<h2>${t}</h2>${l.slice(0, n).map(row(c)).join('')}` : '', most = 12 + S.more, start = x.ready.length + x.almost.length < 5 ? x.start.slice(0, 8) : [];
  return (part('Ready to make', x.ready, 'var(--g)', most) + part('Almost there', x.almost, 'var(--y)', most) + part('A good start', start, 'var(--b)', 8) || `<p>${onHand().length > 2 ? 'Nothing matches yet. Add a few more things, like meat, vegetables or eggs.' : 'Add what you have, and see what you can make.'}</p>`) +
    (Math.max(x.ready.length, x.almost.length) > most ? '<button class="big lt" data-a="kmore">Show more</button>' : '') + (x.hid ? `<p class="sm mut">${x.hid} more ${x.hid === 1 ? 'recipe is' : 'recipes are'} hidden by your allergy filter.</p>` : '') + (x.ready.length ? '<p class="sm mut">Big Dill knows what you have, not how much, so check the amounts before you start.</p>' : '');
}
/** Used up, or in the wrong place. */
function kitSheet(id) {
  const x = inKit().find(y => y.id === id); if (!x) return;
  sheet(`Used up your ${lowT(x)}?`, '', [['Add to shopping list', 'yel', () => { usedUp(x, true); }], ['Just remove it', 'lt', () => { usedUp(x); }], ['Keep it', 'lt']], `<div class="col" style="gap:6px"><span class="b8">Kept in</span>${spots(x.p, 'mv')}</div>`);
  $('#sheet').querySelectorAll('[data-mv]').forEach(b => b.onclick = () => { closeSheet(); const p = b.dataset.mv; if (p === x.p) return; const undo = keepKit(); if (x.key) setAt(x.k, p); else { db.kown.find(y => y.id === id).p = p; db.at[id] = p; } commit(`Moved ${lowT(x)} to the ${p}`, undo); redraw(); });
}
/** Takes something out of the Kitchen, and puts it on the list if it should be bought again. */
function usedUp(x, buy) {
  const undo = keepKit();
  if (x.key) { db.kit = db.kit.filter(k => k !== x.k); db.list.again = [...(db.list.again || []).filter(k => k !== x.k), ...(buy ? [x.k] : [])]; if (buy) forget(x.k); }
  else { db.kown = db.kown.filter(y => y.id !== x.id); const same = o => o.t.toLowerCase() === x.t.toLowerCase(); if (buy) { db.list.own = [...db.list.own.filter(o => !same(o)), { id: 'x' + Date.now().toString(36), t: x.t, got: false, kit: { id: x.id, t: x.t, p: x.p, ...(x.k ? { k: x.k } : {}) } }]; forget(ownKey(x.t)); } else db.list.own = db.list.own.filter(o => !(same(o) && o.kit)); }
  commit(buy ? `${x.t} ${/[^s]s$/.test(x.t) ? 'are' : 'is'} on your shopping list` : `Removed ${lowT(x)}`, undo); redraw();
}
/** Something from the Kitchen that was on the list is bought (or not after all). */
const ownGot = (o, got) => { o.got = got; if (!o.kit) return; if (got) stow([o.kit]); else db.kown = db.kown.filter(y => y.id !== o.kit.id); };
const forget = k => { if (db.list.sent) delete db.list.sent[k]; }; // so Walmart offers it again
function drawKs() { const q = $('#kq').value; $('#ks').innerHTML = K.suggest(book, q, db.kit).map(k => `<button class="pill dark chip" data-a="have" data-k="${esc(k)}">${ic('plus', 16, 3)}${esc(nameOf(k))}</button>`).join(''); }
function typed(text) {
  let xs = K.hear(book, text); if (!xs.length) return toast('Type something you have, like eggs');
  if (xs.length === 1 && xs[0].ask) { const k = K.suggest(book, text, db.kit)[0]; if (k) xs = [{ id: k, key: true, k, t: brief(k), p: xs[0].p }]; }
  const undo = keepKit(); stow(xs); commit(added(xs), undo); redraw(); $('#kq').focus({ preventScroll: true });
}
function stock() {
  if (!book) return `<header class="r">${top('Your kitchen')}</header><main>${waitBook()}</main>`; const p = S.kp ||= 'fridge';
  // Meat and bread are often frozen, so the freezer offers them too
  const fits = k => K.place(book, k) === p || db.kit.includes(k) && placeOf(k) === p || p === 'freezer' && ['Meat and fish', 'Bakery'].includes(book.ing[k].a);
  return `<header class="r">${top('Your kitchen')}<p class="b7" style="margin:10px 0">Tap everything you have.</p><div class="seg" role="group" aria-label="Place">${K.PLACES.map(([k, t]) => `<button data-a="kplace" data-p="${k}" aria-pressed="${p === k}">${t}</button>`).join('')}</div></header><main>${p === 'pantry' ? '<button class="big yel" data-a="basics">Add common basics</button>' : ''}
  ${K.AISLES.map(([a]) => [a, Object.keys(book.ing).filter(k => book.ing[k].a === a && fits(k))]).filter(x => x[1].length).map(([a, l]) => `<h2>${a}</h2><div class="chips">${l.sort((x, y) => nameOf(x).localeCompare(nameOf(y))).map(k => `<button class="pill chip pickme" data-a="stockset" data-k="${esc(k)}" aria-pressed="${db.kit.includes(k) && placeOf(k) === p}">${esc(K.shopName(nameOf(k)))}</button>`).join('')}</div>`).join('')}</main><div class="foot"><button class="big" data-a="back">Done</button></div>`;
}

// ---- Say a list. The text box is what counts: talking fills it in, and it can be typed or corrected.
const sayS = () => S.say ||= { text: db.heard || '', at: {}, out: {} };
const heardNow = () => { const s = sayS(); return book && s.text.trim() ? K.hear(book, s.text).map(x => ({ ...x, p: s.at[x.id] || x.p || (x.key ? placeOf(x.k) : db.at[x.id] || (x.k ? K.place(book, x.k) : 'pantry')) })).filter(x => !s.out[x.id]) : []; };
function say() {
  if (!book) return `<header class="r">${top('Say a list')}</header><main>${waitBook()}</main>`;
  return `<header class="r">${top('Say a list')}<button class="big yel" id="talk" data-a="talk" style="margin:14px 0 12px"></button><label class="fld"><span>What Big Dill heard</span><textarea id="st" rows="3" autocapitalize="off" placeholder="Milk, eggs and butter. In the freezer, peas and chicken. In the pantry, rice.">${esc(sayS().text)}</textarea></label></header>
  <main id="sg" aria-live="polite"></main><div class="foot" id="sf"></div>`;
}
function drawSay() {
  if (S.view !== 'say' || !$('#sg')) return; const xs = heardNow(), b = $('#talk'), on = !!ears; b.classList.toggle('live', on); b.setAttribute('aria-pressed', on); b.innerHTML = on ? `${ic('mic', 22)}Listening. Tap to stop` : `${ic('mic', 22)}${sayS().text ? 'Keep talking' : 'Start talking'}`;
  $('#sg').innerHTML = xs.length ? K.PLACES.map(([p, t, c]) => { const l = xs.filter(x => x.p === p); return l.length ? `<section class="aisle" data-place="${p}" style="background:${c}"><h2>${t}</h2><div class="chips">${l.map(x => `<button class="pill chip ${x.ask ? 'new' : ''}" style="background:#fff" data-a="saychip" data-id="${esc(x.id)}"><span class="cut">${esc(x.t)}</span></button>`).join('')}</div></section>` : ''; }).join('') + `<p class="sm mut">Tap one to move it or leave it out.${xs.some(x => x.ask) ? ' Dashed ones aren’t in the food list. They still get added.' : ''}</p>` : `<p>Name everything you have, in any order. Say “in the freezer” or “in the pantry” to pick the place, or let Big Dill sort it.</p>${navigator.onLine ? '' : '<p class="note">You’re offline. Type your list, or use the microphone on your keyboard.</p>'}`;
  $('#sf').innerHTML = xs.length ? `<button class="big" data-a="sayadd">Add ${xs.length} item${xs.length === 1 ? '' : 's'}</button>` : '';
}
function saySheet(id) {
  const x = heardNow().find(y => y.id === id); if (!x) return;
  sheet(x.t, '', [['Leave it out', 'yel', () => { sayS().out[id] = 1; drawSay(); }], ['Cancel', 'lt']], `<div class="col" style="gap:6px"><span class="b8">Goes in</span>${spots(x.p, 'mv')}</div>`);
  $('#sheet').querySelectorAll('[data-mv]').forEach(b => b.onclick = () => { closeSheet(); sayS().at[id] = b.dataset.mv; drawSay(); });
}
let ears = null; // { rec, before, quiet }
const hush = () => { if (!ears) return; const e = ears; ears = null; e.stop = true; clearTimeout(e.t); try { e.rec.stop(); } catch {} db.heard = sayS().text; save(); drawSay(); };
/** Phones hand back speech in pieces, and some repeat everything so far in each piece. */
const joined = parts => { const l = []; for (const p of parts.map(x => x.trim()).filter(Boolean)) { const a = l.at(-1)?.toLowerCase(), b = p.toLowerCase(); if (a && (b === a || b.startsWith(a + ' '))) l[l.length - 1] = p; else if (!(a && a.startsWith(b + ' '))) l.push(p); } return l.join(', '); };
function talk() {
  if (ears) return hush(); const Rec = window.SpeechRecognition || window.webkitSpeechRecognition, no = t => { $('#st')?.focus(); toast(t); };
  if (!Rec) return no('Voice needs Chrome. You can type here, or use the microphone on your keyboard.'); if (!navigator.onLine) return no('Voice needs the internet. Try the microphone on your keyboard.');
  const me = ears = { quiet: 0 };
  const start = () => {
    const rec = me.rec = new Rec(); let err = '', got = false; me.before = sayS().text.trim().replace(/[,\s]+$/, ''); rec.lang = 'en-US'; rec.continuous = true; rec.interimResults = true;
    rec.onresult = e => { if (me.rec !== rec || me.typed) return; const t = joined([...e.results].map(r => r[0].transcript)); if (!t) return; got = true; sayS().text = (me.before ? me.before + ', ' : '') + t; const b = $('#st'); if (b) { b.value = sayS().text; b.scrollTop = b.scrollHeight; } drawSay(); };
    rec.onerror = e => err = e.error;
    rec.onend = () => { db.heard = sayS().text; save(); if (me.stop || ears !== me) return; me.quiet = got ? 0 : me.quiet + 1;
      if (err && !['no-speech', 'aborted'].includes(err)) { hush(); return no(err === 'network' ? 'Voice needs the internet. Try the microphone on your keyboard.' : err === 'not-allowed' ? 'Allow the microphone in Chrome’s site settings to use voice' : 'Voice stopped. Tap to try again.'); }
      if (me.quiet > 2) return hush(); me.t = setTimeout(start, 120); };
    try { rec.start(); } catch { hush(); toast('Voice didn’t start. Try again.'); }
  };
  start(); drawSay();
}
document.addEventListener('visibilitychange', () => document.hidden && hush());

// ---- Shopping list
const onList = id => db.list.meals.find(m => m.id === id);
function setList(f, msg) { const undo = keepKit(), y = scrollY; f(db.list); commit(msg, msg && undo); draw(); scrollTo(0, y); }
const things = n => `${n} thing${n === 1 ? '' : 's'}`;
const toBuy = () => { const all = K.shopping(book, db.list.meals, db.list.again); return { need: all.filter(x => !onHand().includes(x.k)), have: all.filter(x => onHand().includes(x.k)), own: db.list.own.filter(x => !x.got), got: db.list.own.filter(x => x.got) }; };
function shop() {
  if (!book) return `<header><h1>Shopping list</h1></header><main>${waitBook()}</main>`;
  const ms = db.list.meals.map(m => ({ ...m, r: book.recipes.find(r => r.id === m.id) })).filter(m => m.r), { need, have, own, got } = toBuy(), n = need.length + own.length;
  const li = (id, name, qty, on, a, hint = '') => `<label class="item ${on ? '' : 'off'}"><input type="checkbox" ${on ? 'checked' : ''} data-c="${a}" data-id="${esc(id)}"><span class="grow"><span class="b7">${esc(name)}</span>${hint ? `<span class="sm" style="display:block">${esc(hint)}</span>` : ''}</span><span class="qt">${esc(qty)}</span></label>`;
  const grp = (t, c, l) => l ? `<section class="aisle" style="background:${c}"><h2>${t}</h2>${l}</section>` : '';
  return `<header><h1>Shopping list</h1><p class="b7" style="margin-top:3px">${ms.length ? db.list.again?.length ? `${n ? things(n) : 'Nothing'} to buy` : `${n ? things(n) : 'Nothing'} to buy for ${ms.length} meal${ms.length === 1 ? '' : 's'}` : n ? things(n) + ' to buy' : 'Pick some meals to get started'}</p>
  ${ms.length ? `<div class="tags" style="margin-top:12px;gap:10px">${ms.map(m => `<div class="lm"><button data-a="recipe" data-id="${m.id}">${pic(m.r.pic, 76, art)}<span class="sm b8 nm">${esc(m.r.t)}</span><span class="sm">Serves ${m.n}</span></button><button class="rnd" data-a="unlist" data-id="${m.id}" aria-label="Take ${esc(m.r.t)} off the list">${ic('x', 18, 3)}</button></div>`).join('')}</div>` : ''}</header>
  <main><form class="box" data-f="own">${ic('plus')}<label class="vh" for="lq">Add something else</label><input id="lq" enterkeyhint="done" autocomplete="off" maxlength="60" placeholder="Add anything else"></form>
  ${ms.length || need.length ? '' : '<p>Open a recipe and tap “Add to list”. Everything it needs shows up here, added together.</p><button class="big yel" data-a="tab" data-v="meals">Open cookbooks</button>'}
  ${need.length ? '<p class="sm mut">Untick what you already have or pick up. It goes into your Kitchen.</p>' : ''}
  ${K.AISLES.map(([a, c]) => grp(a, c, need.filter(x => x.a === a).map(x => { const s = K.standIn(x.k, onHand()); return li(x.k, x.n, x.qty, true, 'k', s ? `Or use your ${low(s)}` : x.from.length ? '' : 'Used up'); }).join('') + (a === 'Other' ? own.map(x => li(x.id, x.t, '', true, 'o')).join('') : ''))).join('')}
  ${n ? `<div class="row"><button class="big lt" data-a="sendlist">Send list</button><button class="big lt" data-a="bought">I got it all</button></div><button class="big yel" data-a="walmart">${ic('cart')}Shop ${n} item${n === 1 ? '' : 's'} at Walmart</button>` : ''}
  ${grp('Already have', '#fff', have.map(x => li(x.k, x.n, x.qty, false, 'k')).join('') + got.map(x => li(x.id, x.t, '', false, 'o')).join(''))}
  ${ms.length || own.length || got.length || need.length || have.length ? '<button class="big lt" data-a="newlist">Start a new list</button>' : ''}</main>`;
}
// ---- Walmart: pick a product once per item, then fill the cart in one tap
const ownKey = t => 'own:' + t.toLowerCase().trim();
function wmItems() {
  const { need, own } = toBuy(), L = db.list;
  return [...need.map(x => ({ ...x, ing: book.ing[x.k] })), ...own.map(x => ({ k: ownKey(x.t), n: x.t, qty: '' }))].filter((x, i, a) => a.findIndex(y => y.k === x.k) === i).map(x => {
    const p = db.wm.items[x.k], auto = p && x.ing && x.g ? W.packs(x.g, W.packGrams(p.name, x.ing)) : null; return { ...x, p, auto, q: L.q?.[x.k] || auto || 1, sent: !!p && L.sent?.[x.k] === p.id };
  });
}
function walmart() {
  if (!book) return `<header class="b">${top('Shop at Walmart')}</header><main>${waitBook()}</main>`;
  const all = wmItems(), got = S.shared, find = all.filter(x => !x.p), set = all.filter(x => x.p && !x.sent), sent = all.filter(x => x.sent), wait = db.wm.wait;
  if (got) return `<header class="b">${top('Which item is this?', 'wmskip')}<p class="b7" style="margin-top:10px">${esc(got.name)}</p></header><main>${all.length ? [...find, ...all.filter(x => x.p)].map(x => `<button class="res" data-a="wmis" data-k="${esc(x.k)}"><span class="grow"><span class="b8">${esc(x.n)}</span>${x.p ? `<span class="sm" style="display:block">Now: ${esc(x.p.name)}</span>` : ''}</span>${esc(x.qty)}</button>`).join('') : '<p>Your shopping list is empty, so there’s nothing to match this to.</p>'}<button class="big lt" data-a="wmskip">Skip this one</button></main>`;
  const need = x => x.qty ? `Need ${esc(x.qty)}` : '';
  const card = x => `<div class="card wm"><div class="row"><span class="grow"><h3>${esc(x.n)}</h3><button class="sm lk" data-a="wmpage" data-id="${x.p.id}">${esc(x.p.name)}</button></span><button class="pill lt" data-a="wmfind" data-k="${esc(x.k)}">Change</button></div>
    <div class="row"><span class="sm b7 grow">${need(x)}${x.ing && x.qty && !x.auto && !db.list.q?.[x.k] ? `${x.qty ? '. ' : ''}Check how many` : ''}</span><button class="rnd lt" data-a="wmq" data-k="${esc(x.k)}" data-n="-1" aria-label="Fewer">${ic('minus')}</button><b class="d" style="font-size:20px;min-width:26px;text-align:center">${x.q}</b><button class="rnd lt" data-a="wmq" data-k="${esc(x.k)}" data-n="1" aria-label="More">${ic('plus')}</button></div>${wait === x.k ? help(x) : ''}</div>`;
  const help = x => `<div class="note"><p>In Walmart, open the one you want, tap <b>Share</b>, then <b>Big Dill</b>. Or copy its link and paste it here.</p><form class="box" style="margin-top:10px" data-f="wmlink"><label class="vh" for="wl">Walmart product link</label><input id="wl" autocomplete="off" inputmode="url" placeholder="Paste link"><button class="pill dark">Save</button></form></div>`;
  return `<header class="b">${top('Shop at Walmart')}<p class="b7" style="margin-top:10px">${find.length ? 'Pick a product for each item. Big Dill remembers it for next time.' : all.length ? 'Every item has a product.' : 'Nothing left to buy.'}</p></header><main>
  ${S.asked ? `<div class="note col"><h3>Did everything land in your cart?</h3><div class="row"><button class="big" data-a="wmyes">Yes</button><button class="big yel" data-a="wmno">No</button></div></div>` : ''}
  ${S.trouble ? `<div class="note warn col"><p>One product Walmart can’t sell you right now can stop the whole cart. Check your cart first, then add these one at a time to find it.</p>${set.map(x => `<button class="big yel" data-a="wmone" data-k="${esc(x.k)}">Add ${esc(x.n)}</button>`).join('')}<button class="big lt" data-a="wmcopy">Copy the cart link</button></div>` : ''}
  ${set.length && !S.trouble ? `<button class="big yel" data-a="wmsend">${ic('cart')}Add ${set.length} to Walmart cart</button><p class="sm mut">This adds to what’s already in your cart. Check sizes and prices there before you pay.</p>` : ''}
  ${find.length ? `<h2>Pick a product</h2>${find.map(x => `<div class="card wm"><div class="row"><span class="grow"><h3>${esc(x.n)}</h3><span class="sm">${need(x)}</span></span><button class="pill dark" data-a="wmfind" data-k="${esc(x.k)}">Find</button></div>${wait === x.k ? help(x) : ''}</div>`).join('')}` : ''}
  ${set.length ? `<h2>Ready for your cart</h2>${set.map(card).join('')}` : ''}
  ${sent.length ? `<h2>Sent to Walmart</h2><div class="card">${sent.map(x => `<div class="nut" style="padding:6px 0"><span>${esc(x.n)}</span><b>${x.q}</b></div>`).join('')}</div><button class="big lt" data-a="wmagain">Send these again</button>` : ''}</main>`;
}
function wmSave(k, p) {
  const old = structuredClone(db.wm), q = structuredClone(db.list.q), x = wmItems().find(i => i.k === k); db.wm.items[k] = p; db.wm.wait = ''; if (db.list.q) delete db.list.q[k];
  S.shared = null; commit(`Saved for ${x ? x.n.split(',')[0].toLowerCase() : 'your list'}`, () => { db.wm = old; db.list.q = q; }); draw(); scrollTo(0, 0);
}
function wmGot(text, title) {
  const p = W.product(text, title); if (!p) return toast(/walmart/i.test(text) ? 'That link doesn’t show the product number. Open the product in Chrome and share it from there.' : 'That isn’t a Walmart product link');
  if (db.wm.wait && book && wmItems().some(x => x.k === db.wm.wait)) return wmSave(db.wm.wait, p); S.shared = p; draw(); scrollTo(0, 0);
}
const redraw = () => { const y = scrollY; draw(); scrollTo(0, y); };
const WEB = new Set(['wmfind', 'wmpage', 'wmsend', 'wmone']); // taps that open Walmart
const leave = url => window.open(url, '_blank', 'noopener');
function wmSend(xs) { if (!xs.length) return; leave(W.cartUrl(xs.map(x => ({ id: x.p.id, q: x.q })))); db.list.sent = { ...db.list.sent, ...Object.fromEntries(xs.map(x => [x.k, x.p.id])) }; S.last = xs.map(x => x.k); commit(); }
app.addEventListener('change', e => {
  const t = e.target; if (later && S.view === 'fix' && !['lr', 'lg'].includes(t.id)) { later = false; setTimeout(redraw); }
  if (t.id === 'lr' && t.value.trim()) { const l = cur(), n = M.line(base, t.value), same = n.name === l.name; if (same && (l.k || l.f)) { delete n.k; delete n.ask; for (const k of ['k', 'f', 'ask', 'skip']) if (l[k]) n[k] = l[k]; } db.draft.lines[S.ln] = n; keep(); redraw(); lookUp(); return; }
  if (t.id === 'lg') { const g = num(t.value), l = cur(); if (g > 0 && g < 20000) l.own = g; else delete l.own; delete l.skip; keep(); redraw(); return; }
  const c = t.dataset.c, id = t.dataset.id; if (!c) return; const on = e.target.checked;
  if (c === 'k') setList(() => { db.kit = on ? db.kit.filter(k => k !== id) : [...db.kit, id]; if (on) db.kown = db.kown.filter(x => x.k !== id); }, on ? `${nameOf(id).split(',')[0]} is back on your list` : `${nameOf(id).split(',')[0]} is in your Kitchen`);
  else setList(l => ownGot(l.own.find(x => x.id === id), !on));
});

// ---- actions
const A = {
  openbook: d => { S.ys[S.view] = scrollY; go('book/' + d.id); }, newbook: () => { S.ys[S.view] = scrollY; go('editbook'); }, editbook: d => go('editbook/' + d.id), importbook: () => importBook(), readbook: async d => { if (d.t) { const i = ((await shelfFile.get(d.id).catch(() => null)) || []).findIndex(x => Fam.sameName(x.t, d.t)); d = { id: d.id, ...(i >= 0 ? { i: String(i) } : {}) }; if (i < 0) toast('Couldn’t find that recipe’s page, so here’s the book'); } if (!bookOf(d.id)?.kept) return askFile(d.id, d.i ? { rec: +d.i } : {}); S.ys[S.view] = scrollY; S.rs = d.at ? { page: +d.at } : d.i ? { rec: +d.i } : null; go('read/' + d.id); }, bookfile: d => attach(d.id), stopimp: () => { if (S.imp) S.imp.go = false; }, delbook: delBook,
  pickcat: d => { readBook(); S.bf.cat = S.bf.cat === d.t ? '' : d.t; redraw(); }, newcat: () => askCat('New category', '', t => { readBook(); S.bf.cat = t; redraw(); }), nocover: () => { readBook(); S.bf.pic = ''; redraw(); },
  cat: ({ t }) => askCat('Change category', t, n => { const old = structuredClone({ books: db.books, cats: db.cats }); shelfBooks().forEach(b => { if (b.cat === t) b.cat = n; }); db.cats = [...new Set(db.cats.map(c => c === t ? n : c))]; commit('Category renamed', () => Object.assign(db, old)); redraw(); }, [['Remove category', 'yel', () => { const old = structuredClone({ books: db.books, cats: db.cats }); shelfBooks().forEach(b => { if (b.cat === t) b.cat = ''; }); db.cats = db.cats.filter(c => c !== t); commit('Category removed. The books are still here.', () => Object.assign(db, old)); redraw(); }]]),
  coverpic: async () => { const [f] = await pick('image/*'); if (!f || !S.bf) return; let i; try { i = await createImageBitmap(f); } catch { return toast('That picture wouldn’t open. Try a JPG or a new photo.'); } readBook(); S.bf.pic = cut(i, 240, 320, undefined, .7); redraw(); },
  addfound: d => { S.ys.book = scrollY; addFrom(S.fl[d.i], S.bid, +d.i); }, morefound: () => { S.fm += 40; drawFl(); },
  scanpage: d => { S.ys[S.view] = scrollY; setDraft({ book: d.id || '' }, 'Started a new recipe'); S.snap = null; go('snap'); }, nextpage: () => { S.snap = null; go('snap'); }, takepic: async () => nextPic(await pick('image/*', { cam: true })), choosepic: async () => nextPic(await pick('image/*', { many: true })), resnap: () => { S.snap = { q: [] }; draw(); }, readpic: readPic, turn: () => { const s = S.snap; Object.assign(s, { img: turned(s.img, 90), view: null, drawn: false, crop: [0, 0, 1, 1] }); redraw(); },
  mine: () => { S.ys[S.view] = scrollY; go('mine'); }, newmine: d => { setDraft(d.id ? { book: d.id } : null, 'Started a new recipe'); go('post'); }, resume: () => { S.ys[S.view] = scrollY; go(db.draft?.lines ? 'fix' : 'post'); }, dropdraft: () => { const old = db.draft; db.draft = null; commit('Thrown away', () => { db.draft = old; }); draw(); },
  paste: async () => { try { const t = await navigator.clipboard.readText(); if (!t.trim()) return toast('Nothing copied yet'); const link = M.link(t), only = link && t.replace(/https?:\/\/\S+/g, '').trim().length < 20; if (only) $('#pl').value = link; else { $('#pt').value = t.trim(); if (link && !$('#pl').value) $('#pl').value = link; } db.draft = { ...db.draft, link: $('#pl').value, text: $('#pt').value }; keep(); $('#igp').dataset.link = M.link($('#pl').value); fillPost(); } catch { toast('Hold your finger on the box and tap Paste'); } },
  editmine: () => { const r = db.mine.find(x => x.id === S.rid); if (!r) return; setDraft({ ...structuredClone(r), steps: r.steps.join('\n') }, db.draft?.id === r.id ? '' : 'Opened to change'); go('fix'); },
  dkids: () => { db.draft.kids = !db.draft.kids; keep(); redraw(); }, dmeal: d => { const x = db.draft; x.m = x.m.includes(d.m) ? x.m.filter(m => m !== d.m) : [...x.m, d.m]; keep(); redraw(); }, savemine: saveMine,
  delmine: () => { const id = db.draft.id, old = structuredClone({ mine: db.mine, saved: db.saved, list: db.list }); db.mine = db.mine.filter(r => r.id !== id); db.saved = db.saved.filter(x => x !== id); db.list.meals = db.list.meals.filter(m => m.id !== id); db.draft = null; remix(); history.replaceState(null, '', '#mine'); route(); commit('Recipe deleted', () => { Object.assign(db, old); remix(); }); },
  ln: d => { S.ln = S.ln === +d.i ? null : +d.i; redraw(); }, lnyes: () => { delete cur().ask; delete cur().chk; lineDone(); }, lnskip: () => { const l = cur(); l.skip ? delete l.skip : l.skip = 1; lineDone(); }, lndel: () => { const i = S.ln, [l] = db.draft.lines.splice(i, 1), d = db.draft; lineDone(); toast('Removed', () => d.lines.splice(i, 0, l)); },
  lnfood: d => { const l = cur(), x = S.lf[d.i]; for (const k of ['k', 'f', 'ask', 'skip', 'own', 'ck']) delete l[k]; if (x.k) l.k = x.k; else l.f = x.f; if (M.grams(base, l)) lineDone(); else { keep(); redraw(); $('#lg')?.focus(); } },
  back, tab: d => go(d.v), now: () => { S.day = dayKey(); draw(); }, day: d => { S.day = d.d; draw(); }, week: d => { S.day = shift(S.day, +d.n); draw(); },
  add: d => go('add', { meal: d.m || (S.view === 'meal' ? S.meal : guessMeal()), q: '', res: null, preset: null, open: null, tick: [] }), meal: d => go('meal', { meal: d.m }), close: () => home(),
  setmeal: d => { S.meal = d.m; app.querySelectorAll('[data-a=setmeal]').forEach(b => b.setAttribute('aria-pressed', b.dataset.m === d.m)); },
  clear: () => { S.q = ''; S.res = null; S.preset = null; $('#q').value = ''; $('#clr').style.visibility = 'hidden'; drawResults(); $('#q').focus(); },
  mic, scan, retry: () => { loadFoods(); drawProgress(); drawOffline(); }, open: d => { S.ys[S.view] = scrollY; openFood(d.s === 'm' ? S.menu.l[d.i] : shown[d.i]); }, custom: () => go('custom', { cust: null }),
  edit: d => { const e = entries().find(x => x.id === d.id); if (e) openFood(db.foods[e.k], e); },
  step: d => { const p = N.portions(S.food)[S.pick.i], by = /^(g|ml)$/.test(p.t) ? 10 : 0.5, q = N.parseQty(S.pick.q) || 0; S.pick.q = String(Math.max(by, Math.round((q + d.n * by) * 100) / 100)); $('#qty').value = S.pick.q; drawFood(); },
  places: () => go('places', { plq: '' }), place: d => { S.ys[S.view] = scrollY; go('place', { chain: d.b, mq: '', tick: [] }); }, addtray: addTray,
  tick: d => { const i = +d.i, y = S.tick.indexOf(i); y < 0 ? S.tick.push(i) : S.tick.splice(y, 1); const b = app.querySelector(`[data-a=tick][data-i="${i}"]`), on = y < 0; b.setAttribute('aria-pressed', on); b.innerHTML = ic(on ? 'check' : 'plus'); b.setAttribute('aria-label', `${on ? 'Remove' : 'Pick'} ${S.menu.l[i].name}`); drawTray(); },
  morefood: d => { S.open = { ...S.open, [d.k]: (S.open?.[d.k] || 0) + 99 }; drawResults(); },
  log: logFood, del: () => { const undo = snap(S.day); db.log[S.day] = entries().filter(x => x.id !== S.edit.id); if (!db.log[S.day].length) delete db.log[S.day]; S.edit = S.food = null; home(); commit('Removed', undo); },
  water: d => { db.water[S.day] = Math.max(0, Math.min(40, (db.water[S.day] || 0) + +d.n)); commit(); const y = scrollY; draw(); scrollTo(0, y); },
  goal: () => { S.goalForm = null; go('goal'); }, gset: d => { readGoal(); S.goalForm[d.n] = d.v; const y = scrollY; draw(); scrollTo(0, y); }, savegoal: saveGoal,
  more: () => { S.more += 24; drawMeals(); }, rebook: () => { loadBook(); draw(); },
  recipe: d => { S.ys[S.view] = scrollY; go('recipe/' + d.id); }, serves: d => { S.serves = Math.max(1, Math.min(24, S.serves + +d.n)); const y = scrollY; draw(); scrollTo(0, y); app.querySelector(`[data-a=serves][data-n="${d.n}"]`)?.focus({ preventScroll: true }); },
  save: d => { const on = db.saved.includes(d.id); db.saved = on ? db.saved.filter(x => x !== d.id) : [d.id, ...db.saved]; commit(on ? r0(d.id) ? 'Taken out of My recipes' : 'No longer a favorite' : 'Favorites come first'); app.querySelector('[data-a=save]')?.setAttribute('aria-pressed', !on); },
  logrecipe: () => { const r = book.recipes.find(x => x.id === S.rid), m = guessMeal(); S.meal = r.m.includes(m) ? m : r.m[0]; S.preset = null; openFood(R.asFood(r)); },
  allergies: () => { readGoal(); S.ys[S.view] = scrollY; go('allergies'); }, allergy: () => { readGoal(); if (!db.allergy.set) return A.allergies(); db.allergy.on = !db.allergy.on; commit(); const y = scrollY; draw(); scrollTo(0, y); },
  allergen: d => { const a = db.allergy; a.set = Object.keys(R.ALLERGENS).filter(k => k === d.k ? !a.set.includes(k) : a.set.includes(k)).join(''); a.on = !!a.set; commit(); draw(); app.querySelector(`[data-k="${d.k}"]`)?.focus(); },
  have: d => { const undo = keepKit(); stow([{ key: true, k: d.k }]); commit(`Added ${low(d.k)}`, undo); redraw(); $('#kq').focus({ preventScroll: true }); }, unhave: d => kitSheet(d.id), kall: d => { S.kall = S.kall === d.p ? '' : d.p; redraw(); }, kplace: d => { S.kp = d.p; draw(); }, say: () => { S.ys.kitchen = 0; go('say'); if (navigator.onLine && (window.SpeechRecognition || window.webkitSpeechRecognition)) setTimeout(() => S.view === 'say' && !ears && talk(), 60); }, talk, saychip: d => saySheet(d.id),
  sayadd: () => { hush(); const xs = heardNow(), undo = keepKit(); stow(xs); S.say = null; db.heard = ''; commit(added(xs), undo); if (history.length > 1) history.back(); else go('kitchen'); }, kshow: d => { S.kshow = d.k; S.more = 0; const y = scrollY; draw(); scrollTo(0, y); }, kmore: () => { S.more += 12; const y = scrollY; draw(); scrollTo(0, y); },
  stock: () => { S.ys.kitchen = 0; go('stock'); }, stockset: d => { const k = d.k, on = db.kit.includes(k) && placeOf(k) === S.kp; if (on) { db.kit = db.kit.filter(x => x !== k); db.list.again = (db.list.again || []).filter(x => x !== k); } else stow([{ key: true, k, p: S.kp }]); commit(on ? `Removed ${low(k)}` : '', on && (() => { db.list.again = [...(db.list.again || []), k]; forget(k); }), 'Add to list'); app.querySelector(`[data-a=stockset][data-k="${CSS.escape(k)}"]`).setAttribute('aria-pressed', !on); }, basics: () => { const undo = keepKit(); stow(K.BASICS.filter(k => book.ing[k]).map(k => ({ key: true, k }))); commit('Added. Untap anything you don’t have', undo); redraw(); },
  tolist: () => { const id = S.rid, was = onList(id), n = S.serves; setList(l => { l.meals = was?.n === n ? l.meals.filter(m => m.id !== id) : was ? l.meals.map(m => m.id === id ? { id, n } : m) : [...l.meals, { id, n }]; }, was?.n === n ? 'Taken off your list' : was ? 'List updated' : 'Added to your list'); },
  unlist: d => setList(l => { l.meals = l.meals.filter(m => m.id !== d.id); }, 'Taken off your list'),
  bought: () => { const { need, own } = toBuy(); setList(l => { db.kit = [...new Set([...db.kit, ...need.map(x => x.k)])]; own.forEach(x => ownGot(x, true)); }, need.length || own.some(x => x.kit) ? 'Put away in your Kitchen' : 'All done'); },
  newlist: () => setList(l => { db.list = { meals: [], own: [] }; }, 'List cleared'),
  walmart: () => { S.asked = S.trouble = false; go('walmart'); }, wmpage: d => leave(W.pageUrl(d.id)),
  wmfind: d => { const x = wmItems().find(i => i.k === d.k); db.wm.wait = d.k; commit(); redraw(); leave(W.searchUrl(W.searchFor(x.n))); },
  wmq: d => { const x = wmItems().find(i => i.k === d.k); (db.list.q ||= {})[d.k] = Math.max(1, Math.min(20, x.q + +d.n)); commit(); redraw(); app.querySelector(`[data-a=wmq][data-k="${CSS.escape(d.k)}"][data-n="${d.n}"]`)?.focus({ preventScroll: true }); },
  family: () => go('family'), famstart: () => famDo(async () => { await Fam.start(); return Fam.invite(); }, sendLink), faminvite: () => famDo(() => Fam.invite(), sendLink), famoff: () => famDo(() => Fam.invite(false), () => toast('Link turned off')),
  famjoin: () => famDo(() => Fam.join(S.invite), () => { S.invite = ''; history.replaceState(null, '', '#kitchen'); route(); toast('You’re sharing now'); }),
  famonly: () => sheet('Remove the other phone?', 'It keeps a copy of what it has now, but nothing new goes there. The invite link ends too.', [['Remove', 'yel', () => famDo(() => Fam.only(), () => toast('Only this phone now'))], ['Cancel', 'lt']]),
  famquit: () => sheet('Stop sharing on this phone?', Fam.fam.phones > 1 ? 'You keep a copy of everything. New changes stop going both ways.' : 'You keep everything on this phone. The online copy is deleted.', [['Stop sharing', 'yel', () => famDo(() => Fam.quit(), () => toast('Sharing is off'))], ['Cancel', 'lt']]),
  igall: () => { $('#igp .ig').classList.add('all'); $('#igp [data-a=igall]').hidden = true; },
  wmis: d => wmSave(d.k, S.shared), wmskip: () => { S.shared = null; draw(); },
  wmsend: () => { wmSend(wmItems().filter(x => x.p && !x.sent)); S.asked = true; draw(); scrollTo(0, 0); }, wmone: d => { wmSend(wmItems().filter(x => x.k === d.k)); redraw(); if (!wmItems().some(x => x.p && !x.sent)) { S.trouble = false; draw(); } },
  wmyes: () => { S.asked = false; draw(); toast('Tick things off your list when you have them'); }, wmno: () => { for (const k of S.last || []) delete db.list.sent[k]; S.asked = false; S.trouble = true; commit(); draw(); }, wmagain: () => { delete db.list.sent; S.trouble = false; commit(); draw(); },
  wmcopy: () => navigator.clipboard.writeText(W.cartUrl(wmItems().filter(x => x.p && !x.sent).map(x => ({ id: x.p.id, q: x.q })))).then(() => toast('Link copied. Paste it into Chrome.'), () => toast('Couldn’t copy the link')),
  sendlist: async () => {
    const { need, own } = toBuy(), text = ['Shopping list', ...K.AISLES.flatMap(([a]) => { const l = need.filter(x => x.a === a); l.push(...(a === 'Other' ? own.map(x => ({ n: x.t })) : [])); return l.length ? ['', a, ...l.map(x => `- ${x.n}${x.qty ? ': ' + x.qty : ''}`)] : []; })].join('\n');
    try { if (navigator.share) await navigator.share({ title: 'Shopping list', text }); else { await navigator.clipboard.writeText(text); toast('List copied'); } } catch (e) { if (e.name !== 'AbortError') toast('Couldn’t send the list'); }
  },
  weight: () => go('weight'), delw: d => { const v = db.weights[d.d]; delete db.weights[d.d]; commit('Removed', () => db.weights[d.d] = v); draw(); },
  backup: async () => { const fl = {}; for (const b of db.books) if (b.file) { const x = await shelfFile.get(b.id).catch(() => null); if (x) fl[b.id] = x; } const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([backup(fl)], { type: 'application/json' })); a.download = `big-dill-${dayKey()}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); toast('Backup saved to your downloads'); },
  restore: () => { const i = document.createElement('input'); i.type = 'file'; i.accept = '.json,application/json'; i.onchange = async () => { try { const old = backup(); const fl = restore(await i.files[0].text()); for (const [k, v] of Object.entries(fl)) await shelfFile.set(k, v); S.fid = ''; remix(); S.goalForm = null; home(); toast('Backup loaded', () => { restore(old); remix(); }); } catch (e) { toast(e.message === 'no room on this phone' ? 'There’s no room on this phone for that backup' : 'That file isn’t a Big Dill backup'); } }; i.click(); }
};
app.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (!b || b.disabled) return; if (WEB.has(b.dataset.a) && !navigator.onLine) return toast('You’re offline. Walmart needs the internet.'); A[b.dataset.a](b.dataset); });
app.addEventListener('submit', e => {
  e.preventDefault(); const f = e.target.dataset.f;
  if (f === 'recipes') $('#rq').blur();
  if (f === 'kitchen' && $('#kq').value.trim()) typed($('#kq').value);
  if (f === 'post') { const l = $('#pl').value.trim(), link = M.link(l || $('#pt').value); if (l && !link) return toast('That link doesn’t look right. Fix it or clear it.'); if (!base) return toast('Still getting the food list. Try again in a moment.'); db.draft = { ...db.draft, link, text: $('#pt').value }; readDraft(); }
  if (f === 'book') saveBook();
  if (f === 'famlink') { const c = Fam.codeIn($('#fl0').value); if (!c) return toast('That doesn’t look like an invite link'); S.invite = c; document.activeElement?.blur(); draw(); scrollTo(0, 0); }
  if (f === 'addline' && $('#la').value.trim()) { for (const x of M.split(base, $('#la').value)) db.draft.lines.push(M.line(base, x)); S.ln = null; keep(); redraw(); lookUp(); $('#la').focus({ preventScroll: true }); }
  if (f === 'wmlink' && $('#wl').value.trim()) wmGot($('#wl').value);
  if (f === 'own') { const t = $('#lq').value.trim(); if (!t) return; setList(l => { l.own.push({ id: 'x' + Date.now().toString(36), t, got: false }); }); $('#lq').focus(); }
  if (f === 'search') { $('#q').blur(); clearTimeout(deb); search(); } if (f === 'custom') saveCustom(e.target); if (f === 'goal') document.activeElement?.blur();
  if (f === 'weight') { const v = Math.round(num($('#w').value) * 10) / 10; if (!(v >= 60 && v <= 900)) return toast('Enter your weight in pounds'); db.weights[dayKey()] = v; commit('Weight saved'); draw(); }
});
// Something shared to Big Dill from another app
const shared = new URLSearchParams(location.search), sharedText = [shared.get('su'), shared.get('sx')].filter(Boolean).join(' ');
if (sharedText && !/walm|w-mt\.co/i.test(sharedText)) { startPost(sharedText); history.replaceState(null, '', location.pathname + (db.draft.lines ? '#fix' : '#post')); }
else if (sharedText) { history.replaceState(null, '', location.pathname + '#walmart'); loaded.then(() => book && wmGot(sharedText, shared.get('st') || '')); }
if (!db.goal && !Object.keys(db.log).length && !location.hash) history.replaceState(null, '', '#goal');
route();
Fam.begin({ hold: () => S.undo, changed: () => { remix(); famDraw(); }, status: () => { if (S.view === 'family' && !S.fbusy) { const k = `${Fam.fam.on}${Fam.fam.phones}${Fam.fam.link}`; if (S.fkey !== k && !['fl0'].includes(document.activeElement?.id) && !$('#sheet')) { S.fkey = k; redraw(); } else if ($('#famst')) $('#famst').textContent = famText(); } }, ended: () => { toast('Sharing has ended on this phone. You keep a copy of everything.'); if (S.view === 'family') redraw(); } });
if ('serviceWorker' in navigator && !new URLSearchParams(location.search).has('nosw')) { navigator.serviceWorker.register('sw.js').catch(() => {}); navigator.storage?.persist?.(); } // ask the phone not to clear what's saved
