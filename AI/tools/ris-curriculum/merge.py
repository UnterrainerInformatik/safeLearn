import json,sys
out=[]
for f in sys.argv[1:]: out+=json.load(open(f))
g=lambda e:e.get('grade')
assert all(g(e) for e in out),'kept entries need gen.py existing, not merge'
out.sort(key=lambda e:(g(e),{'year':0,'first':1,'second':2}[e['semester']]))
names=[e['name'] for e in out]; assert len(names)==len(set(names)),[n for n in names if names.count(n)>1]
per={}
for e in out: per[g(e)]=per.get(g(e),0)+1
assert max(per.values())<=24,per
print(per,len(out),file=sys.stderr); print(json.dumps(out,ensure_ascii=False))
