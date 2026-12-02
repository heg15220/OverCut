# Pipeline de assets de OverCut Manager (fase 2)

Convierte los GLB de [heg15220/f1-3d-assets](https://github.com/heg15220/f1-3d-assets) en assets listos para el
juego, según [ADR-001](../../docs/manager/ADR-001-pila-3d.md) y el SRS (§4.3, RF-3D-01…06, RNF-02…04, criterios 7.2).
Blender solo se usa aquí, sin conexión; el juego carga el resultado con three.js.

## Requisitos

- GitHub CLI (`gh`) con sesión iniciada.
- Blender 5.2 (`BLENDER_BIN`, por defecto `C:\Program Files\Blender Foundation\Blender 5.2\blender.exe`).
- Node 22+ y `npm install` en esta carpeta (gltf-transform 4.5.1, meshoptimizer 1.3.0).
- `toktx` de KTX-Software 4.4.2 para KTX2 (`KTX_BIN`). Sin instalar nada: descargar
  `KTX-Software-4.4.2-Windows-x64.exe` de su release y extraerlo con 7-Zip en `.cache/ktx/`.
- Para detectar modelos reflejados y elegir la configuración del GP: `.cache/geo/f1-circuits.geojson` de
  [bacinger/f1-circuits](https://github.com/bacinger/f1-circuits) (MIT).

## Uso

```bash
python tools/assets/build_assets.py                 # coches, circuitos y manifiesto
python tools/assets/build_assets.py cars --jobs 3   # solo coches
python tools/assets/build_assets.py heroes --jobs 5 # solo el nivel hero del showroom (sin Blender)
python tools/assets/build_assets.py circuits --only monza-7
python tools/assets/build_assets.py manifest        # reescribe el manifiesto con lo que haya
```

Qué se procesa lo dice `assets.config.json`: temporadas de coches (los GLB por equipo salen de
`data/seasons/curated/car-assets.json`) y circuitos asignados por `layoutId` de f1db.

Salidas:

| Ruta | Qué | ¿En git? |
| --- | --- | --- |
| `overcut/frontend/public/manager-assets/` | GLB comprimidos (Meshopt + KTX2), miniaturas, splines completas, transcodificador Basis | No: se generan y los sirve nginx |
| `overcut/frontend/src/modules/overcutManager/data/manager-assets.json` | Manifiesto (SRS 4.3) con autor y licencia de cada asset | Sí |
| `overcut/frontend/src/modules/overcutManager/data/splines.json` | Splines compactas (cada 6 m) que usa el motor | Sí |
| `tools/assets/.cache/` | Descargas, intermedios, registros y vistas de revisión | No |

## Coches (`blender/normalize_car.py`)

Escala real, morro a −Z, origen en el eje trasero a ras de suelo y nodos `wheel_fl/fr/rl/rr` con origen en el
buje. Las ruedas se encuentran por geometría, porque los GLB no las nombran: piezas cilíndricas en las esquinas,
agrupando flancos y banda si vienen partidos. Si los neumáticos están soldados a la suspensión, el coche sale
con ruedas fijas (`metrics.wheels = "static"`). LOD con Decimate (1 / 0,4 / 0,12) y texturas de 1024 / 512 / 256.
Autor y licencia salen de `asset.extras` de cada GLB (Sketchfab los guarda ahí).

**Nivel hero (solo showroom, RF-3D-06).** `<id>.hero.glb`: la geometría del LOD0 con el color base hasta 2048 px
(ETC1S) y los mapas normales/rugosidad/oclusión a 1024 (UASTC). Lo carga solo el showroom cuando el lienzo tiene
al menos ~700 px de dispositivo (pantalla Coche, móvil a 2x); la carrera sigue con LOD0-2 a 1024/512/256, así que
no cambia la descarga del GP ni la memoria de vídeo de los 22 coches. Escalera 2048/1024 → 1536/1024: el primero
que cabe en 7,6 MiB (contrato de 8 MiB por fichero, RNF-03). No hay hero si el original no tiene texturas mayores
que las del LOD0 (packs de 2010 y 2013, a 1024) o si el LOD0 ya pasa de 6,8 MiB (la geometría llena el
presupuesto: McLaren 1988, Arrows 1999…); entonces el showroom usa el LOD0. El manifiesto lo publica como
`hero: { file, bytes, sha256, triangles, textureSize: [base, mapas] }`.

**Volante y pantalla (`blender/find_steering.py`, RF-3D-05, CAM-C4 VIEW-15).** `build_assets.py steering` busca
el volante de cada coche ya procesado en el marco del GLB normalizado y escribe
`overcut/frontend/src/modules/overcutManager/data/car-steering.json` (versionado; el manifiesto y su hash no
cambian). Primero por nombre (materiales u objetos `steer`, `wheel`, `whl`, `sw_`, `volante`, `lcd`…) dentro
de la caja de la cabina (|x| < 0,3 m, entre ejes, delante de la cabeza del coche procedural de la era, que da
`car_heads.mjs`); si lo nombrado es solo una parte (< 0,2 m de ancho) o no hay nombres, por geometría: la pieza
suelta centrada con forma de aro (0,16–0,39 m de ancho, alto ≥ 0,4 del ancho, algo de fondo, mirando hacia
delante o atrás) más cercana a la posición esperada, con las piezas pequeñas que caen dentro de su caja. La
orientación es la del plano del aro sin guiñada, por las caras que miran adelante o atrás (|n_z| ≥ 0,7; las de
arriba y abajo del aro, las empuñaduras y las levas no cuentan), con la inclinación entre −30° y 45°. Si lo
nombrado es solo la pantalla del modelo y no hay aro alrededor (Ferrari de 1994, `INT_LCD`), sale `method: "lcd"`
con `lcdM` y sin `rimM`: una pantalla nunca se da por aro. La pantalla va donde un rayo desde el piloto toca el
propio volante arriba en el centro (o sobre la pantalla del modelo si tiene un material `lcd`/`display` de tamaño
creíble en el aro, y entonces la llena con la proporción de la era); un rayo que atraviesa un aro abierto y cae en
el salpicadero se descarta y se prueba más abajo. Además calcula el ojo del piloto de cada coche con aro
(`cameras.json` `driverEye`: detrás y encima del centro del volante; lo usan las cámaras Visor y Cabina alta en el
juego) y comprueba con rayos que el ojo no cae en la carrocería (`eyeClearM`, `eyeOpenShare`; en una cabina más
corta el ojo avanza hacia el volante y el coche lleva su `eyeBehindM`: el Minardi de 2002), que ve la pantalla
(`eyeSeesScreen`) y que ninguna malla la tapa o la corta vista desde el ojo (`screenOccluded`, rejilla de 5×3 con
el tamaño de la pantalla de la era y `wheelDisplay.onRim`). Con `--renders <carpeta>` deja cinco imágenes por
coche para revisarlas a ojo (vista desde detrás del volante con la pantalla en verde, corte lateral, corte del
volante por su centro, la cámara Visor desde el ojo medido y la de antes desde la cabeza procedural con la
pantalla antigua en amarillo). Los argumentos van a Blender en un fichero (`@steering.args.txt`): 157 coches no
caben en la línea de órdenes de Windows. `OVERCUT_ASSETS_OUT` permite leer los coches procesados de otra copia del
repo. Correcciones a mano en `assets.config.json` `steering.review` (`reject`, `confidence`, `note`). Revisión
del 2026-11-29: 155 de 157 coches medidos (el Benetton de 1986 y el McLaren de 1997 salían con el morro a +Z y
ahora se giran con `cars.overrides.<id>.noseFlip`, ver abajo); sin medida el Ferrari de 2023 y el McLaren de 2025
(sin volante en el modelo). Tercera revisión (2026-11-30: medidas de los 157 regeneradas, imágenes revisadas de los coches que cambian y de una
muestra): el McLaren de 1997 se mide
por su volante `COULTWHL` (antes por la placa `WHEELBACK` de detrás del salpicadero, que tapaba la pantalla); el
ojo del Minardi de 2002 avanza a 0,51 m; en 13 coches el borde del aro o del marco de la pantalla del modelo tapa
desde el ojo hasta un tercio de la rejilla (`screenOccluded` ≤ 0,33), con la pantalla a la vista en el volante.

**Borde de la cabina y altura del piloto (`cockpit_rims.mjs`, RF-3D-05, RF-3D-06, RNF-07; 2026-12-02).**
`build_assets.py cockpit` (o `node tools/assets/cockpit_rims.mjs [--only <regex>]`, sin Blender) mide en cada
coche procesado (LOD1 de `public/manager-assets`, Meshopt) la altura del borde de la cabina junto a la cabeza del
piloto: rectas horizontales de lado a lado a la x de la cabeza y a ±6 cm, cada 4 mm; el borde es la cima del tramo
de carrocería más alto de al menos 8 cm (el halo y los retrovisores no cuentan), mediana de 6 muestras. Escribe
`data/car-cockpit.json` (esquema `engine/packs/schema/car-cockpit.schema.json`); `three/assets/helmets.js seatFor`
pone el centro de la cabeza a `driver-figure.json seat.headAboveRimM` de la época sobre ese borde (antes salía del
volante medido y quedaba 3-22 cm alta, con barbilla, cuello y hombros a la vista). Parámetros y revisión a mano en
`assets.config.json` `cockpit` (`review`: `rimM`, `headDxM` o `reject`, con `note`). Repetir tras `steering` o si
cambian `cameras.json driverEye` o `seat.headFromEye` (cambian la x medida). Revisión del 2026-12-02: vistas lateral,
de tres cuartos y de persecución de 25 coches de 1976 a 2026 con el runtime del juego; el Mercedes de 2010 no trae
el costado de la cabina (`rimM` a mano, 0,68 m) y en el Benetton de 1986 el volante dejaba la cabeza sobre la tapa
del motor (`headDxM` 0,12 m).

**Coches al revés (`cars.overrides.<id>.noseFlip`).** `normalize_car.py` pone el morro a −Z suponiendo que el
punto más alto del modelo es el alerón trasero. En el Benetton de 1986 y el McLaren de 1997 lo más alto es la toma
de aire y el arco, y salían con el morro a +Z; `noseFlip: true` invierte esa decisión solo para ellos
(`--flip-nose`). `build_assets.py manifest --only <id>` rehace solo la entrada de ese coche en
`manager-assets.json` (el resto de coches, los circuitos y las splines del motor quedan como están), sin necesitar
todos los GLB procesados en la copia.

## Circuitos (`blender/extract_spline.py` → `align_spline.mjs` → `blender/prepare_circuit.py`)

1. **Asfalto.** Las mallas se rasterizan (caras horizontales) y se esqueletizan; el asfalto es la malla larga
   con ancho de pista. Las explanadas pegadas a la pista (paddock) se descartan por piezas conexas.
2. **La vuelta del GP.**
   - Con trazado real (`geoId`): se ajusta el trazado georreferenciado sobre el esqueleto (ICP rígido, con
     reflexión) y se ciñe al asfalto. Así se distingue el GP de las configuraciones interior, exterior o de
     resistencia que comparten malla.
   - Sin trazado real (trazados antiguos): de entre los ciclos del grafo del esqueleto se elige el de longitud
     más cercana a la real.
3. **Centro.** Se recentra con rayos verticales contra los bordes. Usa las líneas pintadas si cubren al menos
   el 60 % de la vuelta y, si no, el borde del asfalto. La **desviación** es la mediana de 5 muestras de
   |d_izq − d_der| / 2, medida solo donde el ancho está entre 0,8 y 1,2 veces su mediana local.
   `measuredShare` dice en qué parte de la vuelta se pudo medir.
4. **Sentido y meta.** El sentido sale de f1db (`circuit.direction`). La meta se toma de la calle de boxes si
   se detecta (confianza media) o del boceto de `layouts.js` (muy baja). En ambos casos la confirma la
   revisión manual.
5. **Reflexión.** Si el ajuste con el trazado real sale mejor reflejado, se refleja el GLB y la spline
   (`--mirror`).

### Revisión manual

Por cada circuito se genera `.cache/preview/<splineId>.png`: spline en rojo, meta en blanco y sentido en
amarillo. Lo revisado se anota en `assets.config.json`, en el campo `review` del circuito:

```json
"review": { "approved": true, "mirror": true, "startShiftM": -180, "startReviewed": true, "note": "…" }
```

### Datos de pista (WP1 de `docs/manager/SIM-FISICA.md`, RF-3D-03)

Tras la calle de boxes, la etapa `circuits` sigue con:

1. `blender/extract_spline.py --widths <spline alineada>` sobre el GLB preparado: distancia de cada punto (cada 2 m)
   a las líneas pintadas y al borde del asfalto, a izquierda y derecha del sentido de carrera, y la vista cenital
   `.cache/splines/<id>.bg.png` para las vistas de revisión. No vuelve a extraer la spline.
2. `racing_line.mjs`: limpia la anchura (mediana móvil, topes respecto a la vuelta, la calle de boxes como muro),
   resuelve la trazada de curvatura mínima dentro de `[-wl + margen, wr - margen]` con el mismo código que el motor
   (`engine/racingLineSolver.js`), su curvatura y las marcas del pit lane, y deja `.cache/splines/<id>.track.json`
   y las vistas `.cache/preview/<id>.track.png` (vuelta), `<id>.track-zoom.png` (las cuatro curvas más cerradas y los
   dos tramos más anchos) y `<id>.track-pit.png` (calle: entrada verde, limitador naranja, boxes amarillo, salida
   magenta). Bordes en blanco, eje en azul, trazada en rojo.

`python tools/assets/build_assets.py splines` reescribe solo `data/splines.json`, que añade por spline `wl`, `wr`,
`line` (dm, + = derecha), `kappa` (1e-4/m), `trackMarginM` y en `pit` `entryLine/limitFrom/limitTo/exitBlend`
(fracciones de la calle), más `defaults` para los circuitos procedurales (`engine/trackData.js`). Los parámetros
están en `assets.config.json` `trackData` (por circuito, `review.track`). Las líneas del limitador no están pintadas
en los modelos: salen de la geometría (`marksSource: "geometry"`) y piden revisión.

Una spline entra en el motor solo si cumple el criterio 7.2 (desviación máxima ≤ 2 m medida en ≥ 60 % de la
vuelta) o si tiene `approved: true`. El manifiesto guarda `meetsCriterion` y `reviewApproved` por separado.

## Cascos y piloto genérico (etapa `helmets`)

```bash
python tools/assets/build_assets.py helmets --jobs 4                     # todos los data/helmets/designs-*.json
python tools/assets/build_assets.py helmets --only ayrton-senna,lewis-hamilton-8 --review .cache/helmets/review
```

Librea **propia** sobre una base de malla **CC BY 4.0 modificada** (RF-3D-02, RF-3D-05, RF-3D-06, RNF-03, RNF-07,
SRS §6, SRS §3.3 / §7.3): de terceros solo la forma del casco «F1 Helmet ZhouGuanyu 24» (Miopass, ver «Base de malla»
abajo y `docs/manager/helmets/SOURCES.md` §6), con su atribución en el manifiesto (`base`) y en cada GLB (extras
`overcutBase`); ninguna foto, textura ni logo de terceros. Los diseños son hechos con fuente (`data/helmets/designs-*.json`, contrato en
`docs/manager/helmets/DESIGN-SCHEMA.md`); la forma por época y el cuerpo están en `data/helmet-shells.json` y los
valores del render en `data/helmet-livery.json` (los dos con esquema en `engine/packs/schema/`).

1. **Librea** (`helmet_livery.py`, numpy + Pillow, determinista): pinta cada diseño en una textura de 1024 px en
   coordenadas nominales (U = u + 0,5 con el frente en el centro, V = v). Bandas, franjas, estrellas, damero,
   llamas, paneles lisos, banderas simplificadas por ISO (franjas y figuras, sin escudos), dorsal y nombre del piloto
   con la fuente de Pillow. Por encima de `metric.polarFrom` las formas se dibujan en proyección cenital para que no
   se estiren cerca del cénit. Sobremuestreo ×2.
2. **Carcasa** (`build_helmet.py` sobre la base de `blender/prepare_helmet_base.py`): la etapa comprueba primero que
   `.cache/helmet-base/<época>.<lod>.blend` está al día (clave en `.cache/helmet-base/base-key.txt`: `helmet-base.json`
   con el sha256 del origen, `helmet-shells.json`, `helmet-livery.json`, `prepare_helmet_base.py`, `helmet_geometry.py`
   y `common.py`); si no, valida el GLB de origen (`helmet-base.json source.cachePath` y `sha256`; si falta, la build se
   para diciendo dónde copiarlo) y relanza `prepare_helmet_base.py` (~1 min). Luego `build_helmet.py` carga la base de
   cada época y LOD (colección `helmet`: `shell`, `spoiler`, `top_vent`, `chin_spoiler`, `nape_gurney`, `visor`,
   `visor_strip`, `visor_frame`, `visor_seal`, `visor_pivots`, `tear_off`, `chin_vents`, `hans_posts`, `neck_trim`,
   `interior` según la época) y por diseño cambia la imagen de la librea, el acabado, el tinte y la franja. La UV
   nominal de la base lleva la abertura real a |u| ≤ 0,12 y v 0,35–0,60, así la misma textura vale para todas las
   épocas y para la carcasa primitiva de `helmet_geometry.py`, que queda solo para comparar (`"geometry": "primitive"`
   en el trabajo, lo usa `helmet_base_review.py`), para el ajuste de la UV y para el piloto. Un GLB por (diseño,
   época, LOD): un diseño de 1991–2000 sale en las épocas 1980, 1993 y 1997, nunca fuera de su era. Blender corre con
   `--python-exit-code 1` en toda la etapa (base, cascos y piloto): un fallo de script para la build. Materiales: `helmet_livery` (acabado gloss/matte/metallic/chrome/fluo con clearcoat), `helmet_visor`
   (transparente, tinte clear/smoke/iridium/gold), `helmet_visor_strip` (franja de la visera del diseño; en
   2011–2018 la de Zylon, negra si el diseño no da color; oculta si no hay color), `helmet_trim`, `helmet_interior`,
   `helmet_tearoff`.
3. **Piloto** (`blender/build_driver.py`): esqueleto de puntos con radios → modificador Skin + Subdivision, brazos
   con IK de dos huesos hasta el volante (`wheelCentre` por época), guantes, botas, verdugo y collarín HANS con
   correas a los postes del casco desde 2003. Origen en el punto H, morro a -Z, vacío `head_socket` donde va el origen
   del casco (centro de la cabeza, sin giro). Materiales blancos para teñir en three.js: `suit_primary`,
   `suit_secondary` (mangas y costados), `suit_accent` (cuello, cinturón y puños), `gloves`, `boots`; fijos
   `balaclava` y `hans`. ≤ 8.000 triángulos (`driver.maxTriangles`).
4. gltf-transform (Meshopt + KTX2; la textura de lod1 baja a 512) y manifiesto versionado
   `data/manager-helmets.json` (esquema `manager-helmets.schema.json`): `base` con la atribución del modelo de origen
   (`id`, `title`, `author`, `authorUrl`, `licence`, `licenceUrl`, `sourceUrl`, `modified`, `modifications`,
   `attribution`) para el showroom; cada casco con `license` (la de la base) y `base` (su id); por diseño, piloto, años, `race`/`fromRace`,
   fuentes y confianza copiadas, miniatura y una variante por época con ficheros, bytes, sha256, triángulos y
   tamaño de textura; por época, las banderas de forma (`features`), el cuerpo, el `headSocket` y el volante. Solo
   entran los `designs-<desde>-<hasta>.json`; la antigua muestra es un fixture de tests
   (`three/assets/__fixtures__/helmet-designs-sample.json`).

| Época | Años | Qué cambia | Fuente |
| --- | --- | --- | --- |
| `1980` | 1980–1992 | Carcasa redonda, abertura grande (57–96°), sin alerones ni tomas | Cronología de Bell (bellracing.com/product-evolution), McLaren |
| `1993` | 1993–1996 | Trasera plana con gurneys en la nuca y la mentonera | Bell Feuling SS (1993) |
| `1997` | 1997–2002 | Alerón trasero integrado y toma de aire sobre la visera | Bell Dominator (1997), McLaren, The Drive |
| `2003` | 2003–2010 | Postes HANS | FIA: HANS obligatorio en F1 desde el 1-1-2003 (crash.net, grandprix.com) |
| `2011` | 2011–2018 | Franja de Zylon de 50 mm en la visera | FIA 2011 visor spec, autoracing1, auto123 (recomendada/obligatoria según la fuente) |
| `2019` | 2019–2026 | FIA 8860-2018: borde superior de la abertura ~10 mm (4°) más bajo, sin Zylon | fia.com, formula1.com, motorsport.com |

Salidas: `public/manager-assets/helmets/<designId>.<época>.<lod>.glb`, `helmets/thumbs/<designId>.png` (tres cuartos
delantero por el costado izquierdo, 320 px, en la carcasa más reciente del diseño), `driver/driver-<época>.<lod>.glb`;
intermedios en `.cache/helmets/` (texturas por hash del diseño, GLB sin comprimir, `state.json` para no repetir lo
que no cambió). Medido en la muestra (24 diseños, 30 variantes): casco lod0 75–105 KB (~12.500 triángulos, textura
1024), lod1 32–50 KB (~3.300, 512), presupuesto 300 KB por fichero (`helmets.budgetBytes`); cuerpo lod0 22–33 KB
(3.000–5.200 triángulos), lod1 11–15 KB; miniatura 47–67 KB. Una pasada completa de la muestra tarda ~50 s con 4 lotes. Pasada completa (2026-11-30, 487 diseños): 599
variantes × 2 LOD = 1.198 GLB de casco, 77,8 MB en total, el mayor 150 KB; 487 miniaturas (35 MB); ~6 min con 8 lotes.
`engine/packs/helmetAssets.test.js` comprueba esquemas, épocas contiguas, HANS/Zylon/8860 en sus años, banderas de
todas las nacionalidades y que ninguna variante del manifiesto cae fuera de su época.

### Base de malla desde un modelo CC BY (2026-12-02, fase 1)

```bash
"$BLENDER_BIN" -b --python-exit-code 1 --python tools/assets/blender/prepare_helmet_base.py -- [--out <carpeta>] [--debug <carpeta>]
python tools/assets/helmet_base_review.py [--prepare] [--designs <designId>@<época>,...] [--detail <designId>@<época>,...]
```

`prepare_helmet_base.py` convierte el casco «F1 Helmet ZhouGuanyu 24» (Miopass, CC BY 4.0, copia sin versionar en
`.cache/sources/helmet-base/`; datos de origen, licencia y hash en `data/helmet-base.json` `source`) en la base de todas
las carcasas: tamaño real y marco de `helmet_geometry.Shell` (2019), piezas sueltas clasificadas por reglas de datos,
agujeros de tornillos tapados, LOD con Decimate simétrico (~16.000 y ~5.000 triángulos), UV nominal de la librea con
el borde real de la abertura en `apertureNominal` (rayos desde el centro de la cabeza; `OVERCUT_HELMET_MASK=<txt>`
vuelca la máscara de rayos) y **ninguna** textura del origen. Deja `.cache/helmet-base/<época>.<lod>.blend` (colección
`helmet`, una por época de `helmet-shells.json` con sus piezas según `shells[].base`) y `report.json` (ajuste, abertura
medida, comparación con la carcasa primitiva, piezas y triángulos). Determinista (mismo GLB exportado byte a byte).
Medido: lod0 2019 con la librea de Zhou 183 KB tras Meshopt + KTX2 (lod1 91 KB). `helmet_base_review.py` monta los
diseños de muestra en la carcasa primitiva (`build_helmet.py`) y en la base nueva, más una rejilla de calibración UV,
y deja hojas de contacto en `.cache/helmet-base/review/` (`sheet-*.png`, `overview.png`, `eras.png`, y `detail-*.png`:
costados, nuca, cénit y bajos sin visera de diseños con números o iniciales laterales).

Solo la abertura queda clavada en la UV: a partir de su borde (`uv.outside.falloffDeg`) los meridianos son rectos (u
según el arco de la sección horizontal) y la banda vBottom..vTop va a planos horizontales a la altura de los bordes
inferior y superior de la abertura (`uv.outside.bandFrom: "aperture"`, medidos a media anchura; z −20 y +47 mm en la
base de 2019); hacia el cénit las líneas de v pasan a círculos (`uv.crown`). Hasta el 2026-12-02 la banda iba a la
altura de la carcasa primitiva (`bandFrom: "primitive"`), unos 30 mm por encima de la abertura en costados y nuca:
todo lo que un diseño pone a la altura de la visera salía alto (Senna, Prost, Alonso frente a fotos de réplicas).
`report.json` `fit.uvCheck` mide en los meridianos de `uv.check` la deriva de u (0 medido) y la proporción de un glifo
frente a la métrica de `helmet-livery.json` (`uToV · circ(v)`; 1,12-1,13 medido); si sale de los márgenes, el script
se detiene. La franja de la visera (`visor_strip`) va del borde superior de la visera hasta `visor.stripVisibleM` por
debajo del borde superior de la abertura (20-24 mm según la época; antes se dibujaban los `stripHeightM` enteros, 50 mm
en 2011-2018, dentro del hueco y tapaba un tercio de la visera).

### Vista previa aislada de un diseño (`helmet_preview.py`)

```bash
python tools/assets/helmet_preview.py --drivers-file <json> --out <carpeta> [--designs id1,id2] [--first-shell | --shell <época>]
                                      [--compare <foto o carpeta>] [--size 512] [--keep-work]
```

Para revisar o corregir diseños sin tocar nada compartido: pinta la librea (`helmet_livery.py`), la monta en la base
`lod0` de cada época que tocan sus años (o solo la primera, o la forzada) y renderiza seis vistas en el mismo estudio
(`side-left`, `side-right`, `front`, `rear`, `top`, `front34`; `tools/assets/helmet-preview.json`). Deja en `--out`
`<designId>.<época>.<vista>.png`, `<designId>.livery.png` (textura con las líneas de v 0,35 / 0,6 / 0,85 y la abertura)
y `<designId>.sheet.png` (título con años, confianza y franja; fila `real` con las fotos de `--compare`, la carpeta o su
subcarpeta `<designId>`; una fila `ours` por época). `--drivers-file` acepta un piloto, una lista o un
`designs-*.json` entero, así que sirve un fichero de trabajo con el diseño modificado. Trabaja en una carpeta temporal
dentro de `--out`, abre las bases solo para leer y lanza su propio Blender (`--factory-startup`): varias ejecuciones a la
vez con `--out` distintos no se pisan; no escribe en `public/`, en el manifiesto ni en `.cache/helmets/`. Avisa si las
bases no están al día (`base-key.txt`). Medido: ~1,5 s de Blender por diseño y época, ~3-4 s por diseño en total. Las
fotos de referencia solo se miran: van en `.cache/helmet-fidelity/refs/` (ignorada por git) y nunca entran en el repo. Con `--python-exit-code 1` un fallo del script de Blender
devuelve código distinto de 0 (sin él Blender sale con 0). `--out`/`--debug` relativos se toman desde la raíz del repo.
Materiales opacos (librea, remates, interior) con una sola cara (glTF `doubleSided: false`); visera, franja y lengüeta,
a dos caras.

Desde la fase 2a (2026-12-02) la etapa `helmets` construye todos los diseños sobre esta base (ver el paso 2 arriba).
Medido en la prueba de humo (7 diseños, 9 variantes, una por época como mínimo) tras Meshopt + KTX2: lod0 114 KB
(1980) a 198 KB (2019), lod1 56–95 KB, todos bajo los 300 KB de `helmets.budgetBytes`; base preparada en ~8 s y
9 variantes en ~17 s con 3 lotes. Dos pasadas dan los mismos bytes (GLB sin comprimir, GLB final y manifiesto).

## Motores grabados (`engine_sounds.py`)

```bash
python tools/assets/engine_sounds.py              # descarga lo que falte y genera los nueve bancos
python tools/assets/engine_sounds.py --only f1-v10
```

Fuente: [SpiritsCreations/FiveM-Engine-Sound-Pack](https://github.com/SpiritsCreations/FiveM-Engine-Sound-Pack)
fijado en un commit (`engine_sounds.config.json`), mods de sonido de Legacy_DMC para GTA V. **No declara licencia**
(por defecto, todos los derechos reservados): todos los bancos llevan `riskRipped: true`, los WAV no entran en git y
las builds públicas (`REACT_APP_PUBLIC_BUILD=true`) no los cargan (SRS 3.3, 7.3).

Los `.awc` son PCM de 16 bits sin cifrar. Cada banco trae barridos granulares de motor y escape (aceleración y
retención) más el ralentí; un grano es un ciclo de cuatro tiempos, así que su tono es rpm / 120. El script corta
bucles de ~0,3 s cada 12 % de régimen, con todos los ciclos remuestreados al mismo periodo y el cierre del bucle
fundido con el ciclo siguiente de la grabación. Salida: un WAV estéreo por banco (izquierda motor, derecha escape) en
`overcut/frontend/public/manager-assets/sounds/engines/` y el manifiesto `data/manager-sounds.json` (en git).
**Mod de F1 2020** (sección `bdl` de la configuración): 14 motores (plano 12 del 312T2, DFV, Ford V8, MP4/4, V12 de
1990, V10 de los 90 y de los 2000, MP4/13, Renault V10 de Williams, V8 de Ferrari, Mercedes, Renault y genérico, V6
híbrido), sacados de F1 2020 según el propio mod; sin licencia, mismo trato `riskRipped`. Copiar la subcarpeta
`FERRARI` del mod en `tools/assets/.cache/engine_sounds/f1-2020/` (o `--bdl-dir`). Cada `.bdl` es un `bndl` de
Codemasters con registros `egoer` (cilindros en +0x40, tamaño de tabla en +0x44, PCM mono de 16 bits a 48 kHz tras la
tabla): aceleración y retención en dos tomas, que van a los canales izquierdo y derecho. No trae granos marcados: el tono
se sigue con NSDF y Viterbi, se toma el tramo limpio más largo del barrido y la octava se elige con `expectTopRpm`; cada
bucle se remuestrea con la fase de la curva de tono para que quede a un tono exacto, y su largo se ajusta por correlación
cruzada. Error de tono mediano de los bucles < 1 %.

Qué motor usa cada banco lo dicen las reglas de `data/balance/audio.json` `samples` (lista de preferencia: F1 2020
primero, GTA V después); el coche de seguridad de 1996 sigue sintetizado.

## Estado (2026-11-22)

- Coches: 157 de 455 equipos en las 38 temporadas (completas 2010, 2012, 2013, 2014; sin modelos en 1995 y 1996; ver carCoverage.test.js). Casi todos tienen ruedas giratorias: para mallas
  troceadas en miles de piezas (BMW Sauber y McLaren de 2008), `normalize_car.py` ajusta el cilindro de cada neumático
  y recorta sus caras.
- Circuitos (21): Monza, Spa, Silverstone 1999, Shanghái, Hungaroring, Interlagos, Montreal, Bahrain, Mónaco, Suzuka y
  Nürburgring GP.
  - Añadidos el 2026-11-28: Albert Park 1996-2019, COTA, Sepang, Yas Marina 2009-2020, Estambul, Yeongam,
    Hockenheim 2002-2019, Spa 1983-2002, Imola 2020-2025 y Nürburgring 1995-2001.
  - Los 234 releases de circuitos y por qué se integra o no cada uno están en
    `docs/manager/validation/circuits-inventory.md`.
  - Cumplen el criterio 7.2 por medición: Silverstone, Shanghái, Interlagos, Montreal, Bahrain, Mónaco, Suzuka y
    Nürburgring.
  - Monza, Spa y Hungaroring entran con revisión aprobada.
  - El ocho de Suzuka y los túneles y puentes (Mónaco, Nürburgring) se separan por capas de altura.
  - Los tejados y gradas quedan fuera de la máscara de asfalto.
  - Las alturas siguen la superficie de la carretera por continuidad.
  - Ninguno está reflejado (ICP recortado contra el trazado real).
- Calle de boxes: `blender/extract_pitlane.py` la saca de la malla (garajes y carril paralelo) y el motor la usa en 9
  circuitos. Silverstone 1999 no tiene garajes en el modelo; Spa y Shanghái vuelven a la calle procedural.

## Procedencia y licencias (`provenance.json`)

Se revisaron las páginas de Sketchfab de cada asset (API pública) y los nombres internos de los GLB.

- Todo lo que usamos lo subió una sola cuenta (Tyler_Dave, que firma "Dave Love"/"Dave Bored").
  - En su perfil dice que reutiliza modelos ajenos y etiqueta los circuitos como `Ripped`.
  - Los materiales delatan mods de rFactor/Assetto Corsa, nombres de Codemasters y exportaciones de Roblox.
- Resultado: `riskRipped: true` en 66 assets (55 coches y los 11 circuitos) y `null` en los 11 coches del pack de 2014. Las builds públicas
  (`REACT_APP_PUBLIC_BUILD=true`) no muestran ningún modelo real, solo los procedurales.
- **Para publicar con modelos reales hace falta sustituirlos por modelos de autoría propia o con licencia verificable.**

## Pendiente

- Calle de boxes en Silverstone, Spa y Shanghái (sin garajes detectables o con la calle fuera de la meta).
- Sustituir los assets extraídos de juegos antes de cualquier publicación (SRS 7.3).
- Mercedes 2010: al modelo del pack le falta la carrocería (`status: review`).
