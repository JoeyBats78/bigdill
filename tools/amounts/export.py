import numpy as np,struct,json,sys
m=np.load(sys.argv[1]); b=b''
for k in ['c0','b0','c1','b1','c2','b2','d','e','o','q']:
    a=m[k].astype(np.float32).ravel(); s=max(1e-9,np.abs(a).max()/127); b+=struct.pack('<f',s)+np.round(a/s).astype(np.int8).tobytes(); b+=b'\0'*(-len(b)%4)
open('../../lib/amounts.bin','wb').write(b); print(len(b))
