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
lines = lambda f: (R/'recipes'/f).read_text().splitlines()
own = {x.split('|')[0] for x in lines('ingredients.txt')}  # more.txt is only for recipes people add themselves
for line in lines('ingredients.txt') + lines('more.txt'):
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
    if set(al.upper()) - set('MEFSTPWYN'): bad.append(f'{k}: allergens {al}')
    u = {}
    for x in filter(None, units.split(',')): a, b = x.split('='); u[a] = float(b)
    ing[k] = dict(name=name, food=cols[0][i], aisle=aisle, al=al, u=u, flags=flags, per=[num(5+j, i) for j in range(8)])
    if k in ('beefbroth', 'fullbeefbroth'): ing[k]['per'][4] = 0  # USDA leaves fiber blank; clear broth has none
also, said = {}, {}
for line in lines('names.txt'):
    if not line or line[0] == '#': continue
    k, names = line.split(': ')
    if k not in ing: bad.append(f'names.txt: no {k}')
    for n in names.split(', '):
        if n in said: bad.append(f'names.txt: "{n}" is {said[n]} and {k}')
        said[n] = k
    also[k] = names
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
MEAT = dict(chicken=['chxbreast','chxthigh','gchx','rotis'], beef=['gbeef','flank','sirloin','stewbeef','chuck','roastbeef'], turkey=['gturkey','deliturkey','turkeybreast','turkeybacon','tsausage'],
            pork=['porktend','porkchop','bacon','sausage','ham','gpork','porkshould','kielbasa','chorizo','canbacon','prosciutto','pepperoni'], fish=['salmon','cod','tilapia','shrimp','tuna','trout','mahi','scallops','cansalmon','sardines','crab','clams'])
MORE_MEAT = {'chicken ': 'wings drumsticks thighskin breastskin canchx'.split(), 'beef ': 'beef80 beef85 beef93 beef95 ribeye nystrip skirt shortribs hotdog'.split(), 'turkey ': ['turkey85', 'turkey99'], 'pork ': 'porkbelly salami baconbits'.split(), 'fish ': ['lobster', 'tunaoil']}
# Words that name an ingredient: if the steps say it, the recipe has to list it.
SAYS = {'garlic': 'garlic garlicpow', 'onions?': 'onion redonion scallion onionpow', 'honey': 'honey', 'maple': 'maple', 'lemons?': 'lemon', 'limes?': 'lime', '(?<!peanut )(?<!almond )butter': 'butter', 'yogurt': 'greek',
 'milk': 'milk coconutmilk almondmilk', 'broth': 'chxbroth vegbroth beefbroth', 'rice': 'brownrice whiterice ricecake ricenoodles ricevin ricepaper cauli', 'basil': 'basil drybasil', 'cilantro': 'cilantro', 'parsley': 'parsley', 'dill': 'dill pickle',
 'mint': 'mint', 'cumin': 'cumin', 'paprika': 'paprika', 'oregano': 'oregano', 'thyme': 'thyme', 'rosemary': 'rosemary', 'cinnamon': 'cinnamon', 'curry': 'curry', 'turmeric': 'turmeric', 'ginger': 'ginger groundginger', 'soy sauce': 'soy',
 'sesame': 'sesameoil sesame tahini', 'feta': 'feta', 'parmesan': 'parm', 'cheddar': 'cheddar', 'mozzarella': 'mozz freshmozz', 'mustard': 'dijon', 'mayonnaise': 'mayo', 'vinegar': 'cider redvin balsamic ricevin', 'avocados?': 'avocado',
 'spinach': 'spinach', 'kale': 'kale', 'celery': 'celery', 'carrots?': 'carrot', 'cucumbers?': 'cucumber', 'tomato(?:es)?': 'tomato cherry crushed diced paste sundried marinara', 'mushrooms?': 'mushroom portobello shiitake', 'corn': 'corn corntort popcorn chips',
 'salsa': 'salsa salsaverde', 'the oil|olive oil|canola oil': 'oliveoil canola sesameoil', 'salt': 'salt', 'cornstarch': 'cornstarch', 'flour': 'flour wwflour flourtort', 'tortillas?': 'flourtort corntort chips', 'walnuts': 'walnuts', 'pecans': 'pecans',
 'almonds': 'almonds', 'peanuts': 'peanuts', 'cashews': 'cashews', 'eggs?': 'egg eggwhite eggplant eggnoodles', 'capers': 'capers', 'olives': 'olives greenolives', 'cream cheese': 'creamch', 'sour cream': 'sourcream', 'beans': 'chickpeas blackbeans kidney whitebeans refried pinto greenbeans beansprouts',
 'potato(?:es)?': 'potato sweetpot gnocchi hashbrown', 'vanilla': 'vanilla', 'baking powder': 'bp', 'baking soda': 'soda', 'raisins': 'raisins', 'sriracha': 'sriracha', 'worcestershire': 'worcester', 'chili powder': 'chilipow', 'zucchini': 'zucchini', 'broccoli': 'broccoli', 'cabbage': 'cabbage redcabbage napa bokchoy',
 'peppers|bell peppers?': 'redpepper greenpepper jalapeno chiles', 'jalapeños?': 'jalapeno', 'pesto': 'pesto', 'hummus': 'hummus', 'tahini': 'tahini', 'coconut': 'coconut coconutmilk', 'granola': 'granola', 'sugar': 'sugar brownsugar', 'cayenne': 'cayenne', 'nutmeg': 'nutmeg', 'red pepper flakes': 'flakes', 'black pepper': 'pepper'}
SAYS = {re.compile(rf'\b(?:{w})\b'): set(k.split()) for w, k in SAYS.items()}
for w, ks in SAYS.items():
    if ks - set(ing): sys.exit(f'{w.pattern}: unknown {ks - set(ing)}')
SEASON = set('salt pepper oliveoil canola garlic garlicpow onionpow cumin paprika oregano thyme cinnamon chilipow vanilla bp soda flakes cayenne lemon lime parsley cilantro'.split())
out, seen, used = [], set(), set()
# Kid friendly: everything in kids.txt, plus these. NOTKID can't be made safe by cutting (whole nuts, popcorn...) or is too hot.
KIDS = set('''meatloaf shepherds-pie lasagna-skillet turkey-meatloaf-muffins swedish-meatballs spaghetti-bolognese butternut-mac mac-cheese-cauliflower chicken-alfredo
 banana-pancakes sheet-pan-pancake french-toast oat-waffles blueberry-baked-oats blueberry-muffins cornbread-muffins cheddar-zucchini-muffins egg-muffin-cups
 beef-tacos sloppy-joes chicken-pot-pie turkey-tetrazzini tuna-noodle-casserole tuna-pasta-salad chicken-and-rice-one-pot beef-stroganoff salmon-pasta-lemon parmesan-tilapia veggie-fried-rice lentil-shepherds-pie ham-cheese-egg-bake
 zucchini-fries tofu-nuggets banana-ice-cream berry-sorbet peach-smoothie pb-banana-smoothie strawberry-oat-smoothie mango-lassi oatmeal-cookies'''.split())
NOTKID = set('hotsauce sriracha cayenne jalapeno flakes horseradish chiles chorizo sausage tsausage kielbasa pepperoni popcorn chips pretzels almonds walnuts pecans cashews peanuts pistachios pepitas sunflower'.split())
SUGAR = dict(honey=.82, maple=.6, sugar=1, brownsugar=.97, jam=.5, chocchips=.5, ketchup=.21, bbq=.33)  # added sugar in each gram
def recipe(block, kids=False):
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
    if any(m > (240 if j == 5 else 150) for j, m in enumerate(miss)): e(f'missing nutrient data {miss}')
    # every ingredient should turn up in the steps, by any main word of its name
    text = ' '.join(steps).lower()
    word = dict(pb='peanut butter', gbeef='patties', gturkey='patties', sirloin='steak|beef', flank='steak|beef', chuck='beef', porkshould='pork', turkeybreast='turkey', rotis='chicken', trout='trout', mahi='fish', tsausage='sausage', kielbasa='sausage', wwflour='flour', crab='crab', cansalmon='salmon', cod='fish', tilapia='fish', wwbread='toast',
        cider='vinegar', redvin='vinegar', ricevin='vinegar', dijon='mustard', romaine='lettuce', muffin='muffin', popcorn='kernels', pasta='pasta', wwpasta='noodles',
        crumbs='crumbs', cheddar='chees', jack='chees', swiss='chees', mozz='chees', redpepper='peppers? ', greenpepper='peppers? ', blueberries='berries', strawberries='berries', egg='egg', parm='cheeses', creamch='cream cheese',
        chickpeas='chickpeas', blackbeans='beans', kidney='beans', whitebeans='beans', scallion='green onion', redonion='onion', oliveoil='the oil|with oil', mango='mango', enchilada='sauce')
    dull = set('canned ground fresh dried dry black green white whole wheat reduced sodium light lower plain large red rinsed boneless baby mixed frozen brown rolled extra firm smoked cubed'.split())
    for k, *_ in items:
        words = [w[:max(4, len(w) - 2)] for w in re.findall(r'[a-zñ]+', ing[k]['name'].lower()) if w not in dull]
        pat = '|'.join(words + ([word[k]] if k in word else []))
        if not re.search(pat, text) and 'everything' not in text: e(f'steps never use {k}')
    for m in (mm for mm in re.findall(r'(\d+)°F', text)):
        if int(m) not in (145,160,165,195,300,325,350,375,400,425,450): e(f'odd temperature {m}')
    keys = [i[0] for i in items]
    for w, ks in SAYS.items():
        if w.search(text) and not ks & set(keys) and not (ks <= {'salsa', 'salsaverde', 'pesto', 'hummus', 'granola'} and w.search(title.lower())): e(f'steps say "{w.search(text)[0]}" but it is not listed')
    times = [int(b or a) * (60 if u == 'hour' else 1) for a, b, u in re.findall(r'(\d+)(?: to (\d+))?(?: more)? (minute|hour)', re.sub(r'(chill|rest|marinate|soak|cool|freeze|keep)[^.]*', '', text))]
    if times and max(times) > mins and extra != 'ahead': e(f'a step takes {max(times)} minutes, recipe says {mins}')
    if sum(times) > mins * 1.3 + 5 and extra != 'ahead': warn.append(f'{rid}: steps add up to {sum(times)} minutes, recipe says {mins}')
    for ks, need in (('quinoa', 25), ('lentils barley', 30), ('splitpeas', 60), ('grits redlentils', 15), ('bulgur couscous', 10)):
        if any(k in keys for k in ks.split()) and mins < need and extra != 'ahead': e(f'{ks} needs {need} minutes')
    if any(k in keys for k in ('chxbreast','chxthigh','gchx','gturkey','turkeybreast','tsausage')) and '165°f' not in text: e('no 165°F for poultry')
    if any(k in keys for k in ('gbeef','sausage','gpork','glamb','chorizo')) and '160°f' not in text: e('no 160°F for ground meat')
    if any(k in keys for k in ('salmon','cod','tilapia','porktend','porkchop','flank','sirloin','trout','mahi','scallops')) and '145°f' not in text: e('no 145°F')
    if len(steps) < 2 or any(not s.startswith('- ') for s in steps): e('steps')
    if 'brownrice' in keys and mins < 45 and extra != 'ahead': e('brown rice takes 45 minutes')
    if 'whiterice' in keys and mins < 25 and extra != 'ahead': e('white rice takes 25 minutes')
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
    if kids or rid in KIDS:
        tags.append('kids'); KIDS.discard(rid)
        if NOTKID & set(keys): e(f'not for kids: {NOTKID & set(keys)}')
        if sod > 700: e(f'kids: sodium {sod:.0f} mg')
        added = sum(SUGAR.get(i[0], 0) * i[3] for i in items) / serves
        if added > 12.5: e(f'kids: {added:.0f} g added sugar')
        if kids and 'honey' in keys: e('kids: no honey in kids.txt')
    out.append(dict(id=rid, t=title, m=[MEAL[x] for x in meals], min=mins, n=serves, pic=pic, tags=tags,
        al=''.join(sorted(x for x in al if x.isupper())), chk=''.join(sorted(x for x in al if x.islower() and x.upper() not in al)),
        gap=[KEYS[j] for j in range(8) if miss[j] >= 15],  # USDA has no figure for part of this one
        per=dict(zip(KEYS, [round(v, 1) for v in per])), ing=items, steps=[s[2:] for s in steps]))
for file in sorted((R/'recipes').glob('*.txt')):
    if file.name in ('ingredients.txt', 'more.txt', 'names.txt'): continue
    block = []
    for line in file.read_text().splitlines() + ['@']:
        if line.startswith('#') or not line.strip(): continue
        if line[0] == '@':
            if block: recipe(block, file.name == 'kids.txt')
            block = [line]
        else: block.append(line)
for i, a in enumerate(out):
    for b in out[:i]:
        if set(a['tags']) & set(MEAT) != set(b['tags']) & set(MEAT): continue
        x, y = ({k[0] for k in r['ing']} - SEASON for r in (a, b))
        if len(x & y) / len(x | y) >= (.8 if min(len(x), len(y)) > 3 else .99): bad.append(f"{a['id']}: nearly the same as {b['id']}")
if KIDS: bad.append(f'KIDS: no recipe called {KIDS}')
if warn: print('CHECK\n' + '\n'.join(warn))
if bad: sys.exit('\n'.join(bad))
def entry(k, v):
    e = dict(n=v['name'], a=v['aisle'], food=v['food'], u=v['u'], al=v['al'], per=v['per'])
    mt = next((t for t, ks in list(MEAT.items()) + list(MORE_MEAT.items()) if k in ks), '') if 'x' in v['flags'] else ''
    if mt: e['mt'] = mt.strip()  # kind of meat
    if v['flags']: e['fl'] = v['flags']
    return e
data = dict(ing={k: entry(k, v) for k, v in ing.items() if k in used}, more={k: entry(k, v) for k, v in ing.items() if k not in used}, also=also, recipes=out)
(R/'data/recipes.json').write_text(json.dumps(data, ensure_ascii=False, separators=(',', ':')))
if '-v' in sys.argv:
    for r in out: print(f"{r['t'][:42]:42} {r['per']['cal']:5.0f} cal {r['per']['p']:4.0f}p {r['per']['c']:4.0f}c {r['per']['f']:4.0f}f {r['per']['fib']:4.0f}fib {r['per']['sod']:5.0f}na {r['al']:6}{r['chk']:7}", *r['tags'])
from collections import Counter
print(len(out), 'recipes;', dict(Counter(t for r in out for t in r['tags'] + r['m'])))
print('blank in USDA:', *[f'{k}:' + ','.join(KEYS[j] for j, v in enumerate(ing[k]['per']) if v is None) for k in ing if None in ing[k]['per']])
print('unused ingredients:', *[k for k in own if k in ing and k not in used])
