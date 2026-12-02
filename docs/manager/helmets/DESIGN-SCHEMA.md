# Contrato de datos de los diseños de casco

- Esquema: `overcut/frontend/src/modules/overcutManager/engine/packs/schema/helmet-designs.schema.json` (draft-07,
  `additionalProperties: false` en todos los objetos; Ajv `strict`).
- Reglas que el esquema no puede expresar y selector de diseño: `engine/packs/helmetDesigns.js`
  (`validateHelmetDesigns`, `ruleErrors`, `designFor`). `engine/packs/helmetDesigns.test.js` valida **todo**
  `data/helmets/designs-<desde>-<hasta>.json` automáticamente y comprueba que cada piloto de `drivers-1980.json` está
  en uno solo.
- Ficheros: `designs-1980-1984`, `-1985-1989`, `-1990-2001`, `-2002-2013` y `-2014-2026` (291 pilotos, 489 diseños; `driverId` = id del piloto en los packs de temporada).
- Muestra de los tests (Senna, Michael Schumacher y Hamilton): `three/assets/__fixtures__/helmet-designs-sample.json`;
  no entra en la build ni en el pipeline.
- Fuentes: [SOURCES.md](SOURCES.md).
- Requisitos: RF-3D-02, RF-3D-05, RF-3D-06, RNF-03, RNF-07, SRS §6, SRS §3.3 / §7.3.

## Qué se guarda (y qué no)

Solo **hechos** sobre el diseño (colores, disposición de bandas y formas, años), escritos con nuestras palabras y con la
URL de donde se leyeron. Nunca imágenes, trazos calcados, logos ni texto de patrocinadores: una zona de patrocinio es
como mucho un `panel` de color liso, y la franja de la visera (`visorStrip`) es un color sin texto. Los nombres reales
son datos (uso no comercial, SRS §7.3). Las capas `text` solo llevan el nombre o apodo del piloto; `number`, su dorsal.

## Ficheros

`data/helmets/designs-<desde>-<hasta>.json`, donde `range: [desde, hasta]` acota el campo `first` de
`drivers-1980.json` de los pilotos que contiene. Cada piloto va en **un solo** fichero, con `driverId` y `name` tal como
están en `drivers-1980.json`. La muestra de los tests usa `range: [1980, 2026]`.

```text
{ "$comment", "version": 1, "range": [desde, hasta], "drivers": [
  { "driverId", "name", "designs": [
    { "id": "<driverId>-<n>", "from": año, "to": año, "fromRace"?: gp, "race"?: gp,
      "base": "#RRGGBB", "finish"?: gloss|matte|metallic|chrome|fluo,
      "layers": [ { "type", "color", "color2"?, "zone"?, "params"? } ],
      "visorStrip"?: "#RRGGBB"|null, "visorTint"?: clear|smoke|iridium|gold, "chin"?: "#RRGGBB",
      "notes": "español", "sources": [ { "url": "https://…", "kind": image|text|model|video, "what" } ],
      "confidence": "S"|"V"|"NV", "fallback": bool } ] } ] }
```

## Reglas

1. **Colores** en hexadecimal de seis cifras y **mayúsculas** (`#F6C800`). Son aproximados: el tono exacto se
   explica en `notes` si importa.
2. **Diseños de temporada** (sin `race`): cubren **todas** las temporadas que el piloto corrió según
   `drivers-1980.json` (`seasons`); los años sin carreras pueden quedar sin cubrir o dentro de un rango. No se solapan.
3. **Cambio a mitad de año**: el diseño nuevo lleva `fromRace` (grandPrixId de f1db del año `from`) y el anterior
   termina ese mismo año (`to = from` del nuevo). Ejemplo: Schumacher, Mónaco 2000.
4. **Casco especial de un GP** (`race`): `from = to`, año que el piloto corrió, uno por (año, GP). Se superpone al de
   temporada solo en esa carrera. `race` y `fromRace` no van juntos.
5. `race` y `fromRace` son `calendar[].grandPrixId` del pack de ese año (`monaco`, `belgium`, `abu-dhabi`…); si el
   año no tiene pack (1980–85, 1987, 1989, 2015, 2017) se usa el id de f1db y solo se comprueba el formato.
6. **Fuentes**: al menos una salvo `fallback: true`. `confidence`: **S** = visto en una fuente fechada para esas
   temporadas; **V** = visto, pero el rango de años (o parte de la disposición) es inferido, y `notes` dice qué; **NV** =
   no verificado. `fallback: true` (sin fuente: bandera de la nacionalidad y colores del equipo) exige `NV` y decirlo
   en `notes`.
7. Ids `<driverId>-<n>` únicos; `n` no tiene que ser correlativo con los años.
8. Lo que no se puede dibujar (dragones, retratos, lemas, logos) se menciona en `notes` y se omite.

## Coordenadas de la carcasa

- `v` vertical: 0 = borde inferior de la carcasa, 1 = cénit. La abertura de la visera ocupa v 0,35–0,6 (el render
  la adapta a cada época, los datos no cambian). En costados y nuca, v 0,35 y 0,6 están a la **misma altura** que los
  bordes inferior y superior de la abertura (planos horizontales): lo que en una foto de perfil va a la altura de la
  visera, del pivote o de su borde inferior se escribe con la v de ese punto de la abertura (pivote de la visera ≈ 0,5, u ≈ 0,16). Por
  debajo, v baja hasta el borde inferior de la carcasa; por encima, sube hasta el cénit.
- `u` alrededor: 0 = centro del frontal (visera), 0,25 = costado izquierdo del piloto, 0,5 = nuca, 0,75 = costado derecho.
- Las capas se pintan **en orden** sobre `base`; después `chin` sobre la mentonera y `visorStrip` en la parte alta de la
  visera. Sin `chin`, la mentonera es `base`.
- Estas coordenadas no cambian con la malla. Desde el 2026-12-02 los GLB se pintan sobre la base de malla CC BY
  (`data/helmet-base.json`, SOURCES.md §6): su UV propia lleva el borde **real** de la abertura de cada época al
  rectángulo nominal |u| ≤ 0,12 × v 0,35–0,6 (`helmet-shells.json` `geometry.apertureNominal`); fuera de la abertura
  los meridianos son rectos (u solo depende del ángulo alrededor de la cabeza), la banda v 0,35–0,6 sigue a la altura
  de la abertura (`helmet-base.json` `uv.outside.bandFrom`; hasta el 2026-12-02 iba unos 30 mm más alta) y hacia el
  cénit las líneas de v son círculos. Alerón, tomas superiores,
  mentonera y labio de la nuca llevan la misma librea; las piezas de trim, visera e interior no. En la nuca u sale de
  [0, 1] y la textura envuelve (REPEAT). La carcasa primitiva (`helmet_geometry.py`, solo revisión) conserva la banda
  alta de antes. La franja de la visera (`visorStrip`) se ve de su borde superior hasta `visor.stripVisibleM` por
  debajo del borde superior de la abertura (`helmet-shells.json`, 20-24 mm), como en las fotos.
- Para comprobar un diseño contra fotos: `python tools/assets/helmet_preview.py` (tools/assets/README.md).

### Zonas (`zone`)

| Zona | Dónde |
| --- | --- |
| `top` | Cénit, v > 0,85 |
| `crown` | Casquete por encima de la visera (v > 0,6) |
| `side` | Costados (u 0,1–0,4 y 0,6–0,9) |
| `front` | Frente, encima y alrededor de la visera (u 0,9–0,1) |
| `rear` | Nuca (u 0,4–0,6) |
| `chin` | Mentonera, bajo la abertura |
| `visor-rim` | Franja que rodea la abertura de la visera y sigue hacia la nuca (bandas tipo Senna) |
| `all` | Toda la carcasa (por defecto) |

### Capas (`type`)

| Tipo | Qué dibuja |
| --- | --- |
| `band` | Banda horizontal alrededor de la zona, centrada en `position`, alto `width`; `color2` = perfil fino |
| `stripe` | Línea fina; `length` = fracción de vuelta desde el frente hacia atrás, `angle` = inclinación (negativo = baja hacia atrás), `count` + `spacing` = repetición |
| `chevron` | «V» que apunta al frente; `angle` = apertura |
| `arrow` | Punta de flecha lateral que apunta al frente |
| `ring` | Aro cerrado alrededor del casquete en `position` |
| `crown` | Casquete relleno por encima de `position` (`size` = radio relativo si es un círculo en lo alto) |
| `halo` | Contorno de color alrededor de la abertura de la visera |
| `split` | Divide la carcasa en dos colores por la línea `position`; `angle` 0 = horizontal, 90 = delante/detrás |
| `fade` | Degradado de `base` a `color` (o de `color` a `color2`) a lo largo de la zona |
| `star` / `stars` | Una estrella en (`u`, `position`) / `count` estrellas repartidas en la zona; `size` = tamaño |
| `checker` | Damero en la zona; `size` = lado de la casilla |
| `flame` | Llamas desde el frente hacia atrás |
| `dots` | `count` puntos |
| `outline` | Perfil fino del contorno de la capa anterior |
| `panel` | Bloque liso (zona de patrocinio o bloque de diseño) en (`u`, `position`) con `width`/`length` o `size` |
| `flag` | Bandera de `params.country` (ISO 3166-1 alfa-2) dibujada por el render; `color` se ignora salvo de respaldo; con `angle` se gira (90 = franjas verticales en un costado, o de delante atrás por lo alto anclada en el cénit con `position` 1) y entonces `length` se mide en v como `width` |
| `number` | Dorsal `params.value` |
| `text` | Nombre del piloto `params.value` (nunca marcas) |

### Parámetros (`params`, todos opcionales salvo `value` en `number`/`text` y `country` en `flag`)

`position` (v, 0–1), `width` (alto en v), `length` (fracción de vuelta), `u` (0–1), `angle` (grados),
`count` (1–32), `spacing` (separación en v), `size` (0–1, relativo a la altura de la carcasa), `mirror`
(en `side`: dibujar en los dos costados; por defecto `true`), `serrated` (borde dentado), `value`, `country`.
Lo que falte lo decide el render con valores por defecto **de un JSON de presentación**, no del código (RNF-07).

## Ejemplos

### Ayrton Senna 1988 (`ayrton-senna-1`, 1984–1993)

Fondo amarillo; banda verde ancha sobre la visera y azul metálico claro debajo, cada una perfilada con el color de la
otra, y un filete blanco entre ellas. El amarillo pálido de 1994 es otro diseño (`ayrton-senna-2`, `S`).

```json
{ "id": "ayrton-senna-1", "from": 1984, "to": 1993, "base": "#F6C800", "finish": "gloss",
  "layers": [
    { "type": "band", "color": "#00843D", "color2": "#2F6DB5", "zone": "visor-rim", "params": { "position": 0.62, "width": 0.10, "mirror": true } },
    { "type": "stripe", "color": "#FFFFFF", "zone": "visor-rim", "params": { "position": 0.565, "width": 0.012, "mirror": true } },
    { "type": "band", "color": "#2F6DB5", "color2": "#00843D", "zone": "visor-rim", "params": { "position": 0.50, "width": 0.07, "mirror": true } } ],
  "visorStrip": null, "visorTint": "clear", "chin": "#F6C800",
  "notes": "Casco amarillo entero… variantes no modeladas: amarillo flúor en algunas carreras de 1985-86…",
  "sources": [ { "url": "https://en.wikipedia.org/wiki/Ayrton_Senna#Helmet_design", "kind": "text", "what": "Diseño de Sid Mosca…" } ],
  "confidence": "V", "fallback": false }
```

`V`: la disposición está descrita para toda su carrera, pero falta una foto fechada por temporada.

### Michael Schumacher 2000 (cambio en Mónaco)

Dos diseños de temporada comparten el año 2000: el blanco con casquete azul (`michael-schumacher-1`, 1991–2000) y el
rojo (`michael-schumacher-2`, desde `fromRace: "monaco"` de 2000 hasta 2006). `designFor(driver, 2000, "brazil",
roundOf)` da el blanco y `designFor(driver, 2000, "monaco", roundOf)` el rojo. Los especiales (Brasil 2006 todo rojo,
Spa 2011 pan de oro, Spa 2012 platino) son `race`. 2007–2009 no tienen diseño porque no corrió.

```json
{ "id": "michael-schumacher-2", "from": 2000, "to": 2006, "fromRace": "monaco", "base": "#D40000",
  "layers": [
    { "type": "crown", "color": "#D40000", "zone": "crown", "params": { "position": 0.78, "size": 0.38 } },
    { "type": "stars", "color": "#FFFFFF", "zone": "crown", "params": { "position": 0.86, "count": 8, "size": 0.05 } },
    { "type": "flag", "color": "#111111", "zone": "side", "params": { "position": 0.42, "width": 0.12, "length": 0.35, "mirror": true, "country": "DE" } },
    { "type": "flag", "color": "#111111", "zone": "rear", "params": { "position": 0.40, "width": 0.12, "country": "DE" } },
    { "type": "text", "color": "#111111", "zone": "side", "params": { "position": 0.30, "size": 0.05, "mirror": true, "value": "M SCHUMACHER" } },
    { "type": "band", "color": "#FFFFFF", "zone": "visor-rim", "params": { "position": 0.56, "width": 0.08, "mirror": true } } ],
  "confidence": "V", "fallback": false, "…": "…" }
```

### Lewis Hamilton 2014–2015

Un diseño por año porque cambia el número de estrellas: 2014 blanco con tres cintas rojas en el costado
(`lewis-hamilton-3`, `S`); 2015 igual más dos estrellas (`lewis-hamilton-4`, `V`: F1.com pone las estrellas en 2015 y
Wikipedia en 2016, conflicto anotado en `notes`).

```json
{ "id": "lewis-hamilton-4", "from": 2015, "to": 2015, "base": "#FFFFFF",
  "layers": [
    { "type": "stripe", "color": "#D7101B", "zone": "side", "params": { "position": 0.5, "width": 0.035, "length": 0.5, "angle": -12, "count": 3, "spacing": 0.05, "mirror": true } },
    { "type": "stars", "color": "#D7101B", "zone": "side", "params": { "position": 0.32, "count": 2, "size": 0.04, "spacing": 0.05, "mirror": true } } ],
  "confidence": "V", "fallback": false, "…": "…" }
```

## Uso en el render

`designFor(driver, year, grandPrixId, roundOf)` devuelve el especial del GP si existe y, si no, el diseño de temporada
vigente en esa ronda (`roundOf(year, gp)` = ronda en el calendario del pack). La forma de la carcasa (80s, alerón
trasero, postes HANS desde 2003, FIA 8860-2018 desde 2019) la elige el render por año desde su propio JSON de
presentación con esquema (RNF-07, SRS §6), no el diseño.
