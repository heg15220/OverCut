"""Audit production paint calls and Blender UVs, without writing any files."""
from pathlib import Path
import math
import sys
from unittest.mock import patch

HERE=Path(__file__).resolve().parents[2]
sys.path[:0]=[str(HERE),str(HERE.parent/'.cache/atlas-libs')]

import numpy as np
from PIL import Image
from build import Car, Finish
from custom import draw
from design import INDEX, research
from livery import Brush, SCALE, panel_aspects, panel_bounds, region_colors
from shell import shell
from wings import wings
import frontpaint


def require(test,problem):
    if not test:
        raise ValueError(problem)


def assert_scheme(d,scheme):
    photos=set()
    views=set()
    for prefix in scheme['sources']:
        choices=[p for p in d.art['sources'] if p.get('image') and
                 p.get('sha256','').startswith(prefix)]
        require(len(prefix)==16 and len(choices)==1,d.id+' missing or ambiguous photo')
        require(choices[0].get('url') and prefix not in photos,d.id+' source metadata')
        views.update(choices[0]['views'])
        photos.add(prefix)
    require({'side','front3q','front','top'}<=views,d.id+' incomplete views')
    coats,rows=scheme['coats'],scheme['rows']
    require(len(scheme['centre'])==2 and len(coats)==len(rows)==4,d.id+' blade count')
    spans={}
    for code,(a,b) in zip(coats,rows):
        require(0<=a<b<=1,d.id+' invalid image strip')
        if not code.startswith('@'):
            continue
        x,y=scheme[code]
        require(0<x<y<=1000,d.id+' transverse bounds')
        require(spans.get(code,0)==a,d.id+' gap or duplicate strip on '+code)
        spans[code]=b
    if 'inboard' in scheme:
        code,a,b=scheme['inboard']
        require(spans.get(code,0)<=a<b<=1,d.id+' inboard logo overlaps blade')
    if 'strip' in scheme:
        require(0<=scheme['outer'][0]<scheme['outer'][1]<scheme['strip'][0]<
                scheme['strip'][1]<=1,d.id+' overlap at wing root')
    return photos


def artwork(d):
    """Call the actual painters at export resolution on both halves."""
    ratios=panel_aspects(d)
    colours=region_colors(d,False)
    labels=d.art.get('labels',{})
    for k in ('frontWing','frontFlap','frontEnd'):
        x,y,x1,y1=panel_bounds(k)
        for left in (True,False):
            img=Image.new('RGB',((x1-x)*SCALE,(y1-y)*SCALE),colours[k])
            require(draw(Brush(img,left,ratios.get(k)),k,d,colours,labels,False),d.id+' '+k)
    d.paint_flap=True


def check(d,lod,scheme):
    d.lod=lod
    d.finish=Finish.layout(d)
    d.parts,d.aero_section,d.guide,d.mounts={},{},{},{}
    shell(d)
    drawn=set()
    original=frontpaint.project

    def audit(car,part,s,i,start,grid):
        original(car,part,s,i,start,grid)
        problem=f'{d.id} LOD{lod} side {s} leaf {i}'
        require((s,i) not in drawn,problem+' repeated')
        drawn.add((s,i))
        count=4*(len(grid)-1)*(len(grid[0])-1)
        under=part.uv[start+count:start+2*count]
        carbon=d.finish.mapping('carbon')(.5,.5)
        require(len(under)==count and all(x==carbon for x in under),problem+' painted underside')
        top=np.asarray(part.uv[start:start+count])
        code=scheme['coats'][i]
        atlas=d.finish.mapping(d.finish.side(code,s))
        if not code.startswith('@'):
            require(np.allclose(top,atlas(0,0)),problem+' missing solid colour')
            return
        a,b=scheme[code]
        xmin,xmax=scheme['outer'] if code=='@frontWing' and 'outer' in scheme else (0,1)
        lo,hi=scheme['rows'][i]
        skew=scheme.get('skew',[0]*4)[i]
        # Independently unfold each upward grid, preserving the winding of
        # the two sides. The lateral coordinate is measured in millimetres.
        x=np.abs(np.asarray(grid)[:,:,0])*1000
        chord=.5-.5*np.cos(np.linspace(0,math.pi,len(grid)))[:,None]
        v=lo+(hi-lo)*chord
        u=np.clip((x-a)/(b-a),0,1)
        u=np.clip(u+skew*(.5-chord)/(b-a),0,1)
        u=xmin+(1-u)*(xmax-xmin)
        uv=np.stack(np.broadcast_arrays(*atlas(u if s>0 else 1-u,v)),axis=-1)
        corners=[uv[:-1,:-1],uv[1:,:-1],uv[1:,1:],uv[:-1,1:]]
        if s<0:
            corners[1],corners[3]=corners[3],corners[1]
        expected=np.stack(corners,axis=-2).reshape(-1,2)
        require(np.allclose(top,expected,rtol=0,atol=.000001),problem+' warped chart')

    with patch.object(frontpaint,'project',audit):
        wings(d)
    require(len(drawn)==8,d.id+' missing profile')
    for s,side in ((1,'r'),(-1,'l')):
        end=d.parts['front_wing_ep_'+side]
        if 'inboard' in scheme:
            code,low,high=scheme['inboard']
            tile=d.finish.mapping(d.finish.side(code,-s))
            a,b=tile(0,low),tile(1,high)
            n=len(end.faces[0])
            actual=np.asarray(end.uv[n:n*2])
            require(np.allclose(actual.min(axis=0),a) and np.allclose(actual.max(axis=0),b),
                    d.id+' inboard face')
        if 'lip' in scheme:
            marker=d.finish.mapping(scheme['lip'][0])(.5,.5)
            require(marker in end.uv,d.id+' missing diveplane colour')
    for name,p in d.parts.items():
        if name.startswith('front_wing'):
            require(sum(map(len,p.faces))==len(p.uv),d.id+' missing UV corners')
            p_uv=np.asarray(p.uv)
            require(np.all((0<=p_uv)&(p_uv<=1)),d.id+' invalid UV')
    Finish.mapping_for.cache_clear()


def main():
    seen=set()
    photos=set()
    sides=0
    for year in range(2022,2026):
        keys={k for k,r in INDEX.items() if not r['existing'] and r['year']==year}
        sheet=frontpaint.workshop(year)
        require(keys==set(sheet),f'{year} chassis list')
        for k,r in sheet.items():
            car=Car(INDEX[k],research(INDEX[k]))
            photos.update(assert_scheme(car,r))
            sides+=int('inboard' in r)
            car.lod=0
            artwork(car)
            for lod in range(3):
                check(car,lod,r)
            seen.add(k)
    total=len(seen)
    print(total,'cars,',len(photos),'photo references,',sides,'inboard liveries,',
          total*6,'charts,',total*3,'Blender builds,',24*total,'upper and lower skin pairs')


if __name__=='__main__':
    main()
