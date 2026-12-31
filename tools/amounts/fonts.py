import glob,os,json
from fontTools.ttLib import TTFont
from fontTools.merge import Merger
os.makedirs('ttf',exist_ok=True); info={}
import sys
base=sys.argv[1]
for d in sorted(glob.glob(base+'/fonts/*')):
    n=d.split('fontsource_')[-1]
    for w in ('400','700'):
        for st in ('normal','italic') if w=='400' else ('normal',):
            for sub in ('latin','latin-ext'):
                f=f'{d}/package/files/{n}-{sub}-{w}-{st}.woff2'
                if not os.path.exists(f): continue
                t=TTFont(f); cm=t.getBestCmap(); t.flavor=None; o=f'ttf/{n}-{w}-{st}-{sub}.ttf'; t.save(o)
                info.setdefault(f'{n}-{w}-{st}',{})[sub]=''.join(c for c in '0123456789½¼¾⅓⅔⅛⅜⅝⅞⁄abc' if ord(c) in cm)
json.dump(info,open('fonts.json','w'))
print(len(info),sum('⁄' in v.get('latin','')+v.get('latin-ext','') for v in info.values()),sum('⅓' in v.get('latin','')+v.get('latin-ext','') for v in info.values()),sum('½' in v.get('latin','') for v in info.values()))
