"""RF-3D-01/02/05. Offline check of the side photographs against design sections."""
import argparse
from html import escape
from math import hypot, sqrt
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from design import CACHE, INDEX, Design, group, research
from forebody import close_tip, fair
from metrology import read_sheet


PHOTOS = CACHE / 'references/v10/photos'
OUT = CACHE / 'v10-qa'


def image_url(shot):
    key = shot['photo']
    if len(key) != 20 or not all(c in '0123456789abcdef' for c in key):
        raise ValueError(f'Invalid image key {key}')
    filename = key + '.jpg'
    if (PHOTOS / filename).is_file():
        return '../references/v10/photos/' + filename
    return None


def projection(d, evidence):
    """Align the hub centres, then compensate for roll, yaw and camera height.

    The single-view correction is approximate. Weight the tyre scale more
    heavily if the physical wheelbase itself comes from a photograph.
    """
    p = evidence['profile']
    rx, ry, fx, fy = p['axles']
    dx, dy = fx - rx, fy - ry
    scale = d.wb * 1000 / (dx * dx + dy * dy)
    yaw = p['yaw'] * .001
    v = p['vertical']
    peak, road = v['tyre']
    left, right = v['plate']
    width, diameter, span, tread = v['datum']
    pitch = v['pitch'] / 1000 if 'pitch' in v else (right - left) / span if right else 0
    cosine = sqrt(1 - pitch * pitch)
    height = (diameter * cosine + abs(pitch) * tread * .61) / (peak - road)
    weight = .34 if 'wheelbase' in evidence['spec'] else .57
    vertical = scale * (1 + (height - 1) * weight) / (cosine * hypot(1, yaw))
    if dx < 0:
        vertical = -vertical
    # Distance of the photographed hub face from the car's median plane.
    plane = width / 2 - 55
    a, b, c, e = dx * scale, -dy * vertical, dy * scale, dx * vertical
    x = -yaw * plane - a * rx - c * ry
    z = -diameter / 2 + pitch * plane / cosine - b * rx - e * ry
    return ' '.join(f'{v:.6f}' for v in (a, b, c, e, x, z))


def nose(d):
    """Use the same longitudinal interpolator as shell.nose_shell."""
    f = d.form
    root = d.dashY - .023
    end = (d.wingY if d.feature('walrus') else d.noseY) - f.get('tipSetback', .081)
    rows = [(root, f.get('scuttleWidth', 568) * .0005, .099, d.coaming, .51)]

    def section(y, w, low, high, k):
        return y, w * .0005, d.floorZ + low / 1000, d.floorZ + high / 1000, k

    rows.append(section(d.wb + .150, *f['noseRoot']))
    rows.extend(section(end - offset * .001, *row) for offset, *row in f['noseTrace'])
    d.lod = 0
    return close_tip(d, fair(d, rows, root, d.wb, end))


def path(css, pairs):
    points = ' '.join(f'{y * 1000:.1f},{-z * 1000:.1f}' for y, z in pairs)
    return f'<polyline class="{css}" points="{points}"/>'


def panel(row, photos):
    d = Design(row, research(row))
    e = read_sheet('v10', d.year)[d.id]
    p = e['profile']
    data = p['forebody']
    f = d.form
    result = [f'<article id="{escape(d.id)}"><h2>{escape(d.id)} '
              f'<small>Batalla {d.wb * 1000:.0f} mm</small></h2>',
              '<svg role="img" aria-label="Perfil lateral con estaciones" viewBox="-650 -1250 5420 1320">']
    photo = image_url(p) if photos else None
    if photo:
        w, h = p['size']
        result.append(f'<image class="photo" href="{photo}" preserveAspectRatio="none" '
                      f'width="{p["frame"]}" height="{p["frame"] * h / w:.3f}" '
                      f'transform="matrix({projection(d, e)})"/>')
    result.append('<g class="grid">')
    for y in range(-600, 4800, 100):
        result.append(f'<path d="M{y} -1250 V0"/>')
    for z in range(-1200, 1, 100):
        result.append(f'<path d="M-650 {z} H4770"/>')
    result.append('</g>')
    for x, name in [(0, 'XR'), (1000 * d.wb, 'XF')]:
        result.append(f'<path class="axis" d="M{x} -1250 V0"/><text x="{x}" y="57">{name}</text>')
    rows = nose(d)
    result.append(path('dorsal', ((y, z) for y, _, _, z, _ in rows)))
    result.append(path('lower', ((y, z) for y, _, z, _, _ in rows)))
    adjustment = d.backbone - f['hoop']
    result.append(path('cover', ((y, z + adjustment * w) for y, _, z, _, _, _, w in f['cowlTrace'])))
    if 'finTrace' in f:
        result.append(path('fin', ((y, z + adjustment * w) for y, z, w in f['finTrace'])))
    result.append('</svg><div class="refs">')
    for i, shot in enumerate([p, *data['angles']]):
        href = escape(e['sources'][shot['src']])
        url = image_url(shot) if photos else None
        name = f'Contraste {i}' if i else 'Perfil'
        img = f'<img class="photo" loading="lazy" src="{url}" alt=""/>' if url else ''
        result.append(f'<a href="{href}">{img}{name} ↗</a>')
    result.append(f'</div><p>{escape(data["note"])}</p></article>')
    return '\n'.join(result)


PAGE = """<!doctype html>
<html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width">
<title>OverCut · Perfiles de 1996 a 2009</title>
<style>
*{box-sizing:border-box}body{margin:auto;max-width:1390px;padding:1rem;background:#111720;
color:#edf2f7;font:16px/1.5 system-ui}h1{font-size:1.55rem}h2{font-size:1.15rem}small{color:#c6d2e3}
article{scroll-margin-top:6rem;margin-top:1.8rem;border-top:1px solid #576378}label{margin-right:1rem;cursor:pointer}
nav{position:sticky;top:0;padding:.6rem 0;background:#111720f5}nav a{display:inline-block;margin:.4rem .8rem 0 0}
svg{display:block;width:100%;background:#172231;overflow:hidden}image{opacity:.79}
polyline,path{fill:none;stroke-width:1.8;vector-effect:non-scaling-stroke}
.grid path{stroke:#b0dceb;stroke-width:1;opacity:.2}.axis{stroke:#ffc000;stroke-dasharray:12 9}
text{fill:#ffc000;font:bold 56px system-ui}.dorsal{stroke:#5bfff4}.lower{stroke:#67b4ff}
.cover{stroke:#ffb72a}.fin{stroke:#ff76da}
.refs{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin-top:8px}
a{display:block;color:#ffda4e;font-size:clamp(.7rem,2vw,.92rem)}img{display:block;object-fit:contain;
width:100%;height:clamp(55px,13vw,162px);background:#172231}
nav:has(#photos:not(:checked))~article .photo,nav:has(#grid:not(:checked))~article .grid,
nav:has(#sections:not(:checked))~article polyline{display:none}
</style>
<h1>OverCut · Perfiles laterales</h1>
<p>Cuadrícula de 100 mm. Los trazos turquesa y azul siguen el dorso y la base del morro.
El naranja y el rosa unen las secciones de diseño de la tapa y la aleta antes del ajuste
geométrico de Blender. Los ejes XR y XF se proyectan sobre el plano central del coche.
La perspectiva puede desplazar las ruedas visibles respecto a esas líneas.</p>
<nav>
<input id="photos" type="checkbox" checked><label for="photos">Fotografías locales</label>
<input id="sections" type="checkbox" checked><label for="sections">Perfiles</label>
<input id="grid" type="checkbox" checked><label for="grid">Cuadrícula</label>
"""


def main():
    parser = argparse.ArgumentParser(description='Comparar perfiles laterales de 1996 a 2009.')
    parser.add_argument('selector', nargs='?', default='all', help='Año, identificador o all')
    parser.add_argument('--lines', action='store_true', help='Omitir todas las imágenes de la caché.')
    args = parser.parse_args()
    cars = [r for r in INDEX.values() if not r['existing'] and group(r['year']) == 'v10'
            and args.selector in ('all', str(r['year']), r['id'])]
    if not cars:
        parser.error('No se encontró ese chasis o año en el grupo de 1996 a 2009.')
    cars.sort(key=lambda r: (r['year'], r['id']))
    first = {}
    for row in cars:
        first.setdefault(row['year'], row['id'])
    links = ''.join(f'<a href="#{escape(key)}">{year}</a>' for year, key in first.items())
    nav = ('<div>' + links + '</div>' if len(first) > 1 else '') + '</nav>\n'
    notes = '\n'.join(panel(row, not args.lines) for row in cars)
    OUT.mkdir(parents=True, exist_ok=True)
    file = OUT / ('outline-' + args.selector + ('-lines' if args.lines else '') + '.html')
    file.write_text(PAGE + nav + notes + '\n</html>\n', encoding='utf-8')
    print(f'{len(cars)} chasis, {file}')


if __name__ == '__main__':
    main()
