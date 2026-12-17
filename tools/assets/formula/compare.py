"""Private in-workspace A/B contact viewer. Keep the two render caches separate."""
import json
from design import CACHE, HERE, INDEX, research
from reference_views import POSES
from series import STUDIO

OUTPUT=HERE.parents[2]/'outputs/OverCut-F1-1988-2026'
STAGES=(('studio-6-bridge','Studio 6 · Con puente'), ('studio-5-comparison','Studio 5'),
        ('studio-4-comparison','Studio 4'), ('studio-3-comparison','Studio 3'),
        ('studio-2-comparison','Studio 2'),
        ('check','Primer modelo'))
CURRENT=CACHE/'build'
STANDARD=('hero','side','left','front','rear','top','back','wheel','frontwing','rearwing',
          'cockpit','snout','engine','radiator','gearbox','under')
GAME=('hero','profile','eye','visor','grips','headon','bow','cockpitHigh','back','podium')

HTML="""<!doctype html>
<html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>OverCut · Comparador de monoplazas</title>
<style>
*{box-sizing:border-box}body{max-width:1640px;padding:2vw 3vw;margin:auto;background:#0c0e12;color:#f8fafc;font:16px/1.45 'Segoe UI',sans-serif}
header,nav,footer{display:flex;align-items:center;gap:12px;flex-wrap:wrap}
b{color:#ffc800;font-size:15px;font-weight:900;font-style:italic;letter-spacing:1px}
header{justify-content:space-between}small,footer,aside{color:#b4beca}
h1{font-size:clamp(23px,3.8vw,52px);line-height:1.04;margin:.48em 0;letter-spacing:-.04em}
button,select,a{border-radius:4px;padding:.54em .85em;background:#1e242e;color:#eef6ff;font:inherit;border:1px solid #444d5b;cursor:pointer;text-decoration:none}
button:hover,a:hover{border-color:#ffc800}select{max-width:100%;font-weight:600}
section{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;margin:18px 0}
figure{margin:0;position:relative;background:radial-gradient(ellipse at 60% 40%,#303945,#181d24);border-top:2px solid #687481;min-width:0}
figure:last-child{border-color:#ffc800}figcaption{padding:10px 14px;font-weight:700}
figure:last-child figcaption{color:#ffc800}img{width:100%;height:auto;max-height:62vh;object-fit:contain;display:block}
figure a{display:block;border:0;background:none;cursor:zoom-in;padding:0 10px 14px}
footer a{color:white}footer a:last-of-type{background:#ffc800;color:#111;font-weight:700}
aside{font-size:14px;margin:18px 0}main{display:flex;flex-wrap:wrap;gap:8px;margin-top:8px}main button{font-size:14px}
#game{border-top:1px solid #444d5b;padding-top:10px;margin-top:10px}
#compare{margin-top:16px;font-size:14px;color:#b4beca}
#cars{min-width:0}button:focus-visible,select:focus-visible,a:focus-visible{outline:2px solid #ffd232;outline-offset:3px}
button[aria-pressed=true]{color:#111;background:#ffc800;border-color:#ffc800}
[hidden]{display:none!important}.single{grid-template-columns:1fr}
@media(max-width:850px){section{grid-template-columns:1fr}img{max-height:38vh}nav{gap:6px}select{max-width:calc(100% - 112px)}}
@media(max-width:540px){main{flex-wrap:nowrap;overflow-x:auto;padding-bottom:8px;scrollbar-color:#ffc800 #1e242e}main button{white-space:nowrap}h1{font-size:21px}}
</style>
<header><b>OVERCUT &nbsp; / &nbsp; MANAGER</b><small id="status"></small><nav><a href="index.html">Catálogo</a><a id="measure" href="medidas.html">Comparar a escala</a></nav></header>
<h1 id="name"></h1>
<nav><button id="prev" aria-label="Anterior">←</button><select id="season" aria-label="Temporada"><option value="">Todas las temporadas</option></select><select id="cars" aria-label="Monoplaza"></select><button id="next" aria-label="Siguiente">→</button></nav>
<main><nav id="tabs" aria-label="Vistas de Blender"></nav>
<nav id="game" aria-label="Vistas del juego"></nav></main>
<nav id="compare"><label for="stage">Comparar con</label><select id="stage"></select></nav>
<aside id="matched" hidden>Ángulo ajustado a la fotografía de referencia. Se ha fijado la misma cámara en ambas escenas. Para medir, abre la comparación a escala.</aside>
<section id="frames">
<figure id="prevFrame"><figcaption id="oldName"></figcaption><a id="old" target="_blank" rel="noopener"><img alt="Render anterior"></a></figure>
<figure><figcaption id="newName"></figcaption><a id="new" target="_blank" rel="noopener"><img alt="Render de la reconstrucción"></a></figure>
</section>
<footer><span id="spec"></span><a id="blend" download>Blender ↓</a><a id="glb" download>GLB ↓</a></footer>
<aside>Selecciona una vista o abre la imagen a tamaño completo. Las flechas del teclado cambian de coche.
Las vistas estándar se ajustan a cada coche. Las de referencia conservan el encuadre entre ambas ediciones.
Las medidas corresponden a la malla. Algunas cotas se han estimado a partir de fotografías.</aside>
<script>
const data=PAYLOAD;
const editions=EDITIONS, edition=CURRENT_EDITION;
const $=id=>document.getElementById(id);
const root='../../tools/assets/.cache/formula/';
const select=$('cars');
const views={hero:'Perspectiva',side:'Perfil',left:'Izquierda',front:'Frente',rear:'Trasera',top:'Planta',back:'Tres cuartos',wheel:'Rueda',frontwing:'Ala delantera',rearwing:'Ala trasera',cockpit:'Habitáculo',snout:'Morro',engine:'Tapa motor',radiator:'Pontón',gearbox:'Difusor',under:'Fondo'};
Object.assign(views,{'match-f2004m':'Referencia · Ferrari','match-rb5':'Referencia · Montmeló',
  'match-mp422':'Referencia · Frontal del MP4-22',
  'match-w12f':'Referencia · Tres cuartos','match-w12r':'Referencia · Zaga','match-w12nose':'Referencia · Frontal'});
const gameShots={hero:'Perspectiva',profile:'Piloto',eye:'A bordo',visor:'Visera',grips:'Volante',headon:'Frontal',bow:'Morro',cockpitHigh:'Desde arriba',back:'Zaga',podium:'Presentación'};
for(const [key,name] of Object.entries(gameShots))views['webgl-hero-'+key]='Juego · '+name;
for(const year of new Set(data.map(c=>c.id.slice(0,4))))$('season').add(new Option(year,year));
const byKey=new Map(data.map(c=>[c.id,c]));
function populate(id){
  select.replaceChildren();
  for(const c of data)if(c.id.startsWith($('season').value))select.add(new Option(c.label,c.id));
  if(byKey.has(id)&&id.startsWith($('season').value))select.value=id;
}
const [initial,angle]=location.hash.slice(1).split(',');
let view=Object.hasOwn(views,angle)?angle:'hero';
let stage='studio-5-comparison';
function show(){
  const c=byKey.get(select.value),v=c.shots;
  if(!v[view])view='hero';
  $('name').textContent=c.label;
  $('status').textContent='COMPARADOR   /   '+String(select.selectedIndex+1).padStart(3,'0')+'  DE  '+select.length;
  $('tabs').replaceChildren();
  $('game').replaceChildren();
  for(const [key,name] of Object.entries(views))if(v[key]){
    const b=document.createElement('button');b.textContent=name;b.setAttribute('aria-pressed',String(key===view));
    b.onclick=()=>{view=key;show();document.querySelector('[aria-pressed=true]').focus({preventScroll:true})};
    $(key.startsWith('webgl-')?'game':'tabs').append(b);
  }
  $('game').hidden=!$('game').childElementCount;
  $('matched').hidden=!view.startsWith('match-');
  const old=v[view].includes(stage)?stage:v[view][0];
  $('stage').replaceChildren(...v[view].map(key=>new Option(editions[key],key)));
  $('stage').value=old||'';
  $('compare').hidden=v[view].length<2;
  $('prevFrame').hidden=!old;$('frames').classList.toggle('single',!old);
  $('oldName').textContent=editions[old]||'';
  $('newName').textContent=edition+(view.startsWith('webgl-')?' · Cargador del Manager':' · Blender');
  for(const [id,dir] of [['old',old],['new','build']]){
    if(!dir)continue;
    const link=$(id);link.href=root+dir+'/'+c.id+'/'+view+'.png';link.firstElementChild.src=link.href;
  }
  const folder=root+'build/'+c.id+'/';
  $('blend').href=folder+c.id+'.blend';$('blend').hidden=!c.blend;
  $('glb').href=folder+'web/'+c.id+'.hero.glb';$('glb').hidden=!c.glb;
  $('spec').textContent=c.info;
  $('measure').href='medidas.html#'+c.id;
  history.replaceState(null,'','#'+c.id+(view==='hero'?'':','+view));
}
function step(n){select.selectedIndex=(select.selectedIndex+n+select.length)%select.length;show()}
$('prev').onclick=()=>step(-1);$('next').onclick=()=>step(1);select.onchange=show;
$('stage').onchange=()=>{stage=$('stage').value;show()};
$('season').onchange=()=>{populate(select.value);show()};
document.addEventListener('keydown',e=>{if(e.target.tagName==='SELECT')return;if(e.key==='ArrowRight')step(1);if(e.key==='ArrowLeft')step(-1)});
populate(byKey.has(initial)?initial:'2007-mclaren-mp4-22');
show();
</script></html>"""


def render():
    data=[]
    for k,row in sorted(INDEX.items()):
        cur=CURRENT/k
        if row['existing'] or not (cur/'hero.png').exists():
            continue
        art=research(row)
        values=json.loads((cur/'geometry.json').read_text('utf-8')).get('dimensions',{}).get('built',{})
        created=(cur/(k+'.blend')).stat().st_mtime
        names=list(STANDARD)+['match-'+name for name,pose in POSES.items() if pose.chassis==k]
        # A browser photo from an older delivery can outlive a build.
        # Require the report to identify the installed bytes for this car.
        report=cur/'webgl-installed.json'
        if report.is_file() and (cur/'delivery.json').is_file():
            ws=json.loads(report.read_text('utf-8'))
            if ws['files']==json.loads((cur/'delivery.json').read_text('utf-8')):
                names.extend('webgl-hero-'+v for v in GAME if v in ws['views'])
        shots={name:[dir for dir,_ in STAGES if (CACHE/dir/k/(name+'.png')).is_file()] for name in names
               if (cur/(name+'.png')).is_file() and (cur/(name+'.png')).stat().st_mtime>=created}
        if 'hero' not in shots:
            continue
        spec='  ·  '.join(f'{name} {values[q]:.0f} mm' for q,name in
                        [('length','Largo'),('width','Ancho'),('height','Alto'),('wheelbase','Batalla'),
                         ('wingF','Ala delantera'),('wingR','Ala trasera')] if q in values)
        label=f"{row['year']}   {row['team']} {art.get('displayChassis',row['chassis'])}"
        data.append(dict(id=k,label=label,shots=shots,info=spec,
                         blend=(cur/(k+'.blend')).is_file(),
                         glb=(cur/'web'/(k+'.hero.glb')).is_file() and (cur/'delivery.json').is_file()
                         and (cur/'delivery.json').stat().st_mtime>(cur/'geometry.json').stat().st_mtime))
    if not data:
        raise ValueError('No finished renders')
    OUTPUT.mkdir(exist_ok=True,parents=True)
    template=HTML.replace('EDITIONS',json.dumps(dict(STAGES))).replace(
             'CURRENT_EDITION',json.dumps(STUDIO.replace('-',' ').title()))
    (OUTPUT/'comparar.html').write_text(template.replace('PAYLOAD',json.dumps(data,ensure_ascii=False).replace('<',r'\u003c')),'utf-8')
    print(len(data),'cars,',sum(c['glb'] for c in data),'with compact GLB')


if __name__=='__main__':
    render()
