import jax,jax.numpy as jnp,numpy as np,optax,time,sys,glob
D=[np.load(f) for f in sorted(glob.glob('d-train-*.npz'))]; X=np.concatenate([d['x'] for d in D]);Y=np.concatenate([d['y'] for d in D]); T=np.load('d-test-9.npz')
Cs=[1,12,24,40]; H=[3,11,11,10]; FL=40*4*9
def init(k):
    ks=jax.random.split(k,9); g=lambda k,s,f:jax.random.normal(k,s)*np.sqrt(2/f)
    p={f'c{i}':g(ks[i],(3,3,Cs[i],Cs[i+1]),9*Cs[i]) for i in range(3)}; p|={f'b{i}':jnp.zeros(Cs[i+1]) for i in range(3)}
    p['d']=g(ks[4],(FL,64),FL);p['e']=jnp.zeros(64);p['o']=g(ks[5],(64,sum(H)),64)*.3;p['q']=jnp.zeros(sum(H)); return p
def net(p,x,k=None):
    h=x[...,None]
    for i in range(3):
        h=jax.nn.relu(jax.lax.conv_general_dilated(h,p[f'c{i}'],(1,1),'SAME',dimension_numbers=('NHWC','HWIO','NHWC'))+p[f'b{i}']); h=jax.lax.reduce_window(h,-jnp.inf,jax.lax.max,(1,2,2,1),(1,2,2,1),'VALID')
    h=h.reshape(h.shape[0],-1)
    if k is not None: h=h*jax.random.bernoulli(k,.75,h.shape)/.75
    h=jax.nn.relu(h@p['d']+p['e']); return h@p['o']+p['q']
cut=np.cumsum(H)[:-1]
def loss(p,x,y,k): return sum(optax.softmax_cross_entropy_with_integer_labels(l,y[:,i],).mean() for i,l in enumerate(jnp.split(net(p,x,k),cut,1)))
mins=float(sys.argv[1]); B=256; N=len(X); total=int(sys.argv[2]); sch=optax.cosine_decay_schedule(2.5e-3,total); opt=optax.adamw(sch,weight_decay=1e-3)
p=init(jax.random.PRNGKey(0)); s=opt.init(p)
@jax.jit
def step(p,s,x,y,k): l,g=jax.value_and_grad(loss)(p,x,y,k); u,s=opt.update(g,s,p); return optax.apply_updates(p,u),s,l
f=jax.jit(net); rng=np.random.default_rng(0); t=time.time(); key=jax.random.PRNGKey(1)
for i in range(total):
    j=rng.integers(0,N,B); key,k=jax.random.split(key); p,s,l=step(p,s,X[j]/255.,Y[j],k)
    if i%400==0: print(i,round(float(l),3),round(time.time()-t),flush=True)
    if time.time()-t>mins*60: print('stopped',i);break
np.savez('model.npz',**{k:np.asarray(v) for k,v in p.items()})
L=np.concatenate([np.asarray(f(p,T['x'][i:i+500]/255.)) for i in range(0,len(T['x']),500)]); P=[np.exp(a-a.max(1,keepdims=True)) for a in np.split(L,cut,1)]; P=[a/a.sum(1,keepdims=True) for a in P]; y=T['y']
pr=np.stack([a.argmax(1) for a in P],1); fr=y[:,0]==2; print('kind',(pr[:,0]==y[:,0]).mean(),'all heads right on fractions',(pr[fr]==y[fr]).all(1).mean())
cf=np.minimum.reduce([a.max(1) for a in P]); ok=(pr==y).all(1)
for c in (.5,.8,.9,.95,.98): m=cf>c; print(c,'kept',round(m.mean(),3),'right',round(ok[m].mean(),5))
