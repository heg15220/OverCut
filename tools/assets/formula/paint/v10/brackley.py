"""Earth Car. Continuous procedural ocean, land, atmospheric rim and cloud bands.

Land contours are Natural Earth 1:110m public-domain geographic data, see
research/v10/land.py. All colours, illumination, texturing and projection are
original. No imagery from the RA107, Google Earth or an atlas is used here.
"""

from functools import lru_cache
import json
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

from .marks import BLACK, RED, WHITE, bib, container, letter, path


@lru_cache(maxsize=1)
def masks():
    """Soft shelf and hard coast from the same angular grid."""
    scale=10
    size=(360*scale,180*scale)
    screen=Image.new('L',size)
    draw=ImageDraw.Draw(screen)
    file=Path(__file__).resolve().parents[2]/'research'/'v10'/'land-110m.json'
    for polygon in json.loads(file.read_text('utf-8')):
        for index,ring in enumerate(polygon):
            points=[(round((lon/100+180)*scale),round((90-lat/100)*scale)) for lon,lat in ring]
            draw.polygon(points,fill=0 if index else 255)
    return tuple(np.asarray(screen.filter(ImageFilter.GaussianBlur(radius)))
                 for radius in (.65,7,24))


def clamp(value):
    return np.clip(value,0,1)


def field(pixels,x,y):
    """Bilinear lookup. The horizontal wrap also covers the date line."""
    h,w=pixels.shape
    u,v=x.astype('i'),y.astype('i')
    f=x-u.astype('f')
    t=y-v.astype('f')
    u1=(u+1)%w
    u=u%w
    v1=(v+1)%h
    v=v%h
    a=pixels[v,u].astype('f')*(1-f)+pixels[v,u1].astype('f')*f
    b=pixels[v1,u].astype('f')*(1-f)+pixels[v1,u1].astype('f')*f
    return a+(b-a)*t


@lru_cache(maxsize=1)
def seeds():
    return np.random.default_rng(107).standard_normal((384,384),dtype='f')


def noise(x,y):
    return field(seeds(),np.remainder(x,384),np.remainder(y,384))


def coordinates(u,v,d,p,s):
    """Approximate developed lengths on the painted surfaces, in metres."""
    tip=d.noseY-d.form['tipSetback']
    if p=='nose':
        return d.dashY+v*(tip-d.dashY),(u-.5)*(.531-.37*v),.55-.28*v
    if p=='tub':
        return d.dashY+u*(tip-d.dashY),s*(.263-.183*u+.321*v),.56-.28*u-.211*v
    if p=='cockpit':
        return d.backY+u*(d.dashY-d.backY),s*(.212+.311*v),d.rimZ+.009-.213*v
    if p in ('cover','fin'):
        peak=d.backbone
        if p=='fin':
            a=d.form['uvFinTail']
            y=a+u*(d.backY-.139-a)
            high=max(peak,d.form['sailZ']+.019)
            z=high-v*(high-d.form['uvFinSill'])
        else:
            y=d.backY*(.125+.875*u)
            base=d.form.get('uvCowlSill',d.podTop-.031)
            z=peak+.004-v*(peak+.004-base)
        return y,s*(.184+.451*(peak-z)),z
    if p=='deck':
        return .129+u*(d.podY-.129),s*(.249+(d.podHalf-.251)*v),d.podTop-.027*v
    if p=='pod':
        height=d.podTop-.006-d.form.get('uvSill',d.floorZ+.042)
        return .119*d.podY+u*(.881*d.podY-.083),s*(d.podHalf-.002+.337*v),d.podTop-.006-height*v
    if p=='coverTop':
        return d.podY-.251+.344*u,s*(d.podHalf+.022+.271*v),d.podTop+.09-.362*v
    if p=='sill':
        return d.podY+.035+u*(d.wb-.471-d.podY),s*(.681-.353*u+.167*v),.39-.17*v
    if p in ('frontWing','frontFlap'):
        fore=tip-.181+.225*v if p=='frontWing' else tip-.374+.191*v
        return fore,s*(d.wingF*.5*(1-u)+.082*u),.125
    return tip-.478+.475*u,s*(d.wingF*.49+.143*v),.219-.127*v


def earth(b,d,p):
    # Work in the same coordinate system as the aero model, including each
    # handed flank. Continents need geographical handedness, not mirrored type.
    u=(np.arange(b.w,dtype='f')[None,:]+.5)/b.w
    v=(np.arange(b.h,dtype='f')[:,None]+.5)/b.h
    side=-1 if b.left else 1
    y,x,z=coordinates(1-u if b.left else u,v,d,p,side)
    y,x,z=np.broadcast_arrays(y,x,z)
    # Oblique equirectangular projection. Longitude follows the wheelbase,
    # latitude wraps down from the scuttle towards the shoulders.
    lon=(y-2.79)*61.7+6.6-10*x
    lat=4.8+x*49.7-.81*lon*.067
    # The plasma-like glint in the photographs is strongest by the airbox.
    # Preserve the black aft third and keep the front wing in deep ocean.
    q=(y-.317-.837*(z-.719)**2-.152*x*x)
    alpha=clamp((q-.378)*34)
    haze=clamp(1.11-q*1.117)**1.17
    zone=clamp(q*.825)
    grid=lon+180
    north=90-lat
    broad=noise(grid*.261,north*.173)
    grain=noise(grid*2.9,north*3.1)
    detail=noise(grid*6.37,north*7.37)
    coast=grid*10+grain*1.31+detail*.32
    ridge=north*10+noise(grid*2.13,north*1.87)*1.41
    land,surf,shelf=[field(bitmap,coast,ridge)/255 for bitmap in masks()]
    if p in ('frontEnd','frontWing','frontFlap'):
        land*=.474
    shoal=clamp(.17*shelf+.62*surf+.11*grain)
    relief=.41*broad+.29*noise(grid*.898,north*.784)+.145*grain+.091*detail
    heat=clamp(1.4-np.abs(lat-18)*.074)
    dunes=clamp(heat+.381*relief-.487)*clamp((lon+17)/18)*clamp((57-lon)/12)
    forest=clamp(.663+relief*.37-.32*dunes)
    # Trade winds curl around a broad, slowly moving weather front.
    drift=lon*.13+.37*np.sin(north*.142)+.293*broad
    current=north*.24+.461*np.sin(grid*.083)+.46*broad
    vapour=.49*noise(drift,current)+.29*noise(drift*2.12,current*3.86)
    vapour+=.174*noise(drift*4.4,current*8.46)+.111*grain+.057*detail
    clouds=clamp((vapour+.105*relief-.068)*.761)**1.39
    # Micro-strokes honour the pledged-name pattern at model scale. Do not
    # invent supporter's names. The regular columns break on the panel seams.
    thin=clamp((np.sin((x+y*.028)*658)-.34)*2.1)
    letters=((np.sin(y*121)+.8*detail+.5*grain)>.144).astype('f')
    script=.086*thin*letters
    channels=[]
    for j in range(3):
        ocean=(29,53,113)[j]+shoal*(34,91,67)[j]+relief*(9,15,28)[j]
        coastlight=(surf-land)*(58,65,56)[j]
        country=(55,90,81)[j]+forest*(17,66,34)[j]-dunes*(-114,-42,7)[j]+relief*(37,28,21)[j]
        shade=ocean*(1-land)+country*land+coastlight
        sky=(208,235,247)[j]
        shade+=(sky-shade)*clamp(.617*clouds+script)
        shade=shade*(.857+.185*zone)
        atmosphere=(119,204,238)[j]
        shade+=(atmosphere-shade)*clamp(1.527*haze+.09*grain*haze)
        shade+=np.exp(-328*(q-.448)**2)*(24,27,34)[j]
        channels.append(np.clip((8+j*4)*(1-alpha)+shade*alpha,0,255).astype('uint8'))
    b.img.paste(Image.fromarray(np.stack(channels,axis=2)))


def honda(b,p,d,c,l,alt):
    if p in ('rearWing','rearEnd','flap','flapRear'):
        b.clear('#0B0E12')
        if p=='rearEnd':
            bib(b,d,.341,.436,.543,.35,'bold',WHITE)
        elif p=='flap':
            letter(b,'myearthdream.com',.499,.509,.901,.512,'bold',WHITE)
        return
    earth(b,d,p)
    if p=='nose':
        bib(b,d,.5,.781,.797,.088,'bold',WHITE,BLACK)
        letter(b,'B',.503,.146,.297,.049,'fast',WHITE)
        path(b,[(.369,.122),(.51,.122),(.34,.147)],RED)
        container(b,.5,.922,.314,.039,RED,WHITE,.002)
        letter(b,'H',.502,.922,.208,.028,'bold',WHITE)
    elif p=='cover':
        b.oval(.898,.484,.033,.075,RED)
        b.oval(.898,.484,.029,.069,WHITE)
        letter(b,'E',.898,.484,.032,.08,'bold',RED)
    elif p=='frontFlap':
        return True
