"""Audit the new fleet independently of installation (RF-3D-01/02/04/05/06,
RNF-02/03/04, SRS §§7.2–7.3, ADR-001). All reported distances are in mm.

One row per chassis. No fitted value is treated as a measured factory dimension.
Compare each GLB with its own Blender mesh, never with a scaled bounding box.
"""
import argparse
from collections import Counter
import csv
import io
import math
from design import CACHE, DATA, HERE, INDEX, ASSETS, group, research, load
from metrology import evidence, ENVELOPES
from publish import atomic, SECONDARY
from series import STUDIO, selection, require_current, visual_hash, sha, guard, store

WORK=CACHE/'build'
REPORT=HERE.parents[2]/'docs/manager/validation/monoplazas-medidas.csv'
EDITIONS={'lod0':0,'lod1':1,'lod2':2,'hero':0}
BASIS={'spec':'publicada','photo':'estimación visual','derived':'derivada',
       'nominal':'nominal sin imponer','guide':'reconstruida'}
LIMITS=('width','length','height','wheelbase','trackFront','trackRear',
        'front','rear','wingF','wingR','topR','tyreF','tyreR','diamF','diamR')
VIEWS={'side','left','top','front','rear','hero','cockpit','wheel','engine',
       'frontwing','rearwing','snout','gearbox','back','under','radiator'}


def check(condition,description):
    if not condition:
        raise ValueError(description)


def probes_for(key):
    expected=visual_hash(key)
    probe=sha(HERE/'probe.py')
    records=[]
    for lod in range(3):
        file=CACHE/'probes'/f'fleet{lod}'/(key+'.json')
        row=load(file)
        check(row['chassis']==key and row['lod']==lod,'wrong probe '+file.name)
        check(row['shapeHash']==expected and row['probeHash']==probe,
              f'probe input changed at LOD{lod}')
        check(not row['flags'],f'LOD{lod} {row["flags"]}')
        check(not row['conflicts'],f'LOD{lod} {row["conflicts"]}')
        records.append(row)
    return records


def rules(year):
    row=next(v for v in ENVELOPES['rows'] if v[0]<=year<=v[1])
    return dict(zip(ENVELOPES['columns'],row))


def inspect_delivery(box,shape,limits,year):
    """The game consumes the quantized, recomposed mesh. Compare it to
    this resolution's probe and the appropriate set of planes independently.
    """
    mm=box['dimensions']['values']
    check('warnings' in box,'Khronos validation missing')
    check(4000<box['triangles']<420000 and 0<box['primitives']<=43,'geometry budget')
    check(abs(box['dimensions']['contactMm'])<=.21,'tyre contact')
    check(abs(mm['front']+mm['wheelbase']+mm['rear']-mm['length'])<=.04,'overall length sum')
    check(box['dimensions']['witnessErrorMm']<=.2,'rear wing compression')
    for surface in ('cowl','nose'):
        points=box['profiles'][surface]
        check(points['points']>60 and 0<=points['rmsMm']<=points['maxMm']<=.2,
              f'{surface} profile compression')
    lateral=box['dimensions']['lateralMm']
    check(max(map(abs,lateral))<=limits['width']/2+.2,'body lateral planes')
    for a,b in zip(lateral,shape['lateralMm'],strict=True):
        check(abs(a-b)<=.2,'lateral plane drift')
    if year<2011:
        check(mm['width']<=limits['width']+.2,'overall width with complete wheels')
    elif year<2022:
        # Art. 3.3, later 3.2.2, excludes the tyres, but not the rims.
        # The complete width is a conservative upper bound for both rims.
        check(mm['width']<=limits['width']+.2,'check the bare rim span separately')
    else:
        check(mm['wheelbase']<=ENVELOPES['maxWheelbase'][str(year)]+.1,'wheelbase')
    for name in ('front','rear','wingF','wingR'):
        check(mm[name]<=limits[name]+.21,f'{name} upper construction bound {mm[name]} > {limits[name]}')
    check(mm['rear']>=limits['minRear']-1.1,'rear station')
    for field in LIMITS:
        ref=shape['built'][field]
        check(math.isfinite(mm[field]) and mm[field]>0,'invalid GLB dimension '+field)
        check(abs(mm[field]-ref)<=.21,f'{field} LOD{shape["lod"]} {ref} Blender, {mm[field]} web')
    return mm


def verify_runtime(key,work,files,installed):
    log=load(work/('webgl-installed.json' if installed else 'webgl-check.json'))
    check(log['files']==files,'runtime report is stale')
    check({'eye','hero'}<=set(log['views']),'missing onboard or full view')
    levels=log['records']
    check(len(levels)==4 and {a['level'] for a in levels}==set(EDITIONS),'incomplete runtime report')
    for layer in levels:
        check(layer['id']==key and layer['installed']==bool(INDEX[key]['entered'] and installed),
              'WebGL read wrong car')
        expected=files[layer['level']]
        check(layer['bytes']==expected['bytes'] and len(layer['sha256'])==64
              and layer['sha256'].startswith(expected['sha256']), 'different bytes in browser')
        check(layer['hingeDriftMm']<=.005,'hinge drift')
        check(len(layer['displacements'])==(3 if INDEX[key]['year']==2026 else
              1 if INDEX[key]['year']>=2011 else 0),'missing dynamic aero')
        check(layer['calls']>0 and layer['triangles']>0,'empty mesh in WebGL')
        year=INDEX[key]['year']
        if 1998<=year<=2009 or 2015<=year<=2017:
            p=layer.get('driver')
            check(p and p['pilot'] and p['helmet'],'missing period driver')
            check(220<p['helmetHeightMm']<310 and p['lowerMm']==-30 and
                  p['visorDeltaMm']>0 and p['gripMm']<1,'period seat or steering grip')
            check({'visor','profile','grips'}<=set(log['views']),'missing period cockpit views')
        if year>=2018:
            p=layer['driver']
            check(p['helmet'] and p['pilot'] and p['arcMm']>0 and p['lineMm']>0 and
                  p['turnedLineMm']>0,'helmet envelope')
            check(35<p['lowerMm']<100 and p['gripMm']<1,'seat or steering grip')
            check({'visor','profile'}<=set(log['views']),'missing halo cockpit views')
    return max(a['hingeDriftMm'] for a in levels)


def check_cover(year,checks,exported):
    """Compare the same measurements, then test the independent area probe.

    The build records the section envelope. Only probe.py computes the union
    of the triangles inside the 250 x 180 mm FIA side projection window.
    """
    for level in checks:
        profile=dict(level['cover'])
        if year in (2020,2021):
            area=profile.pop('projectedAreaMm2')
            check(44990<area<=45000.001, f'cover projection LOD{level["lod"]} {area} mm²')
        if level['lod']==0:
            check(profile==exported,'cover changed during export')
        check(all(value>=-.25 for value in profile['margins'].values()),'outside engine cover envelope')


def inspect_vehicle(key,mode='build'):
    work=WORK/key
    stamp=require_current(key,work)
    source=work/(key+'.blend')
    check(sha(source)==stamp['blend'],'changed Blender file')
    check(VIEWS<=set(stamp['render']['views']),'incomplete studio render set')
    for view in VIEWS:
        with (work/(view+'.png')).open('rb') as image:
            check(image.read(8)==b'\x89PNG\r\n\x1a\n',f'invalid {view} render')
    g,files=load(work/'geometry.json'),load(work/'delivery.json')
    year=INDEX[key]['year']
    check(g['id']==key and g['year']==year and g['metrics']['scaleApplied']==1,'wrong geometry')
    form=g['form']
    for k in ('chassisLoft','noseTrace','noseRoot'):
        check(len(form[k])>=2,'missing '+k)
    if year <= 1987 and 'cowlTrace' not in form:
        # Closed covers use the chassis panel dimensions in heritage.py.
        # Inspect the resulting loft, which is independently probed below.
        for field in ('deck','rearCowl','shoulder','hoop'):
            check(form[field]>0,'missing '+field)
        measured=g['engineCover']
        check(measured['stations']>=2 and len(measured['sections'])>=2,'missing cover sections')
    else:
        check(len(form['cowlTrace'])>=2,'missing cowlTrace')
    checks=probes_for(key)
    lod0=checks[0]
    cover=lod0['cover']
    check_cover(year,checks,g['engineCover'])
    delivered={}
    limits=rules(year)
    for label,lod in EDITIONS.items():
        check(files[label]['triangles']==g['triangles'][str(lod)],'topology '+label)
        delivered[label]=inspect_delivery(files[label],checks[lod],limits,year)
    for label in [*EDITIONS,'thumb']:
        img=label=='thumb'
        name=key+('.png' if img else '.'+label+'.glb')
        path=work/'web'/name
        check(path.stat().st_size==files[label]['bytes'] and sha(path).startswith(files[label]['sha256']),
              'changed web file '+name)
        if mode=='installed' and INDEX[key]['entered']:
            path=ASSETS/('thumbs' if img else 'cars')/'formula'/str(year)/name
            check(sha(path).startswith(files[label]['sha256']),'installed bytes '+name)
    check(files['hero']['size']==4096 and files['hero']['sha256']!=files['lod0']['sha256'],
          'missing dedicated showroom edition')
    total=sum(files['lod'+str(i)]['bytes'] for i in range(3))
    check(total<=8000000,'RNF-03')
    if mode!='build':
        verify_runtime(key,work,files,mode=='installed')
    data=delivered['lod0']
    art=research(INDEX[key])
    entry=evidence(key,group(year),year)
    def basis(field):
        tag=lod0['source'].get(field)
        if not tag:
            return 'reconstruida' if field not in lod0['nominal'] else BASIS['nominal']
        return BASIS[tag]
    def reference(field):
        tag=lod0['source'].get(field)
        return entry[tag][field][0] if tag else ''
    def nominal(field):
        return lod0['nominal'].get(field,'')
    def interval(field):
        return lod0['intervals'][field] if lod0['source'].get(field) in ('photo','derived') else ''
    def max_error(field):
        return max(files[label]['profiles'][field]['maxMm'] for label in EDITIONS)
    def greatest_diff(field):
        return round(max(abs(m[field]-data[field]) for m in delivered.values()),2)
    def reach(field):
        return max(files[label]['profiles'][field]['points'] for label in EDITIONS)
    half=limits['width']/2
    measured=files['lod0']['dimensions']['lateralMm']
    kind={'prototype':'prototipo','study':'estudio'}.get(SECONDARY.get(key),'parrilla')
    return {'id':key,'año':year,'equipo':INDEX[key]['team'],
            'chasis':art.get('displayChassis',INDEX[key]['chassis']),'uso':kind,
            'largo_mm':data['length'],'referencia_largo':basis('length'),
            'largo_referencia_mm':reference('length'),'largo_nominal_alternativo_mm':nominal('length'),
            'margen_estimación_largo_mm':interval('length'),
            'ancho_con_ruedas_mm':data['width'],'referencia_ancho':basis('width'),
            'ancho_referencia_mm':reference('width'),'ancho_nominal_alternativo_mm':nominal('width'),
            'margen_estimación_ancho_mm':interval('width'),
            'ancho_sin_ruedas_mm':round(measured[1]-measured[0],2),
            'límite_ancho_mm':limits['width'],
            'alcance_límite_ancho':('ruedas incluidas' if year<2011 else
                'sin neumáticos' if year<2022 else 'sin neumáticos ni llantas y accesorios exentos'),
            'holgura_lateral_sin_ruedas_mm':round(half-max(map(abs,measured)),3),
            'altura_total_mm':data['height'],'batalla_mm':data['wheelbase'],
            'referencia_batalla':basis('wheelbase'),'batalla_referencia_mm':reference('wheelbase'),
            'batalla_nominal_alternativa_mm':nominal('wheelbase'),
            'margen_estimación_batalla_mm':interval('wheelbase'),
            'batalla_máxima_mm':ENVELOPES['maxWheelbase'].get(str(year),''),
            'vía_delantera_mm':data['trackFront'],'vía_trasera_mm':data['trackRear'],
            'referencia_vía_delantera':basis('trackFront'),'referencia_vía_trasera':basis('trackRear'),
            'voladizo_delantero_mm':data['front'],'voladizo_trasero_mm':data['rear'],
            'referencia_voladizo_delantero':basis('front'),'referencia_voladizo_trasero':basis('rear'),
            'guía_máxima_delantera_mm':limits['front'],'guía_máxima_trasera_mm':limits['rear'],
            'ala_delantera_mm':data['wingF'],'ala_trasera_mm':data['wingR'],
            'referencia_ala_delantera':basis('wingF'),'referencia_ala_trasera':basis('wingR'),
            'altura_ala_trasera_mm':data['topR'],'neumático_delantero_mm':data['tyreF'],
            'neumático_trasero_mm':data['tyreR'],'diámetro_delantero_mm':data['diamF'],
            'diámetro_trasero_mm':data['diamR'],'plano_referencia_mm':cover['datum'],
            'tapa_largo_mm':cover['length'],'tapa_ancho_máximo_mm':cover['maxWidth'],
            'tapa_cota_superior_mm':cover['peak'],'tapa_secciones':cover['stations'],
            'motor_descubierto':'sí' if 'exposed-engine' in art.get('special',()) else 'no',
            **{f'tapa_altura_a_{int(y)}_mm':z for y,z,w in cover['sections'] if 0<=y<=1250},
            **{f'tapa_ancho_a_{int(y)}_mm':w for y,z,w in cover['sections'] if 0<=y<=1250},
            **{f'tapa_margen_{k}_mm':cover['margins'].get(k,'') for k in ('beam','roof','side','shoulder','ridge')},
            'tapa_proyección_2020_2021_mm2':cover.get('projectedAreaMm2',''),
            'diferencia_largo_entre_niveles_mm':greatest_diff('length'),
            'diferencia_ancho_entre_niveles_mm':greatest_diff('width'),
            'vértices_tapa':reach('cowl'),'vértices_morro':reach('nose'),
            'error_compresión_tapa_mm':max_error('cowl'),'error_compresión_morro_mm':max_error('nose'),
            'bytes_carrera':total,'bytes_exposición':files['hero']['bytes']}


def audit(keys,mode):
    rows=[]
    failed=[]
    for key in keys:
        try:
            rows.append(inspect_vehicle(key,mode))
        except (OSError,ValueError,TypeError,KeyError,AssertionError,RuntimeError) as e:
            failed.append(key)
            print(f'{key} | {e}',flush=True)
    if failed:
        raise RuntimeError(f'{len(failed)} of {len(keys)} cars require attention.')
    return rows


def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('cars',nargs='+')
    parser.add_argument('--mode',choices=['build','runtime','installed'],default='build')
    parser.add_argument('--report',action='store_true',help='Write the complete, installed reference CSV')
    args=parser.parse_args()
    keys=selection(args.cars)
    if args.report and (args.mode!='installed' or set(keys)!=set(selection(['all']))):
        parser.error('Use all --mode installed --report')
    if not keys:
        parser.error('Empty selection')
    if args.mode=='installed':
        guard()
        manifest=load(DATA/'formula-assets.json')
        check(manifest['edition']==STUDIO,'wrong edition')
        check(set(manifest['cars'])=={k for k in selection(['all']) if INDEX[k]['entered']},
              'installed fleet differs from the eligible list')
    rows=audit(sorted(keys),args.mode)
    print(f'{len(rows)} cars, {len(rows)*4} GLBs, {len(rows)*3} geometry probes')
    print(Counter(r['uso'] for r in rows))
    for k in ('referencia_largo','referencia_ancho','referencia_batalla'):
        print(k,dict(Counter(r[k] for r in rows)))
    for k in ('error_compresión_tapa_mm','error_compresión_morro_mm','bytes_carrera',
              'diferencia_largo_entre_niveles_mm','diferencia_ancho_entre_niveles_mm'):
        print(k,max((r[k],r['id']) for r in rows))
    if args.report:
        fields=list(rows[0])
        check(all(set(r)==set(fields) for r in rows),'non-uniform fields in CSV')
        stream=io.StringIO(newline='')
        out=csv.DictWriter(stream,fieldnames=fields,lineterminator='\n')
        out.writeheader()
        out.writerows(rows)
        atomic(REPORT,content=stream.getvalue().encode('utf-8-sig'))
        store(CACHE/'studio-audit.json',{'csv':sha(REPORT),'catalogue':manifest['hash'],
              'receipts':{k:sha(WORK/k/'delivery.json') for k in keys}})
        print(REPORT.name,sha(REPORT))


if __name__=='__main__':
    main()
