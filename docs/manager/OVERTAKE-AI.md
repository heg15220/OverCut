# OVERTAKE-AI — IA de ataque y defensa en el modo por pasos

Fecha: 05/12/2026 (revisión 2 del mismo día, tras dos revisiones independientes: §11). Rama de partida:
`wp/overtake-ai` (sobre `44dfb34c`). Fuente: análisis multiagente de cuatro vídeos de adelantamientos reales (en el disco
del usuario, no versionados):

| Clave | Vídeo | Duración analizada | Contenido |
|---|---|---|---|
| v1 | `ovbertakes1.mp4` | 0-252 s | Cámaras a bordo de 2010 (Baréin, Australia en mojado, Malasia, China en mojado) |
| v2 | *The Greatest Overtakes In F1 History* (zacKiHlYQEU) | 0-1119 s | 1986-2024: Spa 2000, Hungría 1986, Suzuka 2005, Barcelona 2017, México 1990, Interlagos 2016, Mónaco 1991/2014/2015, Phoenix 1990, Shanghái 2018, Hockenheim 2004, Interlagos 2006/2007, Fuji 2007, Hungría 2002, Bakú 2016/2017, Spa 2011, Donington 1993, Suzuka 1997, Monza 2011, Nürburgring 2003, Montreal 2024, Melbourne 2007, Silverstone 1987/2022 |
| v3 | *Daniel Ricciardo – Ultimate Onboard Collection* (BlynQI11pxY) | 0-1663 s | Ricciardo a bordo 2014-2024 (Canadá, Hungría, Monza ×4, COTA, Mónaco, Malasia, Bakú, Shanghái, Singapur, Suzuka, Spa, Eifel, Imola, Paul Ricard) |
| v4 | *Ultimate Daniel Ricciardo Overtakes Compilation* (zYqU6hNEjuM) | 0-335 s | Hungría 2022, Singapur 2019, Monza 2014/2016/2017/2020, Hungría 2014, Portimão 2021, Bakú 2017, Shanghái 2018, Eifel 2020 |

**Catálogo.** Los identificadores (`v1-08`, `v2-25-05`, `v3-m07`, `v3-36-14`, `v4-11`…) remiten al catálogo de ≈ 150
maniobras de los agentes. Ese catálogo **no es normativo**: toda regla que este documento usa está escrita aquí, en las
tablas de §3 y §5, con su valor y su estado. OVT-0 lo versiona como `docs/manager/overtake-catalogue.md` si la salida de
los agentes está disponible; si no, los identificadores quedan como cita y nada del motor depende de ellos. Complementa a
`SRS.md`, `SIM-FISICA.md` (§3.3-3.5), `F1M24-GAMEPLAY.md` (SIM-8) y `F1M24-CHINA.md` (SIM-C1/C2/C3); no los sustituye.

**Rutas.** Relativas a `overcut/frontend/src/modules/overcutManager/` salvo las que empiezan por `overcut/src/`,
`overcut/frontend/scripts/`, `tools/` o `docs/`. Los ficheros marcados con `*` no existen todavía.

**Notación.** V = visto en el vídeo o medido; S = fuente secundaria; NV = valor de diseño sin medir (entra en datos con
`status: "pending"`). 1 largo ≈ 5,5 m, 1 ancho ≈ 2 m (en el motor salen de `race-physics.json lateral.eras`, nunca de
estas cifras). Los compilados de vídeo son **pases bonitos**, no frecuencias: sirven para la **forma** (qué maniobras
existen, su geometría y sus tiempos), nunca para fijar cuántas veces ocurren (§7.1).

---

## 1. Diagnóstico: qué falta hoy

El duelo actual (`engine/sim/duel.js openDuel`, líneas ≈ 1167-1300; `stepRace.js`, `lateral.js`, `drivers/skills.js`) es
**una tirada sembrada por coche, frenada y vuelta** en el punto de ataque (`race-sim.json duel.approachMetres`, 160 m
antes de la frenada) o en la recta DRS (SIM-C2). En el flujo `${seed}::step::duels` se tiran, en este orden: `covered`
(`stream.next() < coverChanceOf(defender, defender.defence)`), `success` (`< lineChance`) y `roll` (contacto), más las
del contraataque y el apretón aguas abajo. El solape (`overlap = (lateBrakeMetresOf − max(0, gapM − L)) / L`) solo
cambia carriles y registro: el resultado ya está tirado.

| Visto en los vídeos | Estado en el motor |
|---|---|
| El atacante elige **dónde** atacar (salta curvas malas, prepara la recta siguiente; `v2-10`, `v2-25-07`, `v3-36-14`) | Intenta en todas las frenadas elegibles |
| **Lado por la curva siguiente**: fuera en N para estar dentro en N+1 (`v3-m01`, `v2-13`, `v2-49-02`, `v4-13`, `v4-19`) | Lado = dentro salvo si el defensor cubre |
| **Amago** y cambio de lado detrás de la caja de cambios (`v2-05`, `v2-49-11`, `v3-m07`, `v3-m20`, `v3-m21`) | No existe; además `lateral.maxRate` 2 m/s y `maxAccel` 4 m/s² (`race-physics.json` ≈ l. 617-618) no permiten mover 1 ancho en 0,5 s |
| El defensor **reacciona** al lado que ve; una sola maniobra; cubrir pronto le cuesta la salida y regala el exterior (`v2-03`, `v2-11`, `v3-m03`) | Cobertura = Bernoulli independiente del atacante y sin coste |
| **Solape al punto de giro** decide la curva (≥ 30 % por dentro; por fuera, delante en el vértice) | `overlap` no decide nada |
| Rebufo y aire sucio **por lado** (`v1-08`, `v1-21`) | Ventana de tiempo de 1 s sin desplazamiento lateral (SIM-FISICA §3.4, WP5 parcial) |
| **Peleas de varias curvas** con cambios de orden (`v2-25-02`, `v2-49-08`, `v1-15`, `v3-71-m7`) | Resultado único por intento; `switchback.attemptsPerFight = 2` |
| **Re-pase en la recta siguiente** tras una tirada por dentro a una horquilla (`v2-02`, `v4-07`, `v4-14`) | Contraataque solo a la salida de la misma curva |
| **Tercer coche** que espera a que dos se peleen (`v1-11`, `v3-71-m13`, `v2-49-13`) | `thirdCarFactor` 0,5 en el mismo reclamo |
| **Error del de delante** que saca al coche de la trazada (`v1-06`, `v1-15`, `v4-09`, `v4-10`) | Errores y duelos independientes |
| **Energía para defender** y para preparar el ataque (2009-2026) | `soc` solo como entrada del ataque |
| **Trenes de DRS**: el defensor también lleva DRS del de delante | No entra en el plan del atacante |
| **Coste térmico de seguir de cerca**: el seguidor se aparta para enfriar y vuelve (2017-2021 sobre todo) | Seguir no cuesta neumático |
| **Mojado**: en agua estancada fuera de la trazada hay más agarre; en pista secándose, menos (`v2-07` frente a `v1-11`) | `offPen ≥ 0` siempre (fuera de la trazada siempre peor, `stepRace.js wetLap`) |
| **Spray**: el atacante no ve la frenada; el defensor no ve al atacante desplazado en el espejo | Spray solo como pérdida (`sprayLossOf`) |
| **Doblados como arma** (`v2-01`, `v2-15`) | Solo banderas azules |
| **Salida y vuelta 1** con carriles (`v1-03`, `v1-05`, `v3-36-26`, `v4-01`) | Presupuesto de vuelta 1 (race.js `startTerm`); sin carriles |

**Línea base.** Las cifras de SIM-8 que circulaban (150 toques frente a 89, cuota invertida 0,64×) son de
F1M24-GAMEPLAY §5 (25/11), **antes** de SIM-C1 (`stepScale` 1,2 → 1,55) y SIM-C3 (`stepCollision` dividido por era el
28/11 contra f1db). No se usan como objetivo: OVT-0 vuelve a medir todo en `HEAD` (§7.3) y los objetivos de OVT-1..3 se
escriben contra esa línea base.

---

## 2. Reglas del deporte y de cada era (lo que la IA no puede saltarse)

| Regla | Contenido | Desde | Fuente |
|---|---|---|---|
| Un solo cambio de dirección para defender | "More than one change of direction to defend a position is not permitted" | Escrita en el CDI (Apéndice L, cap. IV, art. 2b); año exacto de codificación **por verificar** | [CDI de la FIA, Apéndice L](https://www.fia.com/regulation/category/123) (S) |
| Volver a la trazada dejando un coche de ancho | Quien defendió fuera de la trazada y vuelve debe dejar ≥ 1 ancho hasta el borde al acercarse a la curva | 2012 (S) | Ídem, art. 2b (S) |
| Prohibido empujar fuera de pista o cambios de dirección anormales | "Deliberate crowding of a car beyond the edge of the track" | Siempre (S) | Ídem, art. 2c-2d (S) |
| Moverse en la frenada | Aclaración tras Austin 2016; en 2017 queda bajo "conducción errática" | Se aplica **desde la temporada 2017** (el motor no distingue rondas dentro de un año; la aclaración de oct-2016 afecta a 3 GP y se ignora) | [the-race.com](https://www.the-race.com/formula-1/little-known-new-f1-rules-already-affecting-racing/) (S) |
| Derecho al espacio por dentro | Eje delantero del atacante al menos a la altura del **espejo** del otro antes del vértice y en él | Guías de la FIA (2022, v4.1 de feb-2025) | [FIA F1 Driving Standards Guidelines v4.1](https://api.fia.com/sites/default/files/f1_driving_standards_guidelines_version_4.1_feb_20_2025.pdf) (V) |
| Derecho al espacio por fuera | Eje delantero del atacante **por delante** del del defensor en el vértice, curva dentro de los límites | Ídem | Ídem; [motorsport.com](https://www.motorsport.com/f1/news/what-are-f1s-driving-guidelines-and-why-is-everyone-talking-about-them-again/10760500/) (S) |
| Estado de esas guías | Ayuda no vinculante para los comisarios | — | [formula1.com](https://www.formula1.com/en/latest/article/explained-everything-you-need-to-know-about-f1s-driving-standards-guidelines.6VnN5LyImVruJmzaq7kZbh.6VnN5LyImVruJmzaq7kZbh) (S) |
| Órdenes de equipo | Prohibidas de 2002 a 2010 (SRS 6.2, fila 1998-2002; vuelven en 2011) | 2002-2010 (S) | SRS 6.2; verificar contra el reglamento deportivo |
| DRS | 2011-2025, zonas por circuito, 1 s en la detección, nunca en vueltas 1-2 ni con mojado declarado | SRS RF-SIM-08 | `era-defaults.json`, packs |
| 2026 | Sin DRS: aero activa y modo adelantamiento (energía extra a < 1 s) | Enmienda pendiente del SRS 6.2 (CLAUDE.md) | `race-energy.json` |
| Sanciones | Drive-through / stop-go antes de 2014; +5/+10 s desde 2014 | SRS RF-SIM-10 | `era-defaults.json` (años por tipo **pendientes**) |

Consecuencia de era para la IA (todo en datos, `race-physics.json duel.tactics.eras`*; **NV** salvo DRS/2026). La
magnitud del rebufo y del aire sucio **no** se repite aquí: la pérdida por vuelta es `race-eras.json dirtyAir.byYear`
(la del modo rápido; hoy una sola fila 1977-2021 = 0,42 s) y su reparto por curva es `race-physics.json wake.dirtyBand`.
Las dos revisiones señalan que 1977-82 (efecto suelo) y 1998-2008 (mucha carga) eran peores de seguir y que 2023-24
empeoró respecto a 2022. **No se cambia `race-eras.json`** (movería el golden del modo rápido y el 7.2); en su lugar,
`wake.eras[]` del modo por pasos lleva un factor de **forma** por bloque (cuánto pesa el aire sucio en curva rápida frente
a lenta y a qué distancia se apaga), renormalizado para conservar la pérdida por vuelta de `race-eras.json`. Cada fila de
`wake.eras` lleva columna `source` (informes aerodinámicos, objetivos del OWG de la FIA de 2009) y `status: "pending"`.

| Bloque | Ayuda | Defensa permitida (columna "Defensa" propuesta, pendiente de verificar contra el CDI de cada año) | Más típico en los vídeos |
|---|---|---|---|
| 1976-1993 | — | Sin regla escrita de una maniobra: una maniobra **más** una probabilidad pequeña de segundo movimiento o zigzag en recta para romper el rebufo (`preRuleWeave`, NV), con su riesgo de toque; apretón tolerado (`preRuleSlack`) | Rebufo largo, amago (`v2-49-11`), exterior en curvas largas (`v2-06`), zigzag (Estoril 1988) |
| 1994-2011 | KERS 2009 | Una maniobra (práctica), mover en frenada tolerado | Rebufo y salida antes de frenar (`v1-08`…`v1-16`), doblados (`v2-01`) |
| 2012-2016 | DRS, KERS/ERS | + volver con un ancho | DRS + interior de la curva siguiente (`v3-m05`) |
| 2017-2021 | DRS, ERS | + sin moverse en la frenada | Amago Monza (`v3-m20/21`), presión en secuencias (`v3-36-14`) |
| 2022-2025 | DRS, ERS | + guías de la FIA (espejo / delante en el vértice) | Seguir en curvas a 1-3 largos (`v3-71`), tercer coche (`v3-71-m13`) |
| 2026 | Aero activa + modo adelantamiento | Ídem | Sin vídeo; 2022-25 con la energía en lugar del DRS |

---

## 3. Taxonomía de maniobras

Cada maniobra es una **táctica** con nombre (enum `TACTIC`* en `engine/sim/tactics.js`*). Entradas en magnitudes del
motor: `gapS` / `gapM` (hueco al de delante), `close` (velocidad de cierre prevista, m/s, §5.2.1), `Δexp` (ritmo esperado
sin ruido, s/vuelta), `drs`/`ovt` **de los dos coches** (`sim.drsOpen[i]`, modo adelantamiento), `tyreΔ`, `soc`, `tyreC`
(temperatura de superficie, `stepRace.js`), geometría de la frenada (`zone`, `next`, §5.1) y agua (`water`, `offLine`,
tendencia, §5.8). Atributos (z de `skills.js`): `ovt`, `def`, `brk`, `agg`, `acc`, `ctl`, `adp`, `sta`. Órdenes RF-CMD-01:
`overtakeRisk` (bajo/normal/alto), estilo de defensa y modo de energía.

### 3.1 Ataques

| ID | Táctica | Cuándo (entradas) | Geometría | Tiempos | Final | Vídeos |
|---|---|---|---|---|---|---|
| A1 | **Rebufo/DRS en recta** (`TOW`) | `gapS ≤ attackGap`, recta ≥ `minStraightM`, `close` previsto ≥ `towMinCloseKmh` **con el DRS/modo adelantamiento de los dos** | En la estela a `towOffset` (0,3-0,6 m) hasta 1-1,5 largos; sale 1 ancho al lado **interior de la curva siguiente** o al libre | Momento de salida **calculado** (§5.2.1): `pullOutSec = clamp(T_need, min_era, max_era)`, no una ventana fija | Pase antes de frenar si va ≥ `confirmLengths` delante antes de `completeBeforeBrakeM`; si no, pasa a A2 en la frenada (SIM-C2) | `v1-08`, `v1-10`, `v3-m02`, `v3-36-02`, `v4-05` |
| A2 | **Por dentro en la frenada** (`DIVE`) | `gapS ≤ 0,4 s` al punto de ataque, curva lenta tras recta | Carril interior a 1-1,5 m del piano; frena más tarde (cuánto, de la tirada de ejecución §5.5) | Salida 1-1,5 s antes de frenar | Dueño de la curva por la regla del espejo **en la geometría real** (§5.5); bloqueo si la frenada supera su límite; si N es horquilla seguida de recta, el defensor tiene re-pase (D8b) | `v2-25-01`, `v2-49-03`, `v3-36-12`, `v4-04` |
| A3 | **Lunge desde lejos** (`LUNGE`) | Desde 2-3 largos; `tyreΔ ≥ 0,8 s/vuelta` o `brk` alto; caída > 150 km/h; defensor sin cubrir | Interior; frenada mucho más tarde, con riesgo de bloqueo creciente | Decide en la frenada | Sin objetivo de tasa de éxito (el 0,4-0,6 del catálogo solo cuenta lunges logrados: retirado). Por debajo del 30 % de solape al giro, falla y el defensor **conserva la curva**; bloqueo: se pasa de largo, corta la chicane (sanción por era) | `v2-16`, `v3-m12`, `v3-36-05`, `v4-11`, `v4-18` |
| A4 | **Por fuera en curva larga o rápida** (`OUTSIDE`) | Curva larga (> 300 m, > 2 s) o rápida; defensor que cubrió el interior pronto (paga D3); o mojado con signo favorable (§5.8) | 1-1,5 anchos por fuera; +0,5-1,5 % de distancia y +1-2 % de mínima | Lado a lado ≥ medio coche **antes** del giro, o aborta | Pase si va delante en el vértice (regla FIA) y mantiene la salida; toque posible **a la salida** | `v2-03`, `v2-04`, `v2-06`, `v2-11`, `v3-m03`, `v2-49-12` |
| A5 | **Fuera en N, dentro en N+1** (`CROSSOVER`) | N y N+1 de signo contrario a < `pairMetres`; solape ≥ 30-40 % a la salida de N | Por fuera en N, por dentro en N+1 | El reclamo se evalúa en N+1 (estado `SIDE_BY_SIDE`, §5.6) | Pase en N+1 salvo que el defensor salga de N ≥ 0,5 largos delante | `v3-m01`, `v2-13`, `v2-49-02`, `v2-25-11`, `v4-13`, `v4-19` |
| A6 | **Amago** (`DUMMY`) | En la estela a 1-1,5 largos, ≥ `dummyMinSec` (NV 2,2 s) hasta la frenada, defensor sin moverse | Muestra 0,5-0,75 ancho hacia A ≈ 0,3 s; si el defensor muerde, cruza 1,5-2 anchos a B | Con los límites laterales de maniobra (§5.4: ≈ 0,6 s el amago, ≈ 0,9 s el cruce) | El defensor gastó su maniobra: pase si alcanza 50 % de solape antes de frenar. Si no muerde, sigue por A como A1 | `v2-05`, `v2-49-11`, `v3-m07`, `v3-m20`, `v3-m21` |
| A7 | **Presión** (`PRESSURE`) | Circuito de pocos pases o sin ritmo para A1-A3; `gapS ≤ 0,3-0,5 s` | Sigue a < 1 largo, mira a los lados | Ciclos: se acerca hasta que `tyreC` del delantero pasa `pressure.backOffC`, cae a 1,5-2 s para enfriar y vuelve (§5.9) | **Mueve** los errores planificados del defensor hacia las curvas presionadas, sin añadirlos (§4.8); ataque real en la frenada más larga | `v2-10`, `v2-25-07`, `v2-25-08`, `v3-36-14`, `v3-71-m12` |
| A8 | **Esperar y cazar** (`POUNCE`) | Dos coches delante en `SIDE_BY_SIDE` | No va tres en paralelo; trazada limpia a 1-3 largos | — | Ataca si su hueco al par < pérdida combinada del par en esa curva (costes de `SIDE_BY_SIDE`, §5.7), sin factor de bonificación | `v1-11`, `v3-36-07`, `v3-71-m11`, `v3-71-m13`, `v2-49-13` |
| A9 | **Encadenar** (`CHAIN`) | Tras un pase, siguiente coche a < 1,5 s y `Δexp > 0,5` | Mantiene el carril | Misma frenada solo si el segundo está a ≤ 1 largo | — | `v2-49-05`, `v2-49-09`, `v3-36-09`, `v3-m19` |
| A10 | **Error del de delante** (`OPPORTUNIST`) | El de delante, con un error, sale de la trazada ≥ 1 ancho **o** cae por debajo de `opportunist.slowShare` de su velocidad, y el seguidor ya va ≥ 0,5 largos solapado o tiene carril libre | Carril libre (normalmente el interior) | Inmediato | Regla de carriles en `lateral.js` para un adelantamiento que la carretera ya da (no una tirada nueva, no un pase añadido). Por debajo del umbral: el seguidor **pierde** 0,1-0,2 s (humo, levanta; `v1-01`) | `v1-06`, `v1-15`, `v4-09`, `v4-10`, `v1-01` |
| A11 | **Doblado como muro** (`TRAFFIC`) | Doblado o coche lento (> 15 km/h) delante del defensor a < 3 s de la frenada | Se coloca al lado contrario al que usará el defensor | Sale 1,5-2 s antes de frenar | Pasar al doblado cuenta como la maniobra del defensor | `v2-01`, `v2-15` |
| A12 | **Línea desplazada en mojado** (`WET_LINE`) | Agua con **signo favorable** fuera de la trazada (§5.8); spray | Sigue a ≥ 1-1,5 anchos de la estela; ataque por fuera en curvas medias/largas | Vuelve a la trazada ~100 m antes de frenar si no ataca | Lado a lado más largo; el defensor ve peor (§5.10). En pista secándose: **no** se usa; el seguidor se queda en la trazada | `v1-21`, `v2-07`, `v2-08`, `v2-49-01`, `v2-25-06` |
| A13 | **Recorte tras fallar** (`CUTBACK`) | Intento por fuera con < 50 % en el vértice; el defensor por dentro pagó salida (D3/D2) | Levanta y cruza por detrás | Salida de la curva | Re-ataque en la recta siguiente si su pérdida de velocidad de salida es menor que la del defensor en más de `cutback.minExitGainKmh` (NV 8 km/h, `v4-07`/`v4-14`) | `v1-20`, `v4-07` |
| A14 | **Abortar** (`ABORT`) | Solape previsto < `abortOverlap` a 0,5 s del giro, o calle cerrada | Vuelve a la estela | — | **Coste por fase**: gratis antes de frenar; tras el punto de frenada, el coste de pasarse (§5.7) más la pérdida del rebufo; cuenta como "mirada" | `v2-04`, `v3-m19`, `v3-71-m3` |
| A15 | **Guardar energía para la zona** (`ENERGY_PLAN`) | Era con KERS/ERS/modo adelantamiento; `planZone` elegido | Recarga en la vuelta previa, despliega en la recta del plan | Vuelta de preparación | Más `close` en la zona del plan, menos `soc` después; valores de `race-energy.json` / `energy.js` | `v3-36-25` (contrario) |

### 3.2 Defensas

| ID | Táctica | Cuándo | Geometría | Coste y restricciones | Vídeos |
|---|---|---|---|---|---|
| D1 | **Mantener la línea** (`HOLD`) | Sin amenaza clara, o atacante ya solapado > 30 % | Trazada; deja ≥ 1 ancho + 0,5 m | Lo más visto | `v1-19`, `v3-71-m6` |
| D2 | **Cubrir tarde** (`COVER_LATE`) | Atacante dentro de `attackGap` que ya mostró lado, 0,8-1,2 s antes de frenar | 1 ancho al lado amenazado | Una maniobra. **Paga**: mínima −`cover.lateMinLoss` y gas más tarde (`cover.lateThrottleM`) | `v3-m07`, `v2-11` |
| D3 | **Cubrir pronto** (`COVER_EARLY`) | Estilo `block`, `def` bajo | Interior a > `earlyCoverM` de la frenada | **Paga** más: entrada cerrada, mínima −`cover.earlyMinLoss`, gas más tarde; regala el exterior (A4) y el recorte (A13) | `v2-03`, `v2-11`, `v3-m03` |
| D4 | **Exterior para la salida** (`OUTSIDE_EXIT`) | Secuencia de curvas; no puede ganar la frenada | Exterior en N para el interior de N+1 | — | `v3-36-14`, `v3-36-23`, `v2-25-02` |
| D5 | **Ceder** (`CONCEDE`) | Atacante ≥ `concedeLengths` delante en la frenada, o defensor sin ritmo | Levanta y se pone detrás; guarda el rebufo | Evita toques; habilita D8/D8b | `v3-71-m2`, `v3-36-02`, `v3-36-13`, `v3-36-22` |
| D6 | **Apretar** (`SQUEEZE`) | `agg` alto, atacante < 30 % o por fuera a la salida | Hasta el borde (o 0,3-0,5 m fuera) | Nunca > `squeezeMaxKmh` con solape ≥ 30 %; una vez; sanción por era | `v2-49-06`, `v2-25-08`, `v2-49-07` |
| D7 | **Frenar tarde** (`BRAKE_LATE`) | Por dentro con atacante solapado | Frena tan tarde como el atacante | Riesgo de bloqueo para los dos (flujo tactics) | `v2-12`, `v2-25-05` |
| D8 | **Contraataque** (`SWITCHBACK`) | Pasado en N; N+1 gira al otro lado a < 150-200 m; sigue a ≤ 0,5 largos | Por fuera, entra más ancho y acelera antes | Dentro del estado `SIDE_BY_SIDE` (§5.6): los cambios repetidos cuentan para el presupuesto "deshecho en una vuelta" de `orderWatch`, sin tope fijo de 1 | `v2-14`, `v3-m04`, `v3-71-m9`, `v1-15` |
| D8b | **Re-pase en la recta** (`EXIT_REPASS`) | Pasado por dentro en N (horquilla/lenta) y tras N hay recta ≥ `minStraightM` | Recorta la salida (V), toma el rebufo | Probabilidad por velocidades de salida (coste del atacante por la frenada pasada, §5.7, frente a la V del defensor) | `v2-02`, `v4-07`, `v4-14` |
| D9 | **Proteger la salida** (`PROTECT_EXIT`) | Acaba de pasar, el otro solapado, N+1 cerca o recta detrás | Vértice tardío; interior de N+1 | Cuesta ≈ 0,1 s; reduce D8 y D8b | `v2-15`, `v3-36-27` |
| D10 | **Compañero** (`TEAMMATE`) | Mismo equipo | Sin apretón; ≥ 1 ancho | Órdenes `hold`/`swap` existentes **filtradas por era**: sin `swap` explícito en 2002-2010 (solo por estrategia) | `v3-m13`, `v3-36-19` |
| D11 | **Defender con energía** (`ENERGY_DEFEND`) | Era con KERS/ERS/2026; atacante con `close` previsto que basta | Despliega extra en la recta amenazada | Baja `close` del atacante ahora y `soc` del defensor después; sin sistema antes de 2009; valores de `race-energy.json` | — (práctica conocida, S) |

### 3.3 Reparto que se ve en el catálogo (NV, solo forma)

Contando los ≈ 110 pases completados del catálogo: rebufo/DRS en recta ≈ 42 %, por dentro en la frenada (con lunges)
≈ 30 %, por fuera ≈ 9 %, dos curvas ≈ 7 %, error del de delante ≈ 6 %, amago ≈ 5 %, otros ≈ 1 %. Es una compilación de
pases bonitos: **no** es objetivo. Solo se exige que cada táctica exista y que ninguna domine de forma absurda (§7.2).

---

## 4. Principios de diseño

1. **Las tiradas del flujo `::step::duels` no cambian de número ni de orden.** Cambia lo que **significan**:
   - `covered`: se sigue consumiendo (`stream.next()`), pero su valor **se ignora**. La cobertura es el `defState` del
     defensor decidido en el flujo tactics antes del punto de ataque (fuente única, §5.3).
   - `success`: pasa a ser la **cuantila de ejecución** `u` del atacante (cuánto consigue retrasar la frenada, §5.5).
   - `roll`: contacto, como hoy.
2. **Todas las decisiones nuevas** son funciones puras del estado o tiradas en un flujo nuevo `${seed}::step::tactics`
   (RF-SIM-15, RNF-05). Nunca se reutiliza un nombre existente: `${seed}::step::start` ya existe (`stepRace.js
   startPlanOf`, l. ≈ 454, tira `holdSec`); el paquete de salidas usará `${seed}::step::launch`.
3. **Dos etapas: ejecución → geometría → resultado.** La tirada fija la ejecución (frenada lograda, bloqueo, calidad de
   salida); el resultado lo da la geometría que sale en la carretera (solape al giro y en el vértice, `claimOwner` por la
   regla FIA, velocidades de salida). **Una tirada nunca impone un pase contra una geometría sin derecho**. `passPending`
   solo completa un pase si el atacante sigue con ≥ 30 % de solape a la salida.
4. **Conservación de masa por intento, no por constante.** `f_tactic` se calcula en cada intento con las `q` del plan en
   ese momento (`m_t / Σ q·m`); no hay constante de era. El término de solape usa un desplazamiento por **clase de
   circuito × era** generado por script (`overlapOffset`, `status: "measured"`), porque `overlap` depende de la velocidad
   de aproximación y de la distribución de huecos, que cambian con el circuito.
5. **"Cuántos" sí se mueve, y se recalibra.** El número de intentos depende de que el atacante esté a
   `triggerSec × triggerFactorOf` en el punto de ataque (`openDuel`). La estela por lado, los saltos de zona, los amagos
   (salir de la estela), `CONCEDE` y las peleas de varias curvas cambian esa frecuencia (SIM-C1 tuvo que subir
   `stepScale` de 1,2 a 1,55 por lo mismo). Por eso **cada paquete**: (a) pone cada función detrás de una bandera de
   datos (`duel.tactics.features.<nombre>: true|false`); (b) re-ajusta `race-sim.json duel.stepScale` (y, si hace falta,
   un factor por era en `duel.tactics.eras[].stepScaleFactor`) en 128 carreras como SIM-C1, con el valor anterior y el
   nuevo escritos en el `$comment`; (c) añade un test por función: con la bandera apagada y encendida, pases por vuelta
   dentro de ±10 % (como `duelGeometry.test.js` l. ≈ 373 para STRAIGHT_PASS). La transferencia de peso entre frenadas
   (§5.2) es una aproximación de valor esperado: se **mide**, no se supone que conserve masa.
6. **Contacto: la palanca es la gravedad, no la escala.** `stepCollision` ya está calibrado por era contra los abandonos
   por choque de f1db (SIM-C3, `measureIncidents.js --mode step`). Bajarlo otra vez los dejaría por debajo de f1db. Si,
   tras la línea base, los toques step/quick siguen altos con los abandonos bien, se reparte **qué parte de los toques
   acaba la carrera** (gravedad por fase y solape, `h`), sin tocar `stepCollision`. La banda actual
   `contacts.step < 2·quick + 6` (`equivalence.test.js` l. ≈ 193) se mantiene hasta que la línea base justifique otra.
7. **Intocables del modo rápido, byte a byte**: `engine/race.js`, `aiDefenceStyleOf`, `contactFactorOf`,
   `passSkillTerm`, `riskOf`, `styleOf`, `coverChanceOf` (sigue llamándose para consumir la tirada), `race-eras.json` y
   las claves de probabilidad de `race-sim.json duel` que lee `race.js`. Los ayudantes nuevos **leen** `car.defence` y
   nunca lo escriben. Guardián: `engine/raceGolden.test.js` (SHA de `__fixtures__/quickRace.golden.json`) en verde sin
   regenerar en todos los paquetes.
8. **Más pases invertidos sin más pases: mover, no añadir.**
   - Presión: los errores se planifican por vuelta (`car.pendingMistake`, `sim.mistakeTau`, `stepRace.js` l. ≈ 855-859).
     La presión solo **elige la curva** del error ya planificado (más peso a las curvas presionadas), con la media por
     vuelta intacta. No sube la probabilidad de error.
   - Riesgo de la IA: `riskChoiceOf` reparte la IA entre bajo/normal/alto con una distribución cuya media de
     `riskOf(...).chance` y `.incident` sea la de `normal` (renormalizada en datos), o la IA se queda en `normal` y solo
     cambia la geometría. Elegible por bandera.
   - A10: regla de carriles en `lateral.js` para pases que la carretera ya da; nunca una tirada nueva.
   - Test por bandera: pases y accidentes por carrera dentro de ±5 %.
9. **La vista no tira y la radio no tira**; las tácticas no leen nada que solo exista con la narración encendida
   (`sim.duelLive`, `duelEvent`, `countAttempt`): test de carrera idéntica byte a byte con y sin narración y con tácticas
   activas.

---

## 5. Capa de decisión

### 5.1 Datos de circuito (`engine/sim/trackTables.js`)

Por cada zona de ataque `z` (al construir las tablas; sin coste por paso):

- `next`: signo de la curva siguiente, metros hasta su giro, banda de velocidad de su vértice, longitud (m y s) y si
  forma **par** con `z` (signo contrario y < `pairMetres`); `straightAfterM` (recta tras la curva de `z`, para D8b).
- `kind`: `hairpin` / `slow` / `medium` / `fast` / `long` por banda del vértice y longitud (umbrales en datos).
- `brakeDrop` (km/h), `straightM` (ya existe como base de `weight`).
- `passable`: en urbanos, solo frenadas con `brakeDrop ≥ streetMinDrop` (`v2-25-04`).
- `runoff`: **fuera de la v1**. El motor no puede importar `tools/assets/assets.config.json`; si se quiere, el pipeline
  lo escribe en `data/splines.json` por circuito y `trackTables` lo lee (si falta, `asphalt`). Ninguna táctica depende
  de él en OVT-1..3.

### 5.2 Planificador del atacante (`tactics.js`*: `planAttack`)

Se evalúa **a la salida de cada curva** (`stepRace.js checkpoints`) solo para coches con `battle ∈ {FOLLOWING,
ATTACKING}`. Para las 1-2 próximas frenadas:

```
valor(z, t) = P_base(z) · peso(z) · m_t(z, estado) − coste_t
```

- `m_t` en datos (tablas por táctica). La elección es softmax en el flujo tactics con temperatura por `acc`/`agg`; las
  `q_t` resultantes se guardan con el plan para `f_tactic` (§4.4). Si el mejor valor de `z` < `skipRatio` × el de la
  siguiente, **salta** `z` (A7) y transfiere su peso a la zona del plan en esa vuelta (medido, §4.5).
- `overtakeRisk`: el jugador lo fija; la IA con `riskChoiceOf` normalizado (§4.8).
- Memoria por pareja (n×n, en `tacticsSetup`): `tactic`, `feints`, `looks`, y por coche `planZone`, `planLap`.
- **Lado**: lo decide la táctica al llegar a `pullOutSec` (A1/A6) o al punto de ataque (resto). `openDuel` lo lee de
  `sim.tacSide[i]` en vez de `covered ? fuera : dentro`.

#### 5.2.1 Cierre previsto y momento de salida (A1)

```
close(t) = closeClean + (closeTow − closeClean) · exp(−t / tauWake)        // tras salir de la estela
T_need resuelve ∫₀^T close dt = gapM + (1 + confirmLengths)·L
pullOutSec = clamp(T_need, eras[].pullOut.minSec, eras[].pullOut.maxSec)
```

- `closeTow` y `closeClean` salen del modelo de estela **después** del desvanecimiento por `|Δlat|` (§5.4) y con el
  DRS / modo adelantamiento **de los dos coches** (`sim.drsOpen` de atacante y defensor; un defensor con DRS del coche de
  delante cancela casi toda la ganancia: tren de DRS). La velocidad decae con inercia (`tauWake`, NV 1,5-2 s), nunca
  salta al nuevo valor.
- Regla `v1-10`: si `T_need` > tiempo hasta la frenada, no sale en la recta: va a la frenada (A2) o a presión.
- Rangos NV: 2010 sin DRS ≈ 1,5-3 s (`v1-08`); DRS ≈ 0,5-1,5 s (`v3-m22`, `v3-36-03` en el tablero de 100 m).
- Dejar pasar a propósito o levantar para entrar en 1 s en la detección: táctica **posterior y opcional**, no en v1.

### 5.3 Defensor (`tactics.js`*: `planDefence`, `reactStep`) — fuente única de la cobertura

Estado por coche (`defState`: `NONE / HOLD / COVERED / CONCEDE / SQUEEZE / PROTECT / ENERGY`, `defSide`, `defMovedAt`)
y un **búfer circular fijo** por coche de lateral pasado (`tacticsSetup`, `latRing[n × K]`, `K = ceil(reactSecMax/dt)`)
para leer con retraso sin reservas por paso.

1. **Lectura**: si hay atacante a `≤ attackGap`, `shown = sign(lat_att(t − reactSec) − lat_def)` cuando
   `|Δlat| > showMetres`; `reactSec = base − def_z·k`, con ruido en el flujo tactics. La visibilidad en el espejo depende
   del spray y del desplazamiento del atacante (§5.10).
2. **Decisión** (una vez por frenada): `COVER_EARLY` (estilo `block`, distancia > `earlyCoverM`), `COVER_LATE` (hacia
   `shown`, entre `lateCoverSec` antes de frenar, atacante sin solapar), `CONCEDE`, `ENERGY` (D11, si la era tiene
   sistema y `soc` lo permite), `HOLD`. La tendencia del estilo **lee** `car.defence` (que pone `aiDefenceStyleOf` como
   hoy) y sesga las ramas; no lo reescribe.
3. **Punto de ataque**: `openDuel` sigue llamando a `coverChanceOf` y consumiendo `stream.next()` (orden intacto), pero
   `covered := (defState === COVERED && defSide === lado del atacante)`. El factor `open` se renormaliza
   analíticamente por intento con la probabilidad del flujo tactics `p`: `p·coveredFactor + (1 − p)·open = 1`. Test:
   en cada intento `entry.covered` coincide con el `defState` del defensor en el punto de ataque.
4. **Una maniobra**: tras `COVER_*`, `defMoved = 1` hasta la salida; sin segundo cambio. Volver a la trazada dejando
   ≥ 1 ancho desde 2012; antes, `preRuleSlack`. En 1976-1993, `preRuleWeave` (NV, pequeño) permite un segundo movimiento
   o un zigzag en recta, con riesgo de toque propio (flujo tactics).
5. **Moverse en la frenada**: tolerado hasta 2016 con contacto ×`brakeMoveContact`; desde 2017 solo con `agg` ≥ umbral,
   probabilidad pequeña, con investigación (`collisionInvestigation`, sanción de la era).
6. **Apretón** y **frenar tarde**: solo con `agg` alto, nunca > `squeezeMaxKmh` con solape ≥ 30 %, nunca entre
   compañeros. Órdenes de compañeros filtradas por era (D10).

### 5.4 Reacción mutua paso a paso y límites laterales por maniobra

Orden en `stepOnce` (`stepRace.js` l. ≈ 2479):

```
… alongsideStep → tacticsStep* (lectura, amago, cobertura, salida de A1; solo pares en batalla) → advance …
… straightPassStep → claimTouchStep → settleDuels → defenceExitStep* (fin de maniobra, proteger salida, SIDE_BY_SIDE) …
```

**Límites laterales.** `lateral.maxRate` 2 m/s y `maxAccel` 4 m/s² siguen para el movimiento ordinario. Las maniobras
tienen los suyos en `race-physics.json lateral.tactics.{pullOut, feint, cover, cutback}.{maxRate, maxAccel}` (NV,
`pending`, a calibrar con los a bordo `v1-08`, `v3-m07`, `v3-m20`, `v2-49-11`). Cinemática de reposo a reposo:
`t = 2·√(d/a)` sin tope de velocidad. Para 2 m en ≤ 0,7 s hace falta `a ≥ 4·2/0,7² ≈ 16,3 m/s²` y pico ≈ 5,7 m/s; las
cifras de 8-12 m/s² que proponía la revisión no llegan a su propio objetivo. Valores iniciales NV: `pullOut` 6 m/s,
18 m/s²; `feint` 6 m/s, 18 m/s²; `cover` 5 m/s, 14 m/s²; `cutback` 5 m/s, 12 m/s². En curva se limitan por el agarre que
queda: `aLat ≤ aGrip·√(1 − (aCorner/aGrip)²)` con `aGrip` del coche de la era (`race-physics.json eras`). Con eso el
amago A6 (0,75 ancho, pausa 0,3 s, cruce 1,75 anchos) dura ≈ 1,8-2 s y cabe en `dummyMinSec` 2,2 s.

Consecuencias: el resolutor de cajas (`lateral.js`, nunca solapan) se vuelve a probar a esos ritmos
(`lateral.test.js`, `lateral1988.test.js`, `lateralWatch`); la vista lee `pose.lateral` como hoy, pero **sí** hay que
revisar el suavizado de la vista (`three/`) para que no recorte un movimiento de 0,5 s: no es "sin cambios".

**Estela por lado.** `airEffect(sim, budget, gapSec, corner, dev = 0, q = 0, dLat = 0)` (argumento nuevo al final; las
llamadas de 4 y 6 argumentos de `stepRace.test.js` l. 216-219 siguen valiendo). Rebufo y aire sucio se apagan entre
`wake.halfWidth` y `wake.halfWidth + wake.fade` (claves nuevas en el bloque **existente** `race-physics.json wake`, junto
a `dirtyBand`). Para conservar la pérdida por vuelta de `rules.dirtyAir` (premisa WP5), el factor se renormaliza por la
cuota de estela medida sobre la distribución lateral de los seguidores (`wake.shareNorm`, generada por script, por
era). Test: pérdida por vuelta de un seguidor a hueco fijo igual a la de hoy ±3 %.

### 5.4.1 Estela física (bandera `physicalWake`, petición del usuario del 05/12/2026)

El rebufo y el aire sucio del modo por pasos dejan de ser "segundos por vuelta" lineales con el hueco en segundos
(`race-sim.json slipstream`, `race-eras.json dirtyAir`, que sigue usando el modo rápido: golden intacto) y pasan a ser
aerodinámica (`engine/sim/wakePhysics.js`, datos `race-physics.json wake.physics` con fuente y estado por fila):

- **Qué pierde el de detrás**: resistencia `dragCut(d) = k0·e^(−d/λ)` y carga
  `downforceCut(d) = min(max, k0·e^(−d/λ))`, `d` el hueco morro-cola en metros, por la parte de la estela en que va de
  lado (`wakeSideShare`, OVT-1).
- **Rebufo**: el exceso de velocidad sobre la traza de referencia, `Δ = w − u`, sigue el balance de fuerzas del coche de
  la era (el de `aero.js` para el DRS): `dΔ/dt = P/m·(1/w − 1/u) + k·(u² − (1 − cut)·w²)`, `k = ½ρ·CdA/m`. Crece por la
  recta, más cuanto más rápido es el tramo; al salir de la estela se pierde con la inercia (la resistencia lo devuelve);
  fuera de gas a fondo (frenada, curva al límite) se gasta.
- **Aire sucio**: la velocidad de agarre de cada tramo con la carga que queda,
  `v_c² = μg/(κ − μq·(1 − cut))`; solo se pierde donde `v_c` baja de la velocidad que lleva el coche:
  `v'/u = min(1, v_c / min(u, v_g))`. Mucho en curva rápida al límite, casi nada en lenta, nada donde el coche va por
  debajo de su agarre. (La primera versión suponía todas las curvas al límite y daba 8-16 s por vuelta: corregido.)
- **Valores**: resistencia ≈ −20 % a un largo (Energies 2020; estudio de estelas de F1, −20 % a un largo; coche de
  principios de los 90 hasta −23 %); carga de 2017-21 con las cifras de la F1 (−47 % a 10 m, −35 % a 20 m) y del estudio
  de 2020 (−62 % a 0,25 largos); 2022 con las de diseño de la F1 (−18 % / −4 %); **2023-26 ajustado** al coste neto de
  seguir medido en 2025 (0,61 s/vuelta a < 0,5 s, 0,49 s a < 1 s, ≈ 1,3 s en Hungaroring, ≈ 0 en Monza): k0 0,6,
  λ 40 m, tope 0,40, que da en 6 circuitos de 2024 a hueco de tiempo constante 0,53 / 0,30 s, Hungaroring 1,55 / 0,85,
  Monza 0,00 / 0,11. El resto de filas, `pending`.
- **Medido**: dos coches iguales en Monza 2010 (sin DRS), el de detrás a 0,15 / 0,3 / 0,6 s a la salida de la
  Parabólica: +6,9 / +8,4 / +4,8 km/h de punta respecto a ir a 3 s (el modelo anterior: ≈ 0, solo daba tiempo por
  vuelta). La F1 cuenta 10-15 km/h en una recta larga: queda en la parte baja con valores de fuente.
- **Línea exterior** (corrección de OVT-2 que va con esto): por fuera el atacante recorre `turnRad × separación` metros
  más (lo que gira la curva, `trackTables` `turnRad`, de la curvatura de la traza); la parte `claim.outsideShare` (0,6,
  NV) que no devuelve la mayor velocidad del radio exterior se resta al solape que puede conseguir: ≈ 0,8 largos en la
  horquilla de Shanghái (184°), casi nada en una curva rápida.

### 5.4.2 Pianos en la pelea, con una rueda dentro (petición del usuario del 06/12/2026)

*"Si en algún adelantamiento el piloto necesita tocar el piano del circuito para ello, o para defenderse y mantener un
paralelo, entonces permítelo SIEMPRE que haya al menos 1 rueda dentro de la pista."*

- **Bandera**: `duel.tactics.features.kerbsInFight` (encendida). Apagada, el espacio de siempre para todos (las
  carreras con todas las banderas apagadas siguen idénticas byte a byte, OVT-0).
- **Quién**: un coche en pelea (`lateral.js inFight`): en un duelo (`duelRole` distinto de `NONE`) o en un carril de
  pelea (`ATTACK_IN/OUT`, `DEFEND`, `ALONGSIDE`, `FEINT`, `COVER`, `CUTBACK`, `SIDE_BY_SIDE`). El resto, el espacio de
  siempre (borde pintado − medio coche − `edgeClearanceMetres`).
- **Dónde**: solo en las muestras con piano medido en ese lado (`data/circuits/<splineId>/kerbs.json`, que pasa al
  motor en `engine/trackKerbs.js`; el sonido lo reexporta). Sin piano, más allá de la línea hay hierba, grava o muro.
  Los circuitos procedurales y los no extraídos no tienen pianos: nada cambia allí.
- **Cuánto**: el centro del coche llega a `borde + carWidth/2 − rearTyreM` (`kerbReachOf`): la rueda trasera del lado
  de la pista (la más ancha) entera dentro de la línea. Anchos de rueda en `race-physics.json lateral.trackLimits.eras`
  (`pending`, de memoria; verificar contra el reglamento técnico de cada año). Ese espacio lo usan el recorte del
  objetivo, el paso lateral y el solucionador de parejas, el sitio de la salida en la recta DRS (`duel.js`), el carril
  libre junto al defensor (`attemptShape`) y la salida del rebufo (A1).
- **Anticipación**: el piano de una muestra solo cuenta si sigue `trackLimits.lookaheadMetres` (8 m, NV; la mediana de
  los pianos medidos es 10 m) por delante, con el límite más estrecho de esas muestras, para no dejar a nadie sobre un
  piano que se acaba antes del paso siguiente.
- **Siempre**: al final de cada paso lateral, ningún coche pasa del límite de pista (`wheelLo/wheelHi`, el mismo
  `borde + carWidth/2 − rearTyreM` en todas las muestras), ni siquiera el sitio que la regla 3 del solucionador mantiene
  del paso anterior cuando el piano se acaba. Es la última palabra sobre el lateral.
- **Vista**: `trackData.js lineAt` no recorta hacia dentro a un coche sobre el piano (límite = borde + el mayor
  `kerbReachOf` de las eras donde hay piano).
- **Enmienda de GS-06** (F1M24-CHINA, decisión del usuario del 07/12/2026): en curva lenta, el paralelo puede seguir
  hasta el vértice apoyado en el piano: Shanghái 2024 da el 15,7 % de las parejas a la par en el vértice (antes ≤ 10 %);
  el umbral de `lateral.test.js` pasa a ≤ 20 % con la bandera encendida.
- **Sin cambio**: `fitsAbreast` (tres coches de frente en un reclamo) sigue con el espacio de siempre; los pianos no
  cuestan agarre ni tiempo en el modo por pasos; las sanciones por límites de pista siguen siendo las del modo rápido.
- **Medido** (`scripts/overtake/kerbs.js`): Baréin 2024, 4 carreras: coches más allá del espacio de siempre en el 0,25 %
  de los pasos de coche, 0 pasos con la rueda fuera (antes del tope final, 5 de 1,66 millones por la regla 3); Mónaco
  2005, 2 carreras: 0,25 % y 0. Con la anticipación de 8 m: Baréin 2024, 0,16 % de los pasos y el tope final actúa 3
  veces en 4 carreras. `engine/sim/trackLimits.test.js`.

### 5.4.3 Movimiento suave en la pelea (bandera `smoothLateral`, petición del usuario del 08/12/2026)

*Movimientos forzados, paralelos que se entrecortan y zigzag.* Datos en `race-physics.json lateral.smooth` (NV):

- **Objetivo comprometido en el marco de la carretera**: una decisión nueva de pelea (otro carril o un objetivo que se
  mueve más de `deadbandMetres`) fija el sitio de la carretera que pide, no un desvío de la trazada; el barrido de la
  trazada por debajo del coche es el marco que se mueve, no el coche que gira, y se arrastra fuera del límite de
  velocidad lateral (como el lado del pit en HP-4). **La velocidad lateral guardada no incluye ese arrastre** (antes
  lo contaba dos veces y el coche se pasaba metros de su sitio: era la causa del zigzag).
- **Anticipación**: el objetivo se recorta con el hueco más estrecho de los `lookaheadMetres` siguientes.
- **Histéresis**: un objetivo nuevo hacia atrás antes de `holdSec` espera; lo que el hueco hace al sitio comprometido
  lo mueve como mucho `targetRate` m/s.
- **Sin empujones**: ningún coche apunta al sitio de otro que va a su lado (`neighbourAlongLengths`).
- **Curva en S**: la aceleración lateral cambia como mucho `maxJerk` m/s³ y el movimiento se frena con `brakeShare`.
- **Banco** (`engine/sim/fightMetrics.js`, `lateral.smooth.test.js`, `scripts/overtake/smooth.js`): zigzags, giros del
  sitio en la carretera y objetivos deshechos por minuto de pelea, sacudida p95 e inversiones de la velocidad relativa a
  la par, con topes en `lateral.smooth.limits`.
- **Vista**: `components/raceClock.js easedLateral` interpola el lateral entre instantáneas con una cúbica monótona
  (tangentes de Fritsch-Carlson) en vez de una recta: sin quiebro cada 0,25 s y sin pasarse de los dos valores.

### 5.4.4 Trazadas naturales en la pelea (bandera `naturalLines`, petición del usuario del 25/12/2026)

*En ataque y defensa los coches se deslizan por la pista y van de un lado a otro.* RF-SIM-07, RF-3D-03, RF-SIM-15, RNF-05,
RNF-07. Datos en `race-physics.json lateral.natural` (NV); necesita `smoothLateral`. Código en `lateral.js naturalTarget`:

- **Un carril por recta**: la decisión pone al coche en un sitio de la carretera y ahí se queda. Un movimiento hacia el
  otro lado espera `holdSec`; otro del mismo tipo a menos de `sameMoveMetres` no es un movimiento nuevo. Al volver de la
  estela no se sale otra vez hasta `attack.tow.againSec`.
- **Marco sin ondulación**: el carril se mide contra la trazada suavizada (`laneSmoothM`), no contra el eje central
  medido, que ondula (Monza, Spa, Suzuka) y hacía zigzaguear a un coche que iba recto.
- **Curvas**: sin nadie a menos de `besideLengths` a su lado ni rival comprometido, el coche se junta con la trazada hasta
  el vértice y no estrena carril dentro de la curva. Con un rival al lado mantiene su sitio, como en §5.6.
- **Final de la pelea**: vuelve a la trazada en `mergeSec`, no de golpe en la frenada.
- **Topes**: `maxSlip` metros de lado por metro recorrido, `maxJerk` y límites por maniobra (`pullOut`, `cover`, `cutback`,
  `back`); en frenada fuerte, `brakingShare`. Las rectas con DRS (SIM-C2) conservan los suyos.
- **Banco**: `fightMetrics.js` mide el camino en el mundo (`hardPerMin`, `snapsPerMin`) con topes en `natural.limits`
  (`lateral.natural.test.js`), y los zigzags de §5.4.3 ahora contra la trazada suavizada.

### 5.5 Resolución en dos etapas

1. **Probabilidad base** (como hoy): `p = clamp(chance · stepScale · f_cover · f_tactic, 0, d.max)`.
2. **Ejecución** (tirada `success` reinterpretada, `u ∈ [0,1)`): el solape que el atacante **consigue** al giro es
   ```
   ovAch = claimOverlap + σ_era · (logit(p') − logit(u))     con  p' = σ(logit(p) + (ovPred − claimOverlap)/σ_era + overlapOffset[clase][era])
   ```
   de modo que `ovAch ≥ claimOverlap ⇔ u < p'`. La frenada objetivo del atacante (metros de más) se fija para llegar a
   `ovAch`; si supera `lockMetres(brk, era)`, **bloqueo**: pierde vértice y anchos de más (§5.7), y el reclamo se juzga
   con esa geometría. `overlapOffset` se genera para que la media de `p'` por clase de circuito y era sea la de `p`
   (script `scripts/measureOverlap.js`*, 128 carreras por celda, `status: "measured"`).
3. **Resultado por geometría** (`claimOwner`, regla FIA): por dentro, el atacante es dueño si su eje delantero llega al
   espejo del defensor (`claim.mirrorShare`, NV ≈ 0,3 del largo desde el morro) antes del vértice y en él; por fuera, si
   va por delante en el vértice. Se evalúa **en la geometría real** (cajas de `lateral.js`), no en la prevista: si el
   defensor frena tarde (D7), si un tercer coche cierra el carril o si el bloqueo abre la trazada, manda la carretera.
   - Dueño el atacante → pase (como `startPass` hoy).
   - Dueño el defensor → defendido; el defensor **conserva la curva**.
   - Lado a lado sin dueño claro (ninguno ≥ 0,5 largos delante a la salida) → estado `SIDE_BY_SIDE` (§5.6).
   - `passPending` solo si a la salida el atacante sigue con ≥ 30 % de solape.
4. **Antes de fijarlo**, OVT-1 mide en `HEAD` con qué frecuencia hoy `success` ocurre con el atacante sin derecho
   (`alongside = false`) y con qué frecuencia la geometría real diverge de `ovAch`; esa divergencia se compensa en la
   recalibración de `stepScale` (§4.5), nunca forzando el resultado.

Tests que deben quedar en verde en OVT-1: `stepRace.test.js` "confirms every pass at the next timing line after its
corner", `duelGeometry.test.js` "0 inverted at confirmedAt" (VIEW-09) y la banda ±10 %, `orderWatch.test.js` (0
vuelcos sin causa, p95 ≤ 3, deshecho < 0,1441), `lateral*.test.js`.

### 5.6 Estado `SIDE_BY_SIDE` (peleas de varias curvas)

- Entra cuando, tras un reclamo, el solape es ≥ 30 % y ninguno tiene derecho claro; dura de curva en curva.
- En cada curva: el de dentro tiene prioridad en el vértice; el de fuera lleva más velocidad; ganancia por vértice
  para el de dentro `sbs.apexGainLengths` (NV 0,1-0,15 largos, `v3-71-m7`). Lado de cada uno = el que tenía, así que en
  curvas alternas se intercambian dentro/fuera solos.
- Se resuelve cuando uno va ≥ `sbs.resolveLengths` (NV 0,5-1) delante a una salida con ≥ 150 m de recta, o al llegar a
  `sbs.maxCorners` (NV 3-4) por el reclamo de la última. Cada cambio de orden dentro del estado es un pase (o
  contraataque) con su evento.
- Los cambios repetidos cuentan para el presupuesto de `orderWatch` "deshecho en una vuelta"; no hay tope de 1. El
  `switchback.attemptsPerFight` (hoy 2) se mantiene como tope de **contraataques fuera** de `SIDE_BY_SIDE`.
- Coste por curva para los dos (§5.7). Las tiradas que haga el estado (toques por curva) van al flujo duel solo donde
  hoy ya se tiraba (reclamo); lo nuevo, al flujo tactics.

### 5.7 Costes de maniobra (en datos, cobrados a los dos)

| Situación | Coste | NV |
|---|---|---|
| A2/A3 frenada pasada | Vértice tardío, salida peor: 0,2-0,4 s según metros de más (`v2-02`); con bloqueo, −3-6 km/h en vértice y 0,5-2 anchos de más | `costs.dive` |
| A4 por fuera | +0,5-1,5 % de distancia, +1-2 % de mínima | `costs.outside` |
| D2 `COVER_LATE` | Mínima −`cover.lateMinLoss`, gas `cover.lateThrottleM` más tarde | `costs.coverLate` |
| D3 `COVER_EARLY` | Entrada cerrada: mínima −`cover.earlyMinLoss` (mayor), gas más tarde | `costs.coverEarly` |
| `SIDE_BY_SIDE` por curva | Dentro: salida comprometida; fuera: distancia extra; fuera empujado: 0,3-0,5 s (`v1-11`, `v3-71-m13`); total del par 0,2-0,4 s | `costs.sideBySide` |
| D9 `PROTECT_EXIT` | ≈ 0,1 s | `costs.protect` |
| A14 abortar | Gratis antes de frenar; tras frenar, el coste de A2 por los metros ya pasados + pérdida del rebufo | `costs.abort` |
| A10 por debajo del umbral | El seguidor pierde 0,1-0,2 s | `costs.debris` |

Todos se aplican como multiplicadores del paso (`duelMult` / levantar) en los tramos de la curva; ninguno tira.
A8 y A13 salen de comparar estos costes, sin bonificaciones.

### 5.8 Contraataque y re-pase en la recta (`trySwitchback`)

- **D8** (curva siguiente): base y pesos por `next.sign` (solo si N+1 gira hacia el pasado), distancia de N+1,
  diferencia de velocidad de salida y `PROTECT_EXIT` del ganador.
- **D8b** (recta siguiente): si tras N hay recta ≥ `minStraightM`, se comparan velocidades de salida (coste del atacante
  por la frenada pasada, §5.7, ponderado por los metros de más, frente a la V del defensor) y el pasado recibe un ataque
  de rebufo en esa recta (A1 con su `close`), que se resuelve como cualquier A1.
- Media de re-pases calibrada con OpenF1 (`race-sim.json duel.rePass`, `repass_from_openf1.py`); `orderWatch` "deshecho
  en una vuelta" < 0,1441.

### 5.9 Coste térmico de seguir y ciclo de presión

- La exposición al aire sucio en curva (tiempo dentro de la estela, con el factor de forma de `wake.eras`) suma
  temperatura de superficie y desgaste al neumático delantero por el modelo existente (`tyreC`), por era. Detrás de
  bandera `wake.thermal`, renormalizado para que el desgaste medio por stint no cambie más de ±2 % en carreras sin
  pelea larga.
- `PRESSURE` (A7): cuando `tyreC` del seguidor pasa `pressure.backOffC`, cae a `pressure.coolGapSec` (1,5-2 s) hasta
  enfriar y vuelve. Test: la cuota invertida no sube solo porque la presión sea gratis (bandera on/off).

### 5.10 Mojado: signo del agarre fuera de la trazada, spray y percepción

- **Signo**: hoy `offPen = max(0, (gripRatio(off) − gripRatio(line))/gripRatio(line))` siempre penaliza fuera de la
  trazada. Nuevo: `offDelta(water, offLine, trend, rubber)`: con agua subiendo o estancada sobre trazada con goma
  (`rubberLevelOf`), la trazada pierde agarre y fuera hay **bonificación**; con pista secándose (la trazada se seca
  antes, `weather/index.js`), fuera hay **penalización** que crece con la diferencia línea/fuera. La tendencia sale de
  `weather.water[k] − weather.water[k−1]` (y `offLine`). Valores en `race-weather.json offLine` (bloque existente),
  NV. `WET_LINE` solo con signo favorable.
- **Spray, atacante**: detrás y en línea, penalización de punto de frenada y levantada en recta (`v2-25-12`,
  `v2-49-01`, `v2-49-08`: ≈ 0,1 s por recta a < 0,5 s), de `sprayAt` / `sprayLossOf`.
- **Spray, defensor**: visibilidad en el espejo que depende del `|Δlat|` del atacante (dentro del penacho, peor); alarga
  `reactSec` y baja la probabilidad de `COVER_LATE`. Ningún escalar único.
- Escenario de pista secándose en S9.

### 5.11 Energía (2009-2026)

- **D11 `ENERGY_DEFEND`** y **A15 `ENERGY_PLAN`**, filtrados por era (nada antes de 2009; KERS 2009 y 2011-2013; ERS
  2014-2025; modo adelantamiento 2026). Usan las funciones y datos existentes (`engine/energy.js`, `race-energy.json`,
  `setErs`), nunca constantes nuevas. Ligados a RF-CMD-01 (órdenes de energía) y RF-SIM-05.
- El despliegue extra entra en `close` de A1 (§5.2.1) para los dos coches.

### 5.12 Contacto

El toque sigue siendo **una tirada por reclamo** (`roll`). Se añade `h(fase, solape, margen, velocidad)` como
**reparto**: qué toques ocurren dónde y cuáles acaban la carrera. `h` alto: solape 10-30 % por dentro, salida de curva
larga con interior que se abre, calle < 1,2 anchos, apretón por encima de su límite. `h` bajo: atacante dueño, defensor
que cede, compañeros, solape > 50 % con margen ≥ 1 ancho. `h` se normaliza por era para la misma media. `stepCollision`
**no se toca** (§4.6). Fuera de pista sin toque (`v2-49-06`) no es incidente: `offGrip` y pequeña probabilidad de error
por `ctl` (en el plan de errores ya existente).

### 5.13 Vuelta 1 y salidas (OVT-4, fuera de la v1)

Lanzamiento en el flujo `${seed}::step::launch` (nunca `::step::start`), centrado en la media de vuelta 1 actual;
carriles hacia T1, tres en paralelo con cesión del de en medio, exterior de T1 si T2 es de signo contrario; evitación de
trompos. Test: con y sin las tiradas de lanzamiento, mismo `holdSec` y mismo semáforo. Queda documentado y **no**
entra en los paquetes de esta revisión.

---

## 6. Encaje en el código

| Fichero | Cambio |
|---|---|
| `engine/sim/tactics.js`* | `TACTIC`, `DEF_STATE`, `tacticsSetup` (arrays tipados, `latRing`), `planAttack`, `planDefence`, `reactStep`, `tacticsStep`, `defenceExitStep`, `closeForecast`, `pullOutSecOf`, `tacticFactor`, `executionOverlap`, `claimOwner`, `sideBySideStep`, `contactShape`, `offLineDelta`. Puro salvo el flujo tactics. |
| `engine/sim/trackTables.js` | `next`, `kind`, `brakeDrop`, `passable`, `straightAfterM` por zona; `weight` intacto. |
| `engine/sim/duel.js` | `openDuel`: mismas tiradas y orden; `covered` desde `defState`; lado desde `sim.tacSide`; `success` como cuantila; `claimOwner` en la geometría real; `passPending` limitado. `trySwitchback`: D8/D8b. `holdCorner`/`startPass`: costes. Constantes literales a datos: líneas a citar en el PR al moverlas (p. ej. `thirdCarFactor`, la mitad de `carWidth`). |
| `engine/sim/stepRace.js` | `checkpoints` → `planAttack`; `stepOnce` → `tacticsStep`/`defenceExitStep`; `airEffect` con `dLat` opcional al final; `wetLap` → `offLineDelta`; instantánea: `tactic`, `defState`, `claimOwner`, `overlap`, `sideBySide`; flujo `tactics`. |
| `engine/sim/lateral.js` | `LANE`: `FEINT`, `COVER`, `CUTBACK`, `WET_OFFSET`, `CONCEDE`, `PROTECT`, `SIDE_BY_SIDE`; límites por maniobra; regla A10. Reglas de cajas sin cambio (nunca solapan). |
| `engine/drivers/skills.js` | Nuevos: `biteChanceOf`, `reactSecOf`, `tacticTemperatureOf`, `riskChoiceOf`, `defenceTendencyOf` (lee `car.defence`). **Intactos**: `aiDefenceStyleOf`, `contactFactorOf`, `passSkillTerm`, `coverChanceOf`, `lateBrakeMetresOf`. |
| `engine/race.js` | **Sin cambios.** |
| `three/` | Revisar el suavizado lateral para movimientos de 0,5 s. Opcional: rótulo de táctica en el HUD desde `snapshot.tactic` (`react-intl`, RNF-08). |

### 6.1 Claves de datos nuevas (RNF-07)

Todas con `status` (`pending` / `measured`), fuente y esquema (`additionalProperties: false`, `required`).

| Clave | Fichero | Esquema | Estado | Paquete |
|---|---|---|---|---|
| `duel.tactics.features.*` (banderas) | `race-physics.json` | `engine/packs/schema/race-physics.schema.json` → `duel.tactics.features` | — | OVT-0 |
| `duel.tactics.eras[]{from, to, allowed[], oneMoveRule, returnWidthFrom, brakeMoveFrom, preRuleWeave, preRuleSlack, teamSwapAllowed, pullOut{minSec,maxSec}, stepScaleFactor}` | `race-physics.json` | `duel.tactics.eras` | pending | OVT-0 (esqueleto), 1-3 |
| `duel.tactics.claim{mirrorShare, outsideAhead, sigma[era]}` | `race-physics.json` | `duel.tactics.claim` | pending | OVT-1 |
| `duel.tactics.overlapOffset[clase][era]` | `race-physics.json` | `duel.tactics.overlapOffset` | measured (script) | OVT-1 |
| `duel.tactics.sbs{apexGainLengths, resolveLengths, maxCorners}` | `race-physics.json` | `duel.tactics.sbs` | pending | OVT-1 |
| `duel.tactics.costs.*` | `race-physics.json` | `duel.tactics.costs` | pending | OVT-1 (dive, outside, sideBySide, abort), OVT-2 (cover, protect), OVT-3 (debris) |
| `duel.tactics.contact{shape, norm[era]}` | `race-physics.json` | `duel.tactics.contact` | pending | OVT-1 |
| `lateral.tactics.{pullOut,feint,cover,cutback}.{maxRate,maxAccel}` | `race-physics.json` | `lateral.tactics` | pending | OVT-1 |
| `wake.{halfWidth, fade, shareNorm[era], eras[]{from,to,shape,source}}` | `race-physics.json` (bloque `wake` existente) | `wake` | pending / measured | OVT-1 |
| `wake.thermal{gainC, wearShare}` | `race-physics.json` | `wake.thermal` | pending | OVT-3 |
| `duel.tactics.defence{reactSec, showMetres, earlyCoverM, lateCoverSec, concedeLengths, concedePace, brakeMoveContact, squeezeMaxKmh, mirror{spray}}` | `race-physics.json` | `duel.tactics.defence` | pending | OVT-2 |
| `duel.tactics.repass{minStraightM, exitWeight}` | `race-physics.json` | `duel.tactics.repass` | pending | OVT-2 |
| `duel.tactics.attack{m[táctica], skipRatio, towMinCloseKmh, tauWake, abortOverlap, dummy{minSec, showMetres, holdSec, biteBase, bite{def,memory,agg}}, opportunist{slowShare, offWidths}, cutback{minExitGainKmh}, pressure{backOffC, coolGapSec}}` | `race-physics.json` | `duel.tactics.attack` | pending | OVT-3 |
| `offLine{trend, rubberWet, dryingPenalty}` | `race-weather.json` (bloque `offLine` existente) | su esquema | pending | OVT-3 |
| `effects.tactics.*` | `driver-attributes.json` | `driver-attributes.schema.json` | pending | OVT-2/3 |
| Borrar `duel.racecraft` y `duel.switchback.racecraft` (muertas: sin lector) | `race-sim.json` | quitar de `required` y `properties` en `race-sim.schema.json` (l. ≈ 332, 378, 589, 605) | — | OVT-0 |

La probabilidad del duelo sigue en `race-sim.json duel` (la lee `race.js`); la geometría del duelo en
`race-physics.json duel.geometry`; todo lo táctico nuevo en `race-physics.json duel.tactics`. Nada táctico en
`race-sim.json`.

**Determinismo (RF-SIM-15, RNF-05).** Flujo nuevo `${seed}::step::tactics`; nada nuevo en `::step::duels`. Tests:
igualdad byte a byte por trozos de 0,25 s / 37,5 s; órdenes de riesgo y defensa cambiadas a mitad; narración on/off
idéntica con tácticas activas.

**Coste (RNF-01).** Medido como (a) un contador de llamadas tácticas por paso (determinista, test con tope) y (b)
mediana de 5 ejecuciones de 22 coches × 70 vueltas frente a una línea base escrita en §10 (OVT-0). Objetivo +≤ 10 % de
la mediana; el test `stepRace.test.js` < 4000 ms se mantiene.

**Modo rápido (SRS 4.2).** No cambia (golden).

**Eras (SRS 6.2).** El planificador filtra por `duel.tactics.eras`. El test de "nada fuera de su era" añade: ningún
`drs` en 1976-2010 ni 2026; ninguna `ENERGY_*` antes de 2009 ni en 2010; ningún `brakeMove` sin sanción posible desde
2017; ningún `swap` explícito 2002-2010.

---

## 7. Pruebas y criterios de aceptación

### 7.1 Arnés de escenarios (OVT-0) y escenarios

`engine/sim/simTestKit.js` solo da un fin de semana completo. OVT-0 añade `engine/sim/scenarioKit.js`*: crea una
carrera por pasos (`createStepRace` sobre `fromQuickRace` de un fin de semana real del pack) y, antes de correr,
coloca N coches (2-3) en `tau` y huecos dados en una vuelta dada, con ritmo esperado, neumático, `tyreC`, `soc` y agua
sobrescribibles; el resto del campo se retira (`active = 0`) o se aparca a > 1 vuelta. Cada ejecución cubre 1-3 vueltas.
Escenarios versionados en `engine/sim/__scenarios__/*.json` con su ID de catálogo. Presupuesto: todos juntos < 60 s en
Jest (64 semillas × ventana corta).

Cada criterio es **condicional a que haya pase** ("de los pases que ocurren, X % son…") y va con una **tasa de
intentos y pases** que no puede superar la de la carrera completa calibrada en ese circuito y era (el arnés no puede
fabricar más pases que el juego), y, desde 2023, la de OpenF1 `/v1/overtakes` para ese GP.

| Escenario | Montaje | Criterio | Paquete |
|---|---|---|---|
| S0 Arnés | 2 coches, Baréin 2024 | Determinista; mismo resultado que la carrera completa en el tramo sin tácticas | OVT-0 |
| S1 Rebufo Albert Park 2010 (`v1-08`) | Atacante +0,6 s/vuelta, recta principal | Salida dentro de ±0,3 s de `pullOutSecOf`; de los pases, lado = interior de T1 ≥ 60 %; tasa por vuelta ≤ la de carrera completa (puede ser 0 pases en muchas semillas: es lo real, `v1-13`) | OVT-3 |
| S2 Horquilla T14 Shanghái 2018 (`v2-16`) | Atacante gomas nuevas | De los pases, mayoría por dentro; lunges desde > 1,5 largos solo con `tyreΔ ≥ 0,8`; lunges con < 30 % al giro: 0 pases | OVT-1 (geometría) / OVT-3 (lunge) |
| S3 Amago Monza 2017 (`v3-m20`) | Defensor `def` z −1 frente a z +1 | Amago presente; muerde z −1 ≥ 2× z +1; nunca dos maniobras (desde 1994); pull-out 2 m ≤ 0,7 s | OVT-3 |
| S4 130R Suzuka 2005 (`v2-04`) | Atacante en rebufo | Existen pases por fuera, solo con ≥ 50 % de solape 0,5 s antes del giro, y < 1 % de los intentos allí | OVT-3 |
| S5 T1-T2 Montreal 2014 (`v3-m01`) | Par de signo contrario | De los pases en el par, existen `CROSSOVER`; reclamo resuelto en N+1 | OVT-3 |
| S6 Contraataque COTA 2021 (`v3-71-m9`) + variante horquilla-recta | Pase en T12; variante con recta detrás | Contraataques ≥ 2× con N+1 al otro lado; `PROTECT_EXIT` los reduce ≥ 30 %; en la variante, D8b ocurre y crece con los metros de más | OVT-2 |
| S7 Tercer coche Hungría 2022 (`v3-71-m13`) | Dos en `SIDE_BY_SIDE` + perseguidor | Nunca tres en paralelo si no caben; el tercero ataca solo si hueco < pérdida combinada | OVT-3 |
| S8 Doblado Spa 2000 (`v2-01`) | Doblado en Kemmel | De los pases, lado contrario al del defensor ≥ 70 % | OVT-3 |
| S9 Mojado Interlagos 2016 (`v2-07`) + secándose China 2010 | Agua estancada / pista secándose | Estancada: seguidor desplazado ≥ 1 ancho la mayor parte del tiempo a < 1,5 s; secándose: seguidores en la trazada y menos intentos por fuera que en seco | OVT-3 |
| S10 Error delante (`v1-15`, `v1-01`) | Error forzado (fuera ≥ 1 ancho / pequeño) | Fuera ≥ 1 ancho: pase por carril libre sin tirada nueva, 0 solapes; pequeño: el seguidor pierde tiempo y no pasa | OVT-3 |
| S11 Tren de DRS Barcelona 2023 | Tres coches a < 1 s | Pases por vuelta muy por debajo del caso de dos coches | OVT-3 |
| S12 Eras | 1988, 2008, 2012, 2019, 2024, 2026 | Ninguna táctica fuera de su era | OVT-1 (estela, DRS), OVT-2 (defensa), OVT-3 (ataque) |
| S13 Geometría `claimOwner` | Solapes sintéticos | Dueño según espejo / delante en el vértice; tirada `u < p'` ⇔ `ovAch ≥ claimOverlap` | OVT-1 |
| S14 Defensa con energía (2014) | Atacante con `close` justo | D11 baja `close` y `soc` del defensor; ninguna en 2010 | OVT-2 |

### 7.2 Bancos que no pueden empeorar

| Medida | Aceptación |
|---|---|
| `engine/raceGolden.test.js` | Verde sin regenerar, en todos los paquetes |
| Pases por carrera / rápido (`equivalence.test.js`) y por coche-vuelta (`duelGeometry.test.js`) | En [0,8, 1,25] tras la recalibración de cada paquete, ampliado a 3 tipos de circuito (potencia: Monza; urbano: Mónaco o Singapur; equilibrado: Baréin) × 3 eras (2005, 2012, 2024) |
| Por bandera on/off | Pases por vuelta ±10 %; pases y accidentes por carrera ±5 % para las palancas de §4.8 |
| Cuota invertida / f1db | En la banda actual hasta conocer la dispersión entre semillas (OVT-0); estrechar solo con intervalo de confianza calculado |
| Toques step / quick y abandonos por choque step / f1db (`measureIncidents.js --mode step`) | Banda actual (`step < 2·quick + 6`); abandonos ±25 % de f1db por era |
| `orderWatch.test.js` | 0 vuelcos sin causa; p95 ≤ 3; deshecho < 0,1441 |
| `lateral*.test.js` | 0 solapes; ≥ 0,3 m en el 99 %, también a los ritmos de maniobra |
| SIM-C2 Shanghái | ≥ 50 % de pases DRS antes del tablero de 100 m; lado a lado ≥ 1,5 s en ≥ 80 % (objetivo 85 %, VIEW-09) |
| "Una maniobra" | De las transiciones de `defState` registradas por frenada: 0 frenadas con dos cambios de dirección del defensor desde 1994 (en 1976-1993 solo con `preRuleWeave`) |
| Reparto de tácticas | Todas presentes en el banco 2014-2024; ninguna > 60 % |
| RNF-01 | Contador de llamadas con tope; mediana de 5 ≤ +10 %; < 4000 ms |
| Determinismo | Byte a byte; órdenes a mitad; narración on/off |

**Criterio 7.2 (`scripts/validateSeasons.js`).** Pasa por `career.simulateWeekend` → `createWeekendRace` → `race.js
createRace` (modo rápido); el modo por pasos no corre ahí. Mientras el golden no cambie, este trabajo no puede mover el
7.2 y **no** se ejecuta como puerta. Solo si algún paquete cambiase el golden (no debería), se ejecuta `--full` y se
exige ≥ 35/38 y Spearman ≥ línea base − 0,005. En su lugar, el banco del modo por pasos: `measureIncidents.js --mode
step --seasons 1`, `measurePasses.js --mode step --years 2005,2012,2024` y los bancos de `duelGeometry`/`equivalence`.

### 7.3 Línea base (OVT-0)

En `HEAD` y escrita en §10 con fecha: pases/carrera step/quick (128 carreras), pases por coche-vuelta, cuota invertida
con su dispersión entre semillas (media, desviación, IC 95 %), toques step/quick, abandonos por choque step frente a
f1db por era, `orderWatch`, VIEW-09, frecuencia de `success` sin derecho geométrico (`alongside = false`), mediana de 5
ejecuciones de 22 × 70.

---

## 8. Paquetes de implementación (en orden)

### OVT-0 — Arnés, línea base y andamiaje

Requisitos: RF-SIM-07, RF-SIM-15, RNF-05, RNF-07, RNF-11, SRS 4.2.
`scenarioKit.js` y S0; `tactics.js` con `tacticsSetup` y el flujo `::step::tactics` (sin decisiones aún); bloque
`duel.tactics` con `features` (todo `false`) y `eras` esqueleto en datos y esquema; borrar `racecraft` muertas; test
golden como puerta; test de narración on/off; línea base §7.3.

### OVT-1 — Geometría que decide

Requisitos: RF-SIM-01, RF-SIM-06, RF-SIM-07, RF-SIM-08, RF-SIM-09, RF-SIM-15, RF-3D-04, RNF-05, RNF-07, SRS 4.2.
`trackTables` (`next`, `kind`, `brakeDrop`, `passable`, `straightAfterM`); límites laterales por maniobra; estela por
lado renormalizada; resolución en dos etapas con `claimOwner` y `overlapOffset`; `SIDE_BY_SIDE` con costes; `h` de
contacto; recalibración de `stepScale`. Tests S2 (parte geométrica), S12 (estela/DRS), S13, bandas.

### OVT-2 — Defensor (fuente única de la cobertura)

Requisitos: RF-SIM-05, RF-SIM-07, RF-SIM-10, RF-SIM-11, RF-CMD-01, RF-STF-02, RNF-05, RNF-07.
`defState`, lectura con búfer, `COVER_*` con coste, `HOLD`, `CONCEDE`, `SQUEEZE`, `BRAKE_LATE`, `PROTECT_EXIT`,
D8/D8b, D10 por era, D11, reglas por era (incluido `preRuleWeave`), espejo con spray; recalibración. Tests S6, S12
(defensa), S14, "una maniobra", `orderWatch`.

### OVT-3 — Planificador del atacante

Requisitos: RF-SIM-05, RF-SIM-06, RF-SIM-07, RF-SIM-08, RF-SIM-11, RF-SIM-13, RF-CMD-01, RF-CMD-03, RNF-01, RNF-05,
RNF-07, RNF-08.
`planAttack` (A1-A15), `pullOutSecOf` con DRS de los dos, transferencia de peso medida, memoria por pareja, amago,
`POUNCE`, `CUTBACK`, `ABORT` por fase, A10 como regla de carriles, presión que mueve errores y ciclo térmico,
`WET_LINE` con signo, spray del atacante, `ENERGY_PLAN`, IA de riesgo normalizada, radio y `snapshot.tactic`;
recalibración. Tests S1, S2 (lunge), S3, S4, S5, S7-S11, S12 (ataque), reparto, RNF-01.

### OVT-4 — Salida y vuelta 1 (aplazado, fuera de la v1)

§5.13. No se implementa en esta tanda.

Cada paquete se cierra con: suite del Manager en verde (`CI=true npx react-scripts test --watchAll=false
--testPathPattern overcutManager`), `npm run build`, golden sin regenerar, recalibración escrita en el `$comment`, fila
en §10 y commit que cite los requisitos.

---

## 9. Contradicciones con el SRS y enmiendas propuestas

1. **RF-SIM-07** dice "duelo en curva". Enmienda (amplía la de F1M24-CHINA §4.2): *"Adelantamiento como duelo en una
   curva, en una recta (rebufo, DRS o modo adelantamiento), en un par de curvas o en una pelea de varias curvas, con
   ejecución tirada y resultado por la geometría (solape al vértice según las guías de la FIA), una sola maniobra del
   defensor según la era, amago, contraataque, re-pase en la recta siguiente e histéresis."*
2. **SRS 4.2**. Enmienda: *"la equivalencia se exige en tiempos por vuelta (±2 %) y en pases y toques por carrera
   (bandas de `equivalence.test.js`); la forma de los pases (tipo, lugar, quién) es propia del modo por pasos."*
3. **RF-CMD-01**: estilo de ataque *"esperar / presionar / atacar"* para el jugador (S), mapeado a `skipRatio` y
   `overtakeRisk`. Las órdenes de energía de RF-CMD-01 alimentan D11/A15.
4. **Tabla 6.2**: columna "Defensa" (§2) y años de cada sanción, pendientes de verificar contra el CDI de cada año;
   1976-1993 con zigzag tolerado; órdenes de equipo 2002-2010.
5. **Criterio 7.2**: añadir *"pases netos por carrera y abandonos por choque dentro de ±25 % de f1db por era, medidos
   también en el modo por pasos"*: hoy el 7.2 solo ejerce el modo rápido.
6. **RF-SIM-06**: el aire sucio por era del SRS ("alto en 2017-2021") es una sola fila 1977-2021 en `race-eras.json`;
   proponer filas 1977-82 y 1998-2008 cuando se pueda regenerar el golden y el 7.2 en una tanda dedicada.

## 10. Estado

| Paquete | Estado | Notas |
|---|---|---|
| OVT-0 | Hecho (05/12/2026) | `engine/sim/tactics.js` (`TACTIC`, `DEF_STATE`, `tacticsSetup`, `latRingPush`, `latAgo`, `featureOn`, `tacticsEraOf`), flujo `${seed}::step::tactics` en `stepRace.js` (último de `sim.streams`; `sim.tac`; `latRingPush` solo con alguna bandera), `race-physics.json duel.tactics` (`features` 13 banderas a `false`, `eras` 1976-1993 / 1994-2001 / 2002-2008 / 2009 / 2010 / 2011 / 2012-2016 / 2017-2021 / 2022-2025 / 2026, `defence.reactSecMax` 0,6) con esquema; borradas `race-sim.json duel.racecraft` y `duel.switchback.racecraft`; `engine/sim/scenarioKit.js` + `__scenarios__/s0-harness.json`; `tactics.scaffold.test.js` (hash de 5 carreras completas escrito en `44dfb34c` antes de tocar nada, `__fixtures__/stepRace.tactics-off.hash.json`; narración on/off con banderas apagadas y encendidas; 64 semillas de S0 en ≈ 8 s); `scripts/measureOvertakeBaseline.js`. Golden sin regenerar. Catálogo de maniobras: la salida de los agentes no está disponible como texto (solo fotogramas), así que no se versiona `overtake-catalogue.md` |
| OVT-1 | Hecho (05/12/2026) | `engine/sim/trackTables.js` (por zona: `kind`, `apexKmh`, `apexTau`, `brakeDrop`, `brakeM`, `passable`, `straightAfterM`, `next{corner, sign, metres, apexBand, lengthM, lengthSec, pair}`; `apexes` por vuelta; `kappaBin`), `engine/sim/tactics.js` (`executionOverlap`, `claimOwner`, `lateMetresFor`, `lockMetresOf`, `contactShape`, `sideBySideStep`, `circuitClassOf`, `tacticsBlockOf`), `engine/sim/duel.js` (`twoStageOf`, `claimMult`, `defenceExitStep` con el juicio en el vértice y la salida, `SIDE_BY_SIDE` con `ROLE.SIDE_BY_SIDE`, severidad del toque en el flujo tactics), `engine/sim/lateral.js` (`LANE` FEINT/COVER/CUTBACK/SIDE_BY_SIDE, `maneuverSetup` con el agarre que queda en curva, prioridad del de dentro en curva lenta), `engine/sim/stepRace.js` (`airEffect(…, dLat)`, `wakeSideShare`, forma de la era del aire sucio, `tcDelay` como levantada, `ovtSetup`), datos y esquema (§6.1), `scripts/measureOverlap.js`, `tactics.geometry.test.js`, `__scenarios__/s2-shanghai-hairpin.json`. Las cinco banderas a `true`. Cifras en §10.2 |
| OVT-2 | Hecho (05/12/2026) | `engine/sim/tactics.js` (`defenceStep`, `coverFor`, `earlyShareOf`, `reactSecOf`, `shownSideOf`, `switchbackFactorOf`; memoria `def*`, `coverSide`, `protectUntil`, `repassUntil`, `moveStats`), `engine/sim/duel.js` (cobertura desde la decisión con la renormalización por intento, `duelChance` con `energyDefend`, `swap` filtrado por era, sin apretón entre compañeros ni con un defensor que cede, `exitTactics` con D9 y D8b, contraataque por la curva siguiente, toque de una maniobra en la frenada y del zigzag), `engine/sim/stepRace.js` (`DEFENCE_OPS`, `energyDefendOf`), `engine/sim/lateral.js` (carril `COVER`), datos `duel.tactics.defence`, `duel.tactics.repass`, `costs.{coverLate, coverEarly, protect, dive.perLateM}`, `contact.shape.conceded`, `eras[1976-1993].preRuleWeave` 0,05, con esquema; `tactics.defence.test.js`. Banderas `defender`, `repass`, `energyDefend` a `true`. Cifras en §10.3 |
| Estela física | Encendida, calibración a medias (05/12/2026) | §5.4.1: `engine/sim/wakePhysics.js`, `wake.physics` con esquema, bandera `physicalWake` a `true`, `wakePhysics.test.js`; línea exterior (`trackTables` `turnRad`, `claim.outsideShare`). Cifras y pendientes en §10.4 |
| OVT-3 | En curso (08/12/2026): A2 en la carretera y movimiento suave hechos | `tactics.js diveStep`/`diveChanceOf`/`DIVE_REASONS`, `duel.js upgradeDive`/`supersedeClaim`/`openDuel late`, `lateral.js smoothSetup`/`smoothTarget`/`neighbourTargets`, `fightMetrics.js`, `raceClock.js easedLateral`, datos `duel.tactics.attack.dive` y `lateral.smooth`, banderas `attackPlanner` y `smoothLateral` a `true`. Cifras en §10.7. Resto de A1-A15 pendiente |
| OVT-4 | Aplazado | Fuera de la v1 |

### 10.1 Línea base (§7.3), medida el 05/12/2026 en `44dfb34c` + OVT-0 (idéntico byte a byte con las banderas apagadas)

Fuente: `node scripts/measureOvertakeBaseline.js` (Baréin 2024, semillas `eq1..eq128` de `equivalence.test.js`;
`orderWatch` con `gs5-1..32`; VIEW-09 con `spc1..8` en Shanghái 2024) y `node scripts/measureIncidents.js --mode step
--seasons 1`.

| Medida | Valor |
|---|---|
| Pases/carrera (sin contraataques), 128 carreras | rápido 40,39 · pasos 36,14 · cociente 0,895 (banda [0,8, 1,25]); contraataques 2,0/carrera |
| Pases por coche-vuelta | rápido 0,03818 · pasos 0,03390 (cociente 0,888; `duelGeometry` con 16 carreras: 0,865) |
| Cuota invertida (128 carreras, por carrera) | pasos media 0,1399, desv. 0,0534, IC 95 % [0,1306, 0,1491]; rápido 0,1536 (desv. 0,0506, IC [0,1449, 0,1624]); f1db 2022-2026 0,1984 → pasos/f1db 0,705 |
| Toques (contacto + abandono por choque), 128 carreras | rápido 222 · pasos 226 (banda `step < 2·quick + 6` = 450) |
| Abandonos por choque posteriores (accidente + colisión) por coche-carrera, pasos / f1db | 1976-79 1,02 · 1980-88 0,94 · 1989-93 0,98 · 1994-99 1,18 · 2000-05 0,84 · 2006-13 1,24 · 2014-21 0,92 · 2022-26 0,82 (solo colisión: 2,95 en 1976-79 con 16 carreras, 1,52 en 1980-88, 1,35 en 2006-13, 0,76 en 2022-26) |
| `orderWatch` (32 carreras) | 0 cambios sin causa; p95 por pareja en 10 vueltas 3 (máx. 5); deshecho en una vuelta 0,0442 (< 0,1441) |
| VIEW-09 Shanghái 2024 (8 carreras) | 273 pases con DRS, 152 hechos en la recta; delante antes del tablero 54,9 %; lado a lado ≥ 1,5 s en el 100 % de los hechos en la recta |
| `success` sin derecho geométrico (§5.5.4) | de 41 981 intentos registrados en curva, 4 584 ganados y 4 568 de ellos con `alongside = false` (99,7 % de los ganados, 10,9 % de los intentos); `alongside` solo en el 0,3 % de los intentos |
| RNF-01, mediana de 5 ejecuciones de 22 × 70 | 427 ms en Node con sucrase (412-516 ms); el test de Jest `stepRace.test.js` da 2 321 ms en solitario (5 013 ms con la suite completa en paralelo) |

Lectura: el 99,7 % de los pases en curva se conceden hoy sin que el atacante llegue al giro solapado ≥ `claimOverlap`;
OVT-1 (§5.5) tiene que recalibrar `stepScale` contra esa divergencia.

### 10.2 OVT-1 medido (05/12/2026)

Fuente: `node scripts/measureOverlap.js --races 128 --compare --write` (3 clases × 8 bloques, semillas `ov1..ov128`, en
Monza, Singapur (Mónaco antes de 2008) y Baréin cuando la temporada los tiene; la clase "power" no tiene circuito en 2026 y
toma la media del bloque) y las pruebas citadas.

| Medida | Antes (línea base §10.1 / banderas apagadas) | Después (OVT-1) |
|---|---|---|
| `success` sin derecho geométrico | 99,7 % de los pases en curva con `alongside = false` | 0 pases con `owner ≠ 1` en el vértice (S2 escenario, 32 semillas; S2 en carrera, 6 carreras de Shanghái 2018) |
| Pases por carrera con / sin banderas (128 carreras por celda) | 1 | 0,873-1,148 en las 23 celdas (Monza 2005 1,063, 2012 1,069, 2024 1,077; Singapur 2012 1,148, 2024 1,053; Mónaco 2005 1,064; Baréin 2005 0,973, 2012 1,130, 2024 1,042) |
| Recalibración | `race-sim.json duel.stepScale` 1,55; `eras[].stepScaleFactor` 1 | `stepScale` 1,55 sin tocar; `eras[].stepScaleFactor` 1,158 (1976-93) · 1,536 (1994-2001) · 1,481 (2002-08) · 1,512 (2009-16) · 2,264 (2017-21) · 1,568 (2022-25) · 1,674 (2026); `classes.stepScaleFactor` (nuevo) power 0,932 · street 1,213 · balanced 0,885 |
| `overlapOffset` (σ = 3 largos) | — | power 0,74-1,37 · street 0,84-1,74 · balanced 0,71-1,52 (logit) |
| `wake.shareNorm` | — | 0,906-0,931 por bloque |
| `contact.norm` (chance / severity) | — | 0,55-0,64 / 0,63-0,75 por bloque |

Decisiones de esta tanda (desviaciones de la letra de §5, ninguna contra el SRS):

- **Recta con DRS**: los intentos de STRAIGHT_PASS (SIM-C2) siguen con su tirada y sus fases propias (pullOut, alongside,
  ahead), que ya son una resolución geométrica en la recta; las dos etapas se aplican a los intentos en curva.
- **Juicio en el vértice**: `claimOwner` se evalúa sobre las cajas reales cuando el atacante cruza el vértice de la curva
  reclamada (`zone.apexTau`); a la salida, si ya no conserva `claimOverlap`, el pase no se cuenta (`unfinished`). La
  fila del registro de duelos del intento se escribe en el vértice con `owner`, `ovApex`, `inside`, `p`, `pPrime`,
  `ovAch`, `lateM`, `lock` y `cls`.
- **Factor por clase**: además del factor de era que pide §4.5 hace falta uno por clase de circuito (`classes.stepScaleFactor`):
  en un urbano la carretera no deja ponerse al lado y la geometría convierte más ejecuciones en defendidas que en un
  circuito equilibrado. Media geométrica 1 entre las tres clases. Como las ejecuciones ganadas pasan a ser más que los
  pases, el toque de una ejecución ganada se divide por el factor aplicado (`scale` de `twoStageOf`): los toques por
  intento siguen siendo los calibrados contra f1db sin tocar `stepCollision`.
- **Bloqueo**: `lockMetres` es una parte (`share` 0,3) de los metros de frenada de la zona (`brakeM`) más la frenada del
  piloto, por era; en zonas sin frenada (`brakeDrop` < 40 km/h, curvas rápidas como las de Yeda) no hay bloqueo.
- **SIDE_BY_SIDE**: los cambios de orden dentro del estado no se cuentan como pases sueltos (el cronometraje no los vería,
  igual que el `jitter` de `orderWatch.js`); al resolverse, si el atacante va delante es un pase con su evento y su
  `confirmedAt` en la siguiente línea de tiempo (passTellStep), y si no, un intento defendido.
- **Forma de la estela por era**: `wake.eras[].shape` solo reparte el aire sucio entre curvas lentas, medias y rápidas
  (renormalizado por curva); la distancia a la que se apaga queda para otra tanda.
- **Vista**: revisado `three/Race3D.js` y `components/raceClock.js`: el lateral del modo por pasos se interpola en línea
  entre instantáneas de cada paso (0,25 s) y el suavizado de 1,6/s solo afecta al rebufo inventado de la repetición del
  modo rápido; un movimiento de 0,5 s no se recorta y no hace falta cambiar nada.
- **Residuo por celda** (cierre de OVT-1, 05/12): los factores de era × clase son un ajuste de rango 1 y dejaban celdas
  con pases con / sin banderas entre 0,86 y 1,16 (Singapur 2012 1,161, que en 12 carreras sacaba la proporción pasos/rápido
  de 1,19 a 1,44). `duel.tactics.classes.cellFactor[clase][bloque]` (`status: "measured"`, `scripts/measureOverlap.js
  --compare --write --residual`, 128 carreras por celda, amortiguado 0,9) lo corrige celda a celda: 0,875 (urbano 2009-16)
  a 1,142 (urbano 2017-21); las celdas sin circuito de su clase quedan en 1.
- **Pases sin derecho en el arnés**: `scenarioKit` `counts.passWithoutRight` ya no cuenta los pases hechos en una recta
  con DRS (SIM-C2, `decided: "straight"`, delante antes de la frenada con sus propias fases) ni los reclamos anulados
  antes del vértice (`void`: parada, neutralización o abandono), que nunca se juzgaron en una curva.
- **Constantes literales**: no se ha tocado ninguna línea con literales del duelo (`holdCorner` `carWidth * 0,5` y
  `passMaxSeconds * 0,5`, `startPass` `attackMetres * 0,4`), así que siguen donde estaban.

### 10.3 OVT-2 medido (05/12/2026)

Fuente: `node scripts/measureOverlap.js --races 128 --compare --write --residual` (dos iteraciones; "con" = banderas de
OVT-1 y OVT-2, "sin" = todas apagadas) y `tactics.defence.test.js`.

| Medida | Valor |
|---|---|
| Pases por vuelta OVT-1+OVT-2 / OVT-1 (Baréin 2024, 16 carreras) | 1,049 |
| Pases con / sin banderas antes de recalibrar (128 carreras por celda) | 1,02-1,37 (2026 urbano 1,371, 2026 equilibrado 1,284, 2009-16 urbano 1,201, 2017-21 potencia 1,199) |
| Tras corregir el carril de cobertura (ver abajo) y recalibrar (con / sin, 128 carreras por celda, antes del último paso) | 0,958-1,081: todas dentro de ±10 % |
| `classes.cellFactor` escrito | 0,559 (urbano 2026) a 1,059 (urbano 2017-21); antes de OVT-2, 0,875-1,142 |
| "Una maniobra" (4 carreras × 2005, 2012, 2019, 2024) | 0 frenadas con dos cambios; 1988 solo con `preRuleWeave` |
| Cobertura | `entry.covered` = estado `COVERED` del defensor en todos los intentos con decisión; cuota de cubiertos 0,2-0,6 |

Decisiones de esta tanda (desviaciones de la letra de §5.3, ninguna contra el SRS):

- **Ventanas de decisión**: el atacante elige lado en el punto de ataque (`openDuel`, 160 m antes de la frenada), así que
  el defensor decide antes: `COVER_EARLY` cuando le quedan `earlyCoverM` hasta su frenada y `COVER_LATE` a
  `lateLeadSec` del punto de ataque del atacante. Una "maniobra en la frenada" es la que empieza con el defensor ya
  pasado su punto de frenada (rara con estas ventanas; desde 2017 solo con agresividad ≥ `brakeMove.aggressionMin`).
- **Misma masa**: la probabilidad total de cubrir es `coverChanceOf` (que sigue llamándose), repartida entre la
  ventana temprana (`earlyShare` por estilo, menos con más `defending`) y la tardía, con `CONCEDE` restado
  (`concedeShare` si el atacante es `concedePace` s/vuelta más rápido). Esa probabilidad es la `p` de la renormalización
  de `openDuel`, intento a intento.
- **Sin decisión**: un intento sin decisión para él (el atacante entra en el hueco de ataque tarde, o un intento en una
  recta con DRS antes de la ventana tardía) usa la tirada `covered` del flujo duel como antes de OVT-2.
- **Lado**: hasta OVT-3 el atacante no muestra lado a propósito; el defensor cubre el lado que lee (si lo hay) o el
  interior, y el atacante toma el contrario.
- **D8b**: no es una tirada nueva: el ganador de una tirada por dentro con recta detrás paga su vértice tardío
  (`costs.dive.perLateM` × metros de más) y el pasado puede atacarle en la zona siguiente durante `repass.holdSec`
  aunque `rePassHeld` lo impidiera; el intento es uno normal de esa zona.
- **D11**: la energía en el modo por pasos es contabilidad por vuelta (el ritmo sale del presupuesto de la vuelta), así
  que la defensa con energía entra en `duelChance` con el `defendBonus` de la era (el mismo que el modo rápido da al modo
  *deploy*) y gasta lo que la curva de despliegue da hasta la frenada (`storeKwAt`) de `en.soc` y `car.battery`.
- **D10**: la orden `swap` no se obedece en 2002-2010; la interfaz no la filtra todavía (pendiente: mensaje
  `react-intl`).
- **Carril de cobertura que no se cerraba** (corregido antes de cerrar el paquete): `defenceStep` corre antes de que los
  coches avancen, cuando `tau0` aún es `tau`, así que nunca veía al defensor cruzar la salida de su zona y el carril
  `COVER` seguía media vuelta después. En Shanghái 2024 bajaban los pases DRS en recta de 235 a 134 y el cambio de carril
  salía corto. Ahora se compara con dónde estaba el coche en el paso anterior (`coverSeenTau`); la recalibración de esta
  tabla es la de después del arreglo. Además el defensor no decide por debajo de `defence.minKmh` (parrilla, arranque)
  ni si ya está en un duelo o el atacante va saliendo en una recta con DRS.
- **Recalibración parada a propósito**: los pases responden a la mitad de un cambio de `cellFactor` (bajar p un 10 %
  quita ≈ 5 % de pases), porque parte de lo que OVT-2 añade no pasa por p (lo que cuesta cubrir, `CONCEDE`, los intentos
  del re-pase D8b). Con todas las celdas ya en la banda tras la primera iteración, no se sigue bajando la probabilidad
  en curva para compensar pases que salen de mecánicas reales.
- **Carril**: el defensor que cubre va a `blockMetres` del lado cubierto con los límites de maniobra `cover` hasta la
  salida de la zona.

### 10.4 Estela física: calibración y pendientes (05/12/2026, al cortar la tanda)

| Medida | Valor |
|---|---|
| Rebufo, Monza 2010 sin DRS, dos coches iguales | +6,9 / +8,4 / +4,8 km/h de punta a 0,15 / 0,3 / 0,6 s (antes ≈ 0) |
| Coste neto de seguir, 2023-26 (ajustado, 6 circuitos de 2024) | 0,53 s/vuelta a 0,5 s, 0,30 a 1 s; Hungaroring 1,55 / 0,85; Monza 0,00 / 0,11 |
| Coste neto, 2017-21 (con el tope 0,62, antes de bajarlo a 0,47) | 1,2-3,3 s a 0,5 s según circuito (Hungaroring 3,30, Monza 0,87) |
| Pases pasos / rápido, Baréin 2024 (32 carreras), justo tras encenderla | 0,64 (antes de recalibrar) |
| `classes.cellFactor` tras dos iteraciones (con / sin del último paso medido) | 21 de 23 celdas en ±15 %; fuera: potencia 2017-21 0,686 y urbano 1998-2008 0,748, las dos en el tope 2 del factor |

Pendiente (no hecho al cortar):
- Los topes de carga de 2017-21 (0,62 → 0,47, el «hasta 47 %» de la F1) y 1998-2008 (0,55 → 0,45) se bajaron **después**
  de la última iteración: falta otra pasada de `measureOverlap.js --compare --write --residual --gain 1.1` y revisar las
  dos celdas que estaban en el tope.
- Suite completa del Manager sin pasar con la estela física; la última batería parcial dejó en rojo las bandas de pases
  pasos/rápido (`equivalence`, `orderWatch` SIM-C3: 0,60-0,64 antes de recalibrar) y el banco de curvas PT-2/PT-C1 (se
  desplaza con cualquier cambio de carrera).
- Las pruebas de bandera ±10 % con 16 carreras (Baréin 2024, semillas `eq*`) quedan por encima de 1,1 por la dispersión
  de la semilla (§10.2): pasarlas a más carreras o a la banda por año.
- OVT-3 sin empezar.

### 10.5 "Imposible adelantar o ponerse en paralelo" (prueba manual del usuario, 06/12/2026) — a medio cerrar

Síntoma: en carrera en vivo, con su coche en ataque, mezcla rica, batería a tope y energía en la lucha, no conseguía ni
ponerse en paralelo. Reproducido (coche P10, 8 carreras, 6 vueltas): ≈ 410 s por carrera a < 0,6 s del de delante, ≈ 8 %
de intentos acabados en pase, ≈ 12 s en paralelo en total.

Causas encontradas y arregladas (sin commit de calibración final):
1. **Seguimiento "asentado" (GS-03, `stepRace.js advance`)**: el coche que seguía unos segundos al mismo coche sin duelo
   ni DRS guardaba un hueco en tiempo fijo y no ganaba nada, fuera cual fuera su lateral. Sin DRS (vueltas 1-2, toda
   temporada antes de 2011) un coche más rápido nunca podía acercarse. Ahora, con la bandera `towPullOut`, el que va a un
   ancho de coche al lado (o salido de la estela) no está "asentado".
2. **"Nadie atraviesa al de delante"**: el de detrás no podía acercarse a menos de `traffic.minGapMetres` (7,5 m, 1,53
   largos) ni yendo al lado. Ahora, al lado, puede llegar hasta la altura del otro (no pasarle sin duelo: lo decide el
   punto de ataque con el solape conseguido; `orderWatch` sigue con 0 cambios sin causa) y sin tope si tiene un pase
   pendiente sobre él.
3. **Nadie salía de la estela sin DRS**: nuevo A1 `towPullOutStep` (`tactics.js`, datos `duel.tactics.attack.tow`): en
   recta a fondo, en la estela a ≤ 1,5 largos y con el rebufo dándole ≥ 3 km/h (el `dv` de la estela física, porque las
   cajas le hacen levantar a la velocidad del de delante), sale al interior de la curva siguiente (o al otro lado).
   Excluido solo si ese coche lleva el DRS abierto para esa zona (lo hace SIM-C2). Falta: el lado debería ser relativo al
   lateral del de delante (en un tren los dos salen al mismo sitio).
4. **Ir más rápido apenas importaba**: factor `exp(claim.pace.beta·Δritmo)` en la ejecución, normalizado por era
   (`claim.pace.norm`, medido: 1,6-3,4).
5. **Los intentos fallados no se veían**: un intento defendido con solape ≥ `claim.lookMinOverlap` es un "intento visible"
   (`ckLook`): llega a su solape y solo se retira en el vértice.

Medido tras 1-3: en paralelo 674 → 8 415 pasos-par en 4 carreras de 2012 (6 vueltas); `orderWatch` 0 cambios sin causa;
pases pasos/rápido 0,92 en Baréin 2024 (antes 0,64 con la estela física sola). Rojos vistos: VIEW-09 (pase anunciado
con el atacante a la par: arreglado con el pase pendiente, sin volver a pasar la prueba) y abandonos por choque 0,64 de
f1db (< 0,75).

**Calibración a medias**: la iteración que escribió `claim.pace.norm` bajó a la vez `classes.cellFactor` (0,27-0,4 casi
todas las celdas), así que el estado guardado **corrige de más** (habrá pocos pases). Hace falta seguir con
`node scripts/measureOverlap.js --races 128 --jobs 15 --compare --write --residual --gain 1.0` hasta que con / sin quede
en ±10 % por celda (rango del factor ahora [0,2, 3]); potencia 2017-21 y urbano 1998-2008 estaban en el tope.

### 10.6 Calibración tras el arreglo de 10.5 y salida del rebufo en tren (06/12/2026)

Fuente: `node scripts/measureOverlap.js --races 128 --jobs 15 --compare --write` (una vez) y `… --residual --gain 2.0`
(cuatro veces), más `scripts/overtake/sources.js` y `pdist.js`.

- **El estado guardado no corregía de más, sino de menos**: con `claim.pace.norm` y los `cellFactor` de 34bf8fd6, 13 de 23
  celdas en ±10 % y casi todas las demás con demasiados pases (hasta 1,27 con / sin).
- **`overlapOffset` no se había vuelto a medir desde OVT-1** (el modo `--residual` no lo hace): se devolvieron los
  `cellFactor` de c712bcf6 y se midió otra vez (0,48-1,53 logit; antes 0,71-1,74).
- **Tercer coche**: con los coches más a menudo al lado los intentos casi se duplican (Baréin 2022: 323 → 569 por carrera) y
  los pases del tercer coche (`claim: 3`, una tirada sin geometría) suben de 9,6 a 16,1 por carrera, fuera del alcance del
  factor de la celda. Con `twoStage`, la tirada del tercer coche se multiplica también por `classes.cellFactor` (misma
  tirada, mismo orden; `duel.js cellFactorOf`).
- **Respuesta de los pases al factor ≈ 0,3** (parte de los pases no pasa por `p`): ganancia 2 y suelo del factor 0,05.
- **Resultado** (128 carreras por celda): 22 de 23 celdas en ±10 % con / sin. Fuera: **potencia 2017-21** (Monza 2019) en
  0,71 con el factor en el tope 3: el 22 % de sus intentos en curva ya está en `duel.max` (0,9, del modo rápido, intocable)
  y la estela física de 2017-21 recorta los intentos. Pasos / rápido en esa celda 0,89, dentro de la banda §7.2. Las
  proporciones pasos / rápido bajas de algunas celdas (0,67-0,77: equilibrado 2022, 2023-25 y 2026, urbano 1983-97 y 2026,
  potencia 1998-2008) ya lo eran con todas las banderas apagadas (el objetivo de la recalibración es con / sin, §4.5).
- **A1 en tren** (pendiente 3 de 10.5): `lateral.js towTargetOf`: quien sale del rebufo apunta a una `separation` (ancho
  más holgura, de centro a centro) de la línea del coche de delante, no al carril de ataque fijo, así que en un tren el
  tercero no se queda en la estela del segundo ya salido. Con el de delante en el centro, el carril es el de antes.
  `scripts/overtake/train.js` (tren de tres en Monza 2010): 111 pasos fuera del rebufo frente a 98 antes.

### 10.7 Peleas: dive en la carretera y movimiento suave (08/12/2026)

Petición del usuario: un coche con el morro en la rueda trasera del rival y el interior **tiene que tirarse** a la curva
(o dar una razón medible), y las peleas en paralelo deben ser fluidas, sin tirones ni zigzag. Rama `wp/ovt3-fights`.

**A2 en la carretera (`attackPlanner`).** Desde su punto de ataque hasta `dive.windowAfterBrakeM` pasada la frenada (y en
la recta previa si ya va a la par, `straightWindowM`), el seguidor con solape ≥ `dive.minOverlap` por el interior decide
una vez por frenada con `diveChanceOf` (ritmo, agresividad, adelantamiento, neumático, orden de riesgo, solape, defensor
que cubrió; tirada del flujo tactics). Si va: abre el intento ahí (`openDuel late`, sin el enfriamiento por pareja) o
**vuelve a ejecutar el intento sostenido con la misma tirada** `u` (`upgradeDive`, `tac.ckU`) con la geometría que tiene;
el éxito es solo `u < p'` y la curva la decide el vértice (`claimOwner`); sin dueño, `SIDE_BY_SIDE`. Si no va, o si
`openDuel` lo rechaza, `tac.diveLog` dice por qué (`DIVE_REASONS`: `risk`, `covered`, `yellow`, `rePassHeld`,
`claimPending`, `covering`…); nunca silencio.

**La geometría cuenta** (decisión del usuario del 08/12/2026): la ejecución del dive suma al logit de `p'`
`attack.dive.geometry.logitBase + logitPerLength · max(0, solape previsto al giro − claimOverlap)` (NV 2,0 y 4,0): con
`p` 0,05, morro en la rueda trasera ≈ 0,28, ya al lado ≈ 0,69, a la par ≈ 0,86. Ni en la vuelta 1 (OVT-4) ni sobre un
pase en recta de SIM-C2 en curso; respeta el enfriamiento por pareja (SIM-8).

| Medida | Valor |
|---|---|
| T4 de Baréin 2024, morro en la rueda trasera, 16 semillas (`tactics.dive.test.js`) | intento o razón en 16/16; curva ganada **11/16** con el planificador frente a 2/16 sin él |
| Versiones descartadas | WIP `c38c7dc5`: éxito seguro con el solape en `claimOverlap` y segunda tirada independiente (con / sin hasta 2,43; Monza 2022 133 pases frente a 55). Misma tirada sin bonificación: 0/16 tras recalibrar |
| Recalibración `classes.cellFactor` (decisión del usuario: manda la equivalencia del SRS 4.2) | `measureOverlap.js --step-quick 0.85,1.2` (objetivo con / sin = 1 acotado a pasos / rápido en [0,85, 1,2]), suelo del factor 0,005, 128 carreras por celda: pasos / rápido en [0,8, 1,25] en **22 de 23** celdas; fuera potencia 2009-16 1,44 (factor 0,06, bajando). Donde el dive pone los pases, los intentos de lejos casi desaparecen (factor 0,007 en Monza 2022) |
| RNF-01 (22 × 70, Jest en solitario) | 4 097 ms frente a 3 716 ms en `4f8bf6f4` (+10 %, el límite de §6); el tope de 4 000 ms falla con la suite en paralelo |

**Movimiento suave (`smoothLateral`, §5.4.3).** Por minuto de pelea, 12 vueltas × 4 carreras:

| | Baréin 2024 sin / con | 1988 sin / con | Monza 2022 sin / con |
|---|---|---|---|
| Zigzags | 11,6 / 1,4-1,5 | 1,1 / 1,0-1,1 | 17,0 / 5,9 |
| Giros del sitio en la carretera | 30 / 8,5 | 12,2 / 5,5 | 34 / 15 |
| Objetivos deshechos en < 1 s | 6,0 / 0,6-0,7 | 0,29 / 0,45 | 10,0 / 3,5 |
| Sacudida lateral p95 (m/s³) | 115 / 87 | 86 / 84 | 117 / 141 |

Arreglos de esta tanda sobre el WIP: la velocidad lateral contaba dos veces el arrastre del barrido de la trazada (en
1988 el WIP triplicaba los zigzags: 1,1 → 3,2); el tope «al lado, hasta la par» dejaba a dos coches **exactamente
empatados** y los dos se quedaban a 0 km/h el resto de la carrera (escenario `dive-3`; ahora `LEVEL_EPS` y un empate no
frena a nadie; en carreras completas los coches lentos son los mismos que en `4f8bf6f4`: trompos y montoneras).

Enmienda propuesta de GS-06 (`lateral.test.js`): el tope del 20 % de pares a la par en el vértice de una curva lenta
cuenta solo los pares **sin pelea** por esa curva (sin reclamo abierto, pase en curso ni `SIDE_BY_SIDE`): con el dive
el atacante llega al vértice a la par a propósito. Shanghái 2024, 4 carreras: pegados sin pelea 17,9 % (17,3 % sin el
dive); con pelea, 38 de 122 pares en el vértice.

Pendiente:
- **Monza 2022 por encima de los topes de suavidad** (zigzags 5,9 > 3, sacudida 141 > 120): en las chicanes el hueco se
  estrecha un instante y empuja al coche, que vuelve enseguida. Probado volver más despacio al sitio comprometido
  (`relaxRate` 0,3 m/s): Monza 4,6 pero Baréin peor (1,4 → 2,4); retirado. Parte de la sacudida es de la medida: se
  toma sobre el desvío de la trazada, que en una chicane barre de lado a lado. El test cubre Baréin 2024 y 1988.
- El arrastre del pit (HP-4) tiene el mismo patrón de doble cuenta en la velocidad lateral; no se toca (verificado a
  bordo, cambiaría las huellas).
- Rojos que ya estaban en `4f8bf6f4`: GS-07 (correcciones de la vista: 2024 ≈ 27, 1988 250-430 por 32 carreras), bandas
  de una sola bandera de `tactics.geometry.test.js` (`twoStage` 1,24) y `wake.shareNorm` (1,12), SIM-C2 GS-04 (solo
  ≈ 13 % de los pases con DRS hechos antes del tablero en Shanghái, también en la base) y VIEW-09. Arreglado de paso:
  SIM-4 (alongside/resolved sin start en las peleas a la par).
- Nuevos tras la recalibración, cerca de su tope: abandonos por choque 0,68 de f1db (≥ 0,75; menos intentos de lejos,
  menos toques: la palanca es la gravedad `h`, §4.6) y SIM-C2 "solo mueve donde ocurre el pase" 0,86 (≥ 0,9).
- `orderWatch`: un coche que cede a un tercero en un triple empate puede quedar detrás del que va a su lado sin duelo
  propio (2 de 32 carreras antes del arreglo del empate; en las semillas medidas, 0).
- Suite completa no ejecutada (el usuario la dispensó el 08/12/2026); pasados raceGolden, tactics.*, lateral.smooth,
  stepRace, duelGeometry, orderWatch, skills, esquemas y las huellas re-grabadas de HP-0.
- Resto de OVT-3 (amago, cruce, presión, mojado, energía, radio).

### 10.8 Trazadas naturales (25/12/2026)

Camino en el mundo, por minuto de pelea, 10 vueltas y una semilla por circuito, antes → después:

| Carrera | Pasos con > 8 m/s² de lado de más | Volantazos |
|---|---|---|
| Baréin 2024 | 56,2 → 15,4 | 22,5 → 10,4 |
| Primera de 2012 | 71,8 → 18,2 | 24,1 → 7,9 |
| Primera de 1988 | 35,5 → 10,6 | 18,8 → 7,3 |
| Monza 2008 | 44,2 → 18,4 | 26,7 → 10,0 |
| Suzuka 2018 | 64,4 → 24,7 | 31,6 → 8,8 |
| Spa 2005 | 64,5 → 22,5 | 20,5 → 6,0 |

Las peleas se conservan (6 carreras de 25 vueltas): Baréin 2024, 359 s a la par por carrera (291), 37,0 pases (35,7) y 4,7
defensas al vértice (5,5); Shanghái 2012, 758 s (782), 23,3 (24,8) y 5,0 (4,3).

Cambios en pruebas: `trackLimits.test.js` mira el borde en la estación real del coche (las muestras no están
equiespaciadas) y `insideOverlap.test.js` junta cinco salidas en vez de una.

Pendiente (el usuario dio por suficientes las pruebas el 25/12/2026; la equivalencia 4.2, `lateral.test.js` y otras no
terminaron con los valores finales y no se ha comprobado en el juego). Pruebas que pasaban antes y ahora fallan:
- `failureTraffic`: en Suzuka 2024 dos coches se solapan al rodear a un averiado; en Bakú 2024 no pasa ninguno de los seis
  (con los valores anteriores era un coche de seguridad en esa semilla; sin confirmar con los finales).
- `orderWatch` (VIEW-09): 2 pases narrados con el atacante detrás en 32 carreras (-10,4 m y -0,1 m).
- `safetyCar`: en un caso el tren no llega agrupado a IN_THIS_LAP.
- Por poco: `roadDuel` accel95 14,18 (< 14) y `lateral.smooth` Baréin, objetivos deshechos 1,59/min (≤ 1,5).
- `defects` (WP11): la muestra ya no trae ninguna bandera roja.
- `raceWorker.hudPit`: tres huellas del estado por grabar de nuevo (el movimiento cambia a propósito).

## 11. Respuesta a las revisiones (05/12)

| Hallazgo | Dónde se resuelve |
|---|---|
| Cinemática lateral insuficiente | §5.4 límites por maniobra (con la corrección de que 8-12 m/s² no llega a 0,7 s), vista revisada |
| Tirada previa que decide | §4.3, §5.5 dos etapas; `passPending` limitado |
| Salida a hueco fijo | §5.2.1 `pullOutSecOf` con inercia |
| Sin pelea de varias curvas | §5.6 `SIDE_BY_SIDE` |
| Sin re-pase en la recta | §5.8 D8b |
| Cubrir gratis | §5.7 costes; A8/A13 por comparación |
| Signo del mojado | §5.10 `offLineDelta` y S9 secándose |
| Energía | D11, A15, §5.11 |
| Trenes de DRS | §5.2.1 DRS de los dos, S11; dejar pasar aplazado |
| Coste térmico | §5.9 |
| Objetivos de compilado | §7.1 condicionales y con tasa; S4 reescrito; 0,4-0,6 retirado |
| 1976-93 demasiado estricto; D10 por era | §2, §5.3.4, D10 |
| ABORT y A10 | A14 por fase; A10 con umbral y pérdida |
| Tabla de aire sucio | §2: fuente `race-eras.json`; forma en `wake.eras` con fuente; `race-eras.json` no se toca (golden), enmienda §9.6 |
| Spray en ambos sentidos | §5.10 |
| 7.2 no ve el modo por pasos | §7.2: golden + banco del modo por pasos |
| "Cuántos" sí cambia | §4.5 recalibración por paquete y banderas |
| Dos fuentes de la cobertura | §4.1, §5.3.3 |
| Contacto frente a `stepCollision` | §4.6, §5.12, línea base §7.3 |
| Paquetes y tests mal asignados | §7.1 columna Paquete; S6 con D8/D9 en OVT-2; A10 y S10 en OVT-3 |
| Arnés inexistente | OVT-0 `scenarioKit.js` |
| `::step::start` repetido | §4.2, §5.13 `::step::launch` |
| `aiDefenceStyleOf` compartido | §4.7 intocables |
| Masa añadida | §4.8 |
| Normalización inconsistente | §4.4, §5.5 por intento y `overlapOffset` por clase × era |
| Diferimiento de `claimOwner` | §5.5.3-4 medir primero; tests obligatorios |
| `airEffect` y WP5 | §5.4 renormalizado en el bloque `wake`; firma compatible |
| Ubicación de datos | §6.1 tabla; esquema de `racecraft`; `runoff` fuera de la v1 |
| Trazabilidad | Catálogo no normativo; `brakeMove` desde 2017; columna Defensa pendiente |
| Medidas | §6 coste; §7.2 "una maniobra" por `defState`; dispersión de la cuota invertida; búfer circular; test de narración |

### 10.9 Correcciones del 25/12/2026 (RF-SIM-07, RF-SIM-09, RF-SIM-10)

Sustituye en lo que indica a la lista «Pendiente» de §10.8.

- Coche averiado: dos coches a la par ya no se bloquean detrás (`retired.zipMps`).
- Pase deshecho en pista antes de su línea de cronometraje: evento `pass-undone`, que retira el aviso (VIEW-09).
- Coche de seguridad: el tren no espera a un coche que no puede alcanzarlo en el tiempo que queda (`trainGrouped`).
- Coche parado o trompeando en la pista: es un obstáculo que se esquiva o ante el que se frena (`engine/sim/hazards.js`,
  `crash.avoid`). En 48 carreras, los coches atravesados a la vista bajan de unos 65 a 22, casi todos en el instante del trompo.
- Un coche que abandona ya no avanza dos pasos de golpe, la barrera no se estrecha en escalón (`runoffDefault.taper`),
  una salida ancha a más de 2 m del borde vuelve a pista y al volver no se arrastra la trazada anterior.

Pendiente: `failureTraffic` en Albert Park 2002 (0 de 6 pasan al averiado); regrabar las huellas `LIVE` de
`raceWorker.hudPit.test.js`; aceleración lateral de `roadDuel` en el límite (13,9–14,2 frente a 14); sin resultado
`hazards.test.js`, `raceDamage`, `defects`, `equivalence`, `orderWatch` y el resto de la batería con el código final;
sin ver en pantalla.
