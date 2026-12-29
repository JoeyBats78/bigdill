// node tests/e2e.cjs [screenshot folder]   Starts its own server. Flows run side by side in separate phone-sized browsers.
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), a = require('assert/strict');
const root = path.join(__dirname, '..'), out = process.argv[2], T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json', '.json': 'application/json' };
const srv = http.createServer((q, r) => { const f = path.join(root, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html')); fs.readFile(f, (e, b) => e ? r.writeHead(404).end() : r.writeHead(200, { 'content-type': T[path.extname(f)] || 'application/octet-stream' }).end(b)); });
const goal = { cal: 1980, p: 126, c: 220, f: 66, sex: 'm', age: 35, lb: 190, form: { mode: 'auto', lb: 190, goalLb: 175, ft: '5', inch: '10', age: '35', sex: 'm', act: 1, pace: 1 } };
const seeded = JSON.stringify({ v: 1, foods: {}, log: {}, weights: {}, water: {}, goal, recent: [] });
(async () => {
  await new Promise(r => srv.listen(0, r)); const url = `http://localhost:${srv.address().port}/`, b = await chromium.launch(); let bad = 0;
  const flow = async (name, fn, { seed = seeded, init, w = 412, sw } = {}) => {
    const c = await b.newContext({ viewport: { width: w, height: 892 }, deviceScaleFactor: out ? 2 : 1, hasTouch: true, isMobile: true, acceptDownloads: true, serviceWorkers: sw ? 'allow' : 'block' }), p = await c.newPage(), errs = [];
    p.setDefaultTimeout(15000); p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && !/ERR_|404/.test(m.text()) && errs.push(m.text()));
    if (seed) await p.addInitScript(s => { if (!localStorage.getItem('bigdill.v1')) localStorage.setItem('bigdill.v1', s); }, seed); if (init) await p.addInitScript(init);
    const shot = async n => { a.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'sideways scroll: ' + n); if (out) await p.screenshot({ path: `${out}/${n}.png`, fullPage: true }); };
    try { await fn(p, shot, c); a.deepEqual(errs, []); console.log('ok  ', name); } catch (e) { bad++; console.log('FAIL', name, '\n', String(e.message).slice(0, 700), errs); if (out) await p.screenshot({ path: `${out}/FAIL-${name.replace(/\W+/g, '-')}.png` }); } await c.close();
  };
  const find = async (p, q) => { await p.fill('#q', q); await p.waitForFunction(() => !document.querySelector('#prog').textContent, null, { timeout: 40000 }); await p.waitForTimeout(400); await p.waitForSelector('#res .res'); };
  const store = p => p.evaluate(() => JSON.parse(localStorage.getItem('bigdill.v1'))), today = p => p.evaluate(() => { const d = new Date(); return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(x => String(x).padStart(2, '0')).join('-'); });
  await Promise.all([
    flow('first run sets a goal', async (p, shot) => {
      await p.goto(url); await p.waitForSelector('text=Welcome to Big Dill'); a.equal(await p.locator('[data-a=savegoal]').count(), 0);
      for (const [k, v] of Object.entries({ lb: '190', goalLb: '175', ft: '5', inch: '10', age: '35' })) await p.fill(`[name=${k}]`, v);
      await p.click('text="Male"'); await p.waitForSelector('#gbig >> text=1,980'); a.equal(await p.inputValue('[name=lb]'), '190'); await shot('goal');
      await p.fill('[name=age]', '15'); await p.waitForSelector('text=This calculation is for adults'); await p.fill('[name=age]', '35');
      await p.fill('[name=goalLb]', '110'); await p.waitForSelector('text=under the healthy range'); await p.fill('[name=goalLb]', '175');
      await p.click('[data-a=savegoal]'); await p.waitForSelector('text=Goal 1,980'); await p.reload(); await p.waitForSelector('text=Goal 1,980');
    }, { seed: null }),
    flow('search, log, edit, undo', async (p, shot) => {
      await p.goto(url); await p.click('.plus'); await find(p, 'prairie farms cottage cheese'); a.match(await p.textContent('#res'), /Prairie Farms/); await shot('search');
      await p.locator('#res .res', { hasText: 'Small Curd Cottage Cheese' }).filter({ hasText: '120' }).first().click(); await p.waitForSelector('text=Add 120 calories'); await p.click('[data-n="1"][data-a=step]'); await p.waitForSelector('text=Add 180 calories');
      await p.fill('#qty', '2'); await p.waitForSelector('text=Add 239 calories'); await shot('food'); await p.fill('#qty', 'x'); a.ok(await p.isDisabled('[data-a=log]')); await p.fill('#qty', '2'); await p.click('text="Lunch"'); await p.click('[data-a=log]');
      await p.waitForSelector('text=1,741'); await p.click('.meal >> text=Lunch'); await p.waitForSelector('h1:text("Lunch")'); await p.click('[data-a=edit]'); await p.fill('#qty', '1'); await p.click('text="Save"'); await p.waitForSelector('text=1,860');
      await p.click('.meal >> text=Lunch'); await p.click('[data-a=edit]'); await p.click('text="Remove"'); await p.waitForSelector('.ring >> text=1,980'); await p.click('text="Undo"'); await p.waitForSelector('text=1,860');
      const s = await store(p); a.equal(Object.values(s.log)[0].length, 1); await p.click('.plus'); await p.waitForSelector('text=Recent');
    }),
    flow('voice', async (p, shot) => {
      await p.goto(url); await p.click('.plus'); await p.waitForFunction(() => !document.querySelector('#prog').textContent, null, { timeout: 40000 }); await p.click('#mic'); await p.waitForSelector('#res .res'); a.equal(await p.inputValue('#q'), 'whole milk');
      await p.locator('#res .res', { hasText: 'Milk, whole' }).first().click(); a.equal(await p.inputValue('#qty'), '2'); a.match(await p.locator('#por option:checked').textContent(), /cup/); a.match(await p.textContent('[data-a=log]'), /Add 29\d calories|Add 30\d calories/);
    }, { init: () => { window.SpeechRecognition = window.webkitSpeechRecognition = class { start() { setTimeout(() => { this.onresult({ results: [[{ transcript: 'I had two cups of whole milk' }]] }); this.onend(); }, 60); } stop() {} }; } }),
    flow('barcode: known, unknown, typed', async (p, shot) => {
      let off = 0; await p.route('https://world.openfoodfacts.org/**', r => { off++; r.fulfill({ status: 404, body: '{}' }); }); await p.goto(url);
      await p.click('.plus'); await p.click('[data-a=scan]'); await p.waitForSelector('text=Small Curd Cottage Cheese'); a.equal(off, 0); a.equal(await p.locator('#scan').count(), 0); await p.click('[data-a=log]');
      await p.evaluate(() => window.__code = '012345000065'); await p.click('.plus'); await p.click('[data-a=scan]'); await p.waitForSelector('h1:text("Your own food")'); a.equal(off, 1);
      await p.fill('[name=name]', 'Grandma <b>pie</b>'); await p.fill('[name=hh]', '1 slice'); await p.fill('[name=cal]', '300'); await p.fill('[name=p]', '4'); await shot('own'); await p.click('text="Next"'); await p.waitForSelector('text=Add 300 calories'); a.match(await p.textContent('.facts'), /–Carbs/); await p.click('[data-a=log]'); a.equal(await p.locator('main b:text("pie")').count(), 0);
      await p.click('.plus'); await p.click('[data-a=scan]'); await p.waitForSelector('h2:text("Grandma")'); a.equal(off, 1);
      await p.goBack(); await p.evaluate(() => window.__code = null); await p.click('[data-a=scan]'); await p.fill('#code', '072730313157'); await p.click('text="Find"'); await p.waitForSelector('text=doesn’t look right'); await p.fill('#code', '072730313156'); await p.click('text="Find"'); await p.waitForSelector('text=Small Curd Cottage Cheese');
    }, { init: () => { window.__code = '0072730313156'; window.BarcodeDetector = class { async detect() { return window.__code ? [{ format: 'ean_13', rawValue: window.__code }] : []; } }; Object.defineProperty(navigator, 'mediaDevices', { value: { getUserMedia: async () => document.createElement('canvas').captureStream() } }); } }),
    flow('full day, days, water, weight, backup', async (p, shot) => {
      await p.goto(url); const d = await today(p);
      await p.evaluate(d => { const s = JSON.parse(localStorage.getItem('bigdill.v1')), f = (key, name, cal, pr, c, fa, fib) => s.foods[key] = { key, name, brand: '', unit: 'serving', ss: 100, hh: '', per: { cal, p: pr, c, f: fa, fib, sug: 5, sod: 400, fe: 2 }, src: 'me' }; f('a', 'Avocado egg toast', 320, 15, 26, 17, 6); f('b', 'Lemon chicken bowl', 465, 38, 49, 13, 5); f('c', 'Berry yogurt', 180, 15, 22, 3, null);
        s.log[d] = [['a', 'breakfast'], ['b', 'lunch'], ['c', 'snack']].map(([k, m], i) => ({ id: 'e' + i, m, k, q: 1, t: 'serving', g: 100 })); localStorage.setItem('bigdill.v1', JSON.stringify(s)); }, d);
      await p.reload(); await p.waitForSelector('.ring >> text=1,015'); await p.click('[aria-label="One cup more"]'); await p.waitForSelector('text=1 of 8 cups'); await shot('today');
      const [dl] = await Promise.all([p.waitForEvent('download'), p.click('[data-a=goal]').then(() => p.click('[data-a=backup]'))]); const file = await dl.path(); await p.goBack();
      await p.click('[data-a=week][data-n="-7"]'); await p.waitForSelector('.ring >> text=1,980'); await p.click('[data-a=now]'); await p.click('[data-a=weight]'); await p.fill('#w', '188.4'); await p.click('text="Save"'); await p.waitForSelector('text=188.4 lb'); await p.click('nav >> text=Today'); await p.waitForSelector('text=188.4 lb');
      await p.evaluate(() => { localStorage.clear(); localStorage.setItem('bigdill.v1', '{"v":1}'); }); await p.reload(); await p.click('header [data-a=goal]'); const load = async f => { const [ch] = await Promise.all([p.waitForEvent('filechooser'), p.click('[data-a=restore]')]); await ch.setFiles(f); };
      await load({ name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('{"a":1}') }); await p.waitForSelector('text=isn’t a Big Dill backup'); await load({ name: 'b.json', mimeType: 'application/json', buffer: fs.readFileSync(file) }); await p.waitForSelector('.ring >> text=1,015');
    }),
    flow('recipes: browse, filter, open, scale, log, save', async (p, shot) => {
      await p.goto(url); await p.click('nav >> text=Meals'); await p.waitForSelector('.rec'); for (const b of await p.locator('[data-a=rmeal][aria-pressed=true]').all()) await b.click(); await p.waitForSelector('[data-a=more]'); a.equal(await p.locator('.rec').count(), 24); await p.click('[data-a=more]'); a.equal(await p.locator('.rec').count(), 48);
      await p.click('[data-a=rmeal][data-m=dinner]'); await shot('meals'); await p.click('[data-k=chicken]'); await p.click('[data-k=quick]'); for (const t of await p.locator('.rec').allTextContents()) a.match(t, /chicken/i); await p.click('[data-k=quick]');
      await p.locator('.rec').nth(5).scrollIntoViewIfNeeded(); const y = await p.evaluate(() => scrollY); const name = await p.locator('.rec h3').nth(5).textContent(); await p.locator('.rec').nth(5).click(); await p.waitForSelector(`h1:text-is("${name}")`); a.equal(await p.evaluate(() => scrollY), 0); await p.goBack(); await p.waitForSelector('.rec'); a.ok(Math.abs(await p.evaluate(() => scrollY) - y) < 120); a.equal(await p.locator('[data-k=chicken]').getAttribute('aria-pressed'), 'true');
      await p.fill('#rq', 'salmon'); await p.click('[data-k=chicken]'); await p.locator('.rec', { hasText: 'Lemon salmon' }).click(); await p.waitForSelector('text=1¼ lb'); await shot('recipe'); await p.click('[data-a=serves][data-n="-1"]'); await p.click('[data-a=serves][data-n="-1"]'); await p.waitForSelector('text=2 servings'); await p.waitForSelector('text=10 oz'); await p.waitForSelector('text=steps are for 4 servings');
      await p.click('[data-a=save]'); await p.click('[data-a=logrecipe]'); await p.waitForSelector('text=Add 380 calories'); await shot('recipe-log'); await p.click('[data-a=log]'); await p.waitForSelector('.ring >> text=1,600'); const s = await store(p); a.deepEqual(s.saved, ['lemon-salmon']); a.equal(Object.values(s.log)[0][0].m, 'dinner');
      await p.reload(); await p.click('nav >> text=Meals'); await p.waitForSelector('.rec'); await p.click('#svd'); a.deepEqual(await p.locator('.rec h3').allTextContents(), ['Lemon salmon and green beans']); await p.goto(url + '#recipe/beef-tacos'); await p.waitForSelector('h1:text("Classic beef tacos")'); await p.goto(url + '#recipe/nope'); await p.waitForSelector('text=isn’t here');
    }),
    flow('recipes: allergy filter', async (p, shot) => {
      await p.goto(url + '#meals'); await p.waitForSelector('.rec'); await p.click('[role=switch]'); await p.waitForSelector('h1:text("Allergy filter")'); await p.click('[data-k=P]'); await p.click('[data-k=S]'); await shot('allergies'); await p.click('text="Done"'); await p.waitForSelector('text=Hiding shellfish and peanuts'); a.equal(await p.getAttribute('[role=switch]', 'aria-checked'), 'true');
      await p.fill('#rq', 'shrimp'); await p.waitForSelector('text=hidden by your allergy filter'); a.equal(await p.locator('.rec').count(), 0); await p.click('[role=switch]'); a.ok(await p.locator('.rec').count() > 2); await p.reload(); await p.waitForSelector('text=Off: shellfish and peanuts'); await p.click('[role=switch]');
      await p.goto(url + '#recipe/peanut-noodles'); await p.waitForSelector('text=Contains peanuts, which'); await p.goto(url + '#recipe/apple-cinnamon-oats'); await p.waitForSelector('text=Walnuts: some have peanuts'); await shot('recipe-check'); await p.goto(url + '#meals'); await p.fill('#rq', 'walnuts'); await p.waitForSelector('.chk'); await shot('meals-check');
    }),
    flow('recipes: voice', async p => {
      await p.goto(url + '#meals'); await p.waitForSelector('.rec'); await p.click('#mic'); await p.waitForFunction(() => document.querySelector('#rq').value === 'beef taco'); a.match(await p.locator('.rec').first().textContent(), /Classic beef tacos/);
    }, { init: () => { window.SpeechRecognition = window.webkitSpeechRecognition = class { start() { setTimeout(() => { this.onresult({ results: [[{ transcript: 'Show me some beef taco recipes' }]] }); this.onend(); }, 60); } stop() {} }; } }),
    flow('works offline', async (p, shot, c) => {
      await p.goto(url); await p.click('.plus'); await find(p, 'banana'); await p.waitForFunction(() => navigator.serviceWorker.controller); await c.setOffline(true); await p.click('[data-a=close]'); await p.reload(); await p.waitForSelector('nav'); await p.click('.plus'); await find(p, 'cheerios'); await shot('offline'); await p.click('[data-a=close]'); await p.click('nav >> text=Meals'); await p.waitForSelector('.rec'); await p.click('.rec'); await p.waitForSelector('.ings li');
    }, { sw: true }),
    flow('small phone, long text', async (p, shot) => { await p.goto(url); await shot('small-today'); await p.click('.plus'); await find(p, 'chicken'); await shot('small-search'); await p.click('#res .res'); await shot('small-food'); await p.goBack(); await p.goBack(); for (const t of ['Meals', 'Kitchen', 'List']) { await p.click(`nav >> text=${t}`); if (t === 'Meals') await p.waitForSelector('.rec'); await shot('small-' + t); } await p.click('nav >> text=Today'); await p.click('[data-a=goal]'); await shot('small-goal'); }, { w: 360 }),
  ]);
  await b.close(); srv.close(); console.log(bad ? bad + ' failed' : 'all passed'); process.exit(bad ? 1 : 0);
})();
