"""Turns recipes/*.txt into data/recipes.json. Nutrition is never typed in: it is
added up from the USDA entry named for each ingredient in recipes/ingredients.txt.
Stops with a list of problems if anything looks wrong."""
import gzip, json, re, sys
from pathlib import Path
from fractions import Fraction
R = Path(__file__).resolve().parent.parent
bad, warn = [], []
cols = [c.split('\n') for c in gzip.open(R/'data/generic.gz', 'rt', encoding='utf8').read().split('\f')]
usda = {}
for i, n in enumerate(cols[0]): usda.setdefault(n, i)
num = lambda c, i: float(cols[c][i]) if cols[c][i] else None
KEYS = ['cal', 'p', 'c', 'f', 'fib', 'sug', 'sod', 'fe']
VOL = {'t': 1, 'T': 3, 'c': 48}
WT = {'g': 1, 'oz': 28.35, 'lb': 453.6}
ing = {}
for line in (R/'recipes/ingredients.txt').read_text().splitlines():
    if not line or line[0] == '#': continue
    f = line.split('|')
    if len(f) != 7: bad.append(f'{f[0]}: {len(f)} columns'); continue
    k, name, food, aisle, al, units, flags = f
    i = usda.get(food)
    if i is None:
        hit = [n for n in usda if n.startswith(food)]
        if len(hit) != 1 : hit = [n for n in hit if n.startswith(food + ' (')] or hit
        if len(hit) != 1: bad.append(f'{k}: {len(hit)} USDA matches for "{food}" {hit[:4]}'); continue
        i = usda[hit[0]]
    if k in ing: bad.append(f'{k}: listed twice')
    u = {}
    for x in filter(None, units.split(',')): a, b = x.split('='); u[a] = float(b)
    ing[k] = dict(name=name, food=cols[0][i], aisle=aisle, al=al, u=u, flags=flags, per=[num(5+j, i) for j in range(8)])
    if k == 'beefbroth': ing[k]['per'][4] = 0  # USDA leaves fiber blank; clear broth has none
if bad: sys.exit('\n'.join(bad))

def grams(k, q, unit):
    u = ing[k]['u']
    if unit in WT: return q * WT[unit]
    if unit in u: return q * u[unit]
    if unit in VOL:
        near = sorted((v for v in VOL if v in u), key=lambda v: abs(VOL[v] - VOL[unit]))
        if near: return q * VOL[unit] / VOL[near[0]] * u[near[0]]
def qty(s): return float(sum(Fraction(x) for x in s.split()))
MEAL = dict(b='breakfast', l='lunch', d='dinner', s='snack')
MEAT = dict(chicken=['chxbreast','chxthigh','gchx'], beef=['gbeef','flank','sirloin','stewbeef'], turkey=['gturkey','deliturkey'],
            pork=['porktend','porkchop','bacon','sausage','ham'], fish=['salmon','cod','tilapia','shrimp','tuna'])
out, seen, used = [], set(), set()
def recipe(block):
    head, ings, *steps = block
    f = head[1:].split('|')
    rid, title, meals, mins, serves, pic, extra = [x.strip() for x in f]
    e = lambda m: bad.append(f'{rid}: {m}')
    if rid in seen or title in seen: e('duplicate')
    seen.update([rid, title]); mins, serves = int(mins), int(serves)
    items, tot, al, miss = [], [0.0]*8, set(), [0.0]*8
    for part in ings.split(';'):
        m = re.fullmatch(r'([\d/. ]+?) (?:(c|T|t|oz|lb|g|can) )?(\w+)', part.strip())
        if not m or m[3] not in ing: e(f'cannot read "{part.strip()}"'); continue
        q, unit, k = qty(m[1]), m[2] or 'e', m[3]
        g = grams(k, q, unit)
        if not g: e(f'no weight for {part.strip()}'); continue
        if any(x[0] == k for x in items): e(f'{k} twice')
        items.append([k, round(q, 3), unit, round(g, 2)]); used.add(k); al |= set(ing[k]['al'])
        for j, v in enumerate(ing[k]['per']):
            if v is None: miss[j] += g / serves
            else: tot[j] += v * g / 100
    per = [t / serves for t in tot]
    cal, p, c, fat, fib, sug, sod, fe = per
    if not 60 <= cal <= 750: e(f'{cal:.0f} calories a serving')
    if 's' not in meals and cal < 230: e(f'only {cal:.0f} calories for a meal')
    if abs(p*4 + (c-fib)*4 + fib*2 + fat*9 - cal) > max(40, cal*.12): e(f'calories {cal:.0f} do not fit the macros')
    if sod > 1150: e(f'sodium {sod:.0f} mg')
    if any(m > 150 for m in miss): e(f'missing nutrient data {miss}')
    # every ingredient should turn up in the steps, by any main word of its name
    text = ' '.join(steps).lower()
    also = dict(pb='peanut butter', gbeef='patties', gturkey='patties', sirloin='steak', flank='steak', cod='fish', tilapia='fish', wwbread='toast',
        cider='vinegar', redvin='vinegar', ricevin='vinegar', dijon='mustard', romaine='lettuce', muffin='muffin', popcorn='kernels', pasta='pasta', wwpasta='noodles',
        crumbs='crumbs', cheddar='chees', jack='chees', swiss='chees', mozz='chees', redpepper='peppers? ', greenpepper='peppers? ', blueberries='berries', strawberries='berries', egg='egg', parm='cheeses', creamch='cream cheese',
        chickpeas='chickpeas', blackbeans='beans', kidney='beans', whitebeans='beans', scallion='green onion', redonion='onion', oliveoil='the oil|with oil', mango='mango', enchilada='sauce')
    dull = set('canned ground fresh dried dry black green white whole wheat reduced sodium light lower plain large red rinsed boneless baby mixed frozen brown rolled extra firm smoked cubed'.split())
    for k, *_ in items:
        words = [w[:max(4, len(w) - 2)] for w in re.findall(r'[a-zñ]+', ing[k]['name'].lower()) if w not in dull]
        pat = '|'.join(words + ([also[k]] if k in also else []))
        if not re.search(pat, text) and 'everything' not in text: e(f'steps never use {k}')
    for m in (mm for mm in re.findall(r'(\d+)°F', text)):
        if int(m) not in (145,160,165,350,375,400,425): e(f'odd temperature {m}')
    keys = [i[0] for i in items]
    if any(k in keys for k in ('chxbreast','chxthigh','gchx','gturkey')) and '165°f' not in text: e('no 165°F for poultry')
    if any(k in keys for k in ('gbeef','sausage')) and '160°f' not in text: e('no 160°F for ground meat')
    if any(k in keys for k in ('salmon','cod','tilapia','porktend','porkchop','flank','sirloin')) and '145°f' not in text: e('no 145°F')
    if len(steps) < 2 or any(not s.startswith('- ') for s in steps): e('steps')
    if 'brownrice' in keys and mins < 45 and extra != 'ahead': e('brown rice takes 45 minutes')
    if 'whiterice' in keys and mins < 25: e('white rice takes 25 minutes')
    fl = ''.join(ing[k]['flags'] for k in keys)
    tags = [t for t, ks in MEAT.items() if any(k in keys for k in ks)]
    if 'x' not in fl:
        tags.append('vegetarian')
        if 'h' not in fl and not al & set('ME'): tags.append('vegan')
    if mins <= 20 and extra not in ('ahead', 'slow'): tags.append('quick')
    # "Healthy": FDA style limits on added salt, real fiber or protein, and a sensible size
    snack = meals == 's'
    if cal <= (250 if snack else 550) and sod <= (300 if snack else 700) and (fib >= (3 if snack else 5) or p >= (8 if snack else 25)): tags.append('healthy')
    if p >= (12 if snack else 30): tags.append('protein')
    if extra: tags.append(extra)
    out.append(dict(id=rid, t=title, m=[MEAL[x] for x in meals], min=mins, n=serves, pic=pic, tags=tags,
        al=''.join(sorted(x for x in al if x.isupper())), chk=''.join(sorted(x for x in al if x.islower() and x.upper() not in al)),
        gap=[KEYS[j] for j in range(8) if miss[j] >= 15],  # USDA has no figure for part of this one
        per=dict(zip(KEYS, [round(v, 1) for v in per])), ing=items, steps=[s[2:] for s in steps]))
for file in sorted((R/'recipes').glob('*.txt')):
    if file.name == 'ingredients.txt': continue
    block = []
    for line in file.read_text().splitlines() + ['@']:
        if line.startswith('#') or not line.strip(): continue
        if line[0] == '@':
            if block: recipe(block)
            block = [line]
        else: block.append(line)
if bad: sys.exit('\n'.join(bad))
data = dict(ing={k: dict(n=v['name'], a=v['aisle'], food=v['food'], u={x: y for x, y in v['u'].items()}, al=v['al']) for k, v in ing.items() if k in used}, recipes=out)
(R/'data/recipes.json').write_text(json.dumps(data, ensure_ascii=False, separators=(',', ':')))
if '-v' in sys.argv:
    for r in out: print(f"{r['t'][:42]:42} {r['per']['cal']:5.0f} cal {r['per']['p']:4.0f}p {r['per']['c']:4.0f}c {r['per']['f']:4.0f}f {r['per']['fib']:4.0f}fib {r['per']['sod']:5.0f}na {r['al']:6}{r['chk']:7}", *r['tags'])
from collections import Counter
print(len(out), 'recipes;', dict(Counter(t for r in out for t in r['tags'] + r['m'])))
print('blank in USDA:', *[f'{k}:' + ','.join(KEYS[j] for j, v in enumerate(ing[k]['per']) if v is None) for k in ing if None in ing[k]['per']])
print('unused ingredients:', *[k for k in ing if k not in used])
