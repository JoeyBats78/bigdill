import numpy as np,json,glob,os,sys,cv2
from PIL import Image,ImageDraw,ImageFont
info=json.load(open('fonts.json')); FR=['1/2','1/4','3/4','1/3','2/3','1/8','3/8','5/8','7/8']; NAT={'1/2':'½','1/4':'¼','3/4':'¾'}
fam=sorted({k.rsplit('-',2)[0] for k in info}); HOLD=set(fam[3::7])
WORDS='salt pepper For the One Two Add Heat Juice of Pinch cup cups tbsp tsp large oz lb g ml A Zest Fresh I ( - – • * Vs Va V4 Yz % & lo Il to or and Kosher Olive Butter dash About'.split()
F={}
def font(n,sub,s):
    k=(n,sub,s)
    if k not in F:
        if len(F)>3000: F.clear()
        F[k]=ImageFont.truetype(f'ttf/{n}-{sub}.ttf',s)
    return F[k]
def ink(rng,n,parts,s):
    """parts: list of ('t',text) or ('f',frac,style); drawn large, returns gray ink 0..1"""
    im=Image.new('L',(s*9,s*3),0); d=ImageDraw.Draw(im); x=s; base=s*2
    for p in parts:
        if p[0]=='t':
            f=font(n,'latin',s); d.text((x,base),p[1],font=f,fill=255,anchor='ls'); x+=d.textlength(p[1],font=f)
        else:
            a,b=p[1].split('/'); st=p[2]; f=font(n,'latin',s); cap=-f.getbbox('1',anchor='ls')[1]
            if st=='nat' and p[1] in NAT: d.text((x,base),NAT[p[1]],font=f,fill=255,anchor='ls'); x+=d.textlength(NAT[p[1]],font=f)
            elif st=='asc': d.text((x,base),p[1],font=f,fill=255,anchor='ls'); x+=d.textlength(p[1],font=f)
            else:
                r=rng.uniform(.48,.68); g=font(n,'latin',max(6,int(s*r))); w=d.textlength(a,font=g); c2=cap*r
                if st=='stack':
                    w2=d.textlength(b,font=g); W=max(w,w2)*rng.uniform(1.05,1.3); mid=base-cap*rng.uniform(.42,.55); gap=max(1,s*rng.uniform(.03,.07)); t=max(1,int(s*rng.uniform(.03,.07)))
                    d.text((x+(W-w)/2,mid-gap),a,font=g,fill=255,anchor='ls'); d.line((x,mid,x+W,mid),fill=255,width=t); d.text((x+(W-w2)/2,mid+gap+c2),b,font=g,fill=255,anchor='ls'); x+=W
                else:
                    up=base-(cap-c2)*rng.uniform(.9,1.1); d.text((x,up),a,font=g,fill=255,anchor='ls'); k=s*rng.uniform(-.06,.05); sl=cap*rng.uniform(.38,.62); x+=w+k; t=max(1,int(s*rng.uniform(.03,.075)))
                    d.line((x,base+cap*rng.uniform(0,.05),x+sl,base-cap*rng.uniform(.97,1.05)),fill=255,width=t); x+=sl+s*rng.uniform(-.06,.05); lo=base+(s*.1 if rng.random()<.12 else 0); d.text((x,lo),b,font=g,fill=255,anchor='ls'); x+=d.textlength(b,font=g)
    return np.asarray(im,np.float32)/255,s,base,x
def fit(c):
    h,w=c.shape; h=max(1,h); k=28/h; nw=int(max(3,min(68,round(w*k)))); r=cv2.resize(c,(nw,28),interpolation=cv2.INTER_AREA); o=np.zeros((32,72),np.float32); o[2:30,2:2+nw]=r; return o
def sample(rng,names):
    n=names[rng.integers(len(names))]; s=int(rng.integers(30,56)); u=rng.random(); fr=0; d1=d2=0
    if u<.62:
        q=FR[rng.choice(9,p=[.17,.15,.14,.13,.13,.1,.06,.06,.06])]; fr=1+FR.index(q); st=rng.choice(['nat','comp','stack','asc'],p=[.35,.42,.13,.10])
        if st=='nat' and q not in NAT: st='comp'
        parts=[('f',q,st)]
        if rng.random()<.5:
            v=int(rng.choice([1,1,2,2,3,4,5,6,7,8,9,10,12])); parts=[('t',str(v)+(' ' if st=='asc' or rng.random()<.12 else ''))]+parts
        else: v=0
        kind=2
    elif u<.85: v=int(rng.choice([1,1,1,2,2,3,4,5,6,7,8,9,10,11,12,14,15,16,18,20,24,25,28,30,32,45,50,60,72])); parts=[('t',str(v)+(rng.choice(['','','','.',')'])))]; kind=1
    elif u<.9: v=0; parts=[('t',str(rng.integers(100,1000)))]; kind=0
    else: v=0; parts=[('t',WORDS[rng.integers(len(WORDS))])]; kind=0
    if v: a=str(v); d1=int(a[0])+1; d2=int(a[1])+1 if len(a)>1 else 0
    I,s,base,x=ink(rng,n,parts,s)
    ys,xs=np.nonzero(I>.3); 
    if not len(ys): return sample(rng,names)
    y0,y1,x0,x1=ys.min(),ys.max()+1,xs.min(),xs.max()+1
    if rng.random()<.25: # the next word peeks in
        im=Image.fromarray((I*255).astype(np.uint8)); ImageDraw.Draw(im).text((x1+s*rng.uniform(.12,.3),base),'cpt12'[rng.integers(3)],font=font(n,'latin',s),fill=255,anchor='ls'); I=np.asarray(im,np.float32)/255; ex=s*rng.uniform(0,.3)
    else: ex=0
    a=rng.uniform(-3,3) if rng.random()<.6 else 0; M=cv2.getRotationMatrix2D(((x0+x1)/2,(y0+y1)/2),a,1); M[0,1]+=rng.uniform(-.06,.06); I=cv2.warpAffine(I,M,I.shape[::-1])
    h=y1-y0; j=lambda lo,hi:rng.uniform(lo,hi)*h
    y0=int(max(0,y0+j(-.14,.05)));y1=int(y1+j(-.05,.14));x0=int(max(0,x0+j(-.16,.04)));x1=int(x1+j(-.04,.16)+ex); c=I[y0:y1,x0:x1]
    if min(c.shape)<4: return sample(rng,names)
    t=rng.uniform(12,42)/max(8,c.shape[0]); 
    if t<1: c=cv2.resize(c,(max(4,int(c.shape[1]*t)),max(6,int(c.shape[0]*t))),interpolation=cv2.INTER_AREA)
    b=rng.uniform(0,1.1)*c.shape[0]/22; 
    if b>.25: c=cv2.GaussianBlur(c,(0,0),b)
    if min(c.shape)<3: return sample(rng,names)
    H,W=c.shape; g=np.linspace(0,rng.uniform(-.3,.3),W)[None]; c=c*rng.uniform(.5,1)+g+rng.normal(0,rng.uniform(0,.09),c.shape)
    c=fit(c.astype(np.float32)); r=c[2:30]; v=c!=0; lo,hi=np.percentile(c[v],[8,99]) if v.any() else (0,1); c=np.where(v,np.clip((c-lo)/max(.05,hi-lo),0,1),0)
    return (c*255).astype(np.uint8),(kind,d1,d2,fr)
if __name__=='__main__':
    seed,N,part=int(sys.argv[1]),int(sys.argv[2]),sys.argv[3]; rng=np.random.default_rng(seed)
    names=[k for k in info if (k.rsplit('-',2)[0] in HOLD)==(part=='test')]; X=[];Y=[]
    for _ in range(N):
        x,y=sample(rng,names); X.append(x);Y.append(y)
    np.savez(f'd-{part}-{seed}.npz',x=np.stack(X),y=np.array(Y,np.int32))
