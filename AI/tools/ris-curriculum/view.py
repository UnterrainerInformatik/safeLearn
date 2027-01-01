import json,sys
res=json.load(open(__import__('os').environ.get('PARSED','parsed.json')))
for k in sys.argv[1].split(','):
    gr=[int(x) for x in sys.argv[2].split(',')] if len(sys.argv)>2 else None
    print('=====',k)
    for i,m in enumerate(res[k]):
        if gr and m['grade'] not in gr: continue
        print(f"--- m{i} grade {m['grade']} sem {m['sem']}  ({len(m['bullets'])}b/{len(m['lehrstoff'])}l)")
        for j,b in enumerate(m['bullets']): print(f"  b{j} [{b['area'] or ''}] {b['lead'] if j==0 or b['lead']!=m['bullets'][j-1]['lead'] else '~'} // {b['text']}")
        for j,l in enumerate(m['lehrstoff']): print(f"  l{j} [{l['area'] or ''}] {l['text']}")
