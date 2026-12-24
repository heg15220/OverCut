# Levantamiento de circuitos urbanos · contrato de las fichas

RF-3D-02/03/04, RNF-07, SRS §6 y §7.2. Cada sede urbana se modela a partir de `fieldwork/<id>/sheet.json`, medida sobre imágenes fechadas y fotografías. El constructor dibuja lo que dice la ficha. No inventa muros, pianos ni escapatorias.

## Coordenadas

`ref/<id>.json` congela una polilínea que solo sirve de regla. No es el eje bueno. Si el trazado real se sale de ella, la sede aporta su propia regla en `<id>/ref.json` (mismo origen y formato), que tiene prioridad. Cada medida se da como `s` (metros a lo largo de la regla, en sentido de marcha) y `d` (metros en perpendicular, **positivo a la derecha de la marcha**). En zonas donde la regla se pliega (interior de horquillas) o lejos de la pista se usa `xy` (metros locales, este y norte). Las dos formas las imprime `imagery.py`.

## Herramientas

Ejecutar con `"/c/Program Files/Blender Foundation/Blender 5.2/5.2/python/bin/python.exe"` desde `tools/assets/atlas/fieldwork`.

- `imagery.py add ID nombre --type wms|arcgis|xyz --url … [--layer …] --res 0.1 --date … --licence …` descarga una ortofoto al mosaico local. Para un ImageServer la url termina en `/exportImage` y para un MapServer en `/export`.
- `imagery.py pin ID nombre --file foto.jpg --gcp 'px,py,lon,lat' …` georreferencia una imagen aérea o un plano con puntos de control.
- `imagery.py strip ID nombre --from S --to S --reach 30 --px 0.08 --out f.jpg --cars --sheet` desenrolla la pista: `s` en horizontal y `d` hacia abajo, con regla. Es la vista para leer bordes, muros y pianos. Tramos de 150 a 200 m.
- `imagery.py map ID nombre --at S --span 120 --out f.jpg --cars --sheet` da el plano con norte arriba y coordenadas `xy`. Es la vista para horquillas, escapatorias y edificios.
- `sheet.py ID` valida. Tiene que terminar en OK.

`--cars` pinta en magenta la trazada oficial del sistema de posición de F1 (sedes 7, 153, 154, 155, 158, 159, 160 y 161). Todas las vueltas comparten una sola línea, así que es una referencia de posición y no una nube de coches. Roza los vértices interiores y las salidas. Su error es inferior a 1 m salvo en túneles o donde la ortofoto esté inclinada.

## Ficha

```jsonc
{
 "id": 158, "edition": "2025", "lengthM": 3337, "direction": "cw",
 "sources": {"ign24": {"title": "...", "url": "...", "date": "2024-06", "licence": "...", "use": "bordes y pianos"}},
 "start": {"s": 3310.0, "src": "ign24", "conf": "S"},            // línea de meta
 "edges": [{"s": 0, "l": -5.2, "r": 4.9, "src": "ign24", "conf": "S"}],
 "turns": [{"n": 1, "name": "Sainte-Dévote", "s": 190}],
 "walls": [{"kind": "armco", "side": "L", "sd": [[0,-6.1],[40,-6.0]], "height": 1.0, "rails": 3, "fence": true, "colours": ["#..."], "src": "ign24", "conf": "S", "note": ""}],
 "kerbs": [{"side": "R", "from": 176, "to": 204, "width": 0.9, "kind": "raised", "colours": ["#d23a2a", "#f3f2eb"], "stripe": 1.0, "turn": 1, "src": "...", "conf": "S"}],
 "surfaces": [{"kind": "paint", "colour": "#2f6ea5", "sd": [[...],[...],[...]], "pattern": "solid|chevron|stripes|chequer", "colours": [], "src": "...", "conf": "V"}],
 "structures": [{"kind": "grandstand", "name": "K", "xy": [[...]], "height": 9, "face": [x, y], "rows": 18, "roof": false, "colours": {"wall": "#..", "roof": "#..", "glass": "#..", "seat": "#.."}, "floors": 0, "base": 0, "detail": "texto", "src": "...", "conf": "V"}],
 "lights": [{"kind": "street|race|mast|truss", "height": 9, "from": 0, "to": 800, "side": "R", "pitch": 36, "off": 1.2, "colour": "#...", "src": "...", "conf": "V"}],
 "pit": {"side": "R", "lane": [[s,d], ...], "width": 6, "entry": s, "exit": s, "limit": [s, s], "garages": {"from": s, "to": s, "count": 24, "d": 18.5}, "src": "...", "conf": "S"},
 "gaps": ["qué no se ha podido medir y por qué"]
}
```

- **edges** es el borde de la pista en carrera: la cara exterior de la línea blanca. Si no hay línea, el límite del asfalto que se pisa. Como máximo 8 m entre filas en curva y 25 m en recta. De estas filas salen el eje, la anchura y la curvatura, así que tienen que ser suaves y no ir a saltos.
- **walls** es la cara vista desde la pista. Una entrada por tramo continuo de un mismo tipo. `none` marca un hueco real (acceso, vía de escape). `tecpro` y `tyres` van delante del muro y se añaden además de él. La línea completa de la vuelta debe quedar cubierta por los dos lados.
- **kerbs** se apoya en el borde medido y crece hacia fuera. `from` y `to` son estaciones. Solo pianos que existan en la edición.
- **surfaces** son polígonos cerrados. Lo que queda entre el borde y el muro sin polígono se construye como asfalto sin pintar.
- **structures** son instalaciones del evento y edificios reconocibles junto a la pista. Los demás edificios urbanos ya vienen de Overture. `landmark` marca los que merecen un modelo propio, con todo lo necesario en `detail`.

## Confianza

`S` medido sobre imagen o fotografía de esa edición. `V` medido en otra fecha o deducido de varios indicios. `NV` estimado. Cada `S` y `V` cita su fuente. Un `NV` honesto vale más que un `S` inventado.

## Licencias

Se miden hechos. No se guarda en el repo ninguna imagen, logotipo ni anuncio. Las ortofotos salen de servicios públicos con licencia abierta. **No se descargan teselas de Google, Bing, Apple ni Esri** porque sus condiciones no están confirmadas. Las fotografías web se consultan como referencia visual y se citan. No se usa ningún contenido de videojuegos.
