"""Builds the food files that sit beside the USDA ones: words.gz, pop.gz, dishes.gz, places.gz, shop-*.gz.
Usage: python3 tools/build_more.py <folder>   after tools/build_foods.py. The folder holds
  us.tsv                     US rows of the Open Food Facts CSV export (columns named in COLS)                     ODbL
  opennutrition_foods.tsv    the OpenNutrition dataset, opennutrition.app                                         ODbL + DbCL
  fndds_food.csv, fndds_attr.csv   food.csv and food_attribute.csv of USDA FNDDS                                  public domain
  leeann.html                Leeann Chin's nutrition page (leeannchin.com/nutrition-information)
places.gz, shop-*.gz and pop.gz hold Open Food Facts and OpenNutrition data, so those files are under the ODbL (data/LICENSE-DATA.md).
They stay separate from the USDA files. Columns are those of build_foods.py, plus 16 source, 17 usual measure."""
import collections, csv, gzip, html, json, math, re, sys, time
from pathlib import Path
R = Path(__file__).resolve().parent.parent; S = Path(sys.argv[1]); csv.field_size_limit(10**9)
KEYS = ['cal', 'p', 'c', 'f', 'fib', 'sug', 'sod', 'fe']
def load(f): return [c.split('\n') for c in gzip.open(R/'data'/f, 'rt', encoding='utf8').read().split('\f')]
def num(v, d=1):
    if v is None or v < 0: return ''
    r = round(v, d); return str(int(r)) if r == int(r) else str(r)
clean = lambda s: re.sub(r'\s+', ' ', re.sub(r'[\n\f\x00-\x1f]', ' ', s or '')).strip()
def pack(name, rows):
    blob = '\f'.join('\n'.join(c) for c in zip(*rows)).encode(); gz = gzip.compress(blob, 9, mtime=0); (R/'data'/name).write_bytes(gz); return dict(f=name, rows=len(rows), bytes=len(gz))
def adds_up(n, slack=.25):
    """Calories fit the macros, allowing for rounding, fiber and sugar alcohols."""
    e = 4*n['p'] + 4*n['c'] + 9*n['f']; low = e - 4.2*(n.get('fib') or 0); return low - max(30, .2*n['cal']) <= n['cal'] <= e + max(30, slack*n['cal'])
def row(name, brand, unit, ss, hh, n, upc='', flag='', por='', src='', pick='', d=1):
    return [clean(name)[:110], clean(brand)[:50], unit, num(ss), clean(hh)[:40], *[num(n.get(k), 0 if k in ('cal', 'sod') else d) for k in KEYS], upc, flag, por, src, pick]
man = json.load(open(R/'data/manifest.json')); man = dict(version=man['version'], generic=man['generic'], branded=man['branded']); more = []
G = load('generic.gz'); at = {}
for i, n in enumerate(G[0]): at.setdefault(n, i)
SPLIT = lambda s: re.findall(r'[a-z0-9%]+', re.sub(r"['’®™]", '', s.lower()))

# ---- dishes, added up from USDA ingredients
ing = {}
def find(food):
    i = at.get(food)
    if i is not None: return i
    hit = [n for n in at if n.startswith(food)]
    if len(hit) != 1: hit = [n for n in hit if n.startswith(food + ' (')] or hit
    return at[hit[0]] if len(hit) == 1 else None
val = lambda i: [float(G[5+j][i]) if G[5+j][i] else None for j in range(8)]
for f in ('ingredients.txt', 'more.txt'):
    for l in (R/'recipes'/f).read_text().splitlines():
        if l and l[0] != '#': k, _, food, *_ = l.split('|'); ing[k] = val(find(food))
ing['water'] = [0]*8; bad = []; D = []; DX = []
for l in (R/'recipes/dishes.txt').read_text().splitlines():
    if not l or l[0] == '#': continue
    if l[0] == '@':
        k, food = l[1:].split('|'); i = find(food)
        if i is None: bad.append(f'@{k}: {[n for n in at if food.split(",")[0] in n][:8]}')
        else: ing[k] = val(i)
        continue
    name, also, serv, parts = l.split('|'); por = [x.rsplit('~', 1) for x in serv.split(', ')]; g0 = float(por[0][1]); t = [0]*8; raw = 0
    for p in parts.split(','):
        k, g = p.split(' ')
        if k not in ing: bad.append(f'{name}: no {k}'); continue
        raw += float(g)
        for j, v in enumerate(ing[k]): t[j] += (v or 0)*float(g)/100
    n = {k: v*100/g0 for k, v in zip(KEYS, t)}
    if not .3 <= raw/g0 <= 1.8: bad.append(f'{name}: {raw:.0f} g makes {g0:.0f} g')  # rice and pasta take up water, meat loses it
    if 'salt' not in parts and n['sod']*g0/100 > 2600 or n['sod']*g0/100 > 3200: bad.append(f'{name}: {n["sod"]*g0/100:.0f} mg sodium')
    D.append(row(name, '', 'g', None, '', n, por='|'.join('~'.join(x) for x in por), src='dish', d=2)); DX.append((also, [round(x) for x in t], g0))
if bad: sys.exit('\n'.join(bad))

# ---- words: other names for USDA foods, how common each is, a plainer name and the usual measure
words = [set() for _ in G[0]]; rank = ['0']*len(G[0]); nice = ['']*len(G[0]); pick = ['']*len(G[0])
fid = {r['fdc_id']: r['description'] for r in csv.DictReader(open(S/'fndds_food.csv'))}
for r in csv.DictReader(open(S/'fndds_attr.csv')):
    if r['food_attribute_type_id'] == '1001' and fid.get(r['fdc_id']) in at: words[at[fid[r['fdc_id']]]].add(clean(r['value']))
lost = []
for l in (R/'tools/staples.txt').read_text().splitlines():
    if not l or l[0] == '#': continue
    a = [x.strip() for x in l.split('|')]; i = at.get(a[1])
    if i is None: lost.append(a[1]); continue
    rank[i] = str(4 - int(a[2])); nice[i] = nice[i] or a[0]; words[i].add(a[0]); pick[i] = pick[i] or (a[3] if len(a) > 3 else '')
print('staples not in the USDA file', len(lost), lost[:5])

# ---- restaurants
P = []; PX = []; seen = set()
CHAIN = {"Domino's Pizza": "Domino's", 'Popeyes Louisiana Kitchen': 'Popeyes', "Chili's Grill & Bar": "Chili's", 'Chipotle Mexican Grill': 'Chipotle', 'In-N-Out Burger': 'In-N-Out', 'The Cheesecake Factory': 'Cheesecake Factory', 'Sonic Drive-In': 'Sonic', "Jersey Mike's Subs": "Jersey Mike's"}
DRINK = re.compile(r"\b(coke|coca-cola|pepsi|sprite|dr\.? pepper|fanta|mountain dew|root beer|lemonade|iced? tea|hot tea|sweet tea|coffee|latte|mocha|cappuccino|espresso|macchiato|americano|frappe|frappuccino|refresher|smoothie|juice|milk|water|soda|slush|slushie|shake|cocoa|hot chocolate|cold brew|beer|wine|margarita|tea|7up|sierra mist|powerade|gatorade|hi-c|mello yello|barq'?s|cider|cola|limeade|martini|mimosa|vodka|rum|cooler|malt)\b", re.I)
stats = collections.Counter()
def place(name, chain, g, hh, n, src):
    k = (chain.lower(), ' '.join(sorted(SPLIT(name))), round(n['cal']*(g or 100)/100/10))
    if k in seen or not name: stats['twice'] += 1; return
    seen.add(k); drink = bool(DRINK.search(name)) and not re.search(r'chicken|burger|cookie|cake|muffin|bread|sandwich|donut|milkshake cookie|steak|pancake|taco|glaze|sauce', name, re.I)
    P.append(row(name, chain, 'g' if g else 'serving', g or 100, hh, n, src=src, pick='d' if drink else '', d=2))
cells = lambda h: [clean(html.unescape(re.sub(r'<[^>]+>', ' ', x))) for x in re.findall(r'(?s)<t[dh][^>]*>(.*?)</t[dh]>', h)]
for tr in re.findall(r'(?s)<tr[^>]*>(.*?)</tr>', open(S/'leeann.html').read()):
    a = cells(tr)
    if len(a) != 11 or not re.match(r'^[\d.]+$', a[2]): continue
    v = [float(re.sub(r'[^\d.]', '', x) or 0) for x in a[2:]]; n = dict(cal=v[0], f=v[1], c=v[4], fib=v[5], sod=v[6], p=v[7]); n['sug'] = float(a[10]) if re.match(r'^[\d.]+$', a[10]) else None
    if n['cal'] and not adds_up(n, .35): stats['leeann off'] += 1; print('  Leeann Chin, does not add up:', a); continue
    place(a[0].replace(' SF', ''), 'Leeann Chin', None, a[1].lower() if re.search('[a-z]', a[1], re.I) else ('1 piece' if a[1] == '1' else f'{a[1]} pieces'), n, 'lee')
on = collections.Counter(); assert sum(r[1] == 'Leeann Chin' for r in P) > 35, 'Leeann Chin'; ONK = dict(cal='calories', p='protein', c='carbohydrates', f='total_fat', fib='dietary_fiber', sug='total_sugars', sod='sodium', fe='iron')
for x in csv.DictReader(open(S/'opennutrition_foods.tsv', encoding='utf8'), delimiter='\t'):
    if x['type'] != 'restaurant' or ' by ' not in x['name']: continue
    nm, c = x['name'].rsplit(' by ', 1); c = CHAIN.get(c, c); q = json.loads(x['nutrition_100g']); n = {k: q.get(v) for k, v in ONK.items()}; n['fe'] = None  # their trace minerals are estimated
    s = json.loads(x['serving']); g = (s.get('metric') or {}).get('quantity'); cm = s.get('common') or {}
    if None in (n['cal'], n['p'], n['c'], n['f']) or not g or not 1 < g < 2500: stats['on blank'] += 1; continue
    per = {k: (v or 0)*g/100 for k, v in n.items()}
    if not adds_up(per, .2) and not re.search(r'beer|wine|margarita|vodka|rum|tequila|martini|sangria|mimosa|bellini|cocktail|henn|whisk|bourbon|lager|ale\b|ipa|daiquiri|mojito|colada|mary|sour|spritz', nm, re.I) or per['cal'] > 4000 or per['cal'] < 5 and per['c'] + per['f'] > 4: stats['on off'] += 1; continue
    qn, u = cm.get('quantity'), cm.get('unit') or ''; place(nm, c, g, f"{num(qn, 2)} {u}" if qn and u else '', n, 'on'); on[c] += 1
# Older menus, from one bulk import in Open Food Facts under made-up codes ("McDonald's, French Fries, Large"). Numbers for a whole item
# are stored against a fake 100 g. With a real weight some were divided by it twice; the sizes of one item tell which (rule from Fareloch).
f = open(S/'us.tsv', encoding='utf8'); COLS = f.readline().rstrip('\n').split('\t'); I = {k: i for i, k in enumerate(COLS)}; fl = lambda s: float(s) if re.match(r'^-?[\d.]+(e-?\d+)?$', s) else None
NUT = dict(cal='energy-kcal_100g', p='proteins_100g', c='carbohydrates_100g', f='fat_100g', fib='fiber_100g', sug='sugars_100g', sod='sodium_100g', fe='iron_100g')
def nut(a):
    n = {k: fl(a[I[v]]) for k, v in NUT.items()}
    for k in ('sod', 'fe'):
        if n[k] is not None: n[k] *= 1000
    return n
OFF = []; old = collections.defaultdict(list)
for l in f:
    a = l.rstrip('\n').split('\t')
    if len(a) != len(COLS): continue
    if len(a[0].lstrip('0')) > 14:
        m = re.match(r'^([^,]{2,40}), (.+)$', a[I['product_name']])
        if m: old[m[1]].append((m[2], fl(a[I['serving_quantity']]), 'ml' if 'ml' in a[I['serving_size']].lower() else 'g', nut(a)))
    elif a[I['product_name']]: OFF.append(a)
SIZE = re.compile(r"\b(extra small|extra large|small|medium|large|regular|kids?|kid's|child|mini|junior|senior|tall|grande|venti|short|\d+(\.\d+)? ?(fl )?oz|cup|bowl)\b", re.I)
key = lambda s: re.sub('[^a-z]', '', s.lower())[:7]; have = {key(c) for c in on} | {'leeannc', 'dunkind', 'jambaju', 'innout', 'mcdonal'}; count = {}  # a newer menu wins
for c, rows in sorted(old.items()):
    if len(rows) < 20 or key(c) in have: continue
    g = collections.defaultdict(dict); before = len(P)
    for nm, ss, u, n in rows:
        if ss and abs(ss - 100) > .5 and (n['cal'] or 0) > 0: g[re.sub(r'[ ,]+', ' ', SIZE.sub('', nm)).strip().lower() + u][round(ss)] = (n['cal'], ss)
    for nm, ss, u, n in rows:
        if None in (n['cal'], n['p'], n['c'], n['f']) or not ss: continue
        if abs(ss - 100) <= .5: per, grams = n, None
        else:
            z = list(g[re.sub(r'[ ,]+', ' ', SIZE.sub('', nm)).strip().lower() + u].values()); sp = lambda v: max(v)/max(min(v), 1e-9)
            if len(z) < 2 or sp([x[1] for x in z]) < 1.25: stats['old, weight unclear'] += 1; continue
            a_, b_ = sp([x[0] for x in z]), sp([x[0]*x[1] for x in z])
            if a_ <= 1.15 and b_ >= 1.2: per = n
            elif b_ <= 1.15 and a_ >= 1.2: per = {k: None if v is None else v*ss/100 for k, v in n.items()}
            else: stats['old, weight unclear'] += 1; continue
            grams = ss
        tot = {k: (v or 0)*(grams or 100)/100 for k, v in per.items()}
        if tot['cal'] > 3500 or tot['sod'] > 9000 or not adds_up(tot, .2) and not re.search(r'beer|wine|margarita|vodka|rum|tequila|martini|sangria|mimosa|cocktail|whisk|bourbon|lager|ale\b|ipa|daiquiri|mojito|colada|mary|sour|lite|light|tonic', nm, re.I): stats['old, off'] += 1; continue
        per = dict(per, fe=None); r0 = len(P); place(nm, c, grams, '', per, 'old')
        if len(P) > r0 and grams and u == 'ml': P[-1][2] = 'ml'
    if sum(not r[17] for r in P[before:]) < 15: del P[before:]; continue  # too little food left to call it a menu
    count[c] = len(P) - before
print('newer menus', sum(on.values()), dict(on.most_common(60))); print('older menus', sum(count.values()), count)

# ---- groceries: products USDA lacks, and how often each one is scanned
B = [load(x['f']) for x in man['branded']]; usda = {}
for bi, b in enumerate(B):
    for i, u in enumerate(b[13]):
        for x in u.split(','): usda[x] = (bi, i)
pop = [['0']*len(b[0]) for b in B]; scans = lambda a: int(fl(a[I['unique_scans_n']]) or 0); digit = lambda n: str(min(9, math.ceil(math.log2(n + 1))))
def ok_code(s):
    s = s.lstrip('0')
    if not 7 <= len(s) <= 14: return False
    s = s.zfill(14); d = [int(x) for x in s]; return (10 - sum(x*(3 if i % 2 == 0 else 1) for i, x in enumerate(d[:13])) % 10) % 10 == d[13]
BR = [(r'^(hy ?-?vee|hyvee)\b.*', 'Hy-Vee'), (r"^trader jo(e|e'|e’)s?\b.*|^trader joe.*", "Trader Joe's"), (r'^kirkland.*', 'Kirkland Signature'), (r"^member'?’?s mark.*", "Member's Mark"), (r'^365.*|^whole foods.*', '365 Whole Foods Market'),
      (r'^essential everyday.*', 'Essential Everyday'), (r'^great value.*', 'Great Value'), (r'^better ?goods.*', 'bettergoods'), (r'^good (&|and) gather.*', 'Good & Gather'), (r'^wild harvest.*', 'Wild Harvest'), (r'^market ?side.*', 'Marketside'), (r'^h-?e-?b$', 'H-E-B')]
STORES = re.compile(r"great value|bettergoods|marketside|sam's choice|walmart|equate|member's mark|kirkland|trader joe|hy-vee|essential everyday|wild harvest|culinary circle|cub\b|whole foods|good & gather|market pantry|favorite day|archer farms|aldi|simply nature|millville|specially selected|clancy|friendly farms|fit & active|happy farms|benton|season's choice|kirkwood|live ?g ?free|mama cozzi|burman|savoritz|countryside creamery|l'?oven fresh|kemps|our family|fareway|lunds|full circle|that's smart|kwik trip|crystal farms|old dutch|land o|jennie-o|lidl|costco|that's it", re.I)
def title(s):
    if s != s.upper() and s != s.lower(): return s
    w = s.lower().split(' '); return ' '.join(x if i and x in ('and', 'with', 'of', 'in', 'the', 'a', 'or', 'for') else re.sub(r"(^|[-/(&])([a-z])", lambda m: m[1] + m[2].upper(), x) for i, x in enumerate(w))
C = []; why = collections.Counter(); names = set()
for a in OFF:
    code = a[0].lstrip('0'); s = scans(a)
    if code in usda:
        bi, i = usda[code]; pop[bi][i] = max(pop[bi][i], digit(s)); why['in USDA'] += 1; continue
    if not ok_code(a[0]): why['not a barcode'] += 1; continue
    n = nut(a)
    if None in (n['cal'], n['p'], n['c'], n['f']): why['no macros'] += 1; continue
    nm = clean(html.unescape(a[I['product_name']])); br = clean(html.unescape(a[I['brands']].split(',')[0]))
    if len(nm) < 3 or not re.search('[A-Za-z]{3}', nm) or sum(ord(x) > 126 for x in nm) > 3 or len(nm) > 100: why['name'] += 1; continue
    if n['cal'] > 905 or n['p'] + n['c'] + n['f'] > 104 or (n['sod'] or 0) > 40000 or (n['sug'] or 0) > n['c'] + 2 or n['cal'] == 0 and n['p'] + n['c'] + n['f'] > 8 or not adds_up(n) and not re.search('sugar-alcohol|keto|sugar free|zero|beer|wine|alcohol|liquor|spirit', (a[I['categories_tags']] + nm).lower()): why['does not add up'] += 1; continue
    if re.search(r'pet-food|cat-food|dog-food|non-food|beauty', a[I['categories_tags']]): why['not food'] += 1; continue
    br = re.sub(r'^[a-z]{2}:', '', br)
    for p, t in BR: br = re.sub(p, t, br, flags=re.I) if re.match(p, br, re.I) else br
    br, nm = title(br), title(nm)
    if br and nm.lower().startswith(br.lower() + ' ') and len(nm) > len(br) + 4: nm = nm[len(br):].strip(' ,-–:')
    ss = fl(a[I['serving_quantity']]); hh = a[I['serving_size']].lower(); ss = ss if ss and 0 < ss <= 2000 else None; unit = 'ml' if re.search(r'\d ?(ml|cl|fl)', hh) and not re.search(r'\d ?g\b', hh) else 'g'
    hh = re.sub(r'\bonz\b|\boza\b', 'oz', re.sub(r'\s*\(?\s*\d[\d.]* ?(g|ml|grams?|gr)\b\.?\s*\)?\s*$', '', hh)).strip(' (=-'); hh = re.sub(r'\b0\.5\b', '1/2', re.sub(r'\b(\d+)\.0+\b', r'\1', hh))
    hh = re.sub(r'\b0\.333?\b', '1/3', re.sub(r'\b0\.666?7?\b', '2/3', re.sub(r'\b0\.25\b', '1/4', re.sub(r'\b0\.75\b', '3/4', hh)))); hh = hh[:40] if re.search('[a-z]', hh) and ss and not re.match(r'^(1 )?(serving|portion)s?$', hh) else ''
    yr = time.gmtime(int(a[I['last_modified_t']] or 0)).tm_year; store = bool(STORES.search(br + ' ' + a[I['stores']]))
    score = 6*math.log2(s + 1) + (14 if store else 0) + (4 if ss else -3) + (3 if br else -8) + 2*(yr >= 2024) + 2*(yr >= 2026) + (n['sod'] is not None) + (n['sug'] is not None) + 2*('en:us' in a[I['countries_tags']] or a[I['countries_tags']] == 'en:united-states')
    k = (nm.lower(), br.lower(), round(n['cal'] / 4), num(ss))
    if k in names: why['twice'] += 1; continue
    names.add(k); C.append((score, row(nm, br, unit, ss, hh, n, upc=code, src='off'), s))
C.sort(key=lambda x: -x[0]); KEEP = 260000; cut = C[KEEP:]; C = C[:KEEP]
print('groceries kept', len(C), 'left out', len(cut), 'lowest score kept', C[-1][0], dict(why)); SH = sorted(C, key=lambda x: (x[1][1].lower(), x[1][0].lower()))
bc = collections.Counter(x[1][1] for x in SH); print('brands', bc.most_common(40)); print({b: bc[b] for b in ('Hy-Vee', 'Essential Everyday', 'Wild Harvest', 'Great Value', 'bettergoods', 'Marketside', '365 Whole Foods Market', "Trader Joe's", 'Kirkland Signature', "Member's Mark", 'Good & Gather', 'Market Pantry', 'Aldi', 'Simply Nature', 'Kemps', 'Our Family', 'Kwik Trip', 'Old Dutch')})
N = 5; step = -(-len(SH)//N); shop = []; shpop = []
for i in range(N): x = SH[i*step:(i+1)*step]; shop.append(pack(f'shop-{i}.gz', [y[1] for y in x])); shpop.append(''.join(digit(y[2]) for y in x))

# ---- which words are in use, for spelling: word, log2 of how many foods have it, * when ordinary foods, dishes, menus or a known brand use it
W = collections.Counter(); trust = set()
for i, n in enumerate(G[0]):
    w = set(SPLIT(n + ' ' + ' '.join(words[i]))); W.update(w); trust |= w
for d, (also, *_) in zip(D, DX): w = set(SPLIT(d[0] + ' ' + also)); W.update(w); trust |= w
for p in P: w = set(SPLIT(p[0] + ' ' + p[1])); W.update(w); trust |= set(SPLIT(p[1]))
bw = collections.Counter()
for n, b in [x for b in B for x in zip(b[0], b[1])] + [(x[1][0], x[1][1]) for x in SH]: W.update(set(SPLIT(n + ' ' + b))); bw.update(set(SPLIT(b)))
trust |= {w for w, k in bw.items() if k >= 25}; V = sorted(w for w, k in W.items() if (k >= 4 or w in trust) and len(w) > 2 and re.match('^[a-z]+$', w))
vocab = ' '.join(f"{w}{'*' if w in trust else ''}{min(30, round(2*math.log2(W[w])))}" for w in V)
# USDA's old chain rows step aside where there is a newer menu.
for i, n in enumerate(G[0]):
    m = re.match(r"^([A-Z][A-Zc'’.\- &]+)[,'] ", n) or re.search(r'\(([A-Z][^()]+)\)$', n)
    if m and key(m[1]) in have | {key(c) for c in count}: rank[i] = '-'
print('old chain rows hidden', rank.count('-'), 'words', len(V))
more += [dict(pack('dishes.gz', D), k='dish'), dict(pack('places.gz', sorted(P, key=lambda r: (r[1].lower(), r[0].lower()))), k='place')] + [dict(x, k='shop') for x in shop]
def blob(name, blocks): gz = gzip.compress('\f'.join(blocks).encode(), 9, mtime=0); (R/'data'/name).write_bytes(gz); return dict(f=name, bytes=len(gz))
man['words'] = blob('words.gz', ['\n'.join('; '.join(sorted(w)) for w in words), '\n'.join(rank), '\n'.join(nice), '\n'.join(pick), '\n'.join(x[0] for x in DX), vocab]); man['pop'] = blob('pop.gz', [''.join(x) for x in pop] + shpop); man['more'] = more
json.dump(man, open(R/'data/manifest.json', 'w')); print(stats); print(json.dumps({k: man[k] for k in ('words', 'pop', 'more')}))
with open(S/'dishes.tsv', 'w') as o:
    for d, (al, t, g) in zip(D, DX): o.write('\t'.join([d[0], al, str(round(g)), *map(str, t)]) + '\n')
