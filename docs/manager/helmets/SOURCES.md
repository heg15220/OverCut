# Cascos de pilotos: fuentes (investigación del 2026-11-30)

Para cada piloto de F1 desde 1980 y cada temporada (291 pilotos, lista en
`overcut/frontend/src/modules/overcutManager/data/helmets/drivers-1980.json`) queremos su casco sobre un piloto genérico con
mono. Requisitos: RF-3D-02 (respaldo procedural), RF-3D-05 (normalización), RF-3D-06 (procedencia y licencia en el
showroom), RNF-03 (peso), RNF-07 (datos fuera del código), SRS §6 (nada fuera de su era) y SRS §3.3 / §7.3 (licencias,
marcas, `riskRipped`).

## Conclusión

- **No existe ningún repositorio ni base de datos abierta que tenga los cascos de todos los pilotos por temporada**,
  ni en 3D ni en vectorial. Lo más completo son galerías de fotos con derechos (archivos de prensa, subastas) y mods de
  simuladores sin licencia.
- Los diseños de casco son obras de terceros (pintores como Sid Mosca, Jens Munser o Mike Fairholme) y llevan marcas
  de patrocinadores. **No se descarga, calca ni incrusta ninguna imagen.** Guardamos *hechos* (colores, disposición de
  bandas y formas, años) escritos con nuestras palabras en `data/helmets/designs-*.json`, cada uno con la URL de la que
  se leyó, y los dibujamos con un render procedural propio (contrato en [DESIGN-SCHEMA.md](DESIGN-SCHEMA.md)).
- **Geometría.** No hay ningún casco de carreras CC0. Los CC BY de Sketchfab que reproducen cascos reales
  (Schumacher 2002, Villeneuve, Verstappen) llevan pintura y logos de terceros: el autor del modelo no puede licenciar esa
  obra, así que **su pintura** no sirve como asset. Desde el 2026-12-02, a petición del usuario, la carcasa sale de la
  **forma** de un casco CC BY 4.0 de Sketchfab («F1 Helmet ZhouGuanyu 24», de Miopass) con **toda su pintura, texto y
  relieve quitados** y la librea procedural de OverCut encima (sección 6); la carcasa primitiva propia
  (`helmet_geometry.py`) queda como respaldo. El cuerpo del piloto sale de un modelo base CC0.

Leyenda de uso: **H** = solo como referencia de hechos (leer y describir con nuestras palabras, citar la URL);
**A** = utilizable como asset con atribución; **No** = no usar.

## 1. Bases de datos y referencias de diseños

| Fuente | Qué cubre | Formato | Licencia | Uso |
| --- | --- | --- | --- | --- |
| [Wikimedia Commons, Category:Helmets by racecar driver](https://commons.wikimedia.org/wiki/Category:Helmets_by_racecar_driver) | 57 subcategorías por piloto (Prost 13 fotos, Senna 11 + 5 subcategorías, Hamilton 15, Andretti 25…); Schumacher tiene subcategorías por año 1992–2013 ([Helmets of Michael Schumacher](https://commons.wikimedia.org/wiki/Category:Helmets_of_Michael_Schumacher)) | Foto (varias vistas, museos y exposiciones) | Fotos CC BY-SA / CC BY, pero el diseño fotografiado es de terceros | H |
| Wikimedia Commons, categorías por GP: p. ej. [Category:1985 German Grand Prix](https://commons.wikimedia.org/wiki/Category:1985_German_Grand_Prix), `Category:<año> <país> Grand Prix` | Fotos fechadas de carrera; los GP de Alemania de los 80 tienen muchas de pilotos poco conocidos (Winkelhock, Thoelke, Palmer en Zakspeed, Cheever, Patrese en Alfa Romeo, Bellof…) | Foto fechada por GP | CC BY-SA en su mayoría | H, la mejor fuente libre para los 80 |
| Wikipedia (EN, también DE/IT/FR/PT), sección *Helmet* de cada piloto: [Senna](https://en.wikipedia.org/wiki/Ayrton_Senna#Helmet_design), [Schumacher](https://en.wikipedia.org/wiki/Michael_Schumacher#Helmet), [Hamilton](https://en.wikipedia.org/wiki/Lewis_Hamilton#Helmet) | Campeones y pilotos conocidos: colores, cambios por año, cascos especiales, marca del casco | Texto con referencias | CC BY-SA (texto) | H, fuente de hechos con año |
| [formula1.com](https://www.formula1.com/en/latest/article/lewis-hamiltons-best-helmets-through-the-years.4ouvU4h5ACxxHU4g6uhvZW), [evolución de los cascos especiales](https://www.formula1.com/en/latest/article/from-safety-gear-to-storytelling-the-evolution-of-f1s-special-edition.5g6hbyLhGOL9nSDxzUpZJl) | Repasos por piloto y cascos especiales por GP, sobre todo desde 2007 | Texto + fotos | Copyright | H |
| Repasos de temporada: [Motorsport Magazine 2024](https://www.motorsportmagazine.com/articles/single-seaters/f1/2024-f1-helmet-designs-every-drivers-racing-lid-for-new-campaign) y [2025](https://www.motorsportmagazine.com/articles/single-seaters/f1/2025-f1-helmet-designs-every-drivers-racing-lid-for-new-campaign), [PlanetF1 2025](https://www.planetf1.com/features/f1-driver-helmets-revealed-confirmed-designs) y [2026](https://www.planetf1.com/news/f1-driver-helmets-2026-season), [GPFans 2022](https://www.gpfans.com/en/f1-news/98266/f1-helmet-designs-2022-who-changed-looks-most-often/), [The Drive 2018](https://www.thedrive.com/accelerator/18685/formula-1-drivers-and-their-helmet-designs-for-the-2018-season.md) y [2021](https://thedrive.com/accelerator/39754/formula-1-drivers-and-their-helmet-designs-for-the-2021-season), [Bleacher Report 2015](https://bleacherreport.com/articles/2522324-power-ranking-the-2015-formula-1-drivers-helmets) | Toda la parrilla de ese año (vista lateral/frontal de presentación) | Texto + fotos | Copyright | H, nivel S para esos años |
| Cuenta «F1 Helmets» en X (citada por GPFans) | Lista de todos los diseños de cada temporada reciente, carrera a carrera | Fotos | Copyright | H |
| [f1technical.net: evolución de los cascos de Hamilton](https://f1technical.net/news/26233), [McLaren: cascos a lo largo del tiempo](https://www.mclaren.com/racing/team/driver-helmets-through-ages/), [McLaren: el casco de Senna](https://www.mclaren.com/racing/heritage/formula-1/drivers/ayrton-senna/the-story-behind-ayrton-sennas-helmet-f1s-most-iconic-design/), [Goodwood: Origin of an icon](https://www.goodwood.com/estate/estate-news/origin-of-an-icon/) | Historias de un piloto o equipo | Texto + fotos | Copyright | H |
| [Porsche: guía de cascos icónicos](https://www.porsche.com/stories/design/the-porsche-guide-to-motorsports-most-iconic-racing-helmets/), [Autosport: diez mejores cascos](https://www.autosport.com/f1/news/ten-best-f1-helmet-designs-villeneuve-hill-and-other-iconic-helmets-5017127/5017127/), [Autosport: evolución de la moda en cascos](https://www.autosport.com/f1/news/the-fashion-evolution-that-transformed-f1-drivers-helmet-designs/10593682/) | Diseños icónicos (Villeneuve, Hill, Piquet, Prost, Mansell…) | Texto + fotos | Copyright | H |
| [Motorsport Retro: ilustración de los cascos de campeones 1950–2014](https://motorsportretro.com/2015/03/illustration-f1-champions-helmets-1950-2014), [póster de Motor Sport 1950–2022](https://www.motorsportmagazine.com/shop/motor-sport-magazine-branded/formula-1-world-champions-helmet-poster-1950-2022/) | Un casco por campeón | Ilustración | Copyright | H, solo comprobación |
| [Motor Sport, abril 1985: «Motor racing heraldry»](https://www.motorsportmagazine.com/archive/page/april-1985/62) y el archivo de la revista | Artículos de época; cita los registros de diseños del pintor Doug Eyre | Texto escaneado | Copyright | H |
| Archivos fotográficos de prensa: Motorsport Images / LAT (motorsportimages.com) y The Cahier Archive (galería de cascos) | Fotos fechadas de cada GP desde los 50, buscables por piloto y carrera | Foto | Copyright, venta de copias | H, la más completa para pilotos oscuros de los 80 |
| Subastas y coleccionistas: [Hof Collection](https://hofcollection.com/products/1981-mario-andretti-alfa-romeo-race-used-formula-1-helmet), Bonhams, RM Sotheby's, Christie's, F1 Authentics | Cascos usados en carrera con año y equipo (varias vistas) | Fotos + ficha | Copyright | H, nivel S (casco fechado) |
| Réplicas a escala: Minichamps 1:2 y 1:8, Spark 1:5 ([reseña Alan Jones 1980](https://f1-nut.com/2024/03/18/f1-helmet-review-15-sparkeditions-alan-jones-1980/)) | Catálogos con piloto y año exactos (campeones y pilotos de culto) | Fotos de producto | Copyright | H, nivel S |
| [F1 Rejects](https://www.f1rejects.com) | Artículos sobre pilotos poco conocidos (preclasificaciones de finales de los 80, equipos pequeños) | Texto + fotos | Copyright | H |
| Portafolios de pintores (Jens Munser Designs, Mike Fairholme, Sid Mosca, Troy Lee Designs, Adrenalina…) | Diseños de sus clientes por año | Fotos | Copyright | H |

## 2. Mods de simuladores (referencia visual de los menos conocidos)

| Fuente | Qué cubre | Formato | Licencia | Uso |
| --- | --- | --- | --- | --- |
| F1 Challenge «VB All Seasons» (Valerio Bertolotti, [TechRadar](https://www.techradar.com/features/this-f1-mod-includes-every-single-season-in-the-sports-history-and-one-man-did-it)) | Todas las temporadas con cascos de todos los pilotos | Texturas de juego | Sin licencia; derivan de un juego de EA | H, con confianza baja (V/NV) |
| Packs de AMS2 por temporada, p. ej. [F1 1991](https://overtake.gg/downloads/ams2-f1-1991-season.38880) y [F1 1978](https://overtake.gg/downloads/ams2-f1-1978-season.47537); [F1 1985 Formula Retro Gen 3](https://overtake.gg/threads/f1-1985-liveries-formula-retro-gen-3.250829) | Parrilla completa con cascos | Texturas | Sin licencia | H, confianza baja |
| [GP4 fongu: Helmets & Pitcrews](https://fongugp4.blogspot.com/p/gp4-helmets-pitcrews.html) | Sets de 1993, 1994, 1996 y 2020–2026 | Texturas | Solo permiso informal en comentarios | H, confianza baja |
| overtake.gg: plantillas de cascos [2013](https://overtake.gg/downloads/all-2013-driver-helmet-models-and-template-for-photoshop.990) y [2020–2021](https://overtake.gg/downloads/f1-2021-2020-helmet-templates.43975) | Plantillas de esas temporadas | PSD/texturas | Sin licencia; derivan de juegos | No como asset; H |

Los mods son la única fuente que tiene a casi todos los pilotos de los 80, pero son recreaciones de aficionados: sirven
para orientarse y se contrastan con una foto fechada antes de marcar un diseño como S.

## 3. Modelos 3D

Comprobado con la API de Sketchfab (`license`, `isDownloadable`) el 2026-11-30.

| Modelo | Autor | Licencia | Qué es | Uso |
| --- | --- | --- | --- | --- |
| [Human Base Meshes bundle](https://www.blender.org/download/demo-files/) (Blender Studio, v1.4.x) | Blender Studio y comunidad | CC0 | Cuerpos humanos base, cerrados, listos para Multires | **A**, base recomendada para el piloto genérico (mono, guantes y botas modelados encima) |
| [MakeHuman](https://www.makehumancommunity.org) | Comunidad MakeHuman | Exportaciones CC0 | Generador de cuerpos con esqueleto | A, alternativa al anterior |
| [Low-poly racing helmet](https://opengameart.org/content/low-poly-racing-helmet) (OpenGameArt) | flavio | CC BY-SA 4.0 / 3.0, GPL 2/3 | Casco de moto/carreras low-poly con PBR, Blend y glTF | A con atribución y share-alike; forma de casco de moto, mejor solo como referencia |
| [racing Helmet](https://sketchfab.com/3d-models/053c3092297c4054be87e10844d76861) (basado en Bell GP3 con postes HANS) | nNiCo67 | CC BY | Carcasa de F1 moderna sin pintura de piloto, ~7 k caras | A posible con atribución; preferimos geometría propia, útil como referencia de proporciones |
| [Racing helmet](https://sketchfab.com/3d-models/b92c1426837e47778db2487f2c2d7121) | mizucorp4 | CC BY | Casco genérico, ~38 k caras | A posible; referencia |
| [Car Racing Helmet](https://sketchfab.com/3d-models/20916a1ac84441978b75b98603e7b8df) | urheilumuseo (Museo del Deporte de Finlandia) | CC BY | Escaneo de un casco antiguo (carreras de Eläintarha) | H, no es de F1 |
| [Race Car Driver – Low Poly](https://sketchfab.com/3d-models/0fedfae53537473ba2ee3d9b722e0c66) (tomkart), [car racer driver, T pose](https://sketchfab.com/3d-models/938a6ebaa28e46f380240b43a8c2a008) (Chenzoss), [race driver](https://sketchfab.com/3d-models/e4e97df9865d466c8359fbb23e757308) (asset_for_games) | varios | CC BY | Pilotos con mono | A posible; preferimos el cuerpo CC0 |
| [racing helmet](https://sketchfab.com/3d-models/2bf7808f05a44890ba3c1d6886d309ef) | Rumdidum | CC BY | Generado con IA (Rodin) | No (procedencia dudosa) |
| [F1 Helmet ZhouGuanyu 24](https://sketchfab.com/3d-models/f1-helmet-zhouguanyu-24-1124fa1f754645d7b9d54de84009d463) | [Miopass](https://sketchfab.com/miopass) | CC BY 4.0 | Casco FIA 8860 moderno (carcasa, alerón trasero, tomas superiores, mentonera, postes HANS, visera, interior), ~99 k triángulos, 60 MB, con la librea de Zhou 2024 en textura | **A solo la forma** (sección 6): modificado, sin ninguna de sus texturas; la pintura de Zhou es de terceros y no se usa |
| [Michael Schumacher 2002 Helmet](https://sketchfab.com/3d-models/516fd8f9a9e14aa8aeb675c6f2d9bdd4) (Flamestroke), [F1 Helmet – Gilles Villeneuve](https://sketchfab.com/3d-models/387af5ee918d4130bbd5c8936dffe394) (nielsvalckenaere), [Helmet Redbull – Max Verstappen](https://sketchfab.com/3d-models/87eee96938ae415281a8aa8233eefba8) | varios | CC BY (del modelo) | Réplicas de cascos reales con logos | **No** como asset (pintura y marcas de terceros); H para disposición |
| CGTrader, TurboSquid, RenderHub, Fab (p. ej. «Bell XFM-1», «Vettel helmet 2016», «F1 Nico Hulkenberg Helmet 2025») | varios | Royalty-free / editorial | Réplicas | No (licencia incompatible, uso editorial) |
| Sketchfab, búsqueda CC0 de «racing helmet» / «f1 helmet» | — | CC0 | Ningún resultado de casco de carreras | — |

No se ha encontrado ningún repositorio de GitHub/GitLab con cascos de F1 en 3D o SVG ni un dataset de diseños por
piloto y año.

## 4. Recomendación por época

- **1980–1989.** La más difícil: muchos pilotos con pocas carreras (preclasificaciones de 1988–1989). Orden de
  búsqueda: categorías de Commons por GP (fotos fechadas, libres) → categoría del piloto en Commons → Wikipedia en su
  idioma (DE para Winkelhock, Bellof o Danner; IT para los italianos; FR para los franceses) → subastas y réplicas →
  F1 Rejects → mods (VB All Seasons, AMS2) solo como pista. El diseño de un piloto suele mantenerse años, así que una
  foto fechada fija el rango (nivel V). Si no aparece nada, `fallback: true` con la bandera de su nacionalidad.
- **1990–2002.** Commons y Wikipedia cubren bien a los pilotos de punta; para el resto, subastas, réplicas Minichamps y
  mods GP4/AMS2. Los cambios a mitad de año son raros: se usan `fromRace` cuando estén documentados (Schumacher,
  Mónaco 2000).
- **2003–2014.** Más fotos libres (Flickr con licencia libre en Commons). Desde 2010 hay cascos especiales por GP
  (Vettel cambiaba casi cada carrera hasta 2014): solo modelar los muy documentados como `race`; el resto queda con el de temporada.
- **2015–2019.** La FIA exigía «sustancialmente la misma librea» en todas las carreras, con un GP de excepción y cambio
  de equipo ([Autosport](https://www.autosport.com/f1/news/fia-drops-rule-restricting-f1-helmet-design-changes-4983704/4983704/)):
  un diseño de temporada y, como mucho, un `race`. Los repasos anuales dan nivel S para toda la parrilla.
- **2020–2026.** La regla se suprimió para 2020 y hay pilotos con muchos diseños por año (Vettel, Norris, Ricciardo):
  diseño de temporada = el de la presentación o el más usado; los especiales solo si están bien documentados.
- **Pilotos sin ninguna fuente:** `fallback: true`, `confidence: "NV"`, `sources` puede ir vacío; diseño derivado de la
  bandera (capa `flag`) y del color del equipo, y decirlo en `notes`.

## 5. Época de la carcasa (geometría, no datos del diseño)

La forma del casco depende del año, no del piloto (SRS §6): carcasa redonda con abertura de visera grande en los 80,
alerones aerodinámicos traseros desde finales de los 90, postes HANS obligatorios desde 2003 y casco FIA 8860-2018
(abertura de visera más baja) desde 2019. Esas variantes y sus años viven en un JSON de presentación con su propio
esquema (RNF-07), nunca en `designs-*.json`.

## 6. Base de malla desde «F1 Helmet ZhouGuanyu 24» (2026-12-02)

- **Origen.** [«F1 Helmet ZhouGuanyu 24»](https://sketchfab.com/3d-models/f1-helmet-zhouguanyu-24-1124fa1f754645d7b9d54de84009d463),
  de [Miopass](https://sketchfab.com/miopass), licencia [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/):
  permite modificarlo con atribución. Copia local sin versionar en
  `tools/assets/.cache/sources/helmet-base/f1_helmet_zhouguanyu_24.glb` (sha256 `6b2c7798…a5c2`, 60.024.940 bytes);
  todos sus datos (autor, URL, licencia, «modificado», atribución, hash) están en `data/helmet-base.json` `source`, de
  donde los toman el manifiesto de cascos y el showroom (RF-3D-06, SRS §7.3).
- **Qué se usa.** Solo la geometría. `tools/assets/blender/prepare_helmet_base.py` la escala a tamaño real (ancho,
  cénit y nuca de la carcasa de 2019 de `helmet-shells.json`), separa sus 84 piezas sueltas y las clasifica con reglas
  de datos (carcasa, alerón, tomas superiores, mentonera, rejillas, postes HANS, pivotes, visera, marco, junta, borde
  inferior, interior), tapa los agujeros de tornillos, la reduce (unos 16.000 triángulos en lod0 y 5.000 en lod1) y le
  da una UV propia con el borde real de la abertura en el rectángulo nominal de la librea.
- **Qué se tira.** Las doce texturas de 4096 px del origen (librea de Zhou con su nombre, el 24, el skyline de Shanghái
  y la franja de la visera con texto; rugosidad, metalizado y mapas normales, que llevan sus rótulos en relieve), la
  segunda capa de la visera y todas las capas UV y de color. Cada pieza recibe un material liso propio y la carcasa la
  textura de `helmet_livery.py`. Ningún logo de patrocinador aparece en el origen.
- **Épocas.** El origen es un casco 8860 (2019-2026). Las anteriores se derivan quitando o aplanando piezas y subiendo
  el borde superior de la abertura según `helmet-shells.json` `shells[].base` (fuentes de cada época en ese mismo
  fichero): sin alerón, tomas, mentonera ni HANS en 1980-1992; labio en la nuca y mentonera baja en 1993-1996; alerón y
  tomas más bajos desde 1997; postes HANS desde 2003; franja de Zylon de 50 mm en 2011-2018.
- **Dónde llega el crédito (RF-3D-06, criterio 7.2).** El pipeline copia `source` al bloque `base` de
  `data/manager-helmets.json` (`id`, `title`, `author`, `authorUrl`, `licence`, `licenceUrl`, `sourceUrl`,
  `modified`, `modifications`, `attribution`); cada GLB de casco del manifiesto lleva `license` CC-BY-4.0 y `base` con
  la id de la base, y su nodo raíz el texto de atribución (`extras.overcutBase`). En el juego,
  `three/assets/helmetPick.js` (`helmetBaseOf`, `helmetBaseCredit`) lo lee y `three/HelmetCredits.js` añade, bajo la
  lista de cascos del showroom y de la pantalla del coche, la línea «Modelo base de los cascos: "F1 Helmet ZhouGuanyu
  24" de Miopass · CC-BY-4.0 · modificado» con enlaces al modelo, al autor y a la licencia, siempre que algún casco
  mostrado sea un GLB (la carcasa pintada en el navegador es nuestra y no lo necesita). Lo comprueban
  `engine/packs/helmetAssets.test.js` y `three/assets/helmets.test.js`.
- **Riesgo.** La forma es la de un casco comercial actual (sin marcas visibles). Si se publica fuera del uso no comercial
  hay que revisarlo como el resto de assets con nombres reales (SRS §7.3); la carcasa primitiva sigue disponible.

## 7. Cuerpo del piloto desde MakeHuman con MPFB (2026-12-04)

A petición del usuario, el piloto genérico deja de ser geometría propia de puntos y radios y pasa a ser un **humano de
MakeHuman** (elegido frente a las Human Base Meshes de Blender Studio de la sección 3), sentado con mono, guantes, botas
y verdugo propios (RF-3D-02, RF-3D-04, RF-3D-05, RF-3D-06, RNF-03, RNF-07, SRS §3.3 / §6 / §7.3).

| Pieza | Fuente | Versión | Licencia | Qué llega al juego |
| --- | --- | --- | --- | --- |
| Generador MPFB 2 (MakeHuman plugin for Blender) | [extensions.blender.org/add-ons/mpfb](https://extensions.blender.org/add-ons/mpfb/), código en [github.com/makehumancommunity/mpfb2](https://github.com/makehumancommunity/mpfb2) | 2.0.18 (zip `add-on-mpfb-v2.0.18.zip`, sha256 `c075b3e9…2dad`, fijado en `helmet-shells.json driver.generator`) | GPL-3.0-or-later | **Nada**: corre solo en el pipeline (`tools/assets/setup_mpfb.py` lo instala en `tools/assets/.cache/mpfb/`, ignorado por git) |
| Malla base hm08 (`data/3dobjs/base.obj`) | MakeHuman Community (Data Collection AB, Joel Palmius, Jonas Hauquier) | la de MPFB 2.0.18 | CC0 1.0 (su cabecera: «explicitly released as CC0 in september 2020») | Sí, deformada, sentada y vestida |
| Targets de macros, cuello y torso (`data/targets/...`) | ídem | ídem | CC0 1.0 | Sí, aplicados a la malla |
| Rig `game_engine` y sus pesos (`data/rigs/standard/`) | ídem | ídem | CC0 1.0 | Sí, reducidos a root + brazos |

La licencia de MPFB ([LICENSE.md](https://github.com/makehumancommunity/mpfb2/blob/master/LICENSE.md)) separa el
código (GPLv3) de los assets (malla base, targets, rigs, pesos y JSON de malla: CC0, `LICENSE.ASSETS.md`) y declara que
la salida (exportaciones y datos generados por script) no contiene lógica del programa. **No se usa ninguna ropa, piel
ni textura de los paquetes de assets de MakeHuman** (ni siquiera las CC0): el mono, los guantes, las botas, el verdugo,
el cuello, las hombreras y el HANS se hacen sobre la piel con nuestro script (`tools/assets/blender/build_driver_human.py`).
El crédito va en `data/manager-helmets.json driverBase` (con `generator.shipped: false`) para el showroom y los
créditos; cada `bodies[]` lleva `license: CC0-1.0` y `base: makehuman-hm08`.

Coherencia de época (SRS §6): HANS solo desde 2003 (con postes en el casco), cinturón del mono solo en las carcasas de
1980–2002, hombreras de rescate y cuello en todas; nada de guantes biométricos ni otros detalles modernos fuera de su
año (no se modelan).
