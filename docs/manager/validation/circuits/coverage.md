# Cobertura de circuitos reales por GP (2026-12-07)

Requisitos: RF-3D-01, RF-3D-02, RF-3D-03, RF-3D-05, RF-3D-06, RNF-03, RNF-04, criterio 7.2, SRS §6. Generado con
`OVERCUT_ASSETS_CACHE=<caché principal> node tools/assets/circuit_coverage.mjs` (la tabla completa, al final), que
usa `venue.splineFor`, la misma función que el juego: un GP lleva GLB real solo si el pack pide un `layoutId` de f1db
con spline en `data/splines.json` y entrada en `data/manager-assets.json`.

Antes: 330 de 697 GP con GLB real (21 trazados). Ahora: **450 de 697 (35 trazados)**.

## Por qué un GLB real no se cargaba (causas) y arreglo

| Causa | Trazados (GP) | Arreglo |
| --- | --- | --- |
| Spline procesada y revisada, pero sin aprobar tras la prueba de física (vuelta rápida frente a la pole) | catalunya-4 (12), valencia-1 (5) | Aprobadas; carga por circuito calibrada en `race-physics.json` |
| El GLB elegido no servía y el alternativo se había descartado como «duplicado» | silverstone-8 (16) | GLB de SidewalkNZ: cumple 7.2 por medición |
| La extracción automática elegía otro ciclo o se salía del asfalto | catalunya-6 (4), spielberg-3 (20), monza-6 (13), suzuka-1 (14), indianapolis-2 (8), magny-cours-3 (6) | Guía manual (`review.guide`, `tools/assets/guides/`): trazado real de bacinger colocado por Procrustes/ICP o la extracción con tramos redibujados; `--method guide` la ciñe al asfalto |
| GLB fuera de escala | jeddah-1 ×1,604 (5), hockenheimring-2 ×1,358 (4), yas-marina-2 ×1,976 (6), jerez-2 ×0,37 (2) | `scale` (prepare_circuit.py `--scale` antes de extraer) |
| Medida imposible en circuito urbano (aceras), no la línea | marina-bay-1 (5) | Aprobada con revisión |
| Montreal: no hay fallo | montreal-6 carga en 2002-2026 (`montreal-2008-tv.png`) | Los GP de 1986-2001 piden montreal-2..5 (otras versiones del trazado, sin GLB). El GLB pesa 12,7 MB y hasta que llega se ve el procedural |
| La versión del trazado de ese año no tiene GLB | casi todo 1976-1995, catalunya-1/2/3/5, monaco-4/5, hungaroring-1/2, imola-1/2, melbourne-2, marina-bay-2/3/4, Bakú, Miami, Las Vegas, Lusail, México… | Ninguno posible sin otro GLB (SRS §6: nada fuera de su era) |

Todas las aprobadas llevan nota de revisión en `assets.config.json` (`review.note`), meta revisada y, donde la calle de
boxes detectada es falsa, `review.pitProcedural` (calle procedural): catalunya-6, indianapolis-2, magny-cours-3, jeddah-1 y
hockenheimring-2 (la revisión a mano `review.pit` es del carril de boxes de HUD-PIT).

## Siguen sin GLB aunque haya modelo

| Trazado | GP | Motivo |
| --- | --- | --- |
| zandvoort-5 | 6 | Peraltes: la física no los modela, la vuelta sale un 15 % lenta; la spline está bien |
| fuji-2 | 2 | Modelo de Race Driver GRID DS de muy baja resolución: ni la extracción ni una guía recentrada bajan de 5 m (p95) |
| bahrain-2 | 1 | Bucle de resistencia de 2010 sin trazado real de referencia; en la malla son dos cintas paralelas indistinguibles |
| paul-ricard-3 | 4 | Modelo sin malla de carretera (solo bordillos) |
| zolder-2, brands-hatch-2 | 3 | El modelo es el trazado actual, no el de 1976-1986 (SRS §6) |

## Física (engine/sim/physics.test.js)

Cargas nuevas en `race-physics.json downforce.byLayoutRef`, calibradas solo contra las poles de f1db: catalunya 0,9,
valencia 0,95, jeddah 0,65, indianapolis 0,7, red_bull_ring 0,85, marina_bay 0,85. Excepciones de pole nuevas (patrón de
la era de efecto suelo, como Monza 2024): 2024 silverstone-8 (+5,8 %), yas-marina-2 (+6,1 %) y catalunya-6 (+5,5 %).

Licencias: todos CC-BY-4.0; `riskRipped: true` salvo Jeddah (luis.adrian.villagrana) y Jerez (antoniopepe), `false`
en provenance.json. Las builds públicas excluyen los ripeados (SRS §3.3, §7.3).

## Tabla por trazado

| Trazado | GP | Años | Estado |
| --- | --- | --- | --- |
| adelaide-1 | 8 | 1986,1988,1990-1995 | sin GLB de esta versión en assets.config.json (docs/manager/validation/circuits-inventory.md) |
| aida-1 | 2 | 1994-1995 | sin GLB de esta versión en assets.config.json (docs/manager/validation/circuits-inventory.md) |
| anderstorp-1 | 1 | 1976 | sin GLB de esta versión en assets.config.json (docs/manager/validation/circuits-inventory.md) |
| austin-1 | 12 | 2012-2014,2016,2018-2019,2021-2026 | ok |
| bahrain-1 | 18 | 2004-2009,2012-2014,2016,2018-2025 | ok |
| bahrain-2 | 1 | 2010 | puerta 7.2: máx 9.969 m en el 21 % y sin review.approved |
| bahrain-3 | 1 | 2020 | sin GLB de esta versión en assets.config.json (docs/manager/validation/circuits-inventory.md) |
| baku-1 | 9 | 2016,2018-2019,2021-2026 | sin GLB de esta versión en assets.config.json (docs/manager/validation/circuits-inventory.md) |
| brands-hatch-2 | 2 | 1976,1986 | sin procesar: No procesado (28/11): extract_spline.py no encuentra caras horizontales (2.862 mallas de Real Racing 3 con otra orientac |
| buddh-1 | 3 | 2011-2013 | sin GLB de esta versión en assets.config.json (docs/manager/validation/circuits-inventory.md) |
| buenos-aires-4 | 4 | 1995-1998 | sin GLB de esta versión en assets.config.json (docs/manager/validation/circuits-inventory.md) |
| catalunya-1 | 4 | 1991-1994 | sin GLB de esta versión en assets.config.json (docs/manager/validation/circuits-inventory.md) |
| catalunya-2 | 9 | 1995-2003 | sin GLB de esta versión en assets.config.json (docs/manager/validation/circuits-inventory.md) |
| catalunya-3 | 3 | 2004-2006 | sin GLB de esta versión en assets.config.json (docs/manager/validation/circuits-inventory.md) |
| catalunya-4 | 12 | 2007-2014,2016,2018-2020 | ok |
| catalunya-5 | 2 | 2021-2022 | sin GLB de esta versión en assets.config.json (docs/manager/validation/circuits-inventory.md) |
| catalunya-6 | 4 | 2023-2026 | ok |
| detroit-2 | 2 | 1986,1988 | sin GLB de esta versión en assets.config.json (docs/manager/validation/circuits-inventory.md) |
| donington-1 | 1 | 1993 | sin GLB de esta versión en assets.config.json (docs/manager/validation/circuits-inventory.md) |
| estoril-1 | 6 | 1986,1988,1990-1993 | sin GLB de esta versión en assets.config.json (docs/manager/validation/circuits-inventory.md) |
| estoril-2 | 3 | 1994-1996 | sin GLB de esta versión en assets.config.json (docs/manager/validation/circuits-inventory.md) |
| fuji-1 | 1 | 1976 | sin GLB de esta versión en assets.config.json (docs/manager/validation/circuits-inventory.md) |
| fuji-2 | 2 | 2007-2008 | puerta 7.2: máx 8.109 m en el 47 % y sin review.approved |
| hockenheimring-2 | 4 | 1986,1988,1990-1991 | ok |
| hockenheimring-3 | 10 | 1992-2001 | sin GLB de esta versión en assets.config.json (docs/manager/validation/circuits-inventory.md) |
| hockenheimring-4 | 12 | 2002-2006,2008,2010,2012,2014,2016,2018-2019 | ok |
| hungaroring-1 | 2 | 1986,1988 | sin GLB de esta versión en assets.config.json (docs/manager/validation/circuits-inventory.md) |
| hungaroring-2 | 13 | 1990-2002 | sin GLB de esta versión en assets.config.json (docs/manager/validation/circuits-inventory.md) |
| hungaroring-3 | 22 | 2003-2014,2016,2018-2026 | ok |
| imola-1 | 7 | 1986,1988,1990-1994 | sin GLB de esta versión en assets.config.json (docs/manager/validation/circuits-inventory.md) |
| imola-2 | 12 | 1995-2006 | sin GLB de esta versión en assets.config.json (docs/manager/validation/circuits-inventory.md) |
| imola-3 | 5 | 2020-2022,2024-2025 | ok |
| indianapolis-2 | 8 | 2000-2007 | ok |
| interlagos-1 | 1 | 1976 | sin GLB de esta versión en assets.config.json (docs/manager/validation/circuits-inventory.md) |
| interlagos-2 | 34 | 1990-2014,2016,2018-2019,2021-2026 | ok |
| istanbul-1 | 9 | 2005-2011,2020-2021 | ok |
| jacarepagua-1 | 2 | 1986,1988 | sin GLB de esta versión en assets.config.json (docs/manager/validation/circuits-inventory.md) |
| jarama-1 | 1 | 1976 | sin GLB de esta versión en assets.config.json (docs/manager/validation/circuits-inventory.md) |
| jeddah-1 | 5 | 2021-2025 | ok |
| jerez-1 | 3 | 1986,1988,1990 | sin GLB de esta versión en assets.config.json (docs/manager/validation/circuits-inventory.md) |
| jerez-2 | 2 | 1994,1997 | ok |
| kyalami-1 | 1 | 1976 | sin GLB de esta versión en assets.config.json (docs/manager/validation/circuits-inventory.md) |
| kyalami-2 | 2 | 1992-1993 | sin GLB de esta versión en assets.config.json (docs/manager/validation/circuits-inventory.md) |
| las-vegas-1 | 4 | 2023-2026 | sin GLB de esta versión en assets.config.json (docs/manager/validation/circuits-inventory.md) |
| long-beach-1 | 1 | 1976 | sin GLB de esta versión en assets.config.json (docs/manager/validation/circuits-inventory.md) |
| lusail-1 | 5 | 2021,2023-2026 | sin GLB de esta versión en assets.config.json (docs/manager/validation/circuits-inventory.md) |
| madring-1 | 1 | 2026 | sin GLB de esta versión en assets.config.json (docs/manager/validation/circuits-inventory.md) |
| magny-cours-1 | 1 | 1991 | sin GLB de esta versión en assets.config.json (docs/manager/validation/circuits-inventory.md) |
| magny-cours-2 | 11 | 1992-2002 | sin GLB de esta versión en assets.config.json (docs/manager/validation/circuits-inventory.md) |
| magny-cours-3 | 6 | 2003-2008 | ok |
| marina-bay-1 | 5 | 2008-2012 | ok |
| marina-bay-2 | 2 | 2013-2014 | sin GLB de esta versión en assets.config.json (docs/manager/validation/circuits-inventory.md) |
| marina-bay-3 | 4 | 2016,2018-2019,2022 | sin GLB de esta versión en assets.config.json (docs/manager/validation/circuits-inventory.md) |
| marina-bay-4 | 4 | 2023-2026 | sin GLB de esta versión en assets.config.json (docs/manager/validation/circuits-inventory.md) |
| melbourne-1 | 22 | 1996-2014,2016,2018-2019 | ok |
| melbourne-2 | 5 | 2022-2026 | sin GLB de esta versión en assets.config.json (docs/manager/validation/circuits-inventory.md) |
| mexico-city-2 | 5 | 1986,1988,1990-1992 | sin GLB de esta versión en assets.config.json (docs/manager/validation/circuits-inventory.md) |
| mexico-city-3 | 9 | 2016,2018-2019,2021-2026 | sin GLB de esta versión en assets.config.json (docs/manager/validation/circuits-inventory.md) |
| miami-1 | 5 | 2022-2026 | sin GLB de esta versión en assets.config.json (docs/manager/validation/circuits-inventory.md) |
| monaco-4 | 1 | 1976 | sin GLB de esta versión en assets.config.json (docs/manager/validation/circuits-inventory.md) |
| monaco-5 | 15 | 1986,1988,1990-2002 | sin GLB de esta versión en assets.config.json (docs/manager/validation/circuits-inventory.md) |
| monaco-6 | 21 | 2003-2014,2016,2018-2019,2021-2026 | ok |
| montreal-2 | 1 | 1986 | sin GLB de esta versión en assets.config.json (docs/manager/validation/circuits-inventory.md) |
| montreal-3 | 5 | 1988,1990-1993 | sin GLB de esta versión en assets.config.json (docs/manager/validation/circuits-inventory.md) |
| montreal-4 | 2 | 1994-1995 | sin GLB de esta versión en assets.config.json (docs/manager/validation/circuits-inventory.md) |
| montreal-5 | 6 | 1996-2001 | sin GLB de esta versión en assets.config.json (docs/manager/validation/circuits-inventory.md) |
| montreal-6 | 20 | 2002-2008,2010-2014,2016,2018-2019,2022-2026 | ok |
| monza-6 | 13 | 1976,1986,1988,1990-1999 | ok |
| monza-7 | 25 | 2000-2014,2016,2018-2026 | ok |
| mosport-1 | 1 | 1976 | sin GLB de esta versión en assets.config.json (docs/manager/validation/circuits-inventory.md) |
| mugello-1 | 1 | 2020 | sin GLB de esta versión en assets.config.json (docs/manager/validation/circuits-inventory.md) |
| nurburgring-1 | 1 | 1976 | sin GLB de esta versión en assets.config.json (docs/manager/validation/circuits-inventory.md) |
| nurburgring-3 | 7 | 1995-2001 | ok |
| nurburgring-4 | 10 | 2002-2007,2009,2011,2013,2020 | ok |
| paul-ricard-1 | 1 | 1976 | sin GLB de esta versión en assets.config.json (docs/manager/validation/circuits-inventory.md) |
| paul-ricard-2 | 3 | 1986,1988,1990 | sin GLB de esta versión en assets.config.json (docs/manager/validation/circuits-inventory.md) |
| paul-ricard-3 | 4 | 2018-2019,2021-2022 | sin procesar: No procesado (28/11): extract_spline.py no encuentra asfalto. Modelo low-poly de narlankaaditya con 6 mallas (bordillos  |
| phoenix-1 | 1 | 1990 | sin GLB de esta versión en assets.config.json (docs/manager/validation/circuits-inventory.md) |
| phoenix-2 | 1 | 1991 | sin GLB de esta versión en assets.config.json (docs/manager/validation/circuits-inventory.md) |
| portimao-1 | 2 | 2020-2021 | sin GLB de esta versión en assets.config.json (docs/manager/validation/circuits-inventory.md) |
| sepang-1 | 18 | 1999-2014,2016,2026 | ok |
| shanghai-1 | 17 | 2004-2014,2016,2018-2019,2024-2026 | ok |
| silverstone-3 | 2 | 1988,1990 | sin GLB de esta versión en assets.config.json (docs/manager/validation/circuits-inventory.md) |
| silverstone-4 | 3 | 1991-1993 | sin GLB de esta versión en assets.config.json (docs/manager/validation/circuits-inventory.md) |
| silverstone-5 | 2 | 1994-1995 | sin GLB de esta versión en assets.config.json (docs/manager/validation/circuits-inventory.md) |
| silverstone-6 | 1 | 1996 | sin GLB de esta versión en assets.config.json (docs/manager/validation/circuits-inventory.md) |
| silverstone-7 | 13 | 1997-2009 | ok |
| silverstone-8 | 16 | 2010-2014,2016,2018-2026 | ok |
| sirius-1 | 6 | 2014,2016,2018-2021 | sin GLB de esta versión en assets.config.json (docs/manager/validation/circuits-inventory.md) |
| spa-francorchamps-2 | 15 | 1986,1988,1990-2002 | ok |
| spa-francorchamps-3 | 2 | 2004-2005 | sin GLB de esta versión en assets.config.json (docs/manager/validation/circuits-inventory.md) |
| spa-francorchamps-4 | 18 | 2007-2014,2016,2018-2026 | ok |
| spielberg-1 | 1 | 1976 | sin GLB de esta versión en assets.config.json (docs/manager/validation/circuits-inventory.md) |
| spielberg-2 | 1 | 1986 | sin GLB de esta versión en assets.config.json (docs/manager/validation/circuits-inventory.md) |
| spielberg-3 | 20 | 1997-2003,2014,2016,2018-2026 | ok |
| suzuka-1 | 14 | 1988,1990-2002 | ok |
| suzuka-2 | 18 | 2003-2006,2009-2014,2016,2018-2019,2022-2026 | ok |
| valencia-1 | 5 | 2008-2012 | ok |
| watkins-glen-3 | 1 | 1976 | sin GLB de esta versión en assets.config.json (docs/manager/validation/circuits-inventory.md) |
| yas-marina-1 | 10 | 2009-2014,2016,2018-2020 | ok |
| yas-marina-2 | 6 | 2021-2026 | ok |
| yeongam-1 | 4 | 2010-2013 | ok |
| zandvoort-2 | 1 | 1976 | sin GLB de esta versión en assets.config.json (docs/manager/validation/circuits-inventory.md) |
| zandvoort-5 | 6 | 2021-2026 | puerta 7.2: máx 4.1 m en el 82 % y sin review.approved |
| zolder-2 | 1 | 1976 | puerta 7.2: máx 3.1 m en el 70 % y sin review.approved |

450 de 697 GP con GLB real; 35 trazados.
