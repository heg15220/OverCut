"""Generate a standalone local index. No web fonts, hotlinked artwork or tracking."""
import html
from bundles import INDEX, OUTPUT, WORK, IDS, atomic
from design import research, load
from series import STUDIO

def card(key):
    r=INDEX[key]
    meta=load(WORK/key/'geometry.json')
    art=research(r)
    where=str(r['year']) if r['entered'] else 'Estudios'
    folder=where+'/'+key+'/'
    chassis=html.escape(art.get('displayChassis',r['chassis']))
    team=html.escape(r['team'])
    for filename in ['hero.png',key+'.glb',key+'.blend']:
        assert (OUTPUT/folder/filename).is_file()
    kind='Parrilla' if r['entered'] else 'Prototipo' if 'first' in key else 'Estudio hipotético'
    n=meta['triangles']
    if isinstance(n,dict): n=next(iter(n.values()))
    if isinstance(n,list): n=n[0]
    d=meta['dimensions']['built']
    links=[]
    for s in art.get('sources',[]):
        url=s.get('url','')
        if url.startswith(('https://','http://')) and url not in links: links.append(url)
    refs=' '.join(f'<a href="{html.escape(url,quote=True)}" target="_blank" rel="noopener noreferrer">{i+1}</a>' for i,url in enumerate(links))
    return f"""<article data-year="{where}" data-name="{key} {team} {chassis}">
<header><b>{r['year']}</b><span>{kind} · {int(n):,} triángulos</span></header>
<a class="shot" href="{folder}hero.png"><img alt="{team} {chassis}" width="640" height="360" loading="lazy" src="{folder}hero.png"></a>
<h2>{team} <strong>{chassis}</strong></h2>
<p>{d['length']:.0f} × {d['width']:.0f} mm · Batalla {d['wheelbase']:.0f} mm</p>
<div class="more"><a href="medidas.html#{key}">Comparar a escala</a><a href="comparar.html#{key}">Antes y después</a></div>
<nav><a href="{folder}{key}.glb" download>Modelo GLB ↓</a><a href="{folder}{key}.blend" download>Blender ↓</a></nav>
<details><summary>Ficha y referencias</summary><p>{html.escape(art.get('notes',''))}</p><p>{refs}</p></details></article>"""

page="""<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>OverCut · Monoplazas 1988–2026</title>
<style>
*{box-sizing:border-box}body{margin:0 auto;padding:3vw;background:#0b0d12;color:#f6f7fa;font:16px/1.45 'Segoe UI',sans-serif;max-width:1850px}
h1{font-size:clamp(2rem,4vw,4.2rem);line-height:1;margin:.3em 0;letter-spacing:-.05em}
i,strong,summary{color:#ffcc00}i{font-weight:900;letter-spacing:2px}p,span{color:#b4bdcb}
form,nav,header{display:flex;align-items:center;gap:12px;flex-wrap:wrap}
form{padding:16px 0;background:#0b0d12;position:sticky;top:0;z-index:2}
input,select,nav a{font:inherit;background:#262b34;color:white;border:1px solid #454d5d;border-radius:4px;padding:.56em .8em;max-width:100%}
main{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(345px,100%),1fr));gap:18px}
article{background:linear-gradient(150deg,#242932,#11141a);padding:17px;border-radius:8px;align-self:start;border-top:2px solid #383e4a}
header{justify-content:space-between;font-size:13px}header b{font-size:17px}img{width:100%;height:auto;display:block}
h2{font-size:21px;margin:.3em 0 .7em;line-height:1.15}a{color:white;text-decoration:none}a:hover{text-decoration:underline}
nav a:first-child{background:#ffcb00;color:#111;font-weight:700;border-color:#ffcb00}
details{margin-top:15px;font-size:14px}summary{cursor:pointer}details a{display:inline-block;padding:6px;color:#ffcc00}
article p{font-variant-numeric:tabular-nums;margin:8px 0}
.more{display:flex;flex-wrap:wrap;gap:6px 16px;font-size:14px;margin:12px 0 16px}
.more a{text-decoration:underline;text-underline-offset:4px;text-decoration-color:#788698}
nav a:hover,.more a:hover{border-color:#ffcb00;text-decoration-color:#ffcb00}
</style><header><i>OVERCUT / MANAGER &nbsp; · &nbsp; EDITION</i><nav><a href="medidas.html">Comparar a escala</a><a href="comparar.html">Antes y después</a></nav></header><h1>Monoplazas 1988–2026</h1>
<p>378 coches de competición, un prototipo y dos estudios. Los 153 coches originales del Manager se conservan aparte.<br>
Las fichas distinguen las medidas publicadas de las reconstruidas a partir de imágenes. Algunos detalles de las decoraciones son aproximados.</p>
<form onsubmit="return false"><input type="search" id="q" placeholder="Equipo o chasis" aria-label="Buscar">
<select id="yr" aria-label="Temporada"><option value="">Todas las temporadas</option>YEARS<option>Estudios</option></select><b id="total">381 modelos</b></form>
<main>CARDS</main><script>
const rows=[...document.querySelectorAll('article')],q=document.querySelector('#q'),yr=document.querySelector('#yr');
function filter(){let n=0;for(const row of rows){row.hidden=!!(yr.value&&row.dataset.year!==yr.value)||!row.dataset.name.toLowerCase().includes(q.value.toLowerCase().trim());if(!row.hidden)n++}document.querySelector('#total').textContent=n+(n===1?' modelo':' modelos')}
q.oninput=yr.onchange=filter;filter()
</script></html>"""
if __name__=='__main__':
    keys=sorted(IDS,key=lambda k:(not INDEX[k]['entered'],-INDEX[k]['year'],k))
    years=sorted({INDEX[k]['year'] for k in keys},reverse=True)
    page=page.replace('EDITION',STUDIO.replace('-',' ').upper())
    page=page.replace('YEARS',''.join(f'<option>{y}</option>' for y in years))
    page=page.replace('CARDS',''.join(map(card,keys)))
    atomic(OUTPUT/'index.html',content=page.encode())
    print(OUTPUT/'index.html',len(keys),'models')
