# Cobertura de circuitos reales por GP (2026-12-07)

Requisitos: RF-3D-01, RF-3D-02, RF-3D-03, RF-3D-06, RNF-03, RNF-04, criterio 7.2, SRS §6. Generado con
`OVERCUT_ASSETS_CACHE=<caché principal> node tools/assets/circuit_coverage.mjs` (la tabla completa, al final), que
usa `venue.splineFor`, la misma función que el juego: un GP lleva GLB real solo si el pack pide un `layoutId` de f1db
con spline en `data/splines.json` y entrada en `data/manager-assets.json`.

Antes: 330 de 697 GP con GLB real (21 trazados). Ahora: 363 de 697 (24 trazados).

## Por qué un GLB real no se cargaba (causas)

| Causa | Trazados | Arreglo |
| --- | --- | --- |
| Spline procesada pero no aprobada tras los tests de física (vuelta rápida frente a la pole) | catalunya-4 (12 GP), valencia-1 (5) | Aprobadas; carga por circuito calibrada en `race-physics.json` (Cataluña 0,9, Valencia 0,95) |
| El GLB elegido no servía y el alternativo se descartó como «duplicado» en el inventario del 28/11 | silverstone-8 (16) | GLB «Silverstone» de SidewalkNZ (F1 2010, Arena): cumple 7.2 (máx 0,6 m en el 99 %) |
| GLB fuera de escala (no había forma de reescalarlo) | jeddah-1, hockenheimring-2, jerez-2, paul-ricard-3 | Nuevo `scale` en assets.config.json. Jeddah (×1,536) y Hockenheim 1988 (×1,358) ya extraen la vuelta, pero quedan sin aprobar (abajo) |
| Montreal: no hay fallo | montreal-6 carga en 2002-2026 (captura `montreal-2008-tv.png`) | Los GP de 1986-2001 piden montreal-2..5 (otras versiones del trazado, sin GLB). El GLB tarda en llegar (12,7 MB); hasta entonces se ve el procedural |
| La versión del trazado de ese año no tiene GLB | 1976-1995 casi entero, catalunya-1/2/3/5, monaco-4/5, hungaroring-1/2, imola-1/2, melbourne-2, marina-bay-2/3/4, baku, miami, las vegas, lusail, mexico, etc. | Ninguno posible sin otro GLB (SRS §6: nada fuera de su era) |

## Siguen sin GLB aunque haya modelo

| Trazado | GP | Motivo |
| --- | --- | --- |
| catalunya-6 (2023-26) | 4 | La extracción elige por longitud un ciclo equivocado entre 2.715 (quiebros, vuelta física +14 %); el trazado real de bacinger (es-1991) es el de 2007-2020 |
| spielberg-3 | 20 | La línea va por la explanada en la recta de meta y la T1 (máx 4,45 m; -3,5 % de longitud) |
| zandvoort-5 | 6 | Peraltes: vuelta física +15 % (la física no los modela) |
| jeddah-1 | 5 | Reescalado: el modelo es solo la cinta de asfalto, la línea se sale en la curva sur y la meta no está revisada |
| hockenheimring-2 | 4 | Reescalado: máx 2,3 m; la meta (boceto) y la calle de boxes detectada (un vial del aparcamiento) sin revisar; la calle es del otro carril de trabajo (`review.pit`) |
| marina-bay-1 | 5 | Medida solo en el 30 %; probado también el GLB de Tyler_Dave: máx 8 m, 75 % |
| indianapolis-2, fuji-2, bahrain-2, magny-cours-3, monza-6, suzuka-1, yas-marina-2 | 2-14 | La extracción no saca la vuelta del GP (óvalo, piezas sueltas, asfalto troceado) |
| jerez-2 | 2 | Modelo de plató de MotoGP a escala ~0,37: a esa escala sale un ciclo de 4.431 m (máx 6,6 m), sin probar en el pipeline |
| paul-ricard-3 | 4 | Modelo low-poly sin malla de carretera (solo bordillos) |
| zolder-2, brands-hatch-2 | 3 | El modelo es el trazado actual, no el de 1976-1986 (SRS §6) |

Todos los GLB de circuito usados son `riskRipped: true` (SidewalkNZ = F1 2010; Tyler_Dave = Assetto Corsa): valen en
local, las builds públicas los excluyen (SRS §3.3, §7.3).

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
| catalunya-6 | 4 | 2023-2026 | puerta 7.2: máx 2.55 m en el 74 % y sin review.approved |
| detroit-2 | 2 | 1986,1988 | sin GLB de esta versión en assets.config.json (docs/manager/validation/circuits-inventory.md) |
| donington-1 | 1 | 1993 | sin GLB de esta versión en assets.config.json (docs/manager/validation/circuits-inventory.md) |
| estoril-1 | 6 | 1986,1988,1990-1993 | sin GLB de esta versión en assets.config.json (docs/manager/validation/circuits-inventory.md) |
| estoril-2 | 3 | 1994-1996 | sin GLB de esta versión en assets.config.json (docs/manager/validation/circuits-inventory.md) |
| fuji-1 | 1 | 1976 | sin GLB de esta versión en assets.config.json (docs/manager/validation/circuits-inventory.md) |
| fuji-2 | 2 | 2007-2008 | puerta 7.2: máx 8.109 m en el 47 % y sin review.approved |
| hockenheimring-2 | 4 | 1986,1988,1990-1991 | puerta 7.2: máx 2.3 m en el 81 % y sin review.approved |
| hockenheimring-3 | 10 | 1992-2001 | sin GLB de esta versión en assets.config.json (docs/manager/validation/circuits-inventory.md) |
| hockenheimring-4 | 12 | 2002-2006,2008,2010,2012,2014,2016,2018-2019 | ok |
| hungaroring-1 | 2 | 1986,1988 | sin GLB de esta versión en assets.config.json (docs/manager/validation/circuits-inventory.md) |
| hungaroring-2 | 13 | 1990-2002 | sin GLB de esta versión en assets.config.json (docs/manager/validation/circuits-inventory.md) |
| hungaroring-3 | 22 | 2003-2014,2016,2018-2026 | ok |
| imola-1 | 7 | 1986,1988,1990-1994 | sin GLB de esta versión en assets.config.json (docs/manager/validation/circuits-inventory.md) |
| imola-2 | 12 | 1995-2006 | sin GLB de esta versión en assets.config.json (docs/manager/validation/circuits-inventory.md) |
| imola-3 | 5 | 2020-2022,2024-2025 | ok |
| indianapolis-2 | 8 | 2000-2007 | puerta 7.2: máx 4.656 m en el 69 % y sin review.approved |
| interlagos-1 | 1 | 1976 | sin GLB de esta versión en assets.config.json (docs/manager/validation/circuits-inventory.md) |
| interlagos-2 | 34 | 1990-2014,2016,2018-2019,2021-2026 | ok |
| istanbul-1 | 9 | 2005-2011,2020-2021 | ok |
| jacarepagua-1 | 2 | 1986,1988 | sin GLB de esta versión en assets.config.json (docs/manager/validation/circuits-inventory.md) |
| jarama-1 | 1 | 1976 | sin GLB de esta versión en assets.config.json (docs/manager/validation/circuits-inventory.md) |
| jeddah-1 | 5 | 2021-2025 | puerta 7.2: máx 3.922 m en el 90 % y sin review.approved |
| jerez-1 | 3 | 1986,1988,1990 | sin GLB de esta versión en assets.config.json (docs/manager/validation/circuits-inventory.md) |
| jerez-2 | 2 | 1994,1997 | sin procesar: No procesado (28/11): el modelo de antoniopepe (MotoGP, para un plató de realidad aumentada) no está a escala real (esqu |
| kyalami-1 | 1 | 1976 | sin GLB de esta versión en assets.config.json (docs/manager/validation/circuits-inventory.md) |
| kyalami-2 | 2 | 1992-1993 | sin GLB de esta versión en assets.config.json (docs/manager/validation/circuits-inventory.md) |
| las-vegas-1 | 4 | 2023-2026 | sin GLB de esta versión en assets.config.json (docs/manager/validation/circuits-inventory.md) |
| long-beach-1 | 1 | 1976 | sin GLB de esta versión en assets.config.json (docs/manager/validation/circuits-inventory.md) |
| lusail-1 | 5 | 2021,2023-2026 | sin GLB de esta versión en assets.config.json (docs/manager/validation/circuits-inventory.md) |
| madring-1 | 1 | 2026 | sin GLB de esta versión en assets.config.json (docs/manager/validation/circuits-inventory.md) |
| magny-cours-1 | 1 | 1991 | sin GLB de esta versión en assets.config.json (docs/manager/validation/circuits-inventory.md) |
| magny-cours-2 | 11 | 1992-2002 | sin GLB de esta versión en assets.config.json (docs/manager/validation/circuits-inventory.md) |
| magny-cours-3 | 6 | 2003-2008 | sin procesar: No procesado (28/11): extract_spline.py no encuentra la vuelta. Por material, el asfalto se queda en un ciclo de 723 m.  |
| marina-bay-1 | 5 | 2008-2012 | puerta 7.2: máx 3.7 m en el 30 % y sin review.approved |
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
| monza-6 | 13 | 1976,1986,1988,1990-1999 | sin procesar: No procesado (28/11): extract_spline.py no encuentra la vuelta; por material el mejor ciclo mide 4.908 m y por mallas 2. |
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
| spielberg-3 | 20 | 1997-2003,2014,2016,2018-2026 | puerta 7.2: máx 4.45 m en el 74 % y sin review.approved |
| suzuka-1 | 14 | 1988,1990-2002 | sin procesar: No procesado (28/11): extract_spline.py no encuentra la vuelta. Por mallas, el mejor ciclo mide 4.123 m; por material y  |
| suzuka-2 | 18 | 2003-2006,2009-2014,2016,2018-2019,2022-2026 | ok |
| valencia-1 | 5 | 2008-2012 | ok |
| watkins-glen-3 | 1 | 1976 | sin GLB de esta versión en assets.config.json (docs/manager/validation/circuits-inventory.md) |
| yas-marina-1 | 10 | 2009-2014,2016,2018-2020 | ok |
| yas-marina-2 | 6 | 2021-2026 | sin procesar: No procesado (28/11): extract_spline.py no saca la vuelta con ningún método (cycle-geo por material o por mallas, auto). |
| yeongam-1 | 4 | 2010-2013 | ok |
| zandvoort-2 | 1 | 1976 | sin GLB de esta versión en assets.config.json (docs/manager/validation/circuits-inventory.md) |
| zandvoort-5 | 6 | 2021-2026 | puerta 7.2: máx 4.1 m en el 82 % y sin review.approved |
| zolder-2 | 1 | 1976 | puerta 7.2: máx 3.1 m en el 70 % y sin review.approved |

363 de 697 GP con GLB real; 24 trazados.
