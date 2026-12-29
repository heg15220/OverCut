"""Compile artist-reviewed UV zones. SRS §7.2 RF-3D-01/02/04/05/06.

Coordinates use a map scaled to 1024 on the long side. A right-angle
rotation is inside the specified box. Other angles rotate a horizontal
box around its centre. Optional m mirrors across local X before rotation.
"""
from pathlib import Path
import math
import re
import json
from collections import Counter
import sys
from vault import WORK, HERE, read, write
from brands import alias, DATA

DIR = HERE/'zones'
BASE = WORK/'external'
PHRASES = HERE/'partners.json'
COLOR=re.compile(r'^(?:[0-9a-fA-F]{6}|-)$')

def partner(text):
    if text.startswith('@'):
        return text.lower()
    return extras.get(text,alias(text))

extras = read(PHRASES) if PHRASES.exists() else {}
generic = {s.casefold() for s in DATA['generic']}

def parse(source, index):
    current=None
    for pos,line in enumerate(source.read_text('utf-8-sig').splitlines(),1):
        where = f'{source.name}:{pos}'
        line = line.strip()
        if not line or line.startswith('#'):
            continue
        if line.startswith('[') and line.endswith(']'):
            current = line[1:-1].zfill(4)
            continue
        fields=line.split(maxsplit=4 if current else 5)
        ident=current or fields.pop(0).zfill(4)
        if ident not in index or not index[ident]['uses']:
            raise ValueError(f'{where} map {ident}')
        if len(fields)!=5:
            raise ValueError(f'{where} invalid line {line}')
        x0,y0,x1,y1=map(float,fields[:4])
        args=[s.strip() for s in fields[-1].split('|')]
        finish = args[4] if len(args)>4 else ''
        arch=args[5] if len(args)>5 else ''
        if len(args)>6 or finish not in ('','rows','columns','top','bottom','clear','solid','dark','light','bull','island','overlay','fade','wrap'):
            raise ValueError(where)
        if arch and not arch.startswith('bow:'):
            raise ValueError(where)
        bow=float(arch.split(':')[1]) if arch else 0
        if not math.isfinite(bow):
            raise ValueError(where)
        original=args[0]
        angle=args[1] if len(args)>1 and args[1] else '0'
        mirror=angle.endswith('m')
        a=float(angle.removesuffix('m'))
        ink=args[2] if len(args)>2 and args[2] else '-'
        bg=args[3] if len(args)>3 and args[3] else '-'
        if not COLOR.fullmatch(ink) or not COLOR.fullmatch(bg):
            raise ValueError(f'{where} invalid colors {ink} {bg}')
        tile=index[ident]
        scale=max(tile['width'],tile['height'])/1024
        cx=(x0+x1)/2
        cy=(y0+y1)/2
        if not (x1>x0 and y1>y0 and 0<=cx*scale<tile['width'] and 0<=cy*scale<tile['height'] and math.isfinite(a)):
            raise ValueError(f'{where} {ident} box outside map {fields}')
        w,h=x1-x0,y1-y0
        if abs(a)%180==90:
            w,h=h,w
        yield ident,dict(original=original,label=partner(original),x=cx,y=cy,w=w,h=h,
                         angle=a,mirror=mirror,ink=ink,ground=bg,finish=finish,bow=bow,where=where)

def compile_zones():
    doc=read(BASE/'index.json')
    maps=doc['textures']
    groups={}
    missing=Counter()
    for source in sorted(DIR.glob('*.txt')):
        for ident,zone in parse(source,maps):
            if zone['label']==zone['original'] and not zone['label'].startswith('@'):
                if zone['original'].casefold() in generic:
                    continue
                missing[zone['label']]+=1
            groups.setdefault(ident,[]).append(zone)
    print(len(groups),'maps',sum(len(g) for g in groups.values()),'zones',len(missing),'unassigned')
    write(BASE/'missing.json',json.dumps(missing.most_common(),ensure_ascii=False,indent=1).encode())
    write(BASE/'decals.json',json.dumps(groups,ensure_ascii=False,indent=1).encode())
    if missing:
        print(missing.most_common(24))
    return groups

if __name__=='__main__':
    compile_zones()
