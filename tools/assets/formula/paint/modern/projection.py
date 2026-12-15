"""Lay out a single orthographic design across the side of the car.

A stripe crossing the cooling shoulder is sampled at the elevations of the actual
shell stations. The thin rear spine has a separate UV chart on the same axis.
No rendered imagery is involved. The working canvas holds only the vector marks
supplied by the livery painter.
"""
from copy import copy

import numpy as np
from PIL import Image

from livery import Brush


def _shoulder(d, b, canvas, low, high):
    """Unroll the eight shoulder vertices used by flanks.pods' deck strip."""
    from flanks import pod_section, pod_stations
    full=copy(d)
    full.lod=0
    stations=pod_stations(full)
    knots=np.array([pod_section(full,1,st)[3:11] for st in stations],dtype=np.float32)
    start=stations[0][0]
    axis=np.linspace(start,d.podY,b.w,dtype=np.float32)
    # First interpolate along the car, then across the eight non-uniform heights.
    levels=np.array([np.interp(axis,row[:,1],row[:,2]) for row in knots.transpose(1,0,2)])
    if d.venturi or d.form.get('flattenDeck'):
        # A purely vertical projection through the deep 2022+ shoulder valleys
        # prints the side word three times (outer face, inner wall, second lip).
        # Unwrap once along the section instead, with a shallower scale for the
        # almost horizontal inner deck. Its junction with the flank stays exact.
        spans=np.array([np.interp(axis,row[:,1],row[:,0]) for row in knots.transpose(1,0,2)])
        delta=np.hypot(np.diff(spans,axis=0),np.diff(levels,axis=0))
        arc=np.cumsum(delta[::-1],axis=0)[::-1]
        levels[:-1]=levels[-1]+arc*(.54+.34*np.exp(-arc/.083))
    rows=np.linspace(0,7,b.h,dtype=np.float32)[:,None]
    ix=np.minimum(rows.astype(np.int32),6)
    point=levels[ix[:,0]]*(1.-(rows-ix))+levels[ix[:,0]+1]*(rows-ix)
    scan=np.clip((high-point)/(high-low)*(canvas.h-1),0,canvas.h-1)
    if b.left:
        scan=scan[:,::-1]
        axis=d.podY-axis[::-1]
    cols=np.rint(axis/d.podY*(canvas.w-1)).astype(np.int32)
    i=np.minimum(scan.astype(np.int32),canvas.h-2)
    f=(scan-i).astype(np.float32)[...,None]
    pixels=np.asarray(canvas.img)
    a=pixels[i,cols]*(1-f)+pixels[i+1,cols]*f
    b.img.paste(Image.fromarray(a.clip(0,255).astype('uint8')))


def flank(b, part, d, draw, *, split=False):
    """Project a broad side mark to four UV charts. x runs from rear axle to radiator."""
    low=d.floorZ+.042
    peak=d.backbone
    high=peak+.004
    aspect=d.podY/(high-low)
    # One layout is unwrapped onto four charts. Keep one canvas per side
    # while building this design only. A 2K flank preserves the thin keylines.
    cache=d.__dict__.setdefault('_flank_art',{})
    layer='cowl' if part in ('fin','cover') else 'pod'
    token=(draw,b.left,layer if d.venturi or split else 'full')
    if token not in cache:
        canvas=Brush(Image.new('RGB',(round(896*aspect),896)),b.left,aspect)
        canvas.layer=layer
        draw(canvas,d)
        cache[token]=canvas
    canvas=cache[token]
    if part=='deck':
        _shoulder(d,b,canvas,low,high)
        return
    if part=='pod':
        start=max(d.form.get('podTail',.052),d.podY*.119)
        stop=d.podY-.083
        top=d.podTop-.006
        sill=d.form.get('uvSill',low)
    elif part=='cover':
        start=d.backY*.125
        stop=d.backY
        top=high
        default=d.form.get('uvCowlSill',min(d.podTop-.031,peak-.162))
        sill=d.art.get('paint',{}).get('uvCowlSill',default)
    elif part=='fin':
        full=d.fin=='full'
        end=d.form.get('sailY',d.tailY+.272 if full and d.year==2017 else .075 if full else d.backY*.23)
        start=d.form.get('uvFinTail',end)
        stop=d.backY-.139
        edge=d.form.get('sailZ',peak-.054 if full else peak-.126 if d.fin=='cut' else peak-.267)
        top=max(edge+.019,peak)
        sill=d.form.get('uvFinSill',edge-.341)
    else:
        raise ValueError(f'Unsupported continuous body panel {part}')
    if b.left:
        start,stop=d.podY-stop,d.podY-start
    box=(canvas.w*start/d.podY,canvas.h*(high-top)/(high-low),
         canvas.w*stop/d.podY,canvas.h*(high-sill)/(high-low))
    image=canvas.img.transform((b.w,b.h),Image.Transform.EXTENT,box,Image.Resampling.BICUBIC,
                               fillcolor=d.art['colors'][0])
    b.img.paste(image)
