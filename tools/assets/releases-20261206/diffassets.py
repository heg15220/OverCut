import os, sys, collections
S=sys.argv[1]
remote=collections.defaultdict(dict)
for line in open(S+'/remote.tsv',encoding='utf-8'):
    tag,name,size=line.rstrip('\n').split('\t'); remote[name][tag]=int(size)
need=[]; same=0; groups=collections.Counter(); newnames=collections.Counter()
for root,dirs,files in os.walk('.'):
    for f in files:
        if not (f.endswith('.glb') or f.endswith('.png')): continue
        p=os.path.relpath(os.path.join(root,f),'.').replace(os.sep,'/')
        top=p.split('/')[0]
        size=os.path.getsize(p)
        r=remote.get(f,{})
        if any(v==size for v in r.values()): same+=1; continue
        if top=='cars': grp='cars-'+p.split('/')[1]
        elif top=='helmets': grp='helmets-thumbs' if f.endswith('.png') else ('helmets-lod0' if '.lod0.' in f else 'helmets-lod1')
        else: grp=top
        need.append((grp,p,size)); groups[grp]+=1
        if not r: newnames[grp]+=1
open(S+'/need.tsv','w',encoding='utf-8').write(''.join(f'{g}\t{p}\t{s}\n' for g,p,s in need))
print('identical already uploaded:',same,' to upload:',len(need),' MB:',round(sum(s for _,_,s in need)/1e6))
print(dict(groups)); print('never uploaded (new names):',dict(newnames))
