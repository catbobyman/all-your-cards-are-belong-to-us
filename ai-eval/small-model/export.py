import sys,array,struct
sys.path.insert(0,sys.argv[4]); from safe_pt import *
z,b,d=load(sys.argv[1]); m=d.get('ema') or d['model']; W=array.array('f'); P=[]; reg=[0]
cache={}
def raw(t):
    ty,k,n=t.st
    if k not in cache:
        by=z.read(b+'data/'+k); f={'HalfStorage':'e','FloatStorage':'f','LongStorage':'q'}[ty.split('.')[-1]]; cache[k]=struct.unpack('<%d%s'%(len(by)//struct.calcsize(f),f),by)
    n=1
    for s in t.size:n*=s
    e=1
    for s,st in zip(reversed(t.size),reversed(t.stride)):
        assert s==1 or st==e; e*=s
    return cache[k][t.off:t.off+n]
def new(): reg[0]+=1; return reg[0]
def emit(*a): P.append(' '.join(map(str,a)))
def conv(c,x,bn=None,act=0):
    s=c.state; w=raw(s['_parameters']['weight']); co=s['out_channels']; bias=[0.0]*co
    if s['_parameters'].get('bias') is not None: bias=list(raw(s['_parameters']['bias']))
    if bn:
        p=bn.state; g=raw(p['_parameters']['weight']); be=raw(p['_parameters']['bias']); mu=raw(p['_buffers']['running_mean']); v=raw(p['_buffers']['running_var']); q=len(w)//co; o=[]
        for i in range(co):
            k=g[i]/(v[i]+p['eps'])**.5; o.extend([a*k for a in w[i*q:i*q+q]]); bias[i]=be[i]+(bias[i]-mu[i])*k
        w=o
    off=len(W); W.extend(w); W.extend(bias); r=new(); assert s['dilation'] in((1,1),1)
    emit('conv',r,x,s['in_channels'],co,s['kernel_size'][0],s['stride'][0],s['padding'][0],s['groups'],act,off); return r
def cat(*x): r=new(); emit('cat',r,len(x),*x); return r
def split(x): a,c=new(),new(); emit('split',a,c,x); return a,c
def add(x,y): r=new(); emit('add',r,x,y); return r
def run(M,x):
    n=M._n.split('.')[-1]; C=children(M)
    if n in('Conv','DWConv'): return conv(C['conv'],x,C['bn'],1 if C['act']._n.endswith('SiLU') else 0)
    if n=='Conv2d': return conv(M,x)
    if n in('Sequential','ModuleList'):
        for c in C.values(): x=run(c,x)
        return x
    if n=='Bottleneck': y=run(C['cv2'],run(C['cv1'],x)); return add(x,y) if M.state['add'] else y
    if n in('C2f','C3k2'):
        y=list(split(run(C['cv1'],x)))
        for c in children(C['m']).values(): y.append(run(c,y[-1]))
        return run(C['cv2'],cat(*y))
    if n=='C3k': return run(C['cv3'],cat(run(C['m'],run(C['cv1'],x)),run(C['cv2'],x)))
    if n=='SPPF':
        y=[run(C['cv1'],x)]
        for _ in range(3): r=new(); emit('pool',r,y[-1]); y.append(r)
        return run(C['cv2'],cat(*y))
    if n=='C2PSA': a,c=split(run(C['cv1'],x)); return run(C['cv2'],cat(a,run(C['m'],c)))
    if n=='PSABlock':
        y=run(C['attn'],x); x=add(x,y) if M.state['add'] else y; y=run(C['ffn'],x); return add(x,y) if M.state['add'] else y
    if n=='Attention':
        s=M.state; q=run(C['qkv'],x); v,o=new(),new(); emit('attn',o,v,q,s['num_heads'],s['key_dim'],s['head_dim'],s['scale']); return run(C['proj'],add(o,run(C['pe'],v)))
    if n=='Upsample': r=new(); emit('up',r,x); return r
    raise Exception(n)
outs=[]; x=0
for i,L in children(children(m)['model']).items():
    f=L.state['f']; n=L._n.split('.')[-1]; g=lambda j:x if j==-1 else outs[j]
    if n=='Concat': x=cat(*[g(j) for j in f])
    elif n=='Detect':
        C=children(L)
        for j,k in enumerate(f): emit('head',run(children(C['cv2'])[str(j)],outs[k]),run(children(C['cv3'])[str(j)],outs[k]),8<<j)
        continue
    else: x=run(L,g(f))
    outs.append(x)
open(sys.argv[2],'w').write('\n'.join(P)+'\n'); W.tofile(open(sys.argv[3],'wb')); print(len(W),'params',len(P),'ops',m.state['names'][0])
