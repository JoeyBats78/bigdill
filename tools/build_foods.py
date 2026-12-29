"""Builds data/*.gz from USDA FoodData Central CSV downloads (public domain).
Usage: python3 tools/build_foods.py <folder with branded/, sr/, survey/ unzipped CSVs>   (needs: pip install duckdb)
Every nutrient is per 100 g (or 100 ml). A blank means USDA has no figure: the app shows a dash, never zero.
Columns, one block each, blocks split by form feed, rows by newline:
name, brand, unit, serving, household text, cal, protein, carbs, fat, fiber, sugar, sodium mg, iron mg, barcodes, flag, portions
"""
import duckdb, gzip, json, re, sys, os
src=sys.argv[1]; out=os.path.join(os.path.dirname(__file__),'..','data')
c=duckdb.connect(); c.execute("set memory_limit='9GB'")
rd=lambda f:f"read_csv('{src}/{f}',header=true,all_varchar=true,quote='\"',escape='\"',max_line_size=10000000)"
IDS=dict(cal=(1008,208),p=(1003,203),c=(1005,205),f=(1004,204),fib=(1079,291),sug=(2000,269),sod=(1093,307),fe=(1089,303))
KEYS=list(IDS)
def nut(d):
  cols=','.join(f"max(case when nutrient_id in ('{a}','{b}') then try_cast(amount as double) end) {k}" for k,(a,b) in IDS.items())
  return f"(select fdc_id,{cols} from {rd(d+'/food_nutrient.csv')} where nutrient_id in ({','.join(repr(str(x)) for v in IDS.values() for x in v)}) group by 1)"
SMALL={'and','with','of','in','the','a','or','for','on'}
def title(s):
  s=re.sub(r'\s+',' ',s or '').strip(' ,')
  if s!=s.upper() : return s
  w=[x if (i and x in SMALL) else re.sub(r"(^|[-/(&])([a-z])",lambda m:m[1]+m[2].upper(),x) for i,x in enumerate(s.lower().split(' '))]
  return ' '.join(w)
def dedupe_name(s):
  # "SMALL CURD COTTAGE CHEESE, SMALL CURD" -> drop trailing pieces already said
  a=[x.strip() for x in s.split(',') if x.strip()]; o=[]
  for x in a:
    if o and all(w in ' '.join(o).lower().split() for w in x.lower().split()): continue
    o.append(x)
  return ', '.join(o)
def num(v,d=1):
  if v is None or v<0: return ''
  r=round(v,d); return str(int(r)) if r==int(r) else str(r)
def house(s):
  s=re.sub(r'\s+',' ',s or '').strip().lower()
  s=re.sub(r'\b(onz|oza)\b','oz',s); s=re.sub(r'\b(\d+)\.0+\b',r'\1',s); s=re.sub(r'\b0\.50?\b(?= )','1/2',s); s=re.sub(r'\b0\.25\b(?= )','1/4',s); s=re.sub(r'\b0\.75\b(?= )','3/4',s); s=re.sub(r'\b0\.33\b(?= )','1/3',s)
  return '' if s in('amount per serving','serving','1 serving','1 onz') or not re.search('[a-z]',s) else s[:40]
CUP={'cup':236.6,'cups':236.6,'tbsp':14.8,'tsp':4.93}
def bad_house(h,ss):
  """The household measure can't be right for this weight (0.05-2 g/ml covers popcorn to syrup)."""
  m=re.match(r'^(?:(\d+) )?(\d+)/(\d+) (cups?|tbsp|tsp)\b|^(\d*\.?\d+) (cups?|tbsp|tsp)\b',h)
  if not m: return False
  q=(int(m[1] or 0)+int(m[2])/int(m[3])) if m[3] and int(m[3]) else float(m[5] or 0)
  ml=q*CUP[m[4] or m[6]]
  return ml>0 and not .04<ss/ml<1.65
def write(name,rows):
  cols=list(zip(*rows)); blob='\f'.join('\n'.join(x) for x in cols).encode()
  gz=gzip.compress(blob,9,mtime=0); open(f'{out}/{name}','wb').write(gz); return dict(f=name,rows=len(rows),bytes=len(gz))
stats=dict(raw=0,nocal=0,impossible=0,flagged=0,hh=0)
rows=c.execute(f"""select f.description,x.brand_owner,x.brand_name,x.subbrand_name,ltrim(x.gtin_upc,'0') upc,upper(serving_size_unit) u,try_cast(serving_size as double) ss,household_serving_fulltext hh,{','.join('n.'+k for k in KEYS)}
 from {rd('branded/branded_food.csv')} x join {rd('branded/food.csv')} f using(fdc_id) left join {nut('branded')} n using(fdc_id)
 where x.market_country in ('United States','US') and length(f.description)>1
 qualify row_number() over(partition by ltrim(x.gtin_upc,'0') order by (n.cal is not null) desc,f.publication_date desc,try_cast(x.fdc_id as bigint) desc)=1""").fetchall()
merged={}
for d,owner,brand,sub,upc,u,ss,hh,*v in rows:
  stats['raw']+=1
  n=dict(zip(KEYS,v)); unit='ml' if u in('ML','MLT') else 'g'
  if u in('MG','IU','MC'): ss=None
  if n['cal'] is None:
    if None in(n['p'],n['c'],n['f']): stats['nocal']+=1; continue
    n['cal']=4*n['p']+4*n['c']+9*n['f']
  if n['cal']>905 or sum(n[k] or 0 for k in 'pcf')>(108 if unit=='g' else 145) or (n['sod'] or 0)>40000: stats['impossible']+=1; continue
  if n['fe'] and n['fe']>150: n['fe']=None
  est=None if None in(n['p'],n['c'],n['f']) else 4*n['p']+4*n['c']+9*n['f']
  low=est-3*(n['fib'] or 0)*1.4 if est is not None else 0
  flag='' if est is not None and low-max(30,.2*n['cal'])<=n['cal']<=est+max(30,.25*n['cal']) else '1'
  if not ss or ss<=0 or ss>2000: ss=None
  h=house(hh)
  if ss and h and bad_house(h,ss): h=''; stats['hh']+=1
  b=brand or owner or ''; nm=dedupe_name(title(d)); b=title(b)
  if sub and sub.lower() not in nm.lower() and sub.lower()!=(brand or '').lower(): nm=title(sub)+' '+nm
  if nm.lower().startswith(b.lower()+' ') and len(nm)>len(b)+3: nm=nm[len(b)+1:].strip(' ,-')
  key=(nm[:110],b[:50],unit,num(ss),h,*[num(n[k],0 if k in('cal','sod') else 1) for k in KEYS])
  if key in merged: merged[key][0].append(upc)
  else: merged[key]=[[upc],flag]
clean=lambda s:re.sub(r'[\n\f]',' ',s)
B=sorted(([*map(clean,k),','.join(sorted(x for x in v[0] if x and x.isdigit())),v[1],''] for k,v in merged.items()),key=lambda r:(r[1].lower(),r[0].lower()))
stats['flagged']=sum(r[14]=='1' for r in B)
G=[]
for d in('survey','sr'):
  por={}
  for fid,amt,desc,mod,g,mu in c.execute(f"select p.fdc_id,p.amount,p.portion_description,p.modifier,try_cast(p.gram_weight as double),m.name from {rd(d+'/food_portion.csv')} p left join {rd(d+'/measure_unit.csv')} m on m.id=p.measure_unit_id order by p.fdc_id,try_cast(p.seq_num as int)").fetchall():
    if not g or (desc and 'not specified' in desc.lower()): continue
    if desc: t=desc
    else:
      q=num(float(amt or 1),2); t=' '.join(x for x in(q,'' if mu in(None,'undetermined') else mu,mod or '') if x)
    por.setdefault(fid,[]).append(f"{clean(t).replace('|','/').replace('~','-')[:60]}~{num(g)}")
  for fid,desc,*v in c.execute(f"select f.fdc_id,f.description,{','.join('n.'+k for k in KEYS)} from {rd(d+'/food.csv')} f join {nut(d)} n using(fdc_id) where n.cal is not null").fetchall():
    n=dict(zip(KEYS,v))
    G.append([clean(desc),'','g','','',*[num(n[k],0 if k in('cal','sod') else 2) for k in KEYS],'','','|'.join(por.get(fid,[])[:14])])
N=8; step=-(-len(B)//N)
man=dict(version='2026-10-29',generic=write('generic.gz',G),branded=[write(f'branded-{i}.gz',B[i*step:(i+1)*step]) for i in range(N)])
json.dump(man,open(f'{out}/manifest.json','w'))
print(stats,'branded',len(B),'generic',len(G),'MB',round(sum(x['bytes'] for x in man['branded'])/1e6,1),man['generic'])
