# 只解析、不执行：任何类/函数都换成占位对象
import zipfile,pickle,sys,json,struct,collections
class Stub:
    def __init__(s,*a,**k): s.args=a
    def __setstate__(s,st): s.state=st
def mk(mod,name):
    return type(name,(Stub,),{'_n':mod+'.'+name})
seen=set()
class T: pass
def rebuild(st,off,size,stride,*a):
    t=T(); t.st=st; t.off=off; t.size=tuple(size); t.stride=tuple(stride); return t
class U(pickle.Unpickler):
    def find_class(s,m,n):
        seen.add(m+'.'+n)
        if (m,n)==('collections','OrderedDict'): return collections.OrderedDict
        if n in('_rebuild_tensor_v2',): return rebuild
        if n=='_rebuild_parameter': return lambda d,*a:d
        if (m,n) in(('__builtin__','set'),('builtins','set')): return set
        return mk(m,n)
    def persistent_load(s,p): return (p[1]._n if hasattr(p[1],'_n') else str(p[1]),p[2],p[4])
def load(path):
    z=zipfile.ZipFile(path); pk=[n for n in z.namelist() if n.endswith('/data.pkl')][0]
    return z,pk[:-8],U(z.open(pk)).load()
def children(m): return m.state.get('_modules',{}) if hasattr(m,'state') else {}
def walk(m,p=''):
    yield p,m
    for k,c in children(m).items(): yield from walk(c,p+('.' if p else '')+k)
if __name__=='__main__':
    z,b,d=load(sys.argv[1]); print(sorted(seen)); print(d.keys())
    m=d.get('ema') or d['model']; print('names',m.state.get('names')); print('args',d.get('train_args',{}).get('imgsz') if isinstance(d.get('train_args'),dict) else '')
    print(d.get('train_metrics'),d.get('version'),d.get('license'))
    for i,c in children(children(m)['model']).items():
        print(i,c._n,c.state.get('f'),{k:v for k,v in c.state.items() if k in('add','n','c','shortcut','num_heads','key_dim','scale','reg_max','nc','no')})
