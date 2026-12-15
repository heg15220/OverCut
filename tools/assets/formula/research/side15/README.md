# Pontones y deflectores de los monoplazas de 2015 a 2021

Aplican RF-3D-01, RF-3D-02, RF-3D-04 a RF-3D-06 y RNF-02 a RNF-04 del [SRS, apartados 7.2 y 7.3](../../../../../docs/manager/SRS.md) y el [ADR de la pila 3D](../../../../../docs/manager/ADR-001-pila-3d.md). Este módulo de Blender conserva el sistema de coordenadas del vehículo, los grupos de materiales, los anclajes y los tres niveles de detalle. La carga, la caché, la compresión y el rendimiento en carrera dependen de la exportación y del visor.

[side15.py](../../side15.py) genera el volumen de los radiadores, las tomas, los deflectores verticales y horizontales y el encuentro con el fondo. Cada variante nueva tiene su ficha. Los coches que ya estaban disponibles en el catálogo quedan fuera de la generación.

| Temporada | Chasis | Con planta calibrada | Con carenado inferior separado | Con lamas apiladas |
| --- | ---: | ---: | ---: | ---: |
| [2015](2015.json) | 11 | 4 | 0 | 0 |
| [2016](2016.json) | 9 | 5 | 0 | 0 |
| [2017](2017.json) | 10 | 7 | 1 | 0 |
| [2018](2018.json) | 7 | 3 | 4 | 0 |
| [2019](2019.json) | 8 | 5 | 7 | 8 |
| [2020](2020.json) | 9 | 7 | 8 | 9 |
| [2021](2021.json) | 7 | 7 | 7 | 7 |
| **Total** | **61** | **38** | **27** | **24** |

## Cómo contrastar una ficha

[references.json](references.json) permite buscar por identificador de chasis. En cada entrada, `profile` describe los rasgos elegidos y `technical` enlaza los artículos de referencia. Los valores de `view` son los primeros 16 caracteres del SHA-256 de las tomas indexadas en [modern](../modern/) y su [ampliación](../modern/extra-views.json). La clave `extra` documenta otros 32 detalles con su procedencia y huella. Las fotografías originales permanecen en la caché de estudio.

Se revisaron 297 imágenes distintas. Cada coche tiene vista lateral, frontal y tres cuartos delantera. Para los 23 sin planta calibrada se emplearon tres cuartos traseros y 22 vistas altas oblicuas. En el VJM08 inicial la referencia cenital secundaria, marcada con `secondaryTop`, solo cuenta como pista documental y queda fuera de las 297. Los valores de batalla y los anclajes de ruedas de [dimensions](../modern/dimensions/) sirven para orientar y escalar el perfil, situar las aristas respecto al eje trasero y estimar la altura con la rueda. La planta ayuda a contrastar el estrechamiento detrás del radiador. Las vistas oblicuas sirven para interpretar el relieve. El paralaje en las fotos de pista, la inclinación y las partes ocultas limitan la precisión.

El dibujo responde a una configuración reconocible por chasis. Algunas fotos pertenecen a distintas citas del calendario y la abertura de las branquias, las paletas menores y el acabado de los perfiles variaron durante la temporada. Las cotas en milímetros son parámetros de reconstrucción visual. Los labios, radios, espesores, nervios, sujeciones y fondos de los conductos incluyen decisiones de modelado. No se dispone de los planos de fabricación ni de escaneos de los originales.

- En 2015 y 2016 se diferencian el [paquete B del VJM08](https://www.motorsportweek.com/2015/07/19/10523/), la [entrada del W06](https://www.formula1.com/en/latest/article/mercedes-f1-w06-hybrid-new-sidepod-air-inlet.741LXY6xLadNJDgPprULsb) y las [ranuras del W07](https://www.formula1.com/en/latest/article/technical-analysis-slotted-bargeboards-suspension-aero-s-duc.1u5UPvqGprNPY467nUbx1g). Se varían la altura de los cortes, el apoyo inferior, el retorno superior y la punta interior de la boca.
- En 2017 y 2018 se separan el [SF70H y sus entradas superiores](https://www.formula1.com/en/latest/article/tech-insight-ferraris-clever-crash-structure-solution.2isdJOibneSawM2Kcs2kg2), el [doble canal del C37](https://www.formula1.com/en/latest/article/tech-insight-sauber-and-ferraris-sidepod-secrets.3l0BDIt2wMySmeMiUigKoe.3l0BDIt2wMySmeMiUigKoe), el [hombro integrado del MCL33](https://www.motorsportmagazine.com/archive/article/may-2018/82/mclaren-mcl33/) y la [revisión de Austria del W09](https://www.formula1.com/en/latest/article/tech-tuesday-the-lowdown-on-mercedes-major-austrian-overhaul.2UQlDcP4piG684gSE4s0e2). El C37 tiene dos labios con túneles y fondos independientes. El ala entre ambos pertenece al conjunto exterior.
- El [W10](https://www.formula1.com/en/latest/article/why-mercedes-brought-such-a-heavily-revised-car-to-test-2.1LtnfYtp4oLgQVEXOCw4DH) y el [RP19](https://www.formula1.com/en/latest/article/tech-tuesday-how-racing-points-radical-upgrades-provide-a-mid-season.6mHcI50ibvQ9EuzoRBsLOn) ilustran las diferencias de la zona exterior con el nuevo límite de altura de 2019. El [RB16](https://www.motorsport.com/f1/news/red-bull-hidden-technical-secrets-rb16/4686671/) invierte la curvatura baja cerca de la zaga y el [FW43](https://www.motorsport.com/f1/news/williams-tech-insight-new-fw34/4687674/) añade una aleta suspendida.
- En 2021 cambian el encuentro de la toma con el puente, el volumen detrás del radiador y el borde exterior. Véanse [AMR21](https://www.motorsport.com/f1/news/aston-martin-mercedes-clone-f1/5672467/), [SF21](https://www.motorsportweek.com/2021/03/11/technical-insight-ferraris-new-sf21-and-its-secrets/), [W12](https://www.motorsportweek.com/2021/03/03/technical-insight-a-complete-analysis-of-the-launch-spec-mercedes-w12/) y [FW43B](https://motorsport.tech/formula-1/williams-fw43b-technical-analysis-with-craig-scarborough).

## Comparación de proporciones con el catálogo

La lista `comparison` de cada coche enlaza las referencias de Sketchfab ya presentes en los archivos de OverCut. Las siguientes atribuciones reproducen los nombres del inventario. Algunas entradas tienen una alerta histórica de procedencia incierta (`riskRipped` en la ficha). El estudio utiliza relaciones de tamaño y observación de siluetas. No transfiere mallas, vértices, plantillas UV, texturas ni distintivos desde esas obras al generador.

| Año | Referencia | Autor registrado |
| --- | --- | --- |
| 2016 | [MP4-31](https://sketchfab.com/3d-models/2016-mclaren-mp431-9ae094da549849659a5964f6a6baf0aa) | Dave Love SketchFab |
| 2016 | [RB12](https://sketchfab.com/3d-models/2016-redbull-rb12-d9b5ce8c5d234deeb9cb57f5029dad57) | Dave Love SketchFab |
| 2018 | [SF71H](https://sketchfab.com/3d-models/2018-ferrari-sf71h-e54b896bd21f478f8309eecf3726700e) | Dave Love SketchFab |
| 2018 | [RB14](https://sketchfab.com/3d-models/2018-redbull-rb14-65e1f548c47247cd932d2c751c413601) | Dave Bored SketchFab |
| 2018 | [R.S.18](https://sketchfab.com/3d-models/2018-renault-rs18-36ff37c900c8472c98da40a7f7256fc7) | Dave Bored SketchFab |
| 2019 | [SF90](https://sketchfab.com/3d-models/ferrari-f1-2019-1b050bffe4e749b586b4782ee7ff4fd0) | valvetin |
| 2019 | [RB15](https://sketchfab.com/3d-models/2019-redbull-rb15-0658bbd909f840afb8e32274b1e57662) | Dave Love SketchFab |
| 2020 | [F1 W11](https://sketchfab.com/3d-models/mercedec-f1-2020-0d97207d829441ba95952598f84e8d63) | Kevin Love SketchFab |
| 2021 | [A521](https://sketchfab.com/3d-models/2021-alpine-a521-e0641b0906824717af785eaf96c54d2b) | Abu Saif |
| 2021 | [MCL35M](https://sketchfab.com/3d-models/f1-2021-mclaren-mcl35m-967ecec37468412083c40c62b3d7234d) | Excalibur |
| 2021 | [RB16B](https://sketchfab.com/3d-models/2021-redbull-rb16b-81f071aa2dd04403b0b408c1b0d7b813) | Dave Love SketchFab |

Los cortes transversales de la caché de estudio abarcan del 10 al 74 % de la batalla desde el eje trasero. También se compararon cortes horizontales desde 125 hasta 610 mm sobre el suelo. Se descartaron las secciones de piezas exteriores al radiador al interpretar la anchura del flanco.

En el corte del 42 % de batalla, la semianchura a 236 mm de altura dividida por la semianchura a 473 mm es aproximadamente 0,85 en la referencia SF71H y 1,14 en la RB15. Por eso el retranqueo de la parte baja admite ambos signos y varía a lo largo de cada coche. La escala, las simplificaciones y la altura del suelo de los GLB existentes varían. Debe contrastarse el sentido del cambio con fotos del chasis correspondiente antes de adoptar una solución parecida.

## Parámetros de reconstrucción

Las fichas emplean milímetros y el generador los convierte a metros. X es la distancia lateral al eje central. Y crece hacia delante desde el eje trasero. Z se mide desde el suelo físico. Las coordenadas indicadas con CC parten de la referencia longitudinal `d.backY`. Las alturas reglamentarias se miden sobre `d.floorZ`. La función `section` comparte las posiciones con el pintor del atlas y los retrovisores.

| Clave | Lectura, en el orden de la ficha |
| --- | --- |
| `span`, `roof`, `neck` | Semianchura del hombro, altura de la cresta y retranqueo de la parte baja en Y de 400, 800, 1100, 1350, 1600, 1800 y 1940. Un valor negativo de `neck` ensancha la parte baja. |
| `curve` | Radios del hombro trasero y delantero, profundidad del valle superior y semianchura del remate trasero. |
| `wall` | Fracción en milésimas del primer radio en el par de arcos tangentes. Se interpola de atrás hacia delante en Y de 712, 1452 y 1971. Con caída H y retranqueo absoluto A, la suma de radios vale (H² + A²) / (2A). Se limita el cierre para poder mantener radios de 77 mm en el flanco. |
| `type` | La boca puede quedar bajo el puente (`low`), elevada sobre un carenado (`high`), integrada (`flush`), con entradas superiores (`port`) o dividida a dos alturas (`twin`). |
| `mouth` | X interior y exterior, Z del umbral en ambos extremos, Z del techo en ambos extremos, radio de esquina, avance desde CC, retroceso exterior y caída hacia atrás del borde bajo. El labio desemboca en un conducto de profundidad nominal 167 mm. |
| `rim` | Desplazamiento lateral de la esquina baja interior, combadura del borde superior, flecha del umbral y cierre lateral de la esquina baja exterior. |
| `screen`, `swept` | X exterior, Z de coronación, avance desde CC, cuerda, retraso del pie y retorno superior. Si existe `swept`, se toman perfiles explícitos de X, avance desde CC, cuerda y Z. |
| `spar` | Alturas de raíz y extremo, avance desde CC, cuerdas de raíz y extremo y arqueo del carenado. Se ajusta su borde de salida al umbral local para evitar que invada el conducto. |
| `board` | X posterior, avance posterior, X anterior, retraso respecto al eje delantero, flecha en planta y alturas consecutivas de la cresta sobre el plano de referencia. El avance se mide desde CC en 2015–16 y sobre la diagonal D desde 2017. |
| `slots`, `serrated`, `comb` | Centros de ranuras y dientes superiores en milésimas del recorrido de atrás hacia delante. `comb` contiene las cantidades de aletas de pie, dientes delanteros y perfiles curvos elevados, seguidas de la altura de estos sobre el plano. |
| `stay`, `array` | El tirante parte de X, avance desde CC y Z. La batería de lamas define X, avance desde CC, cantidad de lamas, Z inferior y superior y número de dientes en el puente bajo. |
| `archRibs`, `vent` | Número de nervios de cubierta. Las branquias se describen por Y inicial y final, cantidad, columnas interior y exterior del anillo en centésimas, barrido y elevación. En ausencia de `vent` se usa `ventBank` si existe en la ficha base. |
| `edge` | Aletas anteriores al neumático, Y de inicio y final del reborde, cantidad de ondas y elevación. De 2017 a 2020 se asientan sobre la bandeja inclinada. Para 2021 se conserva el recorte de [turning.py](../../paint/modern/turning.py). |
| `transfer` | Región del atlas, límites horizontales, bordes superior e inferior de la imagen y Z alta y baja del gráfico en la pantalla. `transferRake` desplaza el origen horizontal hacia el extremo bajo. |

Las columnas 3 a 10 de cada anillo forman la cubierta y las 10 a 24, el costado. Los gráficos de pantalla usan la orientación de cada lado y separan las caras interiores en la costura. La transferencia permite llevar el escudo del C37 desde `@nose` y la marca del FW41 y el conjunto de dorsal y patrocinio del RS16 desde `@pod` hasta su soporte físico. No crea una textura adicional.

## Comprobaciones en Blender

Las dimensiones se contrastan con los reglamentos técnicos de la FIA de [2015](https://www.fia.com/sites/default/files/regulation/file/1-2015%20TECHNICAL%20REGULATIONS%202014-06-29.pdf) y [2016](https://www.fia.com/file/38950/download), artículos 3.4, 3.8 y 3.11, y de [2017](https://www.fia.com/sites/default/files/2017_technical_regulations_2017-03-09_1.pdf), [2018](https://www.fia.com/sites/default/files/1-2018_technical_regulations_2017-12-19_0.pdf), [2019](https://api.fia.com/sites/default/files/2019_technical_regulations_-_2019-03-12.pdf), [2020](https://www.fia.com/sites/default/files/2020_formula_1technical_regulations_-_2019-12-04.pdf) y [2021](https://www.fia.com/sites/default/files/2021_formula_1_technical_regulations_-_iss_9_-_2021-03-05.pdf), artículos 3.3 y 3.5. La prueba usa un subconjunto de las restricciones exteriores relevantes para este conjunto.

- Se limitan la semianchura a 700 o 800 mm según época, la altura exterior a 600 mm y la altura a 500 y 300 mm en las zonas traseras a menos de 800 y 400 mm del eje y por fuera de X de 375 mm.
- En 2015–16 se comprueban los dos tramos del estrechamiento delantero. Desde 2017 se define D = Y − CC + tan(15°) × (X − 320), con las longitudes en milímetros. Entre X de 320 y 700 debe quedar libre la banda D de 625 a 700. Por delante se limita la altura de los deflectores a 475 mm en 2017–18 y a 350 mm desde 2019.
- La visibilidad en planta del área prescrita entre X de 320 y 580 se comprueba en ambos lados con 4.346 rayos por coche y LOD desde 2017. El límite frontal de esta zona cambia en 2019.

Desde la raíz del repositorio, con las dependencias de la herramienta de generación ya disponibles, se puede ejecutar [verify.py](verify.py) sin exportar modelos ni pintar texturas.

```powershell
& 'C:\Program Files\Blender Foundation\Blender 5.2\blender.exe' -b --factory-startup --threads 4 --python-exit-code 1 --python tools/assets/formula/research/side15/verify.py
```

Para revisar solo dos chasis se añade `-- 2017-ferrari-sf70h 2018-sauber-c37`. La prueba contrasta el inventario y los identificadores de las fotos, triangula con Blender, comprueba los UV y detecta caras degeneradas. Recorta los triángulos contra las regiones prohibidas con tolerancia de 0,001 mm. Comprueba las autointersecciones de la carcasa principal y las invasiones de la pared interior y del fondo del conducto por el monocasco, los retrovisores o los deflectores. Verifica una cadena de contactos desde cada dispositivo hasta el monocasco, el fondo o los pontones con tolerancia de 0,08 mm.

En Blender 5.2.3 se verificaron los 183 casos. Los máximos de triángulos para el conjunto de fondo, pontones y dispositivos fueron 40.304 en LOD0, 19.498 en LOD1 y 7.368 en LOD2. Se exige un descenso estricto por coche. El resultado solo mide esas piezas antes de la exportación. La prueba no certifica el reglamento completo, la aerodinámica, la resistencia estructural, el peso final del GLB ni la tasa de fotogramas del juego.
