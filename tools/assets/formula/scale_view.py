"""Generate a local inspection page for Blender orthographic views.

RF-3D-01/02/04/05, SRS §7.2. The renderer centres the projected extents
and uses a 1.087 overscan. Undo that fit to put two cars at a common scale.
Only renderings of the original models are shown. No external dependencies.
"""
import argparse
import json
import struct
from urllib.parse import urlparse
from design import CACHE, HERE, INDEX, group, research, load
from metrology import evidence, ENVELOPES
from publish import OUTPUT, SECONDARY, atomic
from series import selection, require_current
from fleet_check import BASIS, rules

VIEWS=('side','top','front','engine','snout','hero','frontwing','rearwing','cockpit')


def item(key,draft=False,*,snapshot=False):
    r=INDEX[key]
    folder=CACHE/'build'/key
    if not draft and not snapshot:
        require_current(key,folder)
    if not all((folder/(v+'.png')).is_file() for v in VIEWS):
        raise ValueError(f'No render set for {key}')
    spec=load(folder/'geometry.json')
    if not spec.get('engineCover'):
        raise ValueError(f'No cowl measurements for {key}')
    era=group(r['year'])
    dim=spec['dimensions']
    card=evidence(key,era,r['year'])
    origin={}
    for field in ('length','width','wheelbase','trackFront','trackRear','front','rear','wingF','wingR',
                  'tyreF','tyreR','diamF','diamR'):
        category=dim['source'].get(field,'nominal' if field in dim['nominal'] else 'guide')
        measure=card.get(category,{}).get(field)
        row={'name':BASIS[category]}
        if measure:
            url=card['sources'][measure[-1]]
            if urlparse(url).scheme in ('https','http'):
                row['source']=url
            row['target']=measure[0]
            if len(measure)==3:
                row['margin']=measure[1]
        if category!='nominal' and field in card.get('nominal',{}):
            alt,source=card['nominal'][field]
            row['alternate']=alt
            if urlparse(card['sources'][source]).scheme in ('https','http'):
                row['alternateUrl']=card['sources'][source]
        origin[field]=row
    art=research(r)
    if era=='heritage':
        shape=art['shape']
        published='wheelbaseM' in shape
        ref=shape['wheelbaseM' if published else 'wheelbaseEstimateM']
        origin['wheelbase']=dict(name='de referencia' if published else 'estimada',target=round(ref*1000))
    middle=spec['metrics']['wheelHubs'].get('wheel_ml')
    title=art.get('displayChassis',r['chassis'])
    ratios={}
    for view in ('side','top','front'):
        with (folder/(view+'.png')).open('rb') as image:
            header=image.read(24)
        if header[:8]!=b'\x89PNG\r\n\x1a\n':
            raise ValueError(f'Bad image for {key} {view}')
        width,height=struct.unpack('>II',header[16:24])
        ratios[view]=height/width
    return dict(id=key,year=r['year'],team=r['team'],name=title,aspect=ratios,
                entry=key not in SECONDARY,tandem=-middle[2]*1000 if middle else None,
                exposed='exposed-engine' in art.get('special',()) or bool(spec['form'].get('trumpets')),
                mm=dim['built'],source=origin,cover=spec['engineCover'],
                wbLimit=ENVELOPES['maxWheelbase'].get(str(r['year'])),
                widthLimit=rules(r['year'])['width'])


def render(keys,draft,*,snapshot=False):
    rows=[]
    for k in keys:
        try:
            rows.append(item(k,draft,snapshot=snapshot))
        except (ValueError,FileNotFoundError,KeyError):
            if not draft:
                raise
    if len(rows)<2:
        raise ValueError('Select at least two completed cars')
    rows.sort(key=lambda c:(-c['year'],c['team'],c['name']))
    values=json.dumps(rows,ensure_ascii=False,separators=(',',':'),allow_nan=False).replace('<',r'\u003c')
    html=(HERE/'scale-view.html').read_text('utf-8').replace('/*VEHICLES*/[]',values)
    if snapshot:
        html=html.replace('<!--SOURCE_NOTE-->',
            '<p>La colección reúne escenas de varias ediciones. Cada medida procede de la escena de Blender que se muestra.</p>')
    filename='medidas-en-proceso.html' if draft else 'medidas.html'
    target=OUTPUT/filename
    atomic(target,content=html.encode('utf-8'))
    print(target,len(rows),'models')


if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('cars',nargs='*')
    source=parser.add_mutually_exclusive_group()
    source.add_argument('--draft',action='store_true',help='Temporary page for partially rendered selections')
    source.add_argument('--snapshot',action='store_true',
                        help='Use every selected scene as rendered, including previous editions')
    args=parser.parse_args()
    render(selection(args.cars or ['all']),args.draft,snapshot=args.snapshot)
