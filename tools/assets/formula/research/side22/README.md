# Pontones y refrigeración de 2022 a 2026

Los 30 chasis nuevos del catálogo tienen perfiles individuales en los ficheros de temporada. Los GLB anteriores al proyecto conservan sus mallas. Esta geometría se construye en Blender con `side22.py`, mediante `flanks.pods`, y comparte con el pintor los cortes de `pod_stations` y `pod_section`. Se aplican RF-3D-01, 02, 04, 05 y 06, RNF-02, 03 y 04, SRS §7 y ADR-001.

## Criterio de reconstrucción

Cada registro identifica la configuración elegida en `variant` y explica sus rasgos en `design`. Se compararon perfiles, plantas, frontales y vistas oblicuas del archivo fotográfico. Los 183 prefijos de SHA-256 en `source` identifican las entradas de `research/modern/<año>.json` con sus URL originales. El control de secciones comprueba la correspondencia de todos ellos.

La distancia entre centros de rueda de los perfiles y las plantas permite situar las estaciones longitudinales. La anchura se estima en planta y en las proyecciones frontales, tomando como referencia los ejes, las caras exteriores de las ruedas y el borde de la célula de seguridad. Las fotografías con teleobjetivo tienen prioridad para las proporciones. La incidencia del objetivo varía mucho en las vistas cercanas. Las superficies ocultas, las secciones interiores, los radios y la profundidad de radiadores y salidas son reconstrucciones visuales aproximadas. El archivo mezcla fotos de carreras y presentaciones. Puede haber diferencias de decoración o de aperturas entre sesiones.

Las miniaturas públicas de Sketchfab permiten comparar familias de diseño, sobre todo el hombro bajo del W13 y las transiciones hacia la cubierta. Las vistas frontales pequeñas no resuelven la profundidad del canal. Se ha dado prioridad a la foto del coche seleccionado, por ejemplo el AMR22 de rampa posterior a Barcelona frente a la unidad de lanzamiento y el FW44 de Spa frente al de marzo. Cada vértice, sección y UV procede de la construcción propia. Las imágenes y mallas de terceros quedan fuera de la entrega.

| Temporada y variante | Contraste técnico | Estudio visual en Sketchfab y autor |
| --- | --- | --- |
| 2022 · C42 · Zhou, Spa | [formula1.com](https://www.formula1.com/en/latest/article/analysis-why-alfa-romeo-have-gone-bold-with-innovative-c42-design.46SaG3FccMCoEe3vQyJoOg) | [F1 2022 Alfa Romeo Orlen C42](https://sketchfab.com/models/d4b237be04dc4d43ab724d2239a5cb01) · Excalibur |
| 2022 · AT03 · Gasly, Spa | [motorsportweek.com](https://www.motorsportweek.com/2022/03/12/technical-insight-many-differences-on-the-sidepods-design/) | [gp_2022_at03](https://sketchfab.com/models/b2f594245b72490596cdd5e954ecffe8) · MattDoesBlender |
| 2022 · A522 · Alonso, presentación azul | [motorsport.com](https://www.motorsport.com/f1/news/how-the-downwash-solution-ended-up-winning-f1s-sidepod-war/10507711/) | [A522 de alpine](https://sketchfab.com/models/9f0aa5985eb34a81b00487208652210d) · Dompatoni_art |
| 2022 · AMR22 · Vettel, posterior a Barcelona | [formula1.com](https://www.formula1.com/en/latest/article/the-key-upgrades-that-have-got-everyone-talking-in-spain-including-aston.5Y6ru5xnaZgqhdgcCZiAVK) | [F1 2022 Aston Martin Cognizant AMR22 v2](https://sketchfab.com/models/fd06e59fbf1a41cc9012db58ac98edc0) · Excalibur |
| 2022 · VF-22 · Magnussen, Spa | [formula1.com](https://www.formula1.com/en/latest/article/analysis-why-alfa-romeo-have-gone-bold-with-innovative-c42-design.46SaG3FccMCoEe3vQyJoOg) | [gp_2022_vf22](https://sketchfab.com/models/0e0ef57792aa41d4a7ab2aa586b7f876) · MattDoesBlender |
| 2022 · MCL36 · Ricciardo, Imola | [autosport.com](https://www.autosport.com/f1/news/the-early-trends-that-have-eased-fears-over-identical-f1-2022-cars/8163120/) | [F1 Mclaren MCL 36 2022 Textured](https://sketchfab.com/models/50ed23d77ad54cb2a07037868179e742) · Federico Oviedo |
| 2022 · W13 · Hamilton, Baréin en adelante | [formula1.com](https://www.formula1.com/en/latest/article/analysis-a-first-look-at-mercedes-astonishing-new-update-for-the-official.3BKri90fPodxyRfiY2Xayl) | [2022 Mercedes W13](https://sketchfab.com/models/3bfe6eb0eaeb454d858fd26f42c8fc28) · asdasfwefsfwsef |
| 2022 · RB18 · Verstappen | [motorsport.com](https://www.motorsport.com/f1/news/why-f1-teams-cant-agree-best-sidepod-solution/10421577/) | [Red Bull RB 18 Checo 11](https://sketchfab.com/models/b9da436847cd482a89cf2a24d6b21c37) · workrobertoreyes |
| 2022 · FW44 · Latifi, Spa | [formula1.com](https://www.formula1.com/en/latest/article/tech-analysis-williams-continue-red-bull-like-trend-with-fw45-design.6ba6Htqx4ogju1h3jXK0zc) | [gp_2022_fw44](https://sketchfab.com/models/89831791cf99481685066d6813b9cf7e) · MattDoesBlender |
| 2023 · C43 · Bottas, presentación | [motorsportmagazine.com](https://www.motorsportmagazine.com/articles/single-seaters/f1/where-2023-alfa-romeo-f1-car-has-borrowed-from-rivals-c43-aero-analysis/) | [F1 2023 Alfa Romeo Stake C43](https://sketchfab.com/models/9212bee9448b4e5d876eae8ea8698a82) · Excalibur |
| 2023 · VF-23 · Hülkenberg, antes de Austin | [formula1.com](https://www.formula1.com/en/latest/article/analysis-the-key-design-features-revealed-by-haass-shakedown-runs-in-the-vf.REc809fV1FxQuzlX3Lxxu) | VF-22 y VF-24 como contexto de familia |
| 2023 · FW45 · Albon | [formula1.com](https://www.formula1.com/en/latest/article/tech-analysis-williams-continue-red-bull-like-trend-with-fw45-design.6ba6Htqx4ogju1h3jXK0zc) | [Williams FW45](https://sketchfab.com/models/ec1d6a154da64eb3ac115336f18f15fc) · Project 212 |
| 2024 · A524 · Gasly, lanzamiento azul | [formula1.com](https://www.formula1.com/en/latest/article/tech-analysis-why-theres-more-to-alpines-new-a524-car-than-meets-the-eye.42VSKfSV5w64oez4uZDA7B) | [F1 Alpine A524 3D Model](https://sketchfab.com/models/972f3089461b41c18bbf1eed97919ea8) · jotkeis |
| 2024 · AMR24 · Alonso, lanzamiento | [formula1.com](https://www.formula1.com/en/latest/article/tech-analysis-the-three-key-stand-out-visible-changes-on-aston-martins-amr24.3k5vuToVYlpM6UsmnTda3Z) | [F1 Aston Martin AMR-24 2024](https://sketchfab.com/models/1152c136adb84bf28e388dd9de1ef5bf) · sarvesh777 |
| 2024 · SF-24 · Leclerc, antes de Imola | [formula1.com](https://www.formula1.com/en/latest/article/tech-analysis-whats-new-on-ferraris-sf-24-with-the-2024-challenger-a-big.5xRmOCcG6nZT70IxSXpPPR) | [F1 Ferrari SF-24 2024](https://sketchfab.com/models/1f6c17dda59a49e78de6a8b788566ea7) · sarvesh777 |
| 2024 · VF-24 · Magnussen, pruebas | [autosport.com](https://www.autosport.com/f1/news/launch-renders-reveal-design-secrets-of-new-haas-f1-car-/10571964/) | [F1 HAAS VF-24 2024](https://sketchfab.com/models/90fb9bf749804fbcaf240f6815758e67) · sarvesh777 |
| 2024 · C44 · Zhou, Baréin | [formula1.com](https://www.formula1.com/en/latest/article/tech-analysis-how-kick-saubers-c44-moves-further-than-ever-towards-a-red.7DsHOA1B2VezuuQnwVTrgt) | [F1 Sauber C-44 2024](https://sketchfab.com/models/f037d1e692984180a73137e12e733a35) · sarvesh777 |
| 2024 · MCL38 · Piastri, primera configuración | [formula1.com](https://www.formula1.com/en/latest/article/tech-analysis-how-mclaren-have-taken-their-impressive-2023-updates-to.59n4myEjqhTai8yadbAMBs) | [F1 McLaren MCL38](https://sketchfab.com/models/ccc051d7204843918443de4069c77472) · Project 212 |
| 2024 · W15 · Russell, lanzamiento | [formula1.com](https://www.formula1.com/en/latest/article/tech-analysis-the-major-changes-mercedes-have-made-with-their-w15-in-a-bid.1t0phywYt5RAh63aPZs7V9) | [F1 Mercedes W-15 2024](https://sketchfab.com/models/1abb9746438f45cf8829fe56dfc3374a) · sarvesh777 |
| 2024 · FW46 · Albon, Baréin | [formula1.com](https://www.formula1.com/en/latest/article/tech-weekly-inside-williams-significant-aerodynamic-upgrade-with-a-second.2SL2uVKwD08epFNGYWzhHZ) | [Williams Fw46](https://sketchfab.com/models/52418bf2132a4dc6b85aac0846630fc2) · MattDoesBlender |
| 2025 · VF-25 · Ocon, primeras carreras | [formula1.com](https://www.formula1.com/en/latest/article/tech-analysis-whats-changed-with-haas-vf-25-and-are-they-set-for-a-massive.nymZx9e5kZuUeKnxX2hh9) y [auto motor und sport](https://www.auto-motor-und-sport.de/formel-1/f1-seitenkasten-vergleich-2025-bilder-infos/) | [gp_2025_vf25](https://sketchfab.com/models/b211ec88d4884ffbb7c4133054d1bd2d) · MattDoesBlender |
| 2025 · C45 · Bortoleto, pruebas | [autosport.com](https://www.autosport.com/f1/news/analysis-modest-developments-on-saubers-c45-hint-at-heavy-audi-2026-focus/10698574/) | [gp_2025_c45](https://sketchfab.com/models/39d08c4788e244de870dd4b9540d8bda) · MattDoesBlender |
| 2025 · W16 · Antonelli, presentación | [racingnews365.com](https://racingnews365.com/the-striking-secrets-of-the-mercedes-w16-revealed) | [gp_2025_w16](https://sketchfab.com/models/0ffecbff3b814d308f30abba8b5fd8e7) · MattDoesBlender |
| 2025 · VCARB 02 · Hadjar, presentación | [planetf1.com](https://www.planetf1.com/features/racing-bulls-vcarb-02-uncovered-more-than-meets-the-eye-for-red-bull-sister-team) | [2025 Racing-bulls F1 car.](https://sketchfab.com/models/39cedcf2f8d845c09f2a72d0a873622f) · Abu Saif |
| 2026 · A526 · Colapinto, coche de pista | Fotografías del catálogo | [Formula 1 Alpine 2026 (Ready For Game)](https://sketchfab.com/models/18c8bf91a4ae432eab8f1c6971b90078) · Ignacio Ramallo 3D |
| 2026 · AMR26 · Stroll, coche de pista | [autosport.com](https://www.autosport.com/f1/news/newey-extreme-aston-red-bull-mercedes-early-technical-trends-f1-2026/10794309/) | [2026 Aston Martin AMR-26](https://sketchfab.com/models/08d942c6b3fd4c51bda243feda3678e2) · Abu Saif |
| 2026 · VF-26 · Bearman, presentación | [motorsport.tech](https://motorsport.tech/formula-1/f1-team-tech-previews-2026) | [2026 Haas VF-26](https://sketchfab.com/models/1f41e03886724bc6acd16c92402989bc) · Dave Love SketchFab |
| 2026 · MCL40 · Norris, configuración inicial | [motorsport.tech](https://motorsport.tech/formula-1/assessing-f1-teams-chances-in-2026-pt-1-mclaren-and-red-bull) | [Ficha MCL40](https://sketchfab.com/3d-models/2026-mclaren-mcl40-96214ad5624f42a0861f77008f8d29e7) · Dave Love SketchFab, sin vista útil |
| 2026 · VCARB 03 · Lawson, decoración estándar | Fotografías del catálogo | [Formula 1 Racing Bull 2026 (Ready For Game)](https://sketchfab.com/models/247fbc7dc3df4114a3bd0362fb6b3ed0) · Ignacio Ramallo 3D |
| 2026 · FW48 · Sainz, presentación | [motorsport.tech](https://motorsport.tech/formula-1/f1-team-tech-previews-2026) | [2026 Williams FW48](https://sketchfab.com/models/4efa51e6d64a4192a83418f1b715c671) · Dave Love SketchFab |

## Sistema de coordenadas y parámetros

X mide la separación del eje central hacia la derecha. Y aumenta desde el eje trasero hacia el delantero. Z se mide desde el suelo. Las fichas usan milímetros, excepto los índices, las cantidades y las fracciones indicadas. Las secciones se reflejan en la otra mitad del coche. Los colores identifican materiales en la paleta del chasis.

| Campo | Contenido en orden |
| --- | --- |
| `sections` | Y, semianchura máxima, cota inferior, cota superior, retranqueo del pie y profundidad de la vaguada. |
| `profile` | Centro de la vaguada en milésimas, radio transversal del hombro, caída del borde, curvatura del retorno en milésimas y estrechamiento alto. |
| `inlet` | X interior y exterior, Z del labio inferior en ambos extremos, Z del superior en ambos extremos, radios interior y exterior, desplazamiento de la esquina superior hacia dentro. |
| `plane` | Y del extremo interior alto, retroceso exterior, avance del dintel respecto a la base y curvatura central. `cut` permite recortar la esquina de la bandeja. |
| `lip` | Márgenes interior, exterior, inferior y superior de la transición, y profundidad del redondeo. |
| `tones`, `rim` | Recubrimientos de dintel, mejilla, labio inferior y pared interior. El segundo campo añade un filete junto al conducto. |
| `foot`, `vanes` | X, Y, semiejes y altura de la base del espejo. Para las aletas se indican X, Y, desplazamiento lateral, longitud, altura y curvatura. El W13 usa el soporte elevado de `pit.mirrors`. |
| `spar` | X del extremo, Y interior, flecha, Z y cuerda del carenado independiente del MCL38. |
| `stem`, `stemTone` | X del pie y la cabeza, semianchuras, Z inferior y superior, inclinación e Y de la segunda entrada vertical del W16 y el VCARB 02. Color de su marco. |
| `gills` | Y inicial y final, número de lamas, columnas interior y exterior del hombro, sesgo, profundidad y color. Los pozos sustituyen los polígonos de cada abertura. `panel` colorea las uniones. |
| `inserts` | Inicio, fin, dos columnas y material de los paneles ciegos. |
| `chimney` | Y inicial y final, número de salidas, Z inferior y superior, sesgo, relieve, elevaciones finales en ambos extremos y color del escudo sobre el capó. Se mantiene la hilera independiente de `bodySlots` cuando procede. |
| `wrapFlank`, `wrapDeck` | Inicio del giro, semianchura y coeficientes longitudinal y transversal en milésimas para que la rotulación del MCL38 envuelva la mejilla. El segundo activa la continuidad de la franja del W16 hasta el labio. |

El perfil tiene 26 puntos por sección. El extremo hacia la boca usa generatrices de distinta longitud. El retorno enlaza con una garganta estrecha y un núcleo inclinado cerrado por una rejilla. El nivel lejano conserva el contorno, las bocas y el espaciado de las lamas. Reduce el número de secciones intermedias y sustituye los huecos pequeños por un fondo sombreado.

## Normativa, pruebas y límites

Para la envolvente se usaron los artículos 3.7.1 y 3.7.6 y el apéndice 1 §§12 y 14–16 de los reglamentos técnicos de [2022, edición 12](https://api.fia.com/sites/default/files/fia_2022_formula_1_technical_regulations_-_issue_12_-_2022-06-29.pdf) y [2025, edición 3](https://api.fia.com/sites/default/files/documents/fia_2025_formula_1_technical_regulations_-_issue_03_-_2025-04-07.pdf). En [2026, sección C, edición 17](https://www.fia.com/system/files/documents/fia_2026_f1_regulations_-_section_c_technical_-_iss_17_-_2026-04-28.pdf) se tomaron C3.8, C3.16.9 y C3.16.11 y el apéndice C2 §§16–18. El control utiliza el plano de referencia de cada chasis. La boca del radiador de 2026 se mide en su propio plano inclinado.

Desde `tools/assets/formula` y con el ejecutable de Blender 5.2 en la ruta se puede repetir la comprobación completa. Para limitarla a una temporada se añade, por ejemplo, `-- 2026`.

```text
blender --background --factory-startup --threads 4 --python-exit-code 2 --python research/side22/check.py
```

En la revisión de los 30 coches y sus tres niveles se comprobaron la continuidad de las costuras, simetría de las bocas, orientación de los cuadriláteros, anchuras, alturas y pliegues en la piel principal y las dos embocaduras. La mayor abertura principal de 2026 midió 58 141 mm². Los máximos independientes fueron 415,2 mm de ancho, 164,0 mm de alto, 31,3° de giro horizontal y 43,5° de inclinación. Las salidas propias de este módulo ocuparon hasta 70 980 mm² por lado en las superficies muestreadas.

La verificación corresponde a los vértices y polígonos visibles. Las intersecciones se buscan dentro de cada superficie por separado. El resto de ranuras de la tapa central, los radios de curvatura reglamentarios, las estructuras internas, los ensayos de impacto, la aerodinámica y el caudal de refrigeración quedan fuera del cálculo. Estas medidas describen el modelo de visualización y no acreditan una homologación ni una réplica de fábrica.
