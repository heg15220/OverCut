# Inventario de circuitos de f1-3d-assets (OverCut Manager)

Fecha: 2026-11-28. Requisitos: RF-3D-01, RF-3D-02, RF-3D-03, RF-3D-05, RNF-03, criterio 7.2 (SRS §3.2, §3.3, §4.3; ADR-001).

Fuente: `gh release list -R heg15220/f1-3d-assets` (234 releases `circuitos-*`) y su `MANIFEST.md`; layouts y años de f1db v2026.20.0 (`tools/assets/.cache/f1db/f1db.db`, tablas `race` y `circuit_layout`). Autor y licencia de cada release, de su `ATTRIBUTION.txt`; `riskRipped` en `tools/assets/provenance.json`.

## Resumen

- Releases de circuitos: 234. De circuitos que han albergado un GP del Mundial (o candidatos a uno): 88; el resto (146) no son de F1.
- Integrados en esta pasada con spline aprobada o que cumple 7.2: 9.
- Integrados antes (sin cambios): 11.
- Procesados sin spline aprobada (GLB generado; el motor usa el trazado procedural, RF-3D-02): 11.
- Intentados sin resultado (la extracción de la spline falla; trazado procedural): 9.
- Descartados por ser otra versión del mismo layout f1db: 37. Descartados por otros motivos: 11.

Una spline entra en el motor y en `manager-assets.json` solo si cumple el criterio 7.2 (desviación máx ≤ 2 m medida en ≥ 60 % de la vuelta) o tiene `review.approved` (enmienda propuesta en CLAUDE.md: en circuitos con escapatorias de asfalto el centro de la malla no es el de la pista). Todos los GLB procesados van a `overcut/frontend/public/manager-assets/circuits/` (ignorado por git) y a la release privada `circuits` de `heg15220/overcut-manager-assets`.

## Circuitos de F1

| Release | Decisión | Circuito f1db | Layout f1db | Años | splineId | Motivo y detalle |
| --- | --- | --- | --- | --- | --- | --- |
| `circuitos-austin-circuit-of-the-americas-2012-layout` | Integrado (revisión aprobada) | austin | austin-1 | 2012-2026 | austin-1 | Tyler_Dave (ripeado). desv. máx 2.15 m en el 82 % |
| `circuitos-circuit-of-the-americas` | Descartado: duplicado de austin-1 | austin | austin-1 | 2012-2026 | - | amogusstrikesback2 (Real Racing 3); mismo layout |
| `circuitos-bahrain-international-circuit` | Integrado antes (cumple 7.2) | bahrain | bahrain-1 / bahrain-2 | 2004-2025 / 2010 | bahrain-1 | Integrado antes (bahrain-1); en esta pasada se probó el trazado de resistencia de 2010 (bahrain-2) sobre la misma malla. desv. máx 0.725 m en el 97 % |
| `circuitos-brands-hatch` | Sin integrar: falla la extracción (trazado procedural) | brands-hatch | brands-hatch-2 | 1976-1986 | brands-hatch-2 | amogusstrikesback2 (Real Racing 3). No procesado (28/11): extract_spline.py no encuentra caras horizontales (2.862 mallas de Real Racing 3 con otra orientación). Además es el trazado actual de 3,9 km, no el de 4,2 km de 1976-1986. El motor sigue con el trazado procedural. |
| `circuitos-bugatti-circuit-2017-layout` | Descartado | bugatti | bugatti-1 | 1967 | - | Le Mans Bugatti solo albergó el GP de Francia de 1967: ninguna temporada jugable |
| `circuitos-barcelona-catalunya-grand-prix-2023-layout` | Procesado, spline sin aprobar (trazado procedural) | catalunya | catalunya-6 | 2023-2026 | catalunya-6 | Tyler_Dave (ripeado); sin chicane final. desv. máx 2.55 m en el 74 %; Revisado el 28/11 en catalunya-6.track.png: forma correcta del trazado 2023-2026 (sin chicane final) y meta en la recta de boxes, pero la línea central tiene quiebros donde las líneas pintadas se cortan (salida de la T9, T10, T12) y la desviación máx es de 2,55 m medida en el 74 %. Además, extract_pitlane toma como calle de boxes una vía de servicio por fuera de la T1-T3 (1.170 m). Sin aprobar: el motor sigue con el trazado procedural para 2023-2026. Con guía del trazado real (es-1991) no sale ningún ciclo (1.504 m). |
| `circuitos-circuit-de-catalunya` | Descartado: duplicado de catalunya-4 | catalunya | catalunya-4 | 2007-2020 | - | amogusstrikesback2 (Real Racing 3); mismo layout |
| `circuitos-circuit-de-catalunya-sidewalknz` | Procesado, spline sin aprobar (trazado procedural) | catalunya | catalunya-4 | 2007-2020 | catalunya-4 | SidewalkNZ (F1 2010); con la chicane de 2007. desv. máx 3.609 m en el 91 %; Revisado el 28/11 en catalunya-4.track.png: SidewalkNZ (F1 2010) con la chicane de 2007 antes de la última curva; forma correcta (Elf-Renault-Repsol, Seat, La Caixa, chicane, New Holland), sentido horario; calle de boxes con entrada tras la última curva y salida pasada la T1. Desviación máx 3,6 m (p95 0,03 m) medida en el 91 %: el máximo es un cruce con la escapatoria. 4.641 m (-0,3 %). Sin reflejar (ICP 13 m frente a 172 m). Meta a mitad de la recta de boxes (complejo de boxes), revisada. SIN APROBAR tras los tests (28/11): con esta spline la vuelta física del mejor coche de 2012 sale un 4,1 % por debajo de la pole real (physics.test.js, banda ±3 %); hasta encontrar la causa, el motor sigue con el trazado procedural. |
| `circuitos-detroit-circuit-race-driver-grid-ds` | Descartado | detroit | - | 1982-1988 | - | Race Driver GRID DS (ripeado, 1,7 MB): circuito urbano del juego, no el trazado de F1 de 1982-1988 |
| `circuitos-race-driver-grid-ds-fuji-speedway` | Procesado, spline sin aprobar (trazado procedural) | fuji | fuji-2 | 2007-2008 | fuji-2 | Race Driver GRID DS (ripeado), 1,9 MB. desv. máx 8.109 m en el 47 %; Revisado el 28/11 en fuji-2.track.png: la forma general de Fuji 2005 es correcta (recta de 1,5 km, horquilla T1, sector final lento), pero el modelo de Race Driver GRID DS (1,9 MB) tiene el asfalto en piezas y la spline va pegada a un borde: desviación p95 7,4 m (máx 8,1 m) medida en el 47 %. No cumple el criterio 7.2 y no se aprueba: el motor sigue con el trazado procedural. |
| `circuitos-hanoi-street-circuit` | Descartado | hanoi | - | - | - | Hanoi nunca albergó un GP (SRS 3.2) |
| `circuitos-hockenheimring` | Descartado: duplicado de hockenheimring-4 | hockenheimring | hockenheimring-4 | 2002-2019 | - | MattDoesBlender; mismo layout que el de SidewalkNZ |
| `circuitos-hockenheimring-1988-layout` | Sin integrar: falla la extracción (trazado procedural) | hockenheimring | hockenheimring-2 | 1982-1991 | hockenheimring-2 | Tyler_Dave (ripeado); trazado largo por el bosque. No procesado (28/11): por material y por mallas el único ciclo largo mide 5.174 m (real 6.802 m, -24 %): el modelo parece estar a escala reducida (como el GLB de Nürburgring 2016, README). Haría falta reescalarlo. El motor sigue con el trazado procedural para 1982-1991. |
| `circuitos-hockenheimring-sidewalknz` | Integrado (revisión aprobada) | hockenheimring | hockenheimring-4 | 2002-2019 | hockenheimring-4 | SidewalkNZ (F1 2010). desv. máx 3 m en el 97 % |
| `circuitos-hungaroring` | Descartado: duplicado de hungaroring-3 | hungaroring | hungaroring-3 | 2003-2026 | - | MattDoesBlender; mismo layout |
| `circuitos-hungaroring-2020-layout` | Integrado antes (revisión aprobada) | hungaroring | hungaroring-3 | 2003-2026 | hungaroring-3 | Integrado antes. desv. máx 2.7 m en el 75 % |
| `circuitos-hungaroring-sidewalknz` | Descartado: duplicado de hungaroring-3 | hungaroring | hungaroring-3 | 2003-2026 | - | SidewalkNZ (F1 2010); mismo layout |
| `circuitos-imola-circuit-2024-layout` | Integrado (revisión aprobada) | imola | imola-3 | 2020-2025 | imola-3 | Tyler_Dave (ripeado). desv. máx 3.7 m en el 71 % |
| `circuitos-indianapolis-motor-speedway` | Procesado, spline sin aprobar (trazado procedural) | indianapolis | indianapolis-2 | 2000-2007 | indianapolis-2 | Tyler_Dave (ripeado). desv. máx 4.656 m en el 69 %; Revisado el 28/11 en indianapolis-2.track.png (método auto; cycle-geo no forma ciclo): la línea sigue casi todo el óvalo con una pequeña entrada al infield, no el trazado mixto de F1 2000-2007 (ajuste de forma 178 m contra us-1909). Sin aprobar: el motor sigue con el trazado procedural. |
| `circuitos-indy-500-motor-speedway-speedway-in-usa` | Descartado | indianapolis | indianapolis-1 | 1950-1960 | - | Solo el óvalo (Brian Trepanier): el óvalo de 1950-1960 no está en ninguna temporada jugable |
| `circuitos-interlagos-circuit` | Descartado: duplicado de interlagos-2 | interlagos | interlagos-2 | 1990-2026 | - | edu999; mismo layout |
| `circuitos-interlagos-circuit-2023-layout` | Integrado antes (cumple 7.2) | interlagos | interlagos-2 | 1990-2026 | interlagos-2 | Integrado antes. desv. máx 0.3 m en el 90 % |
| `circuitos-interlagos-sao-paulo` | Descartado: duplicado de interlagos-2 | interlagos | interlagos-2 | 1990-2026 | - | SidewalkNZ (F1 2010); mismo layout |
| `circuitos-istanbul-park` | Integrado (cumple 7.2) | istanbul | istanbul-1 | 2005-2021 | istanbul-1 | SidewalkNZ (F1 2010). desv. máx 0.297 m en el 94 % |
| `circuitos-yeddah-f1-circuit` | Sin integrar: falla la extracción (trazado procedural) | jeddah | jeddah-1 | 2021-2025 | jeddah-1 | Luis Adrian V., 2,9 MB. No procesado (28/11): el modelo (Luis Adrian V., 2,9 MB) está a escala reducida (esqueleto de 4.176 m para 6.174 m reales, ancho medio 16,6 m) y el esqueleto no forma ningún ciclo útil. Haría falta reescalar el GLB (--geo-scale). El motor sigue con el trazado procedural. |
| `circuitos-motogp-jerez-track` | Sin integrar: falla la extracción (trazado procedural) | jerez | jerez-2 | 1994-1997 | jerez-2 | antoniopepe (MotoGP). No procesado (28/11): el modelo de antoniopepe (MotoGP, para un plató de realidad aumentada) no está a escala real (esqueletos de asfalto de 11-12 km para 4,4 km reales) y el esqueleto no forma ningún ciclo útil. Haría falta reescalar el GLB. El motor sigue con el trazado procedural. |
| `circuitos-motogp-jerez-track-jugadorjpok` | Descartado: duplicado de jerez-2 | jerez | jerez-2 | 1994-1997 | - | jugadorjpok; resubida del mismo modelo |
| `circuitos-circuit-de-nevers-magny-cours-2019-layout` | Sin integrar: falla la extracción (trazado procedural) | magny-cours | magny-cours-3 | 2003-2008 | magny-cours-3 | Tyler_Dave (ripeado); chicane final de 2003. No procesado (28/11): extract_spline.py no encuentra la vuelta. Por material, el asfalto se queda en un ciclo de 723 m. Por mallas y guiado por el trazado real (fr-1960, a 13 m de media), el esqueleto se rompe al podar ('ningún ciclo útil'). El motor sigue con el trazado procedural para 2003-2008. |
| `circuitos-marina-bay-street-circuit` | Descartado | marina-bay | marina-bay-1..4 | 2008-2026 | - | Tyler_Dave (ripeado), año del trazado sin identificar; no probado en esta pasada (el de SidewalkNZ cubre marina-bay-1) |
| `circuitos-marina-bay-street-circuit-sidewalknz` | Procesado, spline sin aprobar (trazado procedural) | marina-bay | marina-bay-1 | 2008-2012 | marina-bay-1 | SidewalkNZ (F1 2010). desv. máx 3.7 m en el 30 %; Revisado el 28/11 en marina-bay-1.png: SidewalkNZ (F1 2010). El ciclo elegido tiene la forma general del trazado 2008-2012, pero la línea serpentea (se pega a bordes de acera) y solo se puede medir el 30 % de la vuelta (máx 3,7 m, p95 1,8 m): no cumple el criterio 7.2 y no se aprueba. El motor sigue con el trazado procedural (RF-3D-02). Pendiente: probar con guía del trazado real (sg-2008 es el de 2023, distinto en T16-T19). |
| `circuitos-albert-park` | Descartado: duplicado de melbourne-1 | melbourne | melbourne-1 | 1996-2019 | - | SidewalkNZ (F1 2010); mismo layout que el de 2018 y 160 MB |
| `circuitos-albert-park-circuit-melbourne-2018-layout` | Procesado, retirado del motor (pendiente de decisión) | melbourne | melbourne-1 | 1996-2019 | melbourne-1 | Tyler_Dave (Assetto Corsa ripeado); trazado de 2018 = layout 1996-2019 de f1db. Procesado y revisado el 28/11: forma correcta, cumple el criterio 7.2 (máx 0,10 m en el 99 %, 5.300 m), meta revisada en la recta de boxes (startNear [10,8, 579,8]) y calle de boxes encontrada. RETIRADO de assets.config.json antes del commit: con su spline cambian las carreras de Australia del golden del modo rápido (engine/raceGolden.test.js, 1994-2015), y como cumple 7.2 no basta con approved: false para dejarlo fuera del motor. Decidir si se regenera el golden (WRITE_GOLDEN=1) y se vuelve a añadir |
| `circuitos-melbourne-circuit` | Descartado: duplicado de melbourne-1 | melbourne | melbourne-1 | 1996-2019 | - | amogusstrikesback2 (Real Racing 3); mismo layout |
| `circuitos-race-track-australian-grand-prix-real-f1-neon` | Descartado | melbourne | - | - | - | Estilizado (neón), 0,1 MB: sin asfalto modelado |
| `circuitos-asphalt-injection-monaco` | Descartado: duplicado de monaco-6 | monaco | - | - | - | Asphalt Injection (ripeado), trazado de juego |
| `circuitos-circuit-de-monaco` | Integrado antes (cumple 7.2) | monaco | monaco-6 | 2003-2026 | monaco-6 | Integrado antes. desv. máx 1.453 m en el 64 % |
| `circuitos-circuit-de-monaco-display` | Descartado: duplicado de monaco-6 | monaco | monaco-6 | 2003-2026 | - | Tyler_Dave ('display'); mismo layout |
| `circuitos-circuit-monaco` | Descartado | monaco | - | - | - | Generado con Meshy AI (provenance.json): no es un trazado utilizable |
| `circuitos-gt-racing-motor-academy-monaco` | Descartado: duplicado de monaco-6 | monaco | - | - | - | GT Racing (ripeado), 6,7 MB |
| `circuitos-monaco-gp-racetrack` | Descartado: duplicado de monaco-6 | monaco | monaco-6 | 2003-2026 | - | narlankaaditya, low-poly propio (CC BY limpio); mismo layout que el integrado |
| `circuitos-real-racing-3-monaco` | Descartado: duplicado de monaco-6 | monaco | monaco-6 | 2003-2026 | - | Real Racing 3 (ripeado); mismo layout |
| `circuitos-circuit-gilles-villeneuve` | Descartado: duplicado de montreal-6 | montreal | montreal-6 | 2002-2026 | - | SidewalkNZ (F1 2010); mismo layout |
| `circuitos-circuit-gilles-villeneuve-montreal-2019-layout` | Integrado antes (cumple 7.2) | montreal | montreal-6 | 2002-2026 | montreal-6 | Integrado antes. desv. máx 0.656 m en el 81 % |
| `circuitos-gt-racing-2-montreal` | Descartado: duplicado de montreal-6 | montreal | - | - | - | GT Racing 2 (ripeado) |
| `circuitos-autodromo-di-monza` | Descartado: duplicado de monza-7 | monza | monza-7 | 2000-2026 | - | SidewalkNZ (F1 2010); mismo layout que el integrado |
| `circuitos-autodromo-nazionale-monza-circuit-2020-layout` | Integrado antes (revisión aprobada) | monza | monza-7 | 2000-2026 | monza-7 | Integrado antes. desv. máx 2.75 m en el 91 % |
| `circuitos-monza` | Descartado: duplicado de monza-7 | monza | monza-7 | 2000-2026 | - | grhrhtdedzjt, 1,6 MB de baja poligonización |
| `circuitos-monza-circuit-1998-layout` | Sin integrar: falla la extracción (trazado procedural) | monza | monza-6 | 1976-1999 | monza-6 | Tyler_Dave (ripeado); chicanes anteriores a 2000. No procesado (28/11): extract_spline.py no encuentra la vuelta; por material el mejor ciclo mide 4.908 m y por mallas 2.497 m (real 5.800 m): el asfalto del modelo está troceado en mallas que no se unen. El motor sigue con el trazado procedural para 1976-1999. |
| `circuitos-monza-giovanni-femiani` | Descartado: duplicado de monza-7 | monza | monza-7 | 2000-2026 | - | giovanni.femiani; mismo layout, 12 MB |
| `circuitos-monza-glb` | Descartado: duplicado de monza-7 | monza | monza-7 | 2000-2026 | - | MattDoesBlender; mismo layout |
| `circuitos-monza-mattdoesblender` | Descartado: duplicado de monza-7 | monza | monza-7 | 2000-2026 | - | MattDoesBlender; mismo layout |
| `circuitos-esda-nurburgring-grand-prix` | Integrado antes (cumple 7.2) | nurburgring | nurburgring-4 | 2002-2020 | nurburgring-4 | Integrado antes. desv. máx 0.25 m en el 86 % |
| `circuitos-nurburgring` | Descartado | nurburgring | - | - | - | jugadorjpok, 0,5 MB sin descripción |
| `circuitos-nurburgring-circuit` | Descartado | nurburgring | - | - | - | STL para impresión 3D (francobravo), sin escala real |
| `circuitos-nurburgring-gesamtstrecke-1967-layout` | Descartado | nurburgring | nurburgring-1 | 1951-1976 | - | Nordschleife + Südschleife (127 MB): no probado en esta pasada por tiempo (22,8 km de Nordschleife dentro de una malla de 28 km); el GP de 1976 sigue con el trazado procedural. Candidato para una pasada futura |
| `circuitos-nurburgring-gp-1995-layout-display` | Integrado (revisión aprobada) | nurburgring | nurburgring-3 | 1995-2001 | nurburgring-3 | Tyler_Dave ('display', ripeado). desv. máx 2.094 m en el 81 % |
| `circuitos-nurburgring-gp-2016-layout` | Descartado: duplicado de nurburgring-4 | nurburgring | nurburgring-4 | 2002-2020 | - | Tyler_Dave; a escala 0,85 (README) |
| `circuitos-nurburgring-gp-2022-layout` | Descartado: duplicado de nurburgring-4 | nurburgring | nurburgring-4 | 2002-2020 | - | Tyler_Dave; mismo layout |
| `circuitos-nurburgring-gp-circuit` | Descartado: duplicado de nurburgring-4 | nurburgring | nurburgring-4 | 2002-2020 | - | Real Racing 3 (ripeado) |
| `circuitos-nurburgring-race-driver-grid-ds` | Descartado: duplicado de nurburgring-4 | nurburgring | - | - | - | Race Driver GRID DS (ripeado), 1,9 MB |
| `circuitos-nurburgring-racing-circuit-fr-legends-mod` | Descartado: duplicado de nurburgring-4 | nurburgring | - | - | - | FR Legends (ripeado) |
| `circuitos-paul-ricard-f1-circuit` | Sin integrar: falla la extracción (trazado procedural) | paul-ricard | paul-ricard-3 | 2018-2022 | paul-ricard-3 | narlankaaditya, low-poly propio. No procesado (28/11): extract_spline.py no encuentra asfalto. Modelo low-poly de narlankaaditya con 6 mallas (bordillos y carretera) a una escala que no es la real (rejilla de 5,6 x 3,6 km para un circuito de 1,8 km): ninguna malla tiene ancho de pista. Haría falta reescalar el GLB (--geo-scale, que build_assets.py no pasa). El motor sigue con el trazado procedural. |
| `circuitos-sepang-international-circuit` | Integrado (cumple 7.2) | sepang | sepang-1 | 1999-2026 | sepang-1 | SidewalkNZ (F1 2010). desv. máx 0.15 m en el 98 % |
| `circuitos-sepang-international-circuit-2025-layout` | Descartado: duplicado de sepang-1 | sepang | sepang-1 | 1999-2026 | - | Tyler_Dave; mismo layout |
| `circuitos-asphalt-injection-shanghai` | Descartado: duplicado de shanghai-1 | shanghai | - | - | - | Asphalt Injection (ripeado) |
| `circuitos-shanghai-international-circuit` | Descartado: duplicado de shanghai-1 | shanghai | shanghai-1 | 2004-2026 | - | SidewalkNZ (F1 2010); mismo layout |
| `circuitos-shanghai-international-circuit-2018-layout` | Integrado antes (cumple 7.2) | shanghai | shanghai-1 | 2004-2026 | shanghai-1 | Integrado antes. desv. máx 0.45 m en el 96 % |
| `circuitos-silverstone` | Descartado: duplicado de silverstone-8 | silverstone | silverstone-8 | 2010-2026 | - | SidewalkNZ (F1 2010); mismo layout |
| `circuitos-silverstone-circuit-1999-layout` | Integrado antes (cumple 7.2) | silverstone | silverstone-7 | 1997-2009 | silverstone-7 | Integrado antes. desv. máx 0.875 m en el 88 % |
| `circuitos-silverstone-circuit-2024-layout` | Procesado, spline sin aprobar (trazado procedural) | silverstone | silverstone-8 | 2010-2026 | silverstone-8 | Tyler_Dave (ripeado). desv. máx 3.805 m en el 73 %; Revisado el 28/11 en silverstone-8.track.png: trazado Arena 2010-2026 correcto (Abbey, Village-Loop, Wellington, Brooklands-Luffield, Copse, Maggotts-Becketts, Hangar, Stowe, Club), sentido horario, sin reflejar (ICP 7 m frente a 168 m), meta en la recta de The Wing. SIN APROBAR: la malla de pista del modelo es solo la banda de goma ('groove', 7 m de ancho; la pista real tiene unos 15 m), así que la anchura y la trazada salen mal (calibratedCircuit.test.js pide una mediana de 8-18 m). Extraída por material cumplía el criterio 7.2 (máx 0,06 m), pero con esa anchura; por mallas, tampoco cumple (máx 3,8 m en el 73 %). El motor sigue con el trazado procedural para 2010-2026. |
| `circuitos-circuit-de-spa-francorchamps` | Descartado: duplicado de spa-francorchamps-4 | spa-francorchamps | spa-francorchamps-4 | 2007-2026 | - | SidewalkNZ (F1 2010); mismo layout |
| `circuitos-circuit-de-spa-francorchamps-1939-layout` | Descartado | spa-francorchamps | - | - | - | Trazado de 1939 (14,9 km): no corresponde a ningún layout de una temporada jugable (SRS 3.2) |
| `circuitos-circuit-de-spa-francorchamps-1992-layout` | Descartado: duplicado de spa-francorchamps-2 | spa-francorchamps | spa-francorchamps-2 | 1983-2002 | - | Tyler_Dave; mismo layout f1db que el de 1998 |
| `circuitos-circuit-de-spa-francorchamps-1998-layout` | Integrado (cumple 7.2) | spa-francorchamps | spa-francorchamps-2 | 1983-2002 | spa-francorchamps-2 | Tyler_Dave (ripeado). desv. máx 0.5 m en el 87 % |
| `circuitos-circuit-de-spa-francorchamps-2009-layout` | Integrado antes (revisión aprobada) | spa-francorchamps | spa-francorchamps-4 | 2007-2026 | spa-francorchamps-4 | Integrado antes. desv. máx 3.2 m en el 69 % |
| `circuitos-circuit-de-spa-francorchamps-2022-layout` | Descartado: duplicado de spa-francorchamps-4 | spa-francorchamps | spa-francorchamps-4 | 2007-2026 | - | Tyler_Dave; mismo layout f1db (cambian escapatorias) |
| `circuitos-redbull-ring` | Descartado: duplicado de spielberg-3 | spielberg | spielberg-3 | 1997-2026 | - | grhrhtdedzjt, 0,6 MB |
| `circuitos-redbull-ring-2025-layout` | Procesado, spline sin aprobar (trazado procedural) | spielberg | spielberg-3 | 1997-2026 | spielberg-3 | Tyler_Dave (ripeado). desv. máx 4.45 m en el 74 %; Revisado el 28/11 en spielberg-3.track.png (método auto con trazado real at-1969; cycle-geo no forma ciclo): la forma general es la del Red Bull Ring, pero en la recta de meta y la T1 la línea va por la explanada exterior y no por el asfalto de la pista. Desviación máx 4,45 m (p95 0,35 m) medida en el 74 %; 4.169 m (-3,5 %). Sin aprobar: el motor sigue con el trazado procedural. |
| `circuitos-suzuka` | Integrado antes (cumple 7.2) | suzuka | suzuka-2 | 2003-2026 | suzuka-2 | Integrado antes. desv. máx 0.281 m en el 85 % |
| `circuitos-suzuka-circuit` | Descartado: duplicado de suzuka-2 | suzuka | suzuka-2 | 2003-2026 | - | Real Racing 3 (ripeado) |
| `circuitos-suzuka-circuit-2001-layout` | Sin integrar: falla la extracción (trazado procedural) | suzuka | suzuka-1 | 1987-2002 | suzuka-1 | Tyler_Dave (ripeado); chicane anterior a 2003. No procesado (28/11): extract_spline.py no encuentra la vuelta. Por mallas, el mejor ciclo mide 4.123 m; por material y guiado por el trazado real (jp-1962), 3.421 m (real 5.860 m): el asfalto del modelo está troceado y el puente del ocho no se resuelve. El motor sigue con el trazado procedural para 1987-2002. |
| `circuitos-valencia-street-circuit` | Procesado, spline sin aprobar (trazado procedural) | valencia | valencia-1 | 2008-2012 | valencia-1 | SidewalkNZ (F1 2010). desv. máx 0.5 m en el 59 %; Revisado el 28/11 en valencia-1.track.png: SidewalkNZ (F1 2010), forma correcta (puerto de Valencia, puente giratorio, recta del muelle), sentido horario. Desviación máx 0,50 m (p95 0,10 m) pero medida solo en el 59 % (muros y aceras de circuito urbano). 5.404 m (-0,3 %). Meta en la recta de boxes (detectada por la calle de boxes), revisada. SIN APROBAR tras los tests (28/11): con esta spline la vuelta física del mejor coche de 2012 sale un 3,4 % por debajo de la pole real (physics.test.js, banda ±3 %); hasta encontrar la causa, el motor sigue con el trazado procedural. |
| `circuitos-yas-marina-circuit` | Integrado (cumple 7.2) | yas-marina | yas-marina-1 | 2009-2020 | yas-marina-1 | SidewalkNZ (F1 2010). desv. máx 0.2 m en el 97 % |
| `circuitos-yas-marina-circuit-abu-dhabi-2021-layout` | Sin integrar: falla la extracción (trazado procedural) | yas-marina | yas-marina-2 | 2021-2026 | yas-marina-2 | Tyler_Dave (ripeado). No procesado (28/11): extract_spline.py no saca la vuelta con ningún método (cycle-geo por material o por mallas, auto). La malla de asfalto más larga ('tentrail_32', 4,2 km) no cubre toda la vuelta de 5.281 m y el esqueleto no forma ningún ciclo útil. El motor sigue con el trazado procedural para 2021-2026. |
| `circuitos-korean-international-circuit` | Integrado (cumple 7.2) | yeongam | yeongam-1 | 2010-2013 | yeongam-1 | SidewalkNZ (F1 2010). desv. máx 0.15 m en el 98 % |
| `circuitos-circuit-zandvoort-2023-layout` | Procesado, spline sin aprobar (trazado procedural) | zandvoort | zandvoort-5 | 2021-2026 | zandvoort-5 | Tyler_Dave (ripeado). desv. máx 4.1 m en el 82 %; Revisado el 28/11 en zandvoort-5.track.png: trazado 2021-2026 correcto (Tarzan, Hugenholtz peraltada, Scheivlak, Arie Luyendyk peraltada), sentido horario. Desviación máx 4,1 m (p95 0,15 m) medida en el 82 % (líneas pintadas; peraltes y escapatorias). 4.241 m (-0,4 %). Sin reflejar (ICP 19 m frente a 157 m). Meta movida de la zona de Scheivlak (calle de boxes mal detectada) a la recta de boxes junto a los garajes, antes de Tarzan. extract_pitlane no encuentra la calle: calle procedural en el motor. SIN APROBAR tras los tests (28/11): con esta spline la vuelta física del mejor coche de 2024 sale un 15 % por encima de la pole real (physics.test.js, banda ±3 %); probablemente los peraltes de Hugenholtz y Arie Luyendyk, que la física no modela. El motor sigue con el trazado procedural. |
| `circuitos-zandvoort-broken` | Descartado: duplicado de zandvoort-5 | zandvoort | zandvoort-5 | 2021-2026 | - | Tyler_Dave, marcado 'broken' por el propio autor |
| `circuitos-circuit-zolder` | Procesado, spline sin aprobar (trazado procedural) | zolder | zolder-2 | 1975-1984 | zolder-2 | Tyler_Dave (ripeado); trazado actual. desv. máx 3.1 m en el 70 %; Revisado el 28/11 en zolder-2.track.png: la spline sigue bien el asfalto (máx 3,1 m, p95 0,2 m, medida en el 70 %; 4.180 m, -1,9 %), pero el modelo es el Zolder actual (chicanes de los años 80 y 2000), no el layout 1975-1984 de f1db que corrió la F1 en 1976. Por coherencia histórica (SRS §6) no se aprueba: el GP de Bélgica de 1976 sigue con el trazado procedural. |

## Releases que no son circuitos de F1

| Release | Motivo |
| --- | --- |
| `circuitos-033-racetrack` | Genérico o ficticio (sin circuito real de F1) |
| `circuitos-3d-racetrack-gen-example-levelriftlabs` | Genérico o ficticio (sin circuito real de F1) |
| `circuitos-a-race-track` | Genérico o ficticio (sin circuito real de F1) |
| `circuitos-ahvenisto-race-circuit-rallycross-track` | Ahvenisto (Finlandia): nunca albergó un GP de F1 |
| `circuitos-amco-drift` | Drift |
| `circuitos-amsterdam-drift` | Drift |
| `circuitos-anterclata-raceway` | Genérico o ficticio (sin circuito real de F1) |
| `circuitos-apex-speedway-stadium` | Óvalo / speedway sin F1 |
| `circuitos-ark-karting-circuit` | Karting |
| `circuitos-asw-34-raceway` | Genérico o ficticio (sin circuito real de F1) |
| `circuitos-autodromo` | Genérico o ficticio (sin circuito real de F1) |
| `circuitos-autodromo-mazatlan-simplified-3d-mesh` | Mazatlán (México): nunca albergó un GP de F1 |
| `circuitos-barret-green-circuit` | Genérico o ficticio (sin circuito real de F1) |
| `circuitos-beach-race-game-prototype-map` | Genérico o ficticio (sin circuito real de F1) |
| `circuitos-blender-low-poly-race-track-model-1-cargame` | Genérico o ficticio (sin circuito real de F1) |
| `circuitos-blender-low-poly-race-track-model-2-cargame` | Genérico o ficticio (sin circuito real de F1) |
| `circuitos-blitzway-gp-main-course` | Genérico o ficticio (sin circuito real de F1) |
| `circuitos-blitzway-gp-oval` | Óvalo |
| `circuitos-bristol-motorspeedway` | Óvalo (Bristol) |
| `circuitos-bryant-park-hillclimb` | Subida (ficticia) |
| `circuitos-butterfly-circuit-final-major-project` | Genérico o ficticio (sin circuito real de F1) |
| `circuitos-car-race-track-prototype` | Genérico o ficticio (sin circuito real de F1) |
| `circuitos-cartoon-race-track-oval` | Óvalo |
| `circuitos-castle-circuit` | Genérico o ficticio (sin circuito real de F1) |
| `circuitos-chevy-300-racetrack` | Óvalo |
| `circuitos-circuit` | Genérico o ficticio (sin circuito real de F1) |
| `circuitos-circuit-de-la-sarthe` | Le Mans, circuito completo de la Sarthe: no es el Bugatti de 1967 |
| `circuitos-circuit-de-la-sarthe-le-mans` | Le Mans, circuito completo de la Sarthe (0,7 MB) |
| `circuitos-circuit-de-la-sarthe-le-mans-1989-layout` | Le Mans, circuito completo de la Sarthe de 1989 |
| `circuitos-circuito-cross-ids` | Cross / tierra |
| `circuitos-circuito-de-carreras` | Genérico o ficticio (sin circuito real de F1) |
| `circuitos-circuito-internazionale-napoli-hotel-saturday` | Nápoles: nunca albergó un GP de F1 |
| `circuitos-circuito-karting` | Karting |
| `circuitos-city-speedway` | Óvalo / speedway sin F1 |
| `circuitos-city-speedway-v2` | Óvalo / speedway sin F1 |
| `circuitos-country-woods-race-track` | Genérico o ficticio (sin circuito real de F1) |
| `circuitos-crazy-track` | Genérico o ficticio (sin circuito real de F1) |
| `circuitos-curved-concrete-circuit` | Genérico o ficticio (sin circuito real de F1) |
| `circuitos-daytona-international-speedway-2007-layout` | Óvalo (Daytona) |
| `circuitos-daytona-international-speedway-2007-piston-cup` | Óvalo (Daytona, versión Cars) |
| `circuitos-derby-race-track` | Derby |
| `circuitos-dirt-oval-track-obj` | Óvalo |
| `circuitos-drift-race-rack` | Drift |
| `circuitos-drift-race-track` | Drift |
| `circuitos-drift-race-track-free` | Drift |
| `circuitos-drift-track-from-rcd` | Drift |
| `circuitos-drift-tracks` | Drift |
| `circuitos-dubai-autodrome` | Dubai Autodrome nunca albergó un GP de F1 |
| `circuitos-elko-speedway` | Óvalo / speedway sin F1 |
| `circuitos-figure-eight-circuit` | Genérico o ficticio (sin circuito real de F1) |
| `circuitos-florida500-detailed-raceway` | Óvalo |
| `circuitos-gab-s-international-speedway` | Óvalo / speedway sin F1 |
| `circuitos-goodwood-festival-of-speed-hillclimb-2017-layout` | Subida de Goodwood |
| `circuitos-gravel-pit-race-track` | Genérico o ficticio (sin circuito real de F1) |
| `circuitos-greeny-raceway` | Genérico o ficticio (sin circuito real de F1) |
| `circuitos-high-speed-ring` | Genérico o ficticio (sin circuito real de F1) |
| `circuitos-hondarowesa-motocross-track` | Motocross |
| `circuitos-isometric-race-track-daily-render-27` | Genérico o ficticio (sin circuito real de F1) |
| `circuitos-israel-pazael-simplified-race-track` | Circuito israelí sin F1 |
| `circuitos-jc-super-speedway` | Óvalo / speedway sin F1 |
| `circuitos-kaanaa-center` | Genérico o ficticio (sin circuito real de F1) |
| `circuitos-karting-track` | Karting |
| `circuitos-killarney-raceway` | Killarney (Ciudad del Cabo): solo carreras fuera del Mundial |
| `circuitos-kleine-nordschleife-1975-layout` | Kleine Nordschleife: no es un trazado de GP de F1 |
| `circuitos-kuninkaisten-rata-huittinen` | Circuito finlandés sin F1 (rallycross/karting) |
| `circuitos-laguna-seca` | Laguna Seca: nunca albergó un GP de F1 |
| `circuitos-laguna-seca-clementinaferreiro19` | Laguna Seca: nunca albergó un GP de F1 |
| `circuitos-lake-track` | Genérico o ficticio (sin circuito real de F1) |
| `circuitos-le-mans-karting-international-wet` | Karting |
| `circuitos-lemans-race-track` | Le Mans (0,0 MB, vacío) |
| `circuitos-low-poly-desert-racing-track` | Genérico o ficticio (sin circuito real de F1) |
| `circuitos-low-poly-kart-racing-track` | Karting |
| `circuitos-low-poly-race-track` | Genérico o ficticio (sin circuito real de F1) |
| `circuitos-low-poly-race-track-elhayel77` | Genérico o ficticio (sin circuito real de F1) |
| `circuitos-low-poly-race-track-steam813` | Genérico o ficticio (sin circuito real de F1) |
| `circuitos-low-poly-racing-track-environment` | Genérico o ficticio (sin circuito real de F1) |
| `circuitos-low-poly-tsukuba-circuit` | Tsukuba: nunca albergó un GP de F1 |
| `circuitos-lowpoly-racetrack` | Genérico o ficticio (sin circuito real de F1) |
| `circuitos-miks-karting-2022-indoor-karting-race-track` | Karting |
| `circuitos-mile-track-2` | Óvalo |
| `circuitos-mini-catalunya-indoor-karting-track` | Karting interior |
| `circuitos-mini-race-track` | Genérico o ficticio (sin circuito real de F1) |
| `circuitos-mini-race-track-figure-8` | Genérico o ficticio (sin circuito real de F1) |
| `circuitos-mini-silverstone` | Karting (Dylan Jade) |
| `circuitos-mobility-resort-motegi-twin-ring` | Motegi: nunca albergó un GP de F1 |
| `circuitos-monochrome-raceway` | Genérico o ficticio (sin circuito real de F1) |
| `circuitos-monte-carlo-rally` | Rally |
| `circuitos-motor-speedway-of-the-south` | Óvalo / speedway sin F1 |
| `circuitos-nokian-rata` | Circuito finlandés sin F1 |
| `circuitos-ouluzone-oulu` | Circuito finlandés sin F1 |
| `circuitos-oval-race-track-stadium-like-as-cars-3` | Óvalo |
| `circuitos-palm-mile-speedway` | Óvalo / speedway sin F1 |
| `circuitos-parcyrhun-speedway` | Óvalo / speedway sin F1 |
| `circuitos-pikes-peak` | Subida de Pikes Peak |
| `circuitos-pinehills-speedway` | Óvalo / speedway sin F1 |
| `circuitos-pista-de-motocross-racetrack-drone-mapping` | Motocross |
| `circuitos-primo-karting-karting-race-track-outdated` | Karting |
| `circuitos-race-track-2` | Genérico o ficticio (sin circuito real de F1) |
| `circuitos-race-track-dakta-grower-nzl` | Genérico o ficticio (sin circuito real de F1) |
| `circuitos-race-track-final` | Genérico o ficticio (sin circuito real de F1) |
| `circuitos-race-track-forest-loop-raceway` | Genérico o ficticio (sin circuito real de F1) |
| `circuitos-race-track-gamegenjason` | Genérico o ficticio (sin circuito real de F1) |
| `circuitos-race-track-govardhan204` | Genérico o ficticio (sin circuito real de F1) |
| `circuitos-race-track-govardhan204-2` | Genérico o ficticio (sin circuito real de F1) |
| `circuitos-race-track-low-poly` | Genérico o ficticio (sin circuito real de F1) |
| `circuitos-race-track-madexc` | Genérico o ficticio (sin circuito real de F1) |
| `circuitos-race-track-map` | Genérico o ficticio (sin circuito real de F1) |
| `circuitos-race-track-model` | Genérico o ficticio (sin circuito real de F1) |
| `circuitos-race-track-nathanthai` | Genérico o ficticio (sin circuito real de F1) |
| `circuitos-race-track-obj` | Genérico o ficticio (sin circuito real de F1) |
| `circuitos-race-track-reliefrain` | Genérico o ficticio (sin circuito real de F1) |
| `circuitos-race-track-ryze3d` | Genérico o ficticio (sin circuito real de F1) |
| `circuitos-race-track-south-loop` | Genérico o ficticio (sin circuito real de F1) |
| `circuitos-race-track-update` | Genérico o ficticio (sin circuito real de F1) |
| `circuitos-race-track-witzke321` | Genérico o ficticio (sin circuito real de F1) |
| `circuitos-race-track3` | Genérico o ficticio (sin circuito real de F1) |
| `circuitos-race-trackkarting-track-based-on-south-garda` | Karting |
| `circuitos-racetrack` | Genérico o ficticio (sin circuito real de F1) |
| `circuitos-racetrack-inventivecg` | Genérico o ficticio (sin circuito real de F1) |
| `circuitos-racetrack-jafferrazavi` | Genérico o ficticio (sin circuito real de F1) |
| `circuitos-racetrack-opaping` | Genérico o ficticio (sin circuito real de F1) |
| `circuitos-racetrack-test` | Genérico o ficticio (sin circuito real de F1) |
| `circuitos-raceway-map` | Genérico o ficticio (sin circuito real de F1) |
| `circuitos-rallycross-spa` | Rallycross |
| `circuitos-real-racing-3-laguna-seca` | Laguna Seca: nunca albergó un GP de F1 |
| `circuitos-sachsenring-2020-layout` | Sachsenring: nunca albergó un GP del Mundial de F1 |
| `circuitos-sarkikankaan-moottorirata-jamsa` | Circuito finlandés sin F1 |
| `circuitos-scratazon-speedway-nascar-x-scratazon` | Óvalo NASCAR (ficticio) |
| `circuitos-simple-lowpoly-circuit` | Genérico o ficticio (sin circuito real de F1) |
| `circuitos-simple-racetrack` | Genérico o ficticio (sin circuito real de F1) |
| `circuitos-swiss-krono-arena-falubaz-zielona-gora` | Speedway de motos |
| `circuitos-teamsport-clydebank-go-kart-track` | Karting |
| `circuitos-texas-motor-speedway` | Óvalo (Texas) |
| `circuitos-texas-motor-speedway-matheson-phillip` | Óvalo (Texas) |
| `circuitos-thunder-rocks-international-fictional-circuit` | Ficticio |
| `circuitos-tire-shredder-circuit` | Genérico o ficticio (sin circuito real de F1) |
| `circuitos-tire-shredder-circuit-new` | Genérico o ficticio (sin circuito real de F1) |
| `circuitos-toyota-motor-speedway` | Óvalo / speedway sin F1 |
| `circuitos-track` | Genérico o ficticio (sin circuito real de F1) |
| `circuitos-tykkimaen-moottorirata-kouvola` | Circuito finlandés sin F1 |
| `circuitos-wilkesboro-racetrack` | Genérico o ficticio (sin circuito real de F1) |
| `circuitos-winter-drift-track` | Drift |
| `circuitos-winter-race-track-from-rcd` | Genérico o ficticio (sin circuito real de F1) |
| `circuitos-ylamyllyn-rallicrossjm-rata` | Rallycross |
| `circuitos-yoyleland-international-speedway-nascar` | Óvalo NASCAR (ficticio) |
| `circuitos-yoyleland-international-speedway-nascar-x-bfdi` | Óvalo NASCAR (ficticio) |

## Pendiente

- `silverstone-8`: Revisado el 28/11 en silverstone-8.track.png: trazado Arena 2010-2026 correcto (Abbey, Village-Loop, Wellington, Brooklands-Luffield, Copse, Maggotts-Becketts, Hangar, Stowe, Club), sentido horario, sin reflejar (ICP 7 m frente a 168 m), meta en la recta de The Wing. SIN APROBAR: la malla de pista del modelo es solo la banda de goma ('groove', 7 m de ancho; la pista real tiene unos 15 m), así que la anchura y la trazada salen mal (calibratedCircuit.test.js pide una mediana de 8-18 m). Extraída por material cumplía el criterio 7.2 (máx 0,06 m), pero con esa anchura; por mallas, tampoco cumple (máx 3,8 m en el 73 %). El motor sigue con el trazado procedural para 2010-2026.
- `catalunya-4`: Revisado el 28/11 en catalunya-4.track.png: SidewalkNZ (F1 2010) con la chicane de 2007 antes de la última curva; forma correcta (Elf-Renault-Repsol, Seat, La Caixa, chicane, New Holland), sentido horario; calle de boxes con entrada tras la última curva y salida pasada la T1. Desviación máx 3,6 m (p95 0,03 m) medida en el 91 %: el máximo es un cruce con la escapatoria. 4.641 m (-0,3 %). Sin reflejar (ICP 13 m frente a 172 m). Meta a mitad de la recta de boxes (complejo de boxes), revisada. SIN APROBAR tras los tests (28/11): con esta spline la vuelta física del mejor coche de 2012 sale un 4,1 % por debajo de la pole real (physics.test.js, banda ±3 %); hasta encontrar la causa, el motor sigue con el trazado procedural.
- `catalunya-6`: Revisado el 28/11 en catalunya-6.track.png: forma correcta del trazado 2023-2026 (sin chicane final) y meta en la recta de boxes, pero la línea central tiene quiebros donde las líneas pintadas se cortan (salida de la T9, T10, T12) y la desviación máx es de 2,55 m medida en el 74 %. Además, extract_pitlane toma como calle de boxes una vía de servicio por fuera de la T1-T3 (1.170 m). Sin aprobar: el motor sigue con el trazado procedural para 2023-2026. Con guía del trazado real (es-1991) no sale ningún ciclo (1.504 m).
- `yas-marina-2`: No procesado (28/11): extract_spline.py no saca la vuelta con ningún método (cycle-geo por material o por mallas, auto). La malla de asfalto más larga ('tentrail_32', 4,2 km) no cubre toda la vuelta de 5.281 m y el esqueleto no forma ningún ciclo útil. El motor sigue con el trazado procedural para 2021-2026.
- `marina-bay-1`: Revisado el 28/11 en marina-bay-1.png: SidewalkNZ (F1 2010). El ciclo elegido tiene la forma general del trazado 2008-2012, pero la línea serpentea (se pega a bordes de acera) y solo se puede medir el 30 % de la vuelta (máx 3,7 m, p95 1,8 m): no cumple el criterio 7.2 y no se aprueba. El motor sigue con el trazado procedural (RF-3D-02). Pendiente: probar con guía del trazado real (sg-2008 es el de 2023, distinto en T16-T19).
- `valencia-1`: Revisado el 28/11 en valencia-1.track.png: SidewalkNZ (F1 2010), forma correcta (puerto de Valencia, puente giratorio, recta del muelle), sentido horario. Desviación máx 0,50 m (p95 0,10 m) pero medida solo en el 59 % (muros y aceras de circuito urbano). 5.404 m (-0,3 %). Meta en la recta de boxes (detectada por la calle de boxes), revisada. SIN APROBAR tras los tests (28/11): con esta spline la vuelta física del mejor coche de 2012 sale un 3,4 % por debajo de la pole real (physics.test.js, banda ±3 %); hasta encontrar la causa, el motor sigue con el trazado procedural.
- `spielberg-3`: Revisado el 28/11 en spielberg-3.track.png (método auto con trazado real at-1969; cycle-geo no forma ciclo): la forma general es la del Red Bull Ring, pero en la recta de meta y la T1 la línea va por la explanada exterior y no por el asfalto de la pista. Desviación máx 4,45 m (p95 0,35 m) medida en el 74 %; 4.169 m (-3,5 %). Sin aprobar: el motor sigue con el trazado procedural.
- `hockenheimring-2`: No procesado (28/11): por material y por mallas el único ciclo largo mide 5.174 m (real 6.802 m, -24 %): el modelo parece estar a escala reducida (como el GLB de Nürburgring 2016, README). Haría falta reescalarlo. El motor sigue con el trazado procedural para 1982-1991.
- `monza-6`: No procesado (28/11): extract_spline.py no encuentra la vuelta; por material el mejor ciclo mide 4.908 m y por mallas 2.497 m (real 5.800 m): el asfalto del modelo está troceado en mallas que no se unen. El motor sigue con el trazado procedural para 1976-1999.
- `suzuka-1`: No procesado (28/11): extract_spline.py no encuentra la vuelta. Por mallas, el mejor ciclo mide 4.123 m; por material y guiado por el trazado real (jp-1962), 3.421 m (real 5.860 m): el asfalto del modelo está troceado y el puente del ocho no se resuelve. El motor sigue con el trazado procedural para 1987-2002.
- `zandvoort-5`: Revisado el 28/11 en zandvoort-5.track.png: trazado 2021-2026 correcto (Tarzan, Hugenholtz peraltada, Scheivlak, Arie Luyendyk peraltada), sentido horario. Desviación máx 4,1 m (p95 0,15 m) medida en el 82 % (líneas pintadas; peraltes y escapatorias). 4.241 m (-0,4 %). Sin reflejar (ICP 19 m frente a 157 m). Meta movida de la zona de Scheivlak (calle de boxes mal detectada) a la recta de boxes junto a los garajes, antes de Tarzan. extract_pitlane no encuentra la calle: calle procedural en el motor. SIN APROBAR tras los tests (28/11): con esta spline la vuelta física del mejor coche de 2024 sale un 15 % por encima de la pole real (physics.test.js, banda ±3 %); probablemente los peraltes de Hugenholtz y Arie Luyendyk, que la física no modela. El motor sigue con el trazado procedural.
- `magny-cours-3`: No procesado (28/11): extract_spline.py no encuentra la vuelta. Por material, el asfalto se queda en un ciclo de 723 m. Por mallas y guiado por el trazado real (fr-1960, a 13 m de media), el esqueleto se rompe al podar ('ningún ciclo útil'). El motor sigue con el trazado procedural para 2003-2008.
- `paul-ricard-3`: No procesado (28/11): extract_spline.py no encuentra asfalto. Modelo low-poly de narlankaaditya con 6 mallas (bordillos y carretera) a una escala que no es la real (rejilla de 5,6 x 3,6 km para un circuito de 1,8 km): ninguna malla tiene ancho de pista. Haría falta reescalar el GLB (--geo-scale, que build_assets.py no pasa). El motor sigue con el trazado procedural.
- `jeddah-1`: No procesado (28/11): el modelo (Luis Adrian V., 2,9 MB) está a escala reducida (esqueleto de 4.176 m para 6.174 m reales, ancho medio 16,6 m) y el esqueleto no forma ningún ciclo útil. Haría falta reescalar el GLB (--geo-scale). El motor sigue con el trazado procedural.
- `indianapolis-2`: Revisado el 28/11 en indianapolis-2.track.png (método auto; cycle-geo no forma ciclo): la línea sigue casi todo el óvalo con una pequeña entrada al infield, no el trazado mixto de F1 2000-2007 (ajuste de forma 178 m contra us-1909). Sin aprobar: el motor sigue con el trazado procedural.
- `jerez-2`: No procesado (28/11): el modelo de antoniopepe (MotoGP, para un plató de realidad aumentada) no está a escala real (esqueletos de asfalto de 11-12 km para 4,4 km reales) y el esqueleto no forma ningún ciclo útil. Haría falta reescalar el GLB. El motor sigue con el trazado procedural.
- `fuji-2`: Revisado el 28/11 en fuji-2.track.png: la forma general de Fuji 2005 es correcta (recta de 1,5 km, horquilla T1, sector final lento), pero el modelo de Race Driver GRID DS (1,9 MB) tiene el asfalto en piezas y la spline va pegada a un borde: desviación p95 7,4 m (máx 8,1 m) medida en el 47 %. No cumple el criterio 7.2 y no se aprueba: el motor sigue con el trazado procedural.
- `bahrain-2`: Revisado el 28/11 en bahrain-2.track.png: el ciclo de 6.297 m que elige el método de longitudes no es el trazado de resistencia de 2010 (bucle extra tras la T4): mezcla tramos de los trazados interiores y sale del asfalto (desviación máx 10 m, medida solo en el 21 %). No se aprueba; el GP de 2010 sigue con el trazado procedural. El GLB es el mismo que bahrain-1.
- `zolder-2`: Revisado el 28/11 en zolder-2.track.png: la spline sigue bien el asfalto (máx 3,1 m, p95 0,2 m, medida en el 70 %; 4.180 m, -1,9 %), pero el modelo es el Zolder actual (chicanes de los años 80 y 2000), no el layout 1975-1984 de f1db que corrió la F1 en 1976. Por coherencia histórica (SRS §6) no se aprueba: el GP de Bélgica de 1976 sigue con el trazado procedural.
- `brands-hatch-2`: No procesado (28/11): extract_spline.py no encuentra caras horizontales (2.862 mallas de Real Racing 3 con otra orientación). Además es el trazado actual de 3,9 km, no el de 4,2 km de 1976-1986. El motor sigue con el trazado procedural.

## Notas

- **Elección entre versiones.** Para cada layout de f1db se procesó un solo modelo: el de la versión con el
  trazado de esos años y, a igualdad, el de SidewalkNZ (F1 2010, con asfalto por material, como Mónaco y Suzuka) o
  el de Tyler_Dave (Assetto Corsa, como los 11 ya integrados). Los demás quedan como duplicados.
- **Meta revisada.** La meta automática (calle de boxes o boceto de `layouts.js`) estaba fuera de la recta de boxes
  en Silverstone 2010, Albert Park, COTA, Yeongam, Spa 1983-2002, Zandvoort y Nürburgring 1995. Se fijó a mano
  (`review.startNear`) mirando `.cache/preview/<id>.track.png`. Con la meta bien puesta, `extract_pitlane.py` encuentra
  la calle de boxes junto a los garajes en todos menos Zandvoort.
- **Modelos a escala no real.** Paul Ricard (narlankaaditya), Jeddah (Luis Adrian V.), Jerez (antoniopepe) y
  probablemente Hockenheim 1988 no están a escala 1:1. `extract_spline.py` tiene `--geo-scale`, pero
  `build_assets.py` no lo pasa: es lo primero que habría que añadir para recuperarlos.
- **Licencias.** Los tres modelos de autoría propia que se probaron (Paul Ricard, Jeddah y Jerez) tienen
  `riskRipped: false`, pero ninguno se integra. Los 9 integrados en esta pasada son de Tyler_Dave o de SidewalkNZ
  (`riskRipped: true`, `tools/assets/provenance.json`), así que las builds públicas no los cargan (SRS 3.3, 7.3).
- **Tests (2026-11-28).** Con las splines nuevas, `physics.test.js` deja la vuelta física del mejor coche fuera de la
  banda de ±3 % de la pole en Catalunya 2012 (-4,1 %), Valencia 2012 (-3,4 %) y Zandvoort 2024 (+15 %). La
  anchura de Silverstone 2010 sale de 7 m (`calibratedCircuit.test.js`). Albert Park cambia las carreras de Australia del
  golden del modo rápido (`raceGolden.test.js`). No se ha tocado ninguna tolerancia. Los cuatro primeros quedan con
  `approved: false` y Albert Park se retira de la configuración: cumple 7.2 por medición y `approved: false` no lo
  sacaría del motor.
- **Datos derivados.** Las zonas de cámara (`tools/assets/camera_zones.mjs`) y los pianos
  (`blender/extract_kerbs.py`) de los 9 circuitos nuevos se generan con sus scripts, porque los tests exigen uno por
  spline calibrada. `three/audio/kerbs.js` importa los nuevos `kerbs.json`.
