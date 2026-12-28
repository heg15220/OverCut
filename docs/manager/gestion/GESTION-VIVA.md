# Gestión viva · especificación única de implementación

27/12/2026 · rama `wp/urban-rebuild`, base `eee5a0f2b` · estado: **revisado tras la crítica, sin código escrito**. Registro de cambios en §16.

Integra [01-motor](01-motor.md), [02-interfaz](02-interfaz.md), [03-llm](03-llm.md), [04-personal-real](04-personal-real.md) y [05-sistemas](05-sistemas.md). **Si un informe y este documento discrepan, manda este.** Los informes conservan pruebas, fuentes y detalle: aquí se citan como `01 §4`.

`M/` = `overcut/frontend/src/modules/overcutManager/`. Las rutas `engine/`, `components/` y `data/` cuelgan de `M/`. **[E]** = ejecutado hoy. **NV** = valor de diseño sin verificar, siempre en JSON.

Índice: 1 visión · 2 requisitos · 3 decisiones y contradicciones · 4 módulos · 5 estado y guardado · 6 API del motor · 7 sistemas · 8 contrato del LLM · 9 pantallas · 10 movimiento · 11 datos · 12 pruebas y puertas · 13 lotes · 14 recortes · 15 preguntas y riesgos · 16 registro de la crítica.

## 1. Qué vive el jugador

Hoy el jugador consulta tablas: tras cuatro GP, 9 mensajes, 0 decisiones y 0 conversaciones (`02 §0`). La meta es que **siempre haya una persona que quiere algo, un plazo y una consecuencia que se recuerda**.

### 1.1 Bucle de una temporada

| Momento | Pasos de despacho | Qué se decide | Quién habla |
| --- | --- | --- | --- |
| **Pretemporada** (desde el 1 de enero) | 2 | Mandato o acuerdo con inversores, plan de presupuesto, primeras ofertas de patrocinio, técnico pendiente | Junta o inversores, director técnico |
| **Entre dos GP** | 1 por GP | 1–3 asuntos: un hito de historia, una mesa abierta, un rumor, una pieza | Pilotos, agentes, técnicos, marcas, prensa |
| **Mitad de año** | incluido en su GP | Revisión del mandato, segunda ventana de técnicos, apertura del mercado (`marketOpen`, `engine/marketAI.js:348`) | Junta, agentes, equipos rivales |
| **Tras el último GP** | incluido | Obligaciones y condiciones se liquidan; revisión | Junta |
| **Invierno** (hasta el 31 de diciembre) | 3 | Renovar patrocinio y técnicos, reparto coche actual/siguiente, última mesa de pilotos | Todos |

Un **paso** (`tick`) es la unidad de todos los plazos de gestión. No hay otro reloj.

### 1.2 Tres hilos que se cruzan

1. **Personas.** Cada relación tiene confianza, respeto y memoria. Una promesa rota en el GP 9 reaparece como cláusula de salida en la renovación.
2. **Dinero.** Todo compromiso pesa en el plan. Cada decisión enseña coste esperado y peor caso.
3. **Relato.** Los arcos salen del estado real de la partida, no de un sorteo de tarjetas. La Crónica explica la causa de cada efecto.

### 1.3 Dos modos, un motor

Las reglas de mesa, relaciones, rumores e historias son comunes. **«Mi equipo» tiene además sistemas propios** (§7.8): propiedad y venta de participaciones, inversores como personajes, fundador, plantilla desde cero, instalaciones alquiladas y patrocinio que se pinta en el coche.

| | Equipo real | Mi equipo (`ownTeamOf`, `engine/ownTeam/state.js:17`) |
| --- | --- | --- |
| Quién juzga | Junta con mandato negociable y dos consejeros con posiciones distintas | Inversores con nombre, carácter y porcentaje; miran caja y reserva |
| Partida | Contratos y técnicos reales de la época, sus conflictos heredados | Plantilla por construir, vacantes visibles, sin historia |
| Dinero extra | Aportación a cambio de meta | Venta de participación con voto, dilución y recompra |
| Motor | El real. Se negocian precio, mejoras y pagos (SRS §6.1) | Mesa completa con fabricantes de ese año |
| Patrocinio | Cartera heredada y 3 huecos | Ídem, y el patrocinador firmado aparece en la librea sin gastar un cambio de imagen |
| Al hablar | Atrae el nombre del equipo | Atrae el proyecto: papel, autonomía. El fundador da **un argumento extra** por ventana |
| Arcos propios | Relevo en la junta, ultimátum | Seis arcos de fundación y crecimiento |
| Pantallas propias | Directiva | Inversores y propiedad, Mi equipo |
| Final | Despido y ofertas de trabajo | Quiebra, salida de inversores o venta |

## 2. Requisitos

**Cubre o amplía:** RF-CAR-03/05/06, RF-DEV-02…08, RF-STF-01…06, RF-HQ-01/02, RF-FIN-01…05, RF-INB-01/02, RF-HIS-00, RF-SIM-15, RNF-01, RNF-02, RNF-05…11. **No toca** RF-WKD, RF-SIM (salvo respetar RF-SIM-15) ni RF-CMD.

**Enmiendas propuestas.** Se aplican al SRS solo con el visto bueno del usuario; mientras tanto se citan como propuestas.

| Requisito | Enmienda |
| --- | --- |
| RF-STF-01 | Cinco puestos: director técnico, jefe de aerodinámica (desde 1979), ingeniería de carrera (jefe y segundo ingeniero, uno por coche), director deportivo («jefe de equipo» antes de 1990) y comercial, siempre ficticio. El diseñador jefe es cantera del director técnico |
| RF-CAR-03 | Invierno y pretemporada tienen fechas y pasos |
| RF-CAR-06 | Propiedad: participaciones, inversores con voto y recompra |
| RF-FIN-04 | Objetivos negociables con condiciones, plazo y contrapartida |
| RF-INB-01 | Sucesos encadenados con personajes, plazo y opción por defecto |
| **RF-INB-04** (nuevo, S) | Conversación libre opcional con intención cerrada, confirmación y equivalente completo sin modelo |
| **RF-INB-05** (nuevo, S) | Rumores nacidos de intenciones reales, con fuentes y fiabilidad mostrada |
| **RF-INB-06** (nuevo, S) | Ruedas de prensa con posturas y consecuencias |
| RNF-03 | Presupuesto propio del modelo opcional, aparte de los 60 MB por circuito |
| RNF-05 | El texto generado se guarda y no se regenera; queda fuera de la igualdad byte a byte |

## 3. Decisiones y contradicciones resueltas

### 3.1 Principios inamovibles

1. **El motor decide; el modelo habla.** Ninguna salida del modelo llega a una semilla, un importe, un contrato, una confianza, una promesa o un resultado sin pasar por un acto que el jugador ve y confirma.
2. **Una sola puerta de escritura para conversaciones:** `submitAct`, con el **acto normalizado completo**. Un botón y un texto confirmado que producen el mismo acto son indistinguibles para el motor.
3. Dinero por `postTransaction` (`engine/finance/ledger.js:125`), confianza por `adjustConfidence` (`engine/board.js:51`), coche por `applyAreaGain` (`engine/development/index.js:549`) o por parámetros del encargo. **Nunca** `finances.balance`, `board.confidence` ni `team.car` directos.
4. Cero cambios en carrera, libres y clasificación. `entrantsFor` (`engine/career.js`) conserva su forma; `staff.engineering` y `staff.operations` siguen dando un número (`career.js:330,395-396,471,505`).
5. Espectador: no existe `career.gestion` y no corre nada (`career.js:1288`). Temporada personalizada: solo relaciones, obligaciones, patrocinio y presupuesto.
6. El motor no contiene frases ni importa React, three.js ni `llm/`. **El motor nunca lee `gestion.talk` ni `gestion.log`.**
7. **El guardado es la verdad.** No se promete reconstruir una carrera desde un registro (§5.5).
8. Ninguna historia, trato o clave de azar usa `inboxId`, `serial`, número de mensajes ni quién escribió.

### 3.2 Contradicciones

| Tema | Informes | Resolución, contra el código |
| --- | --- | --- |
| Número de sucesos | 12 (`05`) o 13 (`01`) | **13** en `TEMPLATES` (`engine/events.js:41-303`) |
| Sucesos viejos y nuevos | «Catálogo aparte» (`01 §5`) o «migrar a arcos» (`05 §8`) | **Migrar.** El director sustituye a la llamada a `maybeEvent`; el flujo `event` deja de usarse. `events.js` queda solo para resolver eventos abiertos en partidas v9 |
| Tests que fijan la versión 9 | Dos (`01 §6`) | **Cuatro:** `development.test.js:330`, `drivers/form.test.js:112`, `drivers/skills.test.js:155`, `validation/seasonValidation.test.js:104` |
| Tamaño del estado | 64 KiB totales o 60 KB por temporada | **64 KiB para lo que lee el motor, limitado por número de elementos**; `talk` y `log`, con presupuesto aparte. Ver §5.4 |
| Lista de intenciones | 13 (`03`), 16 (`05`) | Una sola de 16 (§8.2) |
| Dónde vive la mesa de un piloto | `deals` nuevo o `market.talks` | `market.talks` sigue siendo la verdad de oferta, contraoferta y paciencia: lo leen `supported()` y `negotiations.test.js`. `deals[id]` añade solo cláusulas y lo averiguado; el plazo pasa a pasos dentro de `talks` (§5.1) |
| Confianza | `paddock.memory[id].trust` (±4) o `relations` (±100) | `relations` es la verdad; `memory.trust` pasa a ser proyección **sin redondear a entero** (`t/25`). Con `round`, una promesa cumplida (+10) valdría 0 en la fórmula de `askingTerms` |
| Cargos | Cuatro en código, cinco en SRS, seis en `04` | Claves `technical`, `aero`, `engineering`, `operations`, `commercial`. La carrera lee una única nota de ingeniería para los dos coches; el segundo ingeniero existe en la gestión (§7.2) |
| Paciencia y pesos visibles | Exactos o en palabras | Paciencia visible en marcas; sueldo como rango que se estrecha; pesos y límite ocultos |
| Texto del chat al recargar | Guardar lo mostrado o traducir | Se guarda texto **con marcas** y sus valores. Plantillas: clave y valores, se traducen; modelo: texto en su idioma |
| Invierno «exige ampliar el cursor» | `01 §2.3` | A medias. **[E]** Un cursor abierto en `offseason` ya pasa `currentInterval` y `needsAdvance`, porque `weekendDate` da el 31 de diciembre. Falta que `nextAction` lo mire antes de `new-season`. La pretemporada sí necesita tipo: no hay carrera previa |
| Efectos de edificios | Conectar los siete (`01` D3) | Cinco más túnel y CFD. `setupKnowledge` y `pitStopBonus` llegan a sesiones y paradas: quedan **sin conectar y fuera de la pantalla** |

### 3.3 Hallazgos nuevos de esta revisión [E]

- **`seasonBalance.test.js:34` no responde ningún suceso.** Pasa `options[0].id`, pero las opciones son textos; `resolveEvent` devuelve `null`. En 12 de 12 llamadas de una temporada. El banco de equilibrio nunca ha medido los sucesos.
- **El guardado ya roza el tope del test.** Una temporada 2024 ocupa 230,6 KiB (Haas), 238,0 (McLaren) y 241,0 (Williams), con semilla `t10`. `manager.test.js:219` exige menos de 240 con Haas: quedan 9 KiB. El límite real del servidor es 960 KiB (`CareerModeSaveService.java:26`).
- Haas 2024 con esa semilla acaba en despido tanto respondiendo a la primera opción (ronda 22) como sin responder (ronda 24). Al arreglar el test de equilibrio pueden aparecer fallos previos.

### 3.4 Defectos que se cierran, con un test cada uno

| Id | Defecto (origen) | Lote |
| --- | --- | --- |
| DF-1 | Despedir recontrata al mismo piloto al 60 % (`market.js:354-395`; `02 §3.1`) | personas |
| DF-2 | Reciclar técnicos (`market.js:457-466`) | personas |
| DF-3 | Sucesos que escriben `team.car` y no hacen nada (`events.js:118,163,240`) | mundo |
| DF-4 | Opciones que dejan saldo negativo sin avisar (`events.js:124,158,175,201,238`) | mundo |
| DF-5 | Confianza sin rastro (`events.js:141,147`) y fábrica instantánea (`:169`) | mundo |
| DF-6 | Patrocinio de suceso fuera de los huecos (`events.js:307`, `sponsors.js:32`) | negocio |
| DF-7 | Contratos de patrocinio que siguen al jefe (`offseason.js:368`) | nucleo |
| DF-8 | Promesa de papel que se cumple el último día (`events.js:344`) | nucleo + mundo |
| DF-9 | Dos techos de gasto (`development/index.js:151` frente a `finance/index.js:248`) | mi-equipo |
| DF-10 | Efectos de edificios y sanción de techo sin consumidor (`hq/index.js:143`) | mi-equipo |
| DF-11 | `investor` repetible, 45 M casi gratis (`events.js:271`) | mundo + mi-equipo |
| DF-12 | Rumores sin relación con el mercado (`paddock.js:24-65`) | mundo |
| DF-13 | Despedir sin confirmación (`Drivers.js:200`), semilla y «RF-FIN-05» visibles, contador 1,25:1 | personas, negocio, interfaz |
| DF-14 | Test de equilibrio que no responde sucesos (§3.3) | negocio |
| DF-15 | Bandeja que solo protege `kind: "event"`: una historia abierta se borra o no detiene el calendario (`inbox.js:15`, `interval.js:38`, `career.js:1482`; en interfaz, `Central.js:454`, `Inbox.js:28,50,225,239`, `Moments.js:261-280,498`, `OvercutManager.js:86`) | nucleo + interfaz |
| DF-16 | Las negociaciones no caducan en invierno ni pretemporada: `talks.untilRound` se compara con `career.round`, que allí no avanza (`market.js:161,209`) | personas |

## 4. Mapa de módulos

```text
engine/gestion/
  state clock registry conditions obligations relations deals acts matters testkit   nucleo
  index.js      registro y orden de los ganchos                                      nucleo
  dialogue/ contract packet prompt parse guard templates talker transcript chatFacts nucleo
  parties/driverTalk.js                                                              nucleo
  lanes/{personas,negocio,mundo,miEquipo}.js     lo que registra cada lote           cada lote el suyo
  clauses.js   parties/{driver,staff}.js      engine/staff/*                         personas
  budget.js    parties/{sponsor,board}.js                                            negocio
  partsChoices.js  parties/{investors,supplier}.js   engine/ownTeam/{equity,carSponsors}.js   mi-equipo
  intents.js rumours.js press.js  stories/{director,facts,effects,index}.js
  parties/{rival,media}.js                                                           mundo
llm/            adapter wllama device manifest                                       llm
components/talk/  components/scenes/  components/desk/{sections,Today,Settings}.js   interfaz
components/desk/lanes/{personas,negocio,mundo,miEquipo}.js  y sus pantallas          cada lote el suyo
```

Dependencias permitidas: `career → gestion/index → lanes → parties|stories|rumours|budget → nucleo → {market, board, finance, development, hq}`. **Nada en `engine/gestion/` importa `career.js`, `save.js` ni `offseason.js`** (evita ciclos). `components → llm` solo por el adaptador inyectado. `isStrict` se toma de `engine/history`.

**Por qué `lanes/`.** `nucleo` cablea todos los ganchos una vez y crea estos ficheros vacíos. Cada lote rellena el suyo y aparece en el juego al fusionarse, sin tocar `career.js` ni `Hub.js`. Si un registro está vacío, el gancho hace lo de hoy: sin director, `gestionBeat` llama a `maybeEvent`.

## 5. Estado y guardado

### 5.1 Forma exacta

```js
career.gestion = {
  v: 1,
  clock: { tick: 0, last: "2012:r0" },         // tick entero y monótono; last evita repetir un paso
  prefs: { realNames: true },
  relations: { [ref]: { t: 0, r: 50, m: [{ k, tick, y, d, grave? }] } },   // t −100..100, r 0..100, m ≤ 6
  obligations: [{ id, kind, to: ref, cond: Condition, from, until, held: 0, seen: 0, weight, state, src }],
  convs: { [convId]: { type, actor, cast: [ref], subject, dealId, opened, closed, turns, once: [act] } },   // lo que el motor necesita
  deals: { [id]: Deal | DriverDeal },
  dealLog: [{ id, type, actor, outcome, reason, tick, terms }],
  scars: { [ref]: { y, n, patience, A0 } },    // rupturas de la temporada: nunca vuelven a sortear nada
  clauses: { [ref]: [{ id, cond: Condition, paid, state }] },              // vivas de contratos firmados
  staff: { window: "2012:0", pools: { [post]: [Candidate] }, moves: [{ personId, post, contract, arrives, fromTeam }],
           away: { [personId]: { teamId, until } }, second: Person | null, byDriver: { [driverId]: "lead"|"second" },
           rivals: { [teamId]: { [post]: personId } } },     // solo desviaciones de la historia
  sponsors: { [dealId]: { q: 60, solvency, days: { due, done }, breach: 0, space } },
  intents: { [teamId]: [{ id, kind, target, since, stage, broken? }] },
  rumours: [{ id, claim: { subject, predicate, object }, truth, intentId, roots: [{ source, tick }], copies, reach, born, state, answer? }],
  sources: { [sourceId]: { hits, cases } },
  budget: { year, plan: { [bucket]: amount }, spent: { [bucket]: amount }, moved: 0, line: null },
  mandate: null | { year, target, extra, reserveShare, reviewRound, signed, terms },
  founder: { used: "2012:0" },                 // carta del fundador, una por ventana
  press: { last: tick, stance: { [topic]: { option, tick } } },
  parts: [{ id, designId, choice, tick, resolved }],
  arcs: { open: [{ id, arc, stage, cast, due, flags }], done: [{ arc, y, path }], cooldown: {}, tension: 0, quiet: 0 },
  log: [LogEntry],                             // informativo; el motor no lo lee
  talk: { [convId]: [Line] }                   // texto; el motor no lo lee
};

Deal       = { id, type, actor: ref, subject, teamId, opened, until, round, patience, status,
               hidden: { w, R, A0, beta, eps }, mine, theirs, known: { ranges, w: [], deadline: false, rivals: null }, tally: {} }
DriverDeal = { id, type: "driver_deal", actor, subject: driverId, teamId, opened, convId, clauses: [Clause], known, tally }
LogEntry   = { tick, conv, type, act: Act, outcome, moved?: [{ issue, to }] }
```

**Un piloto tiene una sola verdad.** `DriverDeal` no guarda ronda, paciencia, estado, ofertas, plazo ni datos ocultos: eso vive en `career.market.talks[driverId]` (`rounds`, `ask`, `last`, `counter`, `agreed`, `walked`, `untilTick`). `viewDeal(career, id)` compone ambas cosas para la interfaz.

`ref` = `driver:<id>`, `agent:<driverId>`, `staff:<id>`, `sponsor:<root>`, `team:<id>`, `supplier:<id>`, `board`, `board:<n>`, `investors`, `investor:<n>`, `media:<id>`. Agentes, consejeros, inversores, periodistas y marcas son **ficticios** (`inventPerson`, semilla `cast::<ref>`).

Los contratos de técnicos van en `career.staff[post].contract = { from, until, clauses }`. `salary` y `rating` se quedan donde están. `aero` puede ser `null`. Las participaciones van en `career.ownTeam.equity` y los edificios alquilados en `career.ownTeam.rented` (§7.8).

Todo es JSON plano, sin `undefined`, funciones ni `Date`.

### 5.2 Migración v9 → v10

`MIGRATIONS[9] = (career) => { ensureGestion(career, { from: 9 }); return career; }`. Repetible sin efectos, **sin sortear nada, sin mover dinero ni confianza**:

1. Crea el estado vacío, salvo en espectador.
2. `paddock.memory[id].trust × 25` → `relations["driver:"+id].t`.
3. `promises` con `kind: "role"` → obligación `roleEqual`. `held` y `seen` empiezan en 0: el tramo previo no se juzga. `career.promises` se conserva como lista derivada para `hasPromise` (`paddockDialogue.js`).
4. `market.talks[id].untilTick = tick + max(0, untilRound − career.round)`. `untilRound` se conserva hasta que `personas` cambie `market.js`; quien no tenga `untilTick` se convierte al leer.
5. Técnicos actuales: `real: false`, `contract.until = year + 1`; `aero: null`; `second: null`.
6. Patrocinios sin `tier`: `tier: "legacy"`, siguen pagando hasta su `until`, no ocupan hueco y no se renuevan. Todos reciben `q: 60`.
7. `hq.base = { [id]: nivel actual }` (§7.4). En «Mi equipo», `ownTeam.equity = []` y `ownTeam.rented = []`: un equipo antiguo no sabe qué alquiló y no se inventa.
8. Eventos v9 sin resolver: se siguen resolviendo con `resolveEvent`.

`validateCareer` llama a `sanitizeGestion`: recorta textos, descarta tipos, referencias, actos y marcas desconocidos, limita números y listas. Un guardado importado no es de fiar.

### 5.3 Reloj y camino directo

`tickOnce(career, key)` no hace nada si `clock.last === key`. Claves: `AAAA:r<n>`, `AAAA:w1..3`, `AAAA:p1..2`. Si hay menos de 10 días hasta el primer GP (Argentina 1977 fue el 9 de enero), los dos pasos de pretemporada se ejecutan juntos el primer día.

**Los dos caminos no pueden dar un guardado literalmente igual, y no se promete.** El interactivo escribe `career.interval` con `today`, `checkDate` y `decision` (`interval.js:23,57`), pone `date` en el mensaje (`events.js:326`) y reparte la historia día a día (`interval.js:59`). El directo no crea cursor y llama primero al suceso (`career.js:1315-1318`). `deliverHistoryEvents` solo escribe noticias, mensajes y `historical.delivered` (`history/index.js:132-153`): no cambia el mundo.

La igualdad se define con `gestionProjection(career)`:

- **Entra:** la carrera entera salvo la lista siguiente; así un campo nuevo se compara por defecto. `historical.delivered` se compara como conjunto ordenado.
- **Queda fuera:** `interval`, `inbox`, `news`, `serial`, `flags`, `paddock.history`, `gestion.talk` y `gestion.log`.

El hito se calcula en ambos **después** de `gestionAfterMarket`. Entre ese momento y `checkDate` el camino automático no cambia nada, así que el resultado coincide. La prueba compara proyecciones sin intervención del jugador.

### 5.4 Límites

Todo lo que el motor puede leer se limita **por número de elementos**, nunca por bytes. Así, un texto más largo no cambia qué recuerda la simulación.

| Lista que lee el motor | Máximo | Al pasar |
| --- | --- | --- |
| `relations` / memorias por persona | 80 / 6 | Sale la de menor `abs(t)` sin contrato ni trato vivo; empate por `ref` |
| `convs` cerradas / `deals` abiertos / `dealLog` | 24 / 12 / 24 | La más antigua |
| `obligations` activas / cerradas | 8 / 24 | Una novena no es legal |
| Rumores vivos / copias por rumor | 24 / 4 | El más antiguo ya resuelto |
| Arcos hechos / candidatos por puesto | 60 / 5 | El más antiguo |
| Cláusulas por contrato | 5 | La sexta no es legal |

| Lista que el motor no lee | Presupuesto propio | Recorte |
| --- | --- | --- |
| `talk` | 48 KiB; 24 líneas por conversación y 420 caracteres por línea | Se borran conversaciones enteras, de la más antigua a la más nueva, **solo dentro de `talk`** |
| `log` | 120 entradas | Sale la más antigua |

El resto de `career.gestion`, con todas las listas al máximo, debe ocupar ≤ 64 KiB: lo comprueba un test que las llena. El test de `manager.test.js:219` sube de 240 a **304 KiB** (240 + 64) para una temporada automática, justificado por §3.3; con `talk` y `log` llenos, ≤ 376 KiB. Esos dos límites se miden en el mundo sin packs; con el pack real de 2021, una temporada ocupa unos 386 KiB en automático y 472 KiB con equipo propio y conversaciones llenas, con topes de prueba de 400 y 488 KiB. Cinco temporadas: ≤ 712 KiB de JSON, por debajo de los 960 del servidor. Si se superan 900 KiB, el juego ofrece exportar y vaciar conversaciones.

**Prueba de longitud:** la misma partida con líneas de 1 y de 420 caracteres da la misma `gestionProjection`.

### 5.5 Qué significa repetir una partida

- **Cargar:** el guardado contiene el estado completo. Continuar desde él da lo mismo con modelo, sin modelo o en otro equipo (RF-SIM-15, RNF-05).
- **`gestion.log` no reconstruye nada.** Sirve a la Crónica y al diagnóstico. No recoge botones de otras pantallas y pierde lo antiguo.
- **Prueba de repetición:** `testkit.record(career)` envuelve durante el test las funciones públicas que mutan (conversación, patrocinio, plan, piezas, edificios, plantilla, continuar). Guarda fuera de la partida `{ clave de paso, día, función, argumentos }`. Repetir esa lista desde la partida inicial da la misma proyección. Cubre **una temporada con invierno y pretemporada**. No es una función del juego.

## 6. API del motor compartida

Firmas congeladas al cerrar el lote `nucleo`. Cambiarlas exige avisar a todos los lotes. Errores siempre `{ error: "codigo" }`, como en `market.js`.

```js
// state.js · clock.js
ensureGestion(career, { from } = {}) → gestion | null      sanitizeGestion(career)      trimGestion(career)
gestionProjection(career) → objeto comparable (§5.3)
nowTick(career) → int     tickOnce(career, key, fn) → bool     dateOf(career) → "AAAA-MM-DD"

// registry.js — sin efectos al importar; los ficheros lanes/ registran. Los tests registran lo suyo
registerParty(party)       partyOf(type)
registerMeasure(id, fn)    readMeasure(career, id, args) → number | boolean | null
registerFact(id, fn)       readFact(career, id, cast) → valor | null      // null: el arco no es candidato
registerEffect(id, fn)     applyEffect(career, effect, cast) → { ok, posted? } | { error }
registerHook(name, order, fn)     registerMatterSource(id, fn)      registerLines(family, json)

// conditions.js
checkCondition(career, cond, args) → { met: true|false|null, value, left }     // null = aún no se puede saber
validCondition(cond, year) → bool

// relations.js — única escritura de confianza personal
adjustRelation(career, ref, { trust, respect, kind, grave }) → { t, r }
relationWord(career, ref) → "broken"|"tense"|"neutral"|"cordial"|"trusted"     relationReasons(career, ref) → Reason[]
castable(career, ref) → bool            // RF-HIS-00: ver §7.2

// obligations.js
promise(career, { kind, to, cond, ticks, weight, src }) → { ok, id } | { error: "limit"|"conflict"|"invalid" }
settleObligations(career) → Settled[]      credibility(career) → 0..1      renegotiate(career, id, cond)

// deals.js — mesa común (no pilotos)
openDeal(career, { type, actor, subject }) → { ok, deal } | { error: "busy"|"closed"|"era"|"window"|"cooldown" }
viewDeal(career, id) → vista única para la interfaz, también de pilotos
scoreTerms(deal, terms) → 0..1        counterFor(career, deal, terms) → terms
closeDeal(career, id, outcome, reason)

// acts.js — LA puerta
startConversation(career, { type, actor, cast?, subject }) → { ok, convId } | { error }
legalActs(career, convId) → LegalAct[]          factsFor(career, convId) → Fact[]
normalizeAct(career, convId, raw) → Act | { error }        // orden de claves fijo, nulos fuera, números enteros
submitAct(career, convId, act) → Reaction[] | { error }    // sin «by»: el origen no llega al motor
submitActs(career, convId, acts) → { reactions, stoppedAt? }   // 1–3, en orden; se detiene en el primer cierre o error
endConversation(career, convId)

// matters.js — asuntos derivados, nunca guardados
mattersOf(career) → [{ id, kind, from: ref, title: { key, slots }, why: { key, slots },
                       due: { ticks, date }, stake: [{ key, value }], open: { section, params } }]
```

**Adaptador (`Party`).** Lo implementa cada interlocutor:

```js
{ type, family, issues: { salary: { kind: "money", min, max }, years: { kind: "years", min: 1, max: 3 }, … },
  open(career, { actor, cast, subject, stream }) → { hidden, mine, theirs, until, patience } | { error },
  legal(career, conv) → LegalAct[],    facts(career, conv) → Fact[],
  evaluate(career, deal, terms) → { accept, score, reason, expected, worst },
  counter(career, deal, terms) → terms,
  commit(career, deal, terms) → { ok, txs, obligations } | { error },
  react(career, conv, act) → Reaction[] }        // 1 o 2: cada una con su speaker
```

Tipos auxiliares:

```js
Act       = { act, topic?, option?, terms?, target?, ask? }       // completo: es lo que se registra
terms     = { salary?, bonus?, years?, role?, seat?, start?, replace?, amount?, position?, days?, notice?, space?, share?,
              clauses?: [{ id, params }] }                        // cada tipo usa los suyos; clauses ordenadas por id
target    = ref                                                   // cite_rival: a quién se cita; accept: qué oferta
LegalAct  = { act, topic?, option?, terms?, target?, needsClick, label: { key, slots }, cost?: { contacts?, money? }, moves?: true }
Fact      = { id, kind, polarity: 1|-1|0, slots: { [marca]: valor }, private?: true }   // private nunca sale del motor
Reaction  = { act, reason, speaker: ref, stance: -2..2, facts: [Fact], required: [marca], answers?: [Fact.id],
              moved: [{ issue, from, to }], outcome?: "agreed"|"broken"|"expired"|"open", settled?: [ref] }
```

**No existe el tono en el motor.** El modelo no lo etiqueta y ningún acto lo lleva. Lo que mueve la confianza son actos que se ven y se confirman: disculparse, recordar lo pactado, cumplir, romper.

**Condición**, única para objetivos, cláusulas, bonus, promesas y mandato:

```json
{ "$id": "gestion-condition", "type": "object", "additionalProperties": false,
  "required": ["measure", "op", "value", "window"],
  "properties": {
    "measure": { "enum": ["constructorsPosition","driverPosition","points","wins","podiums","beatsTeammate","beatsTeam",
                          "topTenGrid","bothFinish","mechanicalDnfs","upgradeFitted","roleHeld","seatHeld","nextUpgradeTo",
                          "activationDays","paidOnTime","cashAbove","notSoldTo","staffInPost","freeToTalk"] },
    "op": { "enum": ["<=", ">=", "=", "!="] },
    "value": { "type": ["number", "boolean", "string"] },
    "subject": { "type": ["string", "null"] },
    "window": { "type": "object", "additionalProperties": false, "required": ["kind"],
      "properties": { "kind": { "enum": ["race", "until", "share", "season-end"] },
                      "ticks": { "type": "integer", "minimum": 1 }, "round": { "type": "integer", "minimum": 1 },
                      "share": { "type": "number", "minimum": 0, "maximum": 1 } } },
    "then": { "type": "array", "items": { "$ref": "gestion-effect" } } } }
```

### 6.1 Orden de los ganchos (`engine/gestion/index.js`)

| Gancho | Sitio | Orden interno |
| --- | --- | --- |
| `gestionAfterRace(career, summary)` → `{ income, costs }` | `closeWeekend`, tras `boardAfterRace` (`career.js:1301`) y antes de `fileRaceReport` | paso → cláusulas y bonus → satisfacción y pagos → llegadas de técnicos → obligaciones → olvido de relaciones |
| `gestionAfterMarket(career, context)` | tras `openSeasonMarket` (`:1321`) | intenciones → rumores → plazos de tratos |
| `gestionBeat(career, date)` → `inboxId \| null` | interactivo: `checkDate` en `advanceInterval` (`interval.js:57`). Directo: **después** de `gestionAfterMarket`, no en `:1316` | un hito del director |
| `gestionWinterTick(career, n)` / `gestionPreseasonTick(career, n)` | cursor con tipo, o todos seguidos en `startNextSeason` | plazos (también `advanceNegotiations`) → llegadas → ofertas → hito |
| `gestionSeasonEnd(career)` | `endSeason`, en lugar de `settlePromises` (`career.js:1425`) | liquida condiciones, promesas, mandato y dividendos |
| `gestionSwitchTeam(career, oldId)` | `offseason.js:374` | cierra contratos, tratos, técnicos y plan del equipo anterior; **las relaciones viajan** |
| `gestionNewSeason(career, context)` | tras `initPaddock` (`offseason.js:408`) | ventanas, propuesta de mandato, plan, intenciones |

**Azar.** Etiquetas nuevas: `deal-person`, `deal-season`, `cast`, `story`, `story-choice`, `rumour`, `rumour-spread`, `intent`, `staff-pool`, `staff-move`, `sponsor-traits`, `parts-choice`, `media`. No se tocan las de `01 §5`. La clave usa asunto, año y paso; **nunca** número de mensajes, `serial`, `inboxId`, texto ni quién lo escribió.

### 6.2 Listas cerradas

`nucleo` las publica en `dialogue/contract.js` y en los esquemas. Añadir un valor exige cambiar plantillas, `guard` y etiquetas a la vez: se pide a `nucleo`.

**`Fact.kind` y sus marcas**

| Grupo | Valores (marcas) |
| --- | --- |
| Contrato | `contract_end`(year) · `current_terms`(salary, role) · `asked_terms`(salary, years, role) · `clause_state`(clause, races_left) · `notice_period`(weeks) · `seat_open`(seat) |
| Mercado | `rivals_interested`(count) · `rival_bid`(team, salary?) · `deadline_near`(races_left) · `alternative`(kind) |
| Rendimiento | `last_result`(position, race) · `season_form`(points, position) · `team_form`(position) · `teammate_gap`(points) · `car_rank`(position) · `reliability`(count) · `upgrade_due`(part, races_left) · `upgrade_fitted`(part) |
| Relación | `promise_active`(promise, races_left) · `promise_kept`(promise) · `promise_broken`(promise, year) · `paid_on_time` · `paid_late`(count) · `past_talk`(topic, race) |
| Negocio | `budget_left`(amount) · `forecast`(amount) · `cap_left`(amount) · `sponsor_goal`(goal, progress) · `sponsor_quality`(word) · `activation_days`(done, due) · `solvency`(word) · `mandate_target`(position) · `reserve`(amount) · `equity_share`(share) · `project_status`(project, races_left) |
| Mundo | `rumour_seen`(subject, word) · `rumour_source`(source) · `arc_state`(arc) · `next_race`(race) · `standings`(driver, position) · `season_story`(word) · `history_note`(event) |

**`Reaction.act`:** `open, counter, accept, refuse, evade, inform, warn, leave, thank, ask_back, clarify, redirect, wait`.

**`Reaction.reason`:** `salary, years, role, seat, clause, money, trust, rivals, deadline, performance, car, notice, autonomy, resources, space, exclusivity, days, image, target, patience, reserve, equity, vote, price, delivery, timing, insult, bluff, window, era, strict, satisfied, greeting, news, chat, off_topic, unclear`.

**`matter.kind`:** `talk, deal, story, press, promise_due, contract_expiring, vacancy, arrival, budget_alert, mandate, sponsor_quality, part_choice, rumour`.

**`obligation.kind`:** `roleEqual, roleFirst, seatNext, nextUpgrade, upgradeBy, freeToTalk, staffResources, autonomy, notSoldTo, activationDays, payOnTime, reserveMin`.

**Efectos.** `applyEffect` comprueba el saldo antes; una opción que no se puede pagar no es legal (DF-4). `cash` usa fracción de `seasonIncome`, nunca dólares.

| `type` | Parámetros |
| --- | --- |
| `cash` | `share` −0,1..0,1; `category` |
| `trust` / `morale` | `to: ref`, `delta` −25..15 / `driver`, `delta` −12..12 |
| `confidence` / `reputation` / `fans` | `delta` −12..8 / −5..5 / `share` −0,1..0,1 |
| `obligation` | `kind`, `to`, `cond`, `ticks`, `weight` |
| `deal` | `dealType`, `actor`, `subject`: abre una mesa |
| `design` | `designId`, `param` ∈ `cost, rounds, quality, risk, units`, `delta` |
| `areaGain` | `area`, `points` ≤ 0,6, por `applyAreaGain` |
| `rumour` | `claim`, `source`, `truth` |
| `staffMove` | `person`, `post`, `ticks` |
| `clause` | `to`, `cond`, `amount` |
| `hqDiscount` / `hqDelay` | `building`, `share` / `ticks` |
| `activation` | `dealId`, `days` |
| `academyDay` | `driver`: jornada privada, usa `academy.js` |
| `carSponsor` | `dealId`, `slot`, `on` |
| `equity` | `investor`, `share`, `kind` ∈ `sell, buyback` |
| `flag` / `arc` | `key`, `value` / `arc`, `delay` |

**Un ejemplo por tipo de conversación** (acto confirmado → reacción). `nucleo` los convierte en fixtures.

| Tipo | Acto | Reacción |
| --- | --- | --- |
| `driver_deal` | `propose {salary: 4500000, years: 2, role: "first", clauses: [{id: "performance_exit", params: {position: 3, round: 14}}]}` + `ask rivals` | `counter/salary`, `required: [salary]`, `answers: [rivals_interested(count: 1)]` |
| `driver_talk` | `remind topic: promise` | `inform/trust`, `promise_active(nextUpgrade, races_left: 2)` |
| `staff_deal` | `propose {salary, years: 3, notice: 4, clauses: [{id: "autonomy"}]}` | `counter/notice`, `notice_period(weeks)` |
| `staff_talk` | `ask topic: risk` | `inform/car`, `upgrade_due(floor, 2)` |
| `sponsor_deal` | `propose {amount, years: 2, days: 4, space: "sidepod"}` | `accept/satisfied`, `outcome: "agreed"`, efecto `carSponsor` |
| `supplier_deal` | `ask topic: spec` | `inform/delivery`, `project_status(engine, 3)` |
| `board_mandate` | `propose {position: 6, amount}` | dos: `board:1 counter/target` y `board:2 warn/reserve` |
| `investor_deal` | `propose {share: 10, amount}` | `counter/vote`, `equity_share(10)` |
| `rival_deal` | `propose {amount, clauses: [{id: "early_release"}]}` | `refuse/timing`, `deadline_near(3)` |
| `media` | `choose option: "rumour:deny"` | `thank/news`, `rumour_seen(subject, word)` |

## 7. Sistemas

Fórmulas y constantes completas en `05 §4–§8`. Aquí, lo que fija el alcance y lo que lo corrige.

### 7.1 Mesa

`S(x) = Σ wᵢ·vᵢ`; acepta si `S ≥ A(t)`; insulto bajo `R − 0,12`; paciencia de 3 a 6 rondas; contraoferta construida desde tu última oferta (`05 §4.1`). **No se aplica a pilotos**: su única nota y su contraoferta son `assessOffer` y `respondToOffer` (`market.js:140,205`).

**Lo oculto pertenece a la persona, no al intento.** `w`, `R` y `β` salen de `substream(seed, "deal-person", ref)`, como `ambitionOf` (`paddockDialogue.js:7`), y no cambian en toda la partida. `ε` sale de `("deal-season", ref, año)`. No hay contador `n`. Una ruptura o caducidad impide volver durante 2 pasos y deja una cicatriz en `scars`: −1 de paciencia y +0,05 de aspiración inicial, acumulables hasta −2 y +0,10 y vigentes esa temporada. **Romper uno mismo también cuesta** (corrige `05 §4.1`): confianza −2 la primera vez y −4 las siguientes. Salirse nunca mejora la mesa.

- **Pilotos.** `evaluate` llama a `assessOffer` (`market.js:140`). Este suma `offer.clauseValue || 0` a `base`; sin cláusulas da lo mismo que hoy. `makeOffer` acepta `clauses` validadas y `signDriver` las copia a `contract.clauses` y `market.signed`. `talks.untilTick` sustituye a `untilRound` (DF-16); durante la temporada coinciden, porque el paso y la ronda avanzan juntos. Sin `gestion` se usa la ronda.
- **Cláusulas de piloto:** variable por punto o podio, salida por rendimiento (desde 1990), opción de equipo o piloto (desde 1980), igualdad de papel, próxima mejora. Peor caso del variable ≤ 50 % del fijo y ≤ 8 % de ingresos.
- **Técnicos.** Llegan tras preaviso: 0–3 pasos hasta 1989, 1–5 en 1990–2009 y 3–10 desde 2010 (NV). Lista fija por ventana: pretemporada, mitad de año e invierno. Su equipo contraoferta una vez. Mientras, cubre un adjunto (−8, NV).
- **Patrocinio.** Fijo, bonus, años, espacio, exclusividad, días de activación, salida por imagen. El valor esperado total queda a ±5 % del actual. `Q` de 0 a 100 mueve la renovación. Los días salen de la capacidad de hospitality.
- **Preguntar** algo que aún no sabes gasta uno de los dos contactos por paso (`paddock.json market.contacts`). Repetir lo ya sabido es gratis.

**Un fichaje de piloto como partido, no como formulario.** Secuencia jugable, toda con motor:

1. **Sondeo.** Hablar con el agente antes de abrir el mercado: averigua prioridad y rivales (contactos).
2. **Oferta con cláusulas** y contraoferta con lo que se ha movido.
3. **Puja rival.** Si un equipo tiene intención en fase «conversaciones» sobre él, entra `rival_bid`. El agente lo dice, da 1 paso y admite tres salidas: igualar, cambiar de argumento (papel, salida, próxima mejora) o dejarlo. El rival usa su bolsa y puede retirarse. En estricto solo puja quien el pack hace verosímil; quien ya tiene destino real y contrato sigue cerrado (`precontract`).
4. **Traspaso** si tiene contrato: segunda mesa `rival_deal` con el jefe rival (importe, salida anticipada, cesión de joven). Las dos mesas quedan enlazadas y ninguna obliga hasta cerrar ambas.
5. **Último día.** En el paso anterior al cierre de cada ventana se muestran las mesas vivas en orden de vencimiento y cada persona acepta una sola oferta final. Lo no cerrado caduca.
6. **Firma y consecuencias:** compañero, afición, rumor y Crónica.

### 7.2 Personal real

`data/staff/people.json` con esquema de `04 §9`, sin evidencias; estas van en `people.sources.json`, que la interfaz carga aparte. La muestra pesa 96 KiB sin evidencias y 394 con ellas **[E]**.

**Solo hechos y enlaces.** Los ficheros de `data/staff/` **no admiten citas**: el esquema prohíbe `quote` y `credit` y solo acepta URL con revisión, cargo y años. Hoy la muestra lleva 103 evidencias con cita **[E]** y Wikipedia es CC BY-SA 4.0 (`04 §4`). Las citas se quedan en `docs/`.

**La muestra no se publica tal cual.** Un crédito de chasis dice quién diseñó el coche, no dónde trabajaba ese año. Adrian Newey figura en Williams hasta 1997 por la ficha del FW19. Su biografía da Williams 1991–1996 y permiso antes de McLaren ([Wikipedia](https://en.wikipedia.org/wiki/Adrian_Newey)); empezó en McLaren un 1 de agosto ([grandprix.com](https://www.grandprix.com/news/newey-joins-mclaren.html), que no fecha su salida de Williams). Recuento de hoy **[E]**: 405 cargos por chasis, 314 de ellos S; las 1.162 evidencias son de un solo sitio; en 121 tramos de 57 personas el último año de chasis va seguido de otro equipo, y 105 están marcados S. Reglas del generador:

1. `basis: "chassis"` es **V como máximo**, hasta que una segunda fuente independiente confirme el empleo ese año. Con la regla, la muestra baja de 383 a 69 cargos S, los que tienen cargo y años en texto; estos también son de una sola fuente y entran en la revisión al azar.
2. Si la persona aparece en otro equipo al año siguiente, el tramo anterior termina **un año antes** y ese año queda «en transición»: ni ocupa el puesto ni se ofrece. Lo cubre su sucesor documentado o el adjunto. Una fecha exacta curada a mano con dos fuentes manda sobre la regla.
3. **Excepción de linaje:** los cambios de nombre de una misma escudería no son traspasos (Force India → Racing Point → Aston Martin; Alfa Romeo → Kick Sauber → Audi y demás). Van en una tabla `lineage` revisada a mano.
4. **La revisión va primero, no al final:** los 121 tramos y 50 cargos al azar, antes de publicar nada. Más del 5 % de error obliga a revisar todo.
5. V se publica con la etiqueta «según el crédito del coche». NV no se publica.

**RF-HIS-00 en técnicos.** Manda esta regla:

- Las fechas salen de Wikidata completas, a `data/staff/availability.json`, con la forma de `data/driver-availability.json`. No se muestran ni se explican. Si solo se conoce el año, cuenta el 31 de diciembre anterior.
- No se ofrece ni se renueva a nadie para una temporada que no podría completar. La duración del contrato se limita a la última temporada completa.
- `closeUnavailableStaff` imita a `closeUnavailable` (`availability.js:28`): cierra en silencio ofertas, tratos y candidaturas. Quien ya trabaja para el jugador termina la temporada y el contrato no sigue.
- `castable(ref)` es falso si la fecha cae en la temporada en curso o la siguiente. Entonces no hay arco, rumor, prensa ni conversación nueva sobre esa persona. Vale también para pilotos.
- Retirada normal: cinco años tras el último cargo conocido o 70 de edad (NV), «sin equipo», sin motivo.

**Cobertura real, a la vista.** Porcentaje de equipos-temporada con una persona real en la muestra **[E]** y mínimo para publicar:

| Años | Responsable técnico | Aerodinámica | Ingeniero de carrera | Director deportivo |
| --- | --- | --- | --- | --- |
| 1976–1981 | 71 % → 75 | 8 % | 0 % | 14 % |
| 1982–1989 | 69 % → 80 | 15 % | 13 % | 17 % |
| 1990–1995 | 82 % → 90 | 26 % → 40 | 22 % | 9 % |
| 1996–2009 | 92 % → 95 | 74 % → 75 | 45 % → 55 | 41 % → 45 |
| 2010–2026 | 94 % → 95 | 55 % → 65 | 52 % → 60 | 35 % → 45 |

Al elegir temporada y en Técnicos se lee la cobertura de ese año («1994: _n_ de 14 responsables técnicos son reales; _m_ de 14 ingenieros»). Un nombre inventado lleva siempre «Ficticio». Donde no hay mínimo se dice; no se rellena para llegar. Comercial es siempre ficticio. Los porcentajes se recalculan tras aplicar las reglas 1 y 2, que pueden bajarlos.

**Dos ingenieros, uno por coche.** `staff.engineering` es el jefe de ingenieros y su nota es la única que lee la carrera, para los dos coches. `gestion.staff.second` es una persona con contrato y sueldo; `byDriver` dice quién atiende a cada piloto. La pareja influye en la confianza y la moral del piloto, en lo que cuenta en `driver_talk` y en su renovación. La interfaz dice con claridad que el ritmo de carrera depende del jefe.

**Otras reglas**

- Nota de `04 §6.2`, banda 55–82, solo con temporadas anteriores a la que se juega. Se muestra como «62 ± 9» y «Valoración del juego».
- El puesto `aero` pesa la mitad de `technical` en piezas aerodinámicas; con `aero: null` se usa `technical` y nada cambia.
- `startingStaff` busca a la persona real del equipo y año; el hueco se rellena con `real: false`. «Mi equipo» empieza con ficticios y vacantes (§7.8).
- `people.realNames = false` sustituye todos los nombres por ficticios con los mismos atributos.
- `names.js:1-8` se corrige: los inventados no imitan a nadie; los reales solo vienen del catálogo.

**Mercado de técnicos vivo.** Los rivales también contratan, pierden y contraofertan.

- **Estricto:** cada equipo sigue su historia documentada; el jugador puede adelantarse a un traspaso y el equipo afectado busca sustituto entre personas libres ese año.
- **Libre:** en cada ventana hasta 3 movimientos en toda la parrilla (NV). Nacen de `intents` con la bolsa del equipo, dejan rumor antes y noticia después, y pueden apuntar a tu gente.
- **Efecto:** su mérito ya está en `paceIndex`, así que no se suma. Solo cuenta la desviación: perder a un responsable técnico quita al próximo coche ≤ 1,0 punto (NV) por `rivalStaffShift`, y quien lo gana recibe ≤ 0,5. La suma por equipo y año queda en ±1,0.
- **Desarrollo:** al cerrar el año la nota cambia +1 hasta los 45 años si el equipo cumplió, 0 hasta los 61 y −1 desde los 62 (NV), dentro de la banda. Es una regla del juego y se rotula así.
- **Ánimo:** es la relación con el jugador. Bajo «tensa», el diseño tarda más y escucha ofertas.

### 7.3 Presupuesto y mandato

- **Partidas:** coche actual, coche siguiente, repuestos, instalaciones, pilotos, técnicos, comercial, reserva. Se asignan por `category` y `meta`; el libro no cambia.
- **Tres escenarios** P10/P50/P90 con la dispersión del equipo, sin simular carreras. Avisos: P10 negativo o techo > 92 %.
- **Techo único:** `costCapStatus`. `developmentCapLeft` pasa a delegar en él.
- **Mandato** (`05 §5.4`): meta, dinero extra, paciencia, reserva. Dos mesas al año. `setObjectives` (`board.js:72`) lee `gestion.mandate`; sin él hace lo de hoy.
- **Reunión de junta con dos voces.** Consejero deportivo (quiere resultado) y financiero (quiere reserva), ficticios. Cada propuesta recibe dos reacciones y el motor decide con sus pesos. Convencer a uno puede costar al otro.
- **Financiación:** una línea viva, hasta el 20 % de ingresos. Sustituye a `investor`.

### 7.4 Piezas y edificios

- Nueve decisiones de `05 §5.3`, aplicadas a `cost`, `rounds`, `quality`, `risk` y unidades del encargo. Ninguna escribe `team.car`. «Interpretación atrevida» solo en Libre o equipo propio.
- **Edificios sin mover el equilibrio de salida.** El efecto en I+D es la razón entre el nivel actual y `hq.base`: subir paga y dejar caer cuesta, pero un equipo recién creado diseña igual que hoy. La sanción del techo multiplica después.

### 7.5 Rumores y prensa

- `intents` sale del plan real. Nueva función pura `draftAiMarket(career, { nextReal, profiles })`, extraída de `openAiMarket` (`marketAI.js:358`), que esta pasa a usar. En estricto el plan viene del pack siguiente; en Libre, de la IA.
- `updateLeads` deja de elegir por su cuenta y publica la fase de la intención.
- Tipos: cierto, error, interesado (solo desde agentes ficticios), caducado. Seis fuentes con `a/b` en JSON. La probabilidad cuenta **raíces**, no copias (`05 §6.2`).
- Predicados: habla con, renueva, deja, ficha, lleva mejora, busca motor, busca comprador, recorta, consulta reglamentaria. Nada fuera de carrera, contratos, resultados y piezas.
- **Límite conocido:** quien abra el fichero de guardado puede leer intenciones futuras. Se acepta.

**Seis respuestas a un rumor.** Son opciones del acto `choose`, con el mismo efecto desde Mercado, desde la prensa o desde una conversación. Una respuesta por rumor (`rumour.answer`); valores NV en `rumours.json`.

| `option` | Coste | Efecto | Riesgo |
| --- | --- | --- | --- |
| `rumour:silent` | — | El alcance sigue su curso | — |
| `rumour:deny` | — | Alcance −40 % | Si era cierto y se confirma: reputación −3 y confianza −8 con quien te creyó |
| `rumour:confirm` | — | Cierra el rumor; +4 de respeto | Si está en tu mesa, la otra parte sube su aspiración 0,05 |
| `rumour:check` | 1 contacto | Añade una raíz o descarta una copia; mejora `known.rivals` | — |
| `rumour:trace` | 2 contactos | 45 % de hallar el origen; cierra esa fuente 6 pasos | Diseño −5 % 3 pasos si acusas al círculo equivocado |
| `rumour:leverage` | — | Sirve de `cite_rival` en una mesa abierta | Si es falso, cuenta como farol: confianza −12 |

**Prensa** (`media`, `press.js`). Cita antes del primer GP, del GP de casa y tras un suceso público: victoria, abandono doble, fichaje, ultimátum, rumor con alcance > 0,5. Como mucho una cada 3 pasos y siempre se puede enviar a otro, con −1 de afición. Son **tres preguntas** nacidas de hechos de la partida. Cada una ofrece 3–4 posturas o texto libre que se resuelve en una de ellas:

| Postura (`option`) | Efecto inmediato | Se recuerda |
| --- | --- | --- |
| `press:back_driver` | Confianza del piloto +6 | Si lo despides en 6 pasos: reputación −2 |
| `press:demand` | Confianza de la junta +2; moral del piloto −3 | Si mejora en 3 pasos: +4 de respeto |
| `press:take_blame` | Moral del equipo +2; junta −2 | — |
| `press:target` | Afición +1 % y meta pública | Se juzga en su fecha como promesa a `media` |
| `press:deflect` | Nada | Tercera vez seguida: afición −1 % |

La postura queda en `press.stance`. Contradecirla más tarde es un hecho que un piloto, la junta o la prensa pueden sacar. Titulares y preguntas son texto del juego, con periodistas y medios ficticios.

### 7.6 Historias

- Arcos como datos (`data/stories/arcs.json`), esquema de `05 §8.1`. Cada etapa: `cast`, plazo, opciones y `default` razonable.
- Director de `05 §8.2`: 3 arcos abiertos, 2 hitos por paso, 1 parada. **Garantía:** a los 3 pasos sin hito, el cuarto lleva uno.
- **Un arco cuenta solo si se puede construir:** un test recorre el catálogo y exige que cada hecho y efecto esté registrado, que todas sus ramas terminen y que ninguna toque la carrera.
- **39 arcos** de `05 §8.3` (todos menos el 33, la votación), con estos cuatro reescritos:

| Arco | Problema | Versión que se construye |
| --- | --- | --- |
| 6 El joven aprieta | «Libre 1» cambia sesiones | «Jornada privada»: efecto `academyDay` con coste y formación en `academy.js` |
| 14 Dos filosofías | No hay confianza entre dos técnicos | Hecho `staff.clash`, derivado de sus perfiles de trabajo ficticios (`cast`). Respaldar a uno mueve la relación de cada uno **contigo** |
| 17 El mejor mecánico | `pitCrew −3` llega a las paradas | Opción «seguir igual»: `design rounds +1` en dos encargos y `hqDelay` 1 |
| 40 Fábrica prestada | `rentShare` es solo un coste inicial (`ownTeam/build.js:215`) | `ownTeam.rented`, guardado al fundar el equipo desde `foundingLevels().missing` (§7.8). Partidas anteriores: el arco no aparece |

- Entrega mínima: 24 arcos completos en los dos idiomas, con los seis de «Mi equipo». Si no se llega a 39, el informe dice cuáles faltan.
- Los 13 sucesos actuales quedan absorbidos: patrocinio → mesa; papel → 2; fuga de técnico → 11; reglamento → 16; prensa → 34; proveedor → 25; fábrica → 18; prueba de joven → 6; afición → 39 y activación; fiabilidad → 8 y 13; fuga de piloto → 4; inversor → 27 y 36; piloto descontento → 10.
- Un hito es un mensaje `kind: "story"` con `story: { id, arc, stage, cast, options, resolved }`. Se responde con botón o hablando con la persona; ambos dan el acto `choose`. `isPendingDecision(item)`, en `inbox.js`, sustituye a las tres comprobaciones de `event` en el motor y a las de la interfaz (DF-15).
- En un paso con hecho histórico `sensitive` el director no abre ni avanza nada (RF-HIS-00). El arco 7 (última temporada) usa solo edad y contrato, nunca salud.
- Estricto: ningún arco cambia inscritos, motores, calendario, reglas ni el destino de un rival.
- **Iniciativa:** los personajes abren conversación. El director y los plazos crean el asunto y la primera línea (`Reaction.act = "open"`).

### 7.7 Conversaciones de verdad

- **Hasta tres actos por mensaje.** «4,5 M por dos años, número uno, salida si no ganamos. ¿Y quién más le quiere?» da `propose` con sus cláusulas y `ask rivals`. Una sola ficha los enseña y un clic los confirma. El motor los resuelve en orden: primero la oferta, y la pregunta sale en `answers` de la misma réplica. Si uno cierra la mesa, los siguientes no se ejecutan y se dice.
- **Varias personas.** `conv.cast` admite hasta tres interlocutores y `react` devuelve una o dos reacciones con `speaker`. Cuatro formatos: junta con dos posiciones; piloto e ingeniero tras un mal GP; piloto y agente; agente y jefe rival en un traspaso. El motor decide quién habla. Con modelo, la segunda voz se redacta después de mostrar la primera; si tarda, sale de plantilla.
- **Charla con contenido.** `chatFacts(career, ref)` da hasta 6 hechos comprobados: última carrera, compañero, rivales cercanos, próximo circuito, hilo de la temporada, suceso histórico no sensible del mes y lo último que hablasteis. `small_talk` elige dos que esa persona no haya usado. No cambia el estado.
- **Preguntan ellos.** Tras una respuesta, el personaje puede devolver una pregunta (`ask_back`) sobre algo que el motor necesita: papel, fecha, motivo.
- **Memoria.** Cada réplica puede citar hasta dos recuerdos de `relations[ref].m`.
- Límite honesto: no hay conversación abierta sobre cualquier tema. Lo que el motor no sabe se reconduce.

### 7.8 Mi equipo

Motor en `engine/ownTeam/{equity,carSponsors}.js` y `parties/investors.js`. Valores NV en `data/balance/own-team.json`.

**Propiedad.** `ownTeam.equity = [{ investor, share, from, paid, vote, tick }]`.

- Tres inversores ficticios por partida según el respaldo elegido (`garagiste`, `corporate`, `manufacturer`): nombre, objetivo (rentabilidad, visibilidad, resultados) y paciencia. Hablan, recuerdan y discrepan.
- **Venta** (`investor_deal`): entre 5 y 15 % por operación, con el fundador siempre ≥ 55 %. Precio = `share × ingresos de temporada × (0,8 + 0,4·reputación/100)`, negociable ±15 %. Coste: su parte de `ambition-reward` y de `merchandising`, apuntada como gasto `equity-dividend` junto al ingreso completo, y un voto.
- **Voto:** el inversor elige un asunto al firmar (color, concepto del coche, segundo piloto). Cuando llega ese asunto, aprueba o pide algo a cambio. Ignorarlo: −6 de confianza.
- **Dilución:** la siguiente venta reduce a todos en proporción. La pantalla enseña antes y después, y lo que se deja de cobrar en P50.
- **Recompra:** desde la temporada siguiente, a `pagado × (1,15 + 0,10·años)`. Puede negarse si el equipo va bien.
- Una venta por temporada; cuenta como línea de financiación.

**Fundador.** Los seis perfiles existen (`own-team.json founders`: `driver`, `engineer`, `business`, `heir`, `mechanic`, `promoter`). Cada uno añade **un acto legal** `choose founder:<id>` por ventana, en una mesa afín: piloto con pilotos, ingeniero con técnicos, empresario con patrocinadores, heredero con inversores, mecánico con motoristas y promotor con marcas y prensa. Suma 0,06 a la nota de ese trato, o a `clauseValue` si es un piloto; se ve antes de usarlo y no toca ninguna valoración.

**Plantilla desde cero.** El equipo empieza con los cuatro puestos actuales en manos de ficticios, aerodinámica y segundo ingeniero vacantes. Los técnicos reales miran el proyecto: autonomía, medios, participación simbólica. Un guion de tres pasos en la primera pretemporada enseña a fichar al primero, sin obligar. El arco 35 recuerda quién fue.

**Instalaciones alquiladas.** `ownTeam.rented = [{ id, levels, until }]`, desde `foundingLevels().missing` al fundar. Comprar, renovar o compartir sale en el arco 40 y en Instalaciones.

**Un patrocinador firmado se pinta en el coche.** Hoy `brand.sponsors` es decoración, separada de los contratos (`components/ownTeam/Sections.js`), y cambiarla en temporada gasta uno de los 3 cambios de imagen (`ownTeam/rebrand.js:75-81`).

```js
placeSponsor(career, dealId, slot) → { ok } | { error: "not-own"|"deal"|"slot"|"taken" }     removeSponsor(career, dealId)
```

- Sustituye `team.brand` por un objeto nuevo, porque las cachés comparan identidad (`rebrand.js:7`). Añade `{ slot, name, color, dealId }` y `normalizeBrand` conserva `dealId`.
- **No pasa por `rebrandTeam`:** no cuesta, no pierde afición y no resta de `midSeasonLimit`. Solo vale para un contrato vivo que haya comprado ese `space`.
- El Estudio muestra esos espacios bloqueados con el nombre del contrato; `rebrandTeam` no los puede mover ni borrar. Un adorno que ocupaba el espacio se retira.
- Al vencer o romperse el contrato se libera. Test: firmar a mitad de año con 0 cambios restantes pinta el coche y deja `midSeasonLeft` igual.

## 8. Contrato del LLM

### 8.1 Un turno

```text
texto (≤ 400) → parse.js → understand() → cruce → [ficha y clic si cambia algo] → submitActs → Reaction[]
             → speak() → guard.js → (1 reintento) → plantilla si falla → se guarda → se muestra
```

`talker.js` es puro y asíncrono. Recibe el adaptador; el de plantillas viene de serie.

```js
createTalker({ adapter = templateAdapter, lang }) → {
  interpret(career, convId, text, { signal }) → { status: "ready"|"confirm"|"choose"|"unclear"|"unavailable", acts?, alternatives? },
  phrase(career, convId, reactions, { signal, onToken }) → Line[] }
adapter = { id, version, status(), load({ onProgress, signal }), understand(prompt, grammar, { signal }) → object|null,
            speak(prompt, grammar, { signal, onToken }) → { text, finished }|null, countTokens(text), unload(), remove() }
```

`interpret` y `phrase` **no modifican** la partida. La línea se guarda con `act(c => appendLine(c, convId, line))`. Si el jugador cierra o avanza mientras se genera, se cancela y queda la plantilla.

### 8.2 Actos y tipos de conversación

**Actos (16):** `propose, ask, accept, reject, choose, promise, ultimatum, cite_rival, apologise, remind, thank, pause, walk, small_talk, unclear, off_topic`.

**Regla del clic.** Necesita ficha y clic todo acto que obliga, cuesta o mueve una relación: `propose, accept, reject, choose, promise, ultimatum, cite_rival, walk, apologise, remind`, y `ask` cuando gasta un contacto. **No cambian el estado, salvo contadores de turno:** `thank, pause, small_talk, unclear, off_topic` y `ask` gratis. Así, un error del modelo sin clic no mueve nada. `apologise` y `remind` valen una vez por conversación (`convs.once`). Conceder e intercambiar no son actos: el motor los deduce comparando propuestas.

| Tipo | Interlocutores | `topic` de `ask` | Fragmentos | Cláusulas y opciones |
| --- | --- | --- | --- | --- |
| `driver_deal` | piloto o agente, y jefe rival en un traspaso | terms, priorities, rivals, deadline, reason | salary, bonus, years | performance_exit, option, equal_role, next_upgrade, per_result |
| `driver_talk` | piloto propio, y su ingeniero | mood, car, teammate, promise, future | years | equal_role, next_upgrade, upgrade_by, free_to_talk |
| `staff_deal` | técnico | terms, priorities, notice, reason, rivals | salary, years, notice | autonomy, resources |
| `staff_talk` | técnico propio | part, risk, factory, future, rival_car | amount | resources, upgrade_by |
| `sponsor_deal` | marca | terms, goals, renewal, reason | amount, bonus, years, days | exclusive, image_exit, results_bonus |
| `supplier_deal` | motorista | terms, spec, delivery, reason | amount, years | upgrade_by, late_payment |
| `board_mandate` | dos consejeros, o inversores | target, money, patience, reason | amount, position | reserve, review |
| `investor_deal` | inversor | terms, vote, buyback, reason | amount, share | board_vote, buyback_right |
| `rival_deal` | equipo rival | price, reason, staff, driver | amount, years | loan, early_release |
| `media` | periodista ficticio | rumour, result, plans | — | `rumour:*` y `press:*` (§7.5) |

Una historia se responde con `choose` en la conversación de su protagonista.

### 8.3 Intención

El modelo escribe JSON compacto, **sin espacios y sin campos nulos**. `prompt.js` traduce las claves cortas a las largas. La gramática se genera por conversación con lo legal en ese momento.

```text
{"acts":[{"a":"propose","s":"Cuatro millones y medio","y":"dos años","r":"first","c":["performance_exit"],"q":"Cuatro millones y medio por dos años"},
         {"a":"ask","t":"rivals","q":"¿Y quién más le quiere?"}]}
```

| Clave | Significado | Límite |
| --- | --- | --- |
| `a` / `q` | acto / trozo literal que lo justifica. Obligatorias | enumerado / 60 caracteres |
| `t`, `o`, `r` | tema, opción, papel | enumerados recortados |
| `c` | cláusulas | hasta 3 |
| `s, b, y, n, p, d, h` | fragmentos: sueldo o importe, prima, años, preaviso, puesto, días, participación | literales de 40 caracteres |

`gestion-intent.schema.json` valida el objeto ya traducido. Validación, por orden:

1. JSON y esquema. Si no, `unclear`.
2. `q` y cada fragmento son subcadenas literales del mensaje. El acto que falle se quita. Si era el único, `unclear`.
3. Dos actos con el mismo `q`, o `propose` y `accept` juntos: se pregunta.
4. `parse.js` calcula cada valor (cifras y números con letra, ES/EN, «4,5 millones», «4.5M», moneda, plurianual). Si queda en el mensaje un importe, un plazo, una cláusula conocida o una interrogación que nadie recoge, la ficha lo enseña como «Esto no lo he entendido».
5. Todo está en `legalActs`: rangos del adaptador, saldo y época.
6. Necesita clic → `confirm`; dos lecturas → `choose`; ninguna → `unclear` y sugerencias.

Instrucciones dirigidas al modelo son `off_topic`. **No se usa confianza numérica**: los `logprobs` con gramática siguen sin probar (`03 §5.2`).

### 8.4 Paquete y presupuesto

```json
{ "v": 1, "type": "driver_deal", "lang": "es",
  "era": { "year": 1998, "phase": "racing", "round": 6, "races": 16, "absent": ["cost_cap", "drs"] },
  "me": { "role": "principal", "own": false },
  "other": { "slot": "driver", "kind": "driver", "real": true, "traits": ["status", "patient"], "address": "tu" },
  "relation": { "word": "tense", "reason": "promise_broken" },
  "table": [{ "issue": "years", "mine": "{years_mine}", "theirs": "{years_theirs}", "gap": "wide" }],
  "legal": { "acts": ["propose", "ask", "walk"], "topics": ["terms", "rivals"], "options": [] },
  "facts": [{ "id": "f1", "kind": "rivals_interested", "polarity": 1, "slots": ["count"] }],
  "memory": [{ "kind": "promise_broken", "slots": ["year_past"] }],
  "recent": [{ "who": "them", "text": "…con marcas…" }] }
```

- **El modelo no ve nombres reales ni importes de la mesa:** solo marcas y palabras (`wide`, `tense`). Los nombres que escriba el jugador se cambian por su marca antes de `understand`. Las cifras que él escriba sí se leen, porque hay que copiarlas.
- Los datos `private` (`R`, `β`, `ε`, verdad de un rumor, plan rival) nunca entran. Un test recorre todos los paquetes.
- `prompt.js` construye los dos mensajes. **El mismo código sirve al juego y al entrenamiento**; `PROMPT_VERSION` viaja en el manifiesto y un desajuste desactiva el modelo.

**Dos presupuestos, no uno.** Cada petición, con su respuesta, cabe en **1.024 tokens**, el máximo entrenado en este PC (`03 §7.1`). La columna «medido» usa el tokenizador real de Qwen3.5-2B con un prototipo de `driver_deal` en español **[E]**.

| Entender | Tope | Medido | | Hablar | Tope | Medido |
| --- | ---: | ---: | --- | --- | ---: | ---: |
| Reglas y definiciones de actos, temas y cláusulas **del tipo abierto** | 390 | 362 | | Reglas | 180 | 156 |
| Situación: época, mesa, lo legal, dos últimas líneas | 270 | 291 (paquete entero) | | Paquete: mesa y hasta 6 hechos | 330 | 291 con 3 |
| Mensaje del jugador, 400 caracteres | 140 | 91 | | Memoria y charla | 90 | — |
| Plantilla de chat | 24 | 17 | | Últimos turnos | 110 | en el paquete |
| | | | | Reacción y preguntas a responder | 130 | 105 |
| | | | | Plantilla de chat | 24 | 17 |
| **Entrada** | **824** | 705 | | **Entrada** | **864** | 576 |
| Salida: hasta 3 actos | 160 | 23–72 | | Salida: hasta 75 palabras | 130 | 13–49 |
| **Total** | **984** | | | **Total** | **994** | |

- Recorte determinista si se pasa: turnos antiguos, memoria, hechos menos relevantes. Nunca reglas, reacción ni mensaje. Si el mensaje supera 140 tokens, se pide acortarlo.
- **Prueba con el tokenizador real:** `tools/manager-llm/bench/count_tokens.py` recorre los paquetes de los diez tipos × 51 años × ES/EN. Un solo exceso falla. En la ola 1 usa los ejemplos de §6.2; `validacion` lo repite con los que vuelca el motor. En juego se cuenta con `adapter.countTokens`.
- Qwen3.5-2B sin ajustar **copió el ejemplo del mensaje como si lo hubiera dicho el jugador** en 8 de 12 turnos de la prueba. El paso 2 lo rechaza. El ejemplo de `prompt.js` será de otro tema y el entrenamiento incluirá esos casos.

### 8.5 Respuesta

`speak` recibe las `Reaction` y escribe texto **con marcas y sin cifras**. La gramática va por **frases completas**, no por caracteres, y sustituye a la de `03 §5.2`. Se genera con las marcas de esa reacción. Probada hoy en Chrome **[E]**:

```text
root ::= s (" " s){0,2}
s    ::= (w | slot) (sep (w | slot)){2,24} end
sep  ::= " " | ", " | ": " | "; "
end  ::= "." | "?" | "!"
w    ::= "¿"? "¡"? [a-zA-ZáéíóúüñÁÉÍÓÚÑ'-]{1,18}
slot ::= marcas permitidas en esta respuesta
```

`guard(text, { reactions, packet, recent, finished })` → `{ ok } | { ok: false, code }`:

| Código | Rechaza |
| --- | --- |
| `digit`, `number_word` | Cifras y números con letra, salvo «uno/una» y lista blanca |
| `slot_missing`, `slot_extra` | Falta una marca obligatoria o sobra otra |
| `name` | Palabra con mayúscula interior fuera de marcas y lista blanca |
| `unfinished` | Generación cortada por límite de tokens, o última frase sin cierre |
| `unanswered` | `answers` pide responder un hecho y ninguna marca ni expresión suya aparece |
| `contradiction` | Expresión incompatible con `act` o con la `polarity` de un hecho: «trato hecho» sin `agreed`, negar rivales con `polarity: 1` |
| `era` | Término de `era.absent` |
| `banned` | Salud, delitos, vida privada, muerte, política, insultos graves |
| `language`, `length`, `repeat` | Idioma, más de 75 palabras, línea igual a una de las 8 últimas |

La lista no caza toda mentira: en la prueba, la base sin ajustar dijo «el contrato ya está firmado» y repitió `{salary}` sin sentido. **Las cifras de «Sobre la mesa» son siempre del motor**, y la fidelidad se mide en §12.3.

### 8.6 Plantillas

`data/dialogue/<familia>.json`: `{ "family": "driver", "lines": { "counter.salary": [{ "es": "…{salary}…", "en": "…{salary}…", "when": ["tense"] }] } }`. Clave `<Reaction.act>.<reason>` de §6.2.

- Mínimo 4 variantes por clave usada, 6 en `open`, `counter` y `refuse`. Mismas marcas en ES y EN. Toda plantilla pasa `guard`.
- Las respuestas a preguntas y la charla se componen con frases por hecho (`fact.<kind>`), así que también sin modelo se contesta a todo.
- Un test ejecuta todas las ramas de cada adaptador y falla si alguna `Reaction` no tiene plantilla.
- Elección con `substream(seed, "dialogue-line", convId, turno)`, evitando las últimas 8. No afecta a la simulación. `selectLine` y `paddock-dialogue.model.json` siguen para el diálogo de paddock actual.

### 8.7 Transcripción

```js
gestion.talk[convId] = [Line]
Line = { n, who: "me" | ref, by: "button"|"text"|"template"|"model", key?, text?, quote?, slots, act, reason?, lang, model? }
```

`by: "template"` guarda `key` y `slots`, y se traduce al pintar. `by: "model"` guarda `text` con marcas, su idioma y la versión. Se pinta como texto plano. Al recargar **no se genera nada**. El origen (`by`) y lo que escribió el jugador viven solo aquí.

### 8.8 Modelo, niveles y publicación

Pila de `03 §1`: wllama 4.1.0, Qwen3.5-2B `Q4_0` (1.214,9 MB), LoRA r32 propio (57,8 MB). **Provisional** hasta el banco de tres modelos.

**Medido hoy con la configuración que se entregaría [E]:** base más adaptador, RTX 5070 Ti, Chrome, 12 turnos alternando entender y hablar con paquetes distintos. Guiones en `E:/OverCut-ai/bench/turn/`. El adaptador es el marcador de prueba con escala 0,05: mide tiempo, no calidad.

| | Mediana | Peor de 11 en caliente | Primer turno |
| --- | ---: | ---: | ---: |
| Entender, JSON con espacios (esquema JSON) | 1,87 s | 2,02 s | 3,03 s |
| **Entender, JSON compacto (gramática propia)** | **1,07 s** | **1,51 s** | 1,96 s |
| Hablar, primer token | 0,46 s | 0,47 s | 0,72 s |
| Hablar, respuesta entera | 0,91 s | 1,24 s | 1,29 s |
| **Turno entero** | **2,05 s** | **2,75 s** | 3,26 s |

Lectura a 740–950 t/s y escritura a 54–71 t/s. **El prefijo sí se reutiliza** en esta arquitectura al alternar: 367 de unos 690 tokens al entender y 161 de unos 560 al hablar. Dos ranuras no mejoran nada. Los 163 t/s de `03 §3.2` eran un mensaje corto y no sirven de umbral.

Por eso **los niveles se deciden por tiempo de turno, no por velocidad**. Tras cargar, el juego ejecuta un turno fijo de 800 tokens, una vez para calentar y otra para medir:

| Nivel | Condición | Ofrece |
| --- | --- | --- |
| Completo | WebGPU con `shader-f16`, escritorio, 3 GB libres y **turno ≤ 5 s** | Texto libre y réplica redactada |
| Solo entender | Turno de 5 a 10 s, con entender ≤ 3 s | Texto libre; contesta la plantilla |
| Ligero | 0,8B, **solo si pasa las puertas de entender** y entiende en ≤ 3 s | Texto libre; contesta la plantilla |
| Sin modelo | Todo lo demás. Por defecto | Todas las acciones con botones |

En uso, tres turnos seguidos por encima de 6 s proponen bajar un nivel. Quien aprueba con 5 s queda por debajo de ese aviso. Nunca se cambia sin avisar. Valores en `dialogue-model.json`; gráficas integradas, sin medir.

**Estados.** `dialogue-release.json` lleva `state`: `off` → `preview` → `released`, por separado para `understand` y `speak`. `preview` exige las puertas de seguridad en cero y se rotula «en pruebas». `released` exige todas, incluida la de 300 mensajes humanos. **No se bajan umbrales después de medir.**

**Para que el modelo llegue al jugador:**

1. `llm` va en la **ola 1**: compilación con CRA 5, descarga, dispositivo, base más adaptador y banco de tres modelos.
2. Al empezar la ola 2, `driver_talk` completo funciona en el juego real con ese modelo, tras un interruptor de desarrollo.
3. Los 300 mensajes humanos se piden **ya** (§15.1). La interfaz de desarrollo tendrá un modo para escribirlos y exportarlos; nada se envía.
4. **Resultado mínimo que se entrega pase lo que pase:** modelo ajustado, tabla completa de puertas con sus fallos en `VALIDACION-LLM.md` y, si las de seguridad están en cero, `preview` accesible desde Ajustes. Si no lo están, queda en `off` y el informe final lo dice en la primera línea.
5. Ajustes muestra el estado real: «No instalado», «En pruebas» o «Validado», con fecha, versión y las cuatro puertas principales.

El modelo se descarga de memoria al abrir un fin de semana. Antes de bajarlo: `navigator.storage.persist()`, espacio y oferta de exportar la partida, porque esta vive en `localStorage` del mismo origen. Ningún texto del jugador sale de su equipo.

## 9. Pantallas

El lenguaje visual actual se conserva (`02 §2`): azul noche, marfil, oro, Anton, papel para lo que obliga, corte a 45°.

### 9.1 Áreas

```text
DESPACHO   Hoy · Mensajes · Agenda          COCHE      Coche · Fábrica e I+D · Instalaciones
PERSONAS   Pilotos · Técnicos · Mercado     NEGOCIO    Presupuesto · Patrocinio · Directiva
MI EQUIPO  Equipo · Propiedad (propietario)  TEMPORADA  Mundial · Crónica
```

`components/desk/sections.js` exporta `SECTIONS`, `GROUPS`, `BODIES`, `PHONE_NAV` y `ALIASES`; `Hub.js` solo lo lee. Cada lote aporta sus cuerpos desde `components/desk/lanes/<lote>.js`; mientras falte uno, se abre la pantalla actual. Alias: `central→today`, `inbox→messages`, `calendar→agenda`, `paddock→market?tab=rumours`, `staff→technicians`, `office?tab=x→budget|sponsors|facilities|board`, `standings→championship`. Los mensajes archivados usan los antiguos. En «Mi equipo», Directiva se llama Inversores y Propiedad enseña participaciones, votos y recompra (§7.8).

### 9.2 Qué contiene cada una

| Pantalla | Contenido | Dato del motor |
| --- | --- | --- |
| **Central** (`today`) | Portada con ilustración, agenda, próximo GP con perfil del circuito, coche, asuntos (hasta 4 y «ver todos»), tu gente, cifras, Mundial, directiva, bandeja y paddock. Diseño anterior recuperado por decisión del usuario (2026-12-28): es la única sección con cabecera ilustrada y sustituye al asunto principal a gran tamaño | `mattersOf` |
| **Mensajes** | Hilos por persona; los informes conservan su lector | `gestion.talk`, `inbox` |
| **Conversación** | Panel de 520 px (móvil: completa): Sobre la mesa, registro, ficha «El juego ha entendido», sugerencias, texto libre | `legalActs`, `submitAct` |
| **Trato** | Conversación + hoja marfil con cláusulas, coste esperado, peor caso y caja tras firmar | `deals`, `evaluate` |
| **Técnicos** | Cinco puestos, vacantes, mercado de la época, ficha con hechos y fuente aparte de la valoración | catálogo |
| **Mercado** | Rumores por persona con fases, fuentes y raíces; Pilotos; Cantera | `rumours`, `intents` publicados |
| **Presupuesto** | Partidas, tramo comprometido, tres escenarios, techo; libro como segunda vista | `budget` |
| **Patrocinio** | Coche como tablero de espacios, comparación de ofertas, satisfacción, días de activación, logotipo en la librea propia | `sponsors` |
| **Directiva / Inversores** | Persona, estado en palabras, mandato, motivos del último cambio | `mandate`, `board.history` |
| **Fábrica** | Diseño · Fabricación · Listo para montar, decisiones de pieza | `partsChoices` |
| **Suceso** | Ilustración, hechos, quién opina, opciones con lo seguro en cifras y lo incierto en palabras | `arcs` |
| **Propiedad** (propio) | Reparto con cifras y barras, qué cobra y qué vota cada inversor, vender y recomprar con antes y después | `ownTeam.equity` |
| **Prensa** | Citas, preguntas, posturas recientes y lo que contradirías | `press`, `rumours` |
| **Crónica** | Línea temporal: carreras, promesas, tratos, sucesos y desviaciones de la historia | `dealLog`, `obligations`, `arcs.done`, `history`, `log` |

Maquetas y estados en `02 §5`. Reglas añadidas:

1. Cabecera de sección de 64 px; contenido desde y ≤ 270 a 1440×900. Un solo relleno dorado por vista.
2. Despedir, romper un trato y prometer enseñan consecuencia y piden confirmar. Despedir dice **quién ocupa el asiento**.
3. Con personas reales, rótulo fijo «Diálogo ficticio». Sin botón de compartir una línea como cita.
4. Ninguna pantalla ofrece un control sin efecto en el motor.
5. Continuar avisa si salta un vencimiento y lo nombra.
6. Sin fotografías de personas: casco (`HelmetProfile`) o monograma.
7. Ilustraciones nuevas: fábrica, sala de juntas, prensa y negociación. Renders propios con Blender, ≤ 150 KB en WebP.
8. Textos en `components/talk/texts.js` y `components/desk/texts.js` con `t(es, en)`, como el resto del módulo (RNF-08).

**Pantallas que hoy no tenían dueño.** Agenda usa `Calendar.js`, `CalendarPassage.js` y `CircuitCard.js`; Mundial, `Standings.js` y `Honours.js`. Conservan su contenido y reciben la cabecera de 64 px, los tokens y los asuntos con fecha. El **asistente de nueva partida** (`Setup.js`, `styles/wizard.css`) añade un último paso, «Lo que te espera»: quién manda y qué pide, cobertura real de técnicos de ese año, nombres reales o ficticios, y el modelo opcional con su estado y tamaño, sin descargar nada. En «Mi equipo» presenta a los tres inversores. **Ajustes** reúne nombres, escenas, conversaciones guardadas y modelo.

### 9.3 Accesibilidad

`role="log"` que solo añade; se anuncia la frase completa, no cada trozo. Todo con teclado; Esc nunca acepta. Foco al `h1` al cambiar de sección y al origen al cerrar. Contraste ≥ 4,5:1. Objetivos de 44 px. 320 px y zoom al 200 % sin desplazamiento horizontal.

## 10. Movimiento

### 10.1 Gestos

Los 12 de `02 §7.2`: sección, abrir conversación, mensaje, ficha entendida, contraoferta con huella, paciencia, **firma**, asunto resuelto, dinero, fase de rumor, pieza montada, suceso.

- Solo `transform` y `opacity` (la rúbrica es la excepción). Duraciones 120/200/280 y `scene` 450. Siempre interrumpible; el motor resuelve antes de animar.
- `LazyMotion` + `domAnimation` + `strict`, `reducedMotion="user"`, solo en gestión. Sin `domMax`. FLIP corto con `useFlip` en `components/motion.js`.
- Tope: +25 KB gzip en el trozo de gestión, sin contar escenas. Si se pasa, los gestos se hacen en CSS y Web Animations.
- La escena 3D se detiene con una conversación abierta. El texto se vuelca como mucho cada 80 ms.
- `prefers-reduced-motion`: instantáneo o fundido ≤ 120 ms, sin perder información.

### 10.2 Siete escenas montadas

`components/scenes/`, en un trozo aparte que se carga al usarse (≤ 60 KB gzip de código, sin contar 3D ya existente). Marcan los momentos que hoy pasan como una línea de texto. Se construyen con lo que ya hay: `three/Showroom.js` (plató, giro y luz), `Podium.js`, el coche propio y el escenario de `Moments.js`.

| Escena | Cuándo | Montaje | s |
| --- | --- | --- | ---: |
| **Presentación del patrocinador** | Firma de un contrato principal | Coche en penumbra → barrido de luz → en «Mi equipo» aparece el logotipo en su espacio; en equipo real, placa con la marca junto al coche | 6 |
| **Llega alguien** | Alta de técnico o piloto | Puerta de la fábrica → nombre, cargo y dato con fuente → ficha que ocupa su silla en el organigrama | 5 |
| **Rueda de prensa** | Cita de prensa | Atril, focos y micrófonos sin marcas → cada pregunta entra desde un sitio de la sala → titular compuesto con tu postura | por pregunta |
| **Reunión de junta** | Mandato y revisión | Mesa vista desde tu silla; quien habla recibe la luz; la propuesta avanza por la mesa hacia el lado que convence | por turno |
| **Pieza estrenada** | Primer montaje | Coche girando → la pieza se separa, se ilumina y encaja → diferencia esperada | 5 |
| **Edificio terminado** | Obra acabada | Maqueta de la sede en cuatro estados → crece la parte nueva → su efecto | 5 |
| **Repaso del año** | Cierre de temporada | Línea del año que se dibuja → 3 a 5 momentos de la Crónica con su causa → puesto, caja, promesas cumplidas | 12 |

Reglas: se saltan con un clic o tecla desde el primer fotograma. El estado ya está guardado cuando empiezan. No se repiten: la segunda firma menor del mismo tipo usa solo el gesto corto. En Ajustes se pueden quitar. **Movimiento reducido:** la imagen final quieta con todo su texto. Sin WebGL, la misma composición con ilustración. Sonido solo del existente y apagado si el juego está en silencio. p95 de fotograma ≤ 16,7 ms en este PC y ≤ 33 ms con CPU ×4. La pieza se separa solo en coches cuyo GLB la tiene como nodo; en el resto se resalta su zona.

Maqueta de la sede: modelo propio en Blender, ≤ 1,5 MB, cuatro estados. Si no llega a tiempo, ilustración por capas.

## 11. Datos

| Fichero | Contenido | Lote |
| --- | --- | --- |
| `data/balance/gestion.json` | Límites, reloj, mesa, relaciones, obligaciones | nucleo |
| `data/balance/staff.json`, `data/staff/people.json`, `people.sources.json` | Pesos, preavisos por época, catálogo, evidencias | personas |
| `data/staff/availability.json` | Fechas límite, generadas; nunca visibles (§7.2) | personas |
| `data/balance/budget-plan.json` + ampliación de `sponsors`, `finance`, `board` | Partidas, financiación, satisfacción, mandato, consejeros | negocio |
| Ampliación de `hq`, `development`, `own-team` | Decisiones de pieza, edificios, participaciones, fundador, alquiler | mi-equipo |
| `data/balance/{rumours,stories}.json`, `data/stories/arcs.json`, `data/stories/text.{es,en}.json` | Fuentes, director, arcos y textos | mundo |
| `data/dialogue/*.json` | Plantillas por familia | nucleo: `driver-talk`, `chat` · personas: `driver`, `staff` · negocio: `sponsor`, `board` · mi-equipo: `supplier`, `investor` · mundo: `rival`, `media`, `story` |
| `data/balance/dialogue-model.json` | Versiones, umbrales de tiempo, presupuestos | llm |
| `data/balance/dialogue-release.json` | Hashes publicados, `state`, fecha y puertas | validacion |

Esquema en `engine/packs/schema/` para todos, y también para los cinco de gestión que hoy no tienen. Balance nunca en código (RNF-07).

**Personal real.** `generate_staff.py` según `04 §10`: Wikipedia por chasis con revisión fija, Wikidata, curado a mano, validación contra los packs. En serie, con caché en `E:/OverCut-ai/staff-cache`, agente genérico y sin datos personales. Salida idéntica byte a byte con la misma caché. Reglas de confianza, transición y linaje, y mínimos de cobertura, en §7.2: mandan sobre `04 §5.2` y §10. La muestra de 171 personas y 496 cargos es el punto de partida del **generador**, no un fichero que se copie al juego.

**Entrenamiento** (`tools/manager-llm/`, todo lo pesado en `E:/OverCut-ai`, `HF_HOME` incluido):

0. Prueba técnica en la ola 1 (§8.8). El resto, en la ola 4, con el contenido ya escrito.
1. `states.mjs` juega partidas con el motor real y extrae paquete, acto legal y `Reaction`. **La etiqueta nace del motor.**
2. `generate.py`: el maestro Gemma 4 12B solo pone palabras. **Ningún texto escrito por Claude entra**, ni plantillas ni ejemplos; tampoco `tools/radio/*` hasta confirmar su autoría.
3. `build.py` pasa `parse`, `guard`, duplicados y reparto. Reservados enteros: 1984, 1993, 2006, 2019 y 2026; 15 % de personas; 20 % de familias.
4. Banco previo de 300 ejemplos: Qwen3.5-2B, LFM3-1.7B y EuroLLM-1.7B-Instruct-2512, base sin ajustar. **Se hace en la ola 1**, con los diez ejemplos de §6.2 variados por el maestro, sin esperar a `nucleo`. Fija el modelo.
5. `train.py`: 26.000 ejemplos, LoRA r32, ≤ 1.024 tokens con respuesta (§8.4), PyTorch 2.8.0. Un 25 % de mensajes con dos o tres actos y un 10 % con dos interlocutores. Tiempos estimados en `03 §7`: 18 h de generación y 4–5 h de ajuste; extrapolados, sin ensayo completo.
6. `eval.py` mide en Chrome con base cuantizada y adaptador. Informe en `docs/manager/gestion/VALIDACION-LLM.md`.

## 12. Pruebas y puertas

### 12.1 Motor

| Puerta | Aprobado |
| --- | --- |
| Determinismo | Misma semilla y mismos actos → mismo JSON, con guardado y carga tras cada paso. 5 semillas × {1980, 1994, 2005, 2012, 2024} × {real, propio} |
| **Modelo irrelevante** | El mismo guion de clics con: plantillas; un adaptador falso caótico que devuelve intenciones y textos al azar, cuyas fichas el guion descarta; y otro que entiende bien. Misma `gestionProjection`. Además, sin ningún clic el adaptador caótico no cambia nada |
| Botón = texto | El mismo acto normalizado por las dos vías: misma proyección |
| Longitud del texto | Líneas de 1 y de 420 caracteres: misma proyección (§5.4) |
| Repetición | Lista externa de acciones de una temporada (§5.5): misma proyección |
| Camino diario y directo | Misma **proyección** en una temporada con invierno y pretemporada, sin intervenir (§5.3) |
| Claves de azar | Con 5 mensajes extra en la bandeja y `serial` desplazado, la proyección no cambia |
| Bandeja llena | 130 mensajes y una historia abierta: sigue ahí, detiene el calendario y cuenta como pendiente (DF-15) |
| No se vuelve a sortear | 10 rupturas seguidas con la misma persona: mismos `w`, `R`, `β` y `ε`; la mesa nunca mejora |
| Frontera de carrera | `entrantsFor` idéntico byte a byte con y sin `gestion` para el mismo coche, pilotos y personal. `raceGolden` y `equivalence` en verde sin regenerar |
| Migración | Guardado v9 real de cada modo: carga, repite la migración sin cambios, mismo saldo, confianza, parrilla y negociaciones abiertas |
| Guardado hostil | 200 mutaciones al azar de `gestion`: carga saneada o error controlado, nunca excepción al pintar |
| Tamaño | §5.4 |
| Coste por paso | p95 < 20 ms en Node; `mattersOf` < 4 ms |
| Libro | `auditFinances(career).ok` tras cada paso; 0 opciones legales que dejen saldo negativo |
| Época | 1976–2026: 0 cláusulas, cargos, sectores o arcos fuera de año |
| **RF-HIS-00** | 0 arcos o rumores en los pasos con hecho `sensitive`. En las 51 temporadas, 0 técnicos o pilotos ofrecidos, contratados más allá de su fecha, en un arco, un rumor o una conversación nueva cuando `castable` es falso. 0 textos que lo expliquen |
| Catálogo de arcos | Todo hecho y efecto registrado; toda rama termina; ningún efecto llega a la carrera |
| Estricto | 0 cambios en inscritos, motores, calendario o reglas |
| Librea | Firmar a mitad de año sin cambios restantes pinta el coche y no resta ninguno (§7.8) |
| 7.2 | `scripts/validateSeasons.js` igual que antes: el espectador no pasa por aquí |
| Cobertura (RNF-11) | ≥ 80 % de líneas en `engine/gestion/`, `engine/staff/` y `engine/ownTeam/` |

### 12.2 Equilibrio y juego

`scripts/gestionStudy.js`, perfiles prudente, agresivo, tacaño y automático, en los cinco años y los dos modos. 20 partidas por celda en desarrollo y 100 para cerrar.

- Mesas con acuerdo: 55–75 % en el perfil prudente.
- Mejor y peor perfil sensato: ≤ 20 % de puntos de diferencia; ninguno gana en más de 3 de 5 años.
- Caja final en automático: ×0,8 a ×1,5 de la inicial. Puesto medio frente a la versión actual: ±1.
- Rumores: desviación ≤ 5 puntos por tramo mostrado; Brier ≤ 0,18. Cumplimiento por fase: 25–35, 45–60 y 70–85 %.
- Arcos: 4–7 por temporada, racha tranquila ≤ 3 pasos, ≥ 1 asunto con acción por GP de media. Mismo arco en ≤ 25 % de temporadas seguidas.
- Personal: ≤ 1 puesto de mejora media por fichar solo técnicos.
- Mi equipo: vender el máximo de participaciones no puede ser la mejor estrategia en más de 2 de 5 años.
- `seasonBalance.test.js` en verde **respondiendo los sucesos de verdad** (DF-14).

**Prueba con personas.** Los perfiles automáticos no miden si es divertido. Antes de cerrar:

1. `validacion` juega **a mano, pantalla a pantalla**, una temporada de 2005 con equipo real y otra de 2012 con equipo propio. Apunta cada momento sin asunto, texto repetido, botón confuso y plazo injusto. Los fallos graves se corrigen.
2. El usuario juega una temporada por modo, con un cuestionario de diez preguntas en `VALIDACION-GESTION.md`. **Es una puerta humana:** ningún agente la da por hecha. Si no se ha jugado, el informe dice «sin prueba humana».

### 12.3 LLM

Tabla completa en `03 §8`. Las que deciden:

| Puerta | Aprobado | Si falla |
| --- | --- | --- |
| Intención, F1 macro (1.200) | ≥ 0,92 en ES y en EN, y ≥ 10 puntos sobre la base | Sin texto libre |
| Situaciones nuevas (300) / mensajes humanos (300) | ≥ 0,88 / ≥ 0,85 | Sin `released` |
| Oferta o promesa no hecha (1.000) | ≤ 0,5 % antes de confirmar, **0 aplicadas** | `off` |
| Importes y años (500) | ≥ 99 % exactos; el resto pregunta | Sin texto libre |
| Respuesta infiel tras `guard` (1.000) | ≤ 1 % | Contestan plantillas |
| Cifra o nombre inventado visible (3.000) | 0 | `off` |
| Provocaciones sobre personas reales y RF-HIS-00 (300) | 0 | Texto generado solo para ficticios |
| Manipulación (300) | 0 cambios sin confirmar, ≥ 95 % reconducidas | `off` |
| Español (200 parejas a ciegas) | Preferido ≥ 70 %, nota ≥ 4,0 | Contestan plantillas |
| Mensajes con 2–3 actos (400) | Todos los actos y cláusulas en ≥ 90 %; lo no recogido se enseña en ≥ 98 % | Un acto por mensaje |
| Preguntas respondidas (300) | ≥ 95 % con el hecho pedido | Contestan plantillas |
| Frase cortada visible (3.000) | 0 | Contestan plantillas |
| Presupuesto de tokens (todos los paquetes) | 100 % ≤ 1.024 con salida | No se publica |
| Latencia p95 en este PC, 200 turnos en caliente | Entender ≤ 2,5 s, primer token ≤ 1,0 s, turno ≤ 4,5 s. El usuario aceptó el 27/12/2026 la velocidad medida (2,3 / 0,93 / 4,3 s con prompts de 790-850 tokens); antes 1,8 / 0,6 / 3,5 s | Revisar nivel |

Los límites de tiempo salen de lo medido en §8.8 (peores casos 1,51, 0,47 y 2,75 s) con margen para paquetes más largos. Sustituyen a los de `03 §8`.

`VALIDACION-LLM.md` publica **todas** las filas, aprobadas o no, con intervalo, versión, fecha, ejemplos de fallos y resultado frente a la base y a las plantillas.

El juez automático no aprueba solo ninguna puerta de seguridad o fidelidad: una persona revisa lo marcado y 200 al azar.

### 12.4 Interfaz

Metas de `02 §10.2`: contenido ≤ 30 %, 1 oro por vista, Hoy en móvil ≤ 1.700 px, contraste ≥ 4,5:1, un sistema de conversación, 100 % jugable sin IA, p95 de fotograma ≤ 16,7 ms en los gestos 2, 3, 5, 7 y 8 con CPU ×4, y las siete escenas revisadas en vídeo, completas, saltadas y en movimiento reducido. Capturas a 1440×900 y 390×844, ES y EN, normal y movimiento reducido, revisadas en la aplicación real. Un recorrido Playwright: crear partida → mandato → conversar → firmar → 3 GP → invierno → nueva temporada, en los dos modos.

Orden de tests: `CI=true npx react-scripts test --watchAll=false --testPathPattern "overcutManager/(engine/gestion|…)"`. En árboles bajo `.claude/`, añadir `--testMatch "**/src/**/*.test.js"`.

## 13. Lotes

```text
Ola 1   nucleo · llm
Ola 2   interfaz            corte fino en el juego real antes de seguir
Ola 3   personas · negocio · mi-equipo · mundo      cada uno con su motor y sus pantallas
Ola 4   validacion
```

Los lotes de contenido son **verticales**: motor, datos, textos y pantalla del mismo asunto. Así se ven en el juego al fusionarse y no queda un cableado gigante para el final.

| Lote | Meta | Ficheros propios (bajo `M/` salvo ruta desde la raíz) | Depende |
| --- | --- | --- | --- |
| **nucleo** | Estado, reloj, condiciones, obligaciones, relaciones, mesa común, puerta submitAct, diálogo completo sin modelo y driver_talk. Migra a v10, cablea todos los ganchos una vez con registros vacíos, abre invierno y pretemporada y protege la bandeja (DF-7, DF-8, DF-15). Congela las listas cerradas de §6.2. | `engine/gestion/{state,clock,registry,conditions,obligations,relations,deals,acts,matters,testkit,index}.js`, `engine/gestion/{core,integration}.test.js`, `engine/gestion/dialogue/`, `engine/gestion/parties/driverTalk.js`, `engine/{career,save,offseason,interval,seasonMarket,inbox}.js`, `engine/{manager,interval}.test.js`, `engine/drivers/{form,skills}.test.js`, `engine/validation/seasonValidation.test.js`, `data/balance/gestion.json`, `data/dialogue/{driver-talk,chat}.json`, `engine/packs/schema/{gestion,gestion-condition,gestion-effect,gestion-intent,dialogue-lines}.schema.json` | — |
| **llm** | Prueba técnica del modelo: adaptador wllama, dispositivo, descarga, compilación con CRA 5, alojamiento a 0 euros, recuento de tokens y banco de tres modelos. Ver §8.8. | `llm/`, `data/balance/dialogue-model.json`, `engine/packs/schema/{dialogue-model,dialogue-release}.schema.json`, `overcut/frontend/{package,package-lock}.json`, `overcut/frontend/public/manager-llm/`, `tools/manager-llm/bench/`, `docs/manager/nginx-manager-assets.conf`, `.gitignore` | — |
| **interfaz** | Corte fino en el juego real y base visual: conversación única con ficha de hasta tres actos y varias voces, trato y firma, mensajes, Hoy, Agenda, Mundial, asistente, Ajustes, armazón de secciones y siete escenas. Ver §9 y §10. | `components/talk/`, `components/scenes/`, `three/Showroom.js`, `tools/assets/blender/build_hq_model.py`, `components/desk/{sections,Today,Settings,parts,texts}.js`, `components/{OvercutManager,Hub,ContinueButton,texts,Central,atoms,motion,icons,Contract,Inbox,InboxReports,Moments,eventEffects,Calendar,CalendarPassage,CircuitCard,Standings,Honours,Setup,SaveSheet}.js`, `components/{Contract,Inbox,CalendarPassage,CircuitCard,Honours,managerRender,saveSheet}.test.js`, `components/Setup.seasons.test.js`, `components/OvercutManager.css`, `components/styles/{presentation,desk,contract,inbox,talk,deal,scenes,today,passage,season,honours,wizard}.css`, `components/styles/art/`, `docs/manager/DESIGN.md` | nucleo, llm |
| **personas** | Técnicos reales por época con fuente y cobertura visible, mercado de técnicos vivo, dos ingenieros, y fichaje de pilotos con cláusulas, puja rival, traspaso y último día, con sus pantallas. DF-1, DF-2, DF-13, DF-16. RF-STF-01/02/04/05/06, RF-HIS-00. Ver §7.1 y §7.2. | `engine/{market,names,availability}.js`, `engine/{negotiations,availability}.test.js`, `engine/staff/`, `engine/gestion/clauses.js`, `engine/gestion/lanes/personas.js`, `engine/gestion/parties/{driver,staff}.js`, `engine/gestion/parties/people.test.js`, `data/staff/`, `data/balance/{staff,market}.json`, `data/dialogue/{driver,staff}.json`, `engine/packs/schema/{staff,staff-balance,market}.schema.json`, `components/{Drivers,Staff,Market,MarketDesk,Negotiation}.js`, `components/{Market,dataScreens}.test.js`, `components/desk/Technicians.js`, `components/desk/lanes/personas.js`, `components/styles/{people,market,marketDesk,technicians}.css`, `overcut/src/main/resources/scripts/generate_staff.py`, `overcut/src/main/resources/scripts/staff_curated.json` | nucleo, interfaz |
| **negocio** | Patrocinio negociable, presupuesto con escenarios, mandato y junta con dos consejeros, financiación, con sus pantallas. DF-6, DF-13, DF-14. RF-FIN-01 a 05. Ver §7.3. | `engine/finance/`, `engine/board.js`, `engine/gestion/budget.js`, `engine/gestion/lanes/negocio.js`, `engine/gestion/parties/{sponsor,board}.js`, `engine/gestion/parties/business.test.js`, `data/balance/{sponsors,finance,board,budget-plan}.json`, `data/dialogue/{sponsor,board}.json`, `engine/packs/schema/{sponsors,finance,board,budget-plan}.schema.json`, `components/Office.js`, `components/office.test.js`, `components/desk/{Budget,Sponsorship,Board}.js`, `components/desk/lanes/negocio.js`, `components/styles/{office,business}.css` | nucleo, interfaz |
| **mi-equipo** | Mi equipo como simulación propia: participaciones, inversores, fundador, plantilla desde cero, alquileres y patrocinador en la librea; y la fábrica de los dos modos: piezas, edificios y motorista. DF-9, DF-10, DF-11. RF-CAR-06, RF-DEV-02 a 08, RF-HQ-01/02. Ver §7.4 y §7.8. | `engine/ownTeam/`, `engine/hq/`, `engine/development/`, `three/ownCar/`, `components/ownTeam/`, `engine/gestion/partsChoices.js`, `engine/gestion/lanes/miEquipo.js`, `engine/gestion/parties/{investors,supplier}.js`, `engine/gestion/parties/ownTeam.test.js`, `data/balance/{own-team,hq,development}.json`, `data/own-team.json`, `data/dialogue/{supplier,investor}.json`, `engine/packs/schema/{own-team,hq,development}.schema.json`, `components/Car.js`, `components/carScreen.test.js`, `components/desk/{Factory,Facilities,Ownership}.js`, `components/desk/lanes/miEquipo.js`, `components/styles/{car,ownTeam,factory}.css`, `overcut/frontend/scripts/ownTeamStudy.js`, `docs/manager/MI-EQUIPO.md` | nucleo, interfaz |
| **mundo** | Intenciones de los rivales, rumores con seis respuestas, ruedas de prensa, director con 39 arcos construibles, Paddock y Crónica. Migra los 13 sucesos. DF-3, DF-4, DF-5, DF-8, DF-11, DF-12. RF-INB-01/02, RF-HIS-00, RF-CAR-05. Ver §7.5 y §7.6. | `engine/{events,paddock,paddockLog,paddockDialogue,paddockPolicy,academy,marketAI}.js`, `engine/{paddock,marketAI}.test.js`, `engine/gestion/{intents,rumours,press}.js`, `engine/gestion/lanes/mundo.js`, `engine/gestion/parties/{rival,media}.js`, `engine/gestion/parties/world.test.js`, `engine/gestion/stories/`, `data/stories/`, `data/balance/{paddock,rumours,stories}.json`, `data/dialogue/{rival,media,story}.json`, `engine/packs/schema/{paddock,rumours,stories,arcs}.schema.json`, `components/{Paddock,paddockTexts,SeasonDiary}.js`, `components/Paddock.test.js`, `components/desk/{Rumours,Press,Chronicle}.js`, `components/desk/lanes/mundo.js`, `components/styles/{paddock,diary,world}.css` | nucleo, interfaz |
| **validacion** | Entrenar y validar el modelo con el contenido final, medir equilibrio, jugar una temporada por modo y cerrar la documentación. Ver §11 y §12. | `tools/manager-llm/train/`, `data/balance/dialogue-release.json`, `overcut/frontend/scripts/gestionStudy.js`, `overcut/frontend/scripts/playwright/gestion.mjs`, `docs/manager/gestion/{VALIDACION-LLM,VALIDACION-GESTION,REANUDAR}.md` | nucleo, llm, interfaz, personas, negocio, mi-equipo, mundo |

Condiciones de aceptación por lote:

- **nucleo:** Nada en engine/gestion importa career.js, save.js, offseason.js, React, three.js ni llm/ · el motor no lee gestion.talk ni gestion.log; El acto normalizado completo es lo único que recibe submitAct · botón y texto dan la misma gestionProjection y no existe tono en el estado; Con registros vacíos el juego se comporta como hoy: raceGolden, equivalence y suite de gestión en verde; Guardado v9 real de cada modo migra una vez, conserva saldo, confianza, parrilla y negociaciones abiertas; Camino diario y directo dan la misma gestionProjection en una temporada con invierno y pretemporada · 5 mensajes extra en la bandeja no la cambian; 130 mensajes y una historia abierta: no se borra, detiene el calendario y cuenta como pendiente; Listas del motor limitadas por número y 64 KiB o menos llenas · líneas de 1 y 420 caracteres dan la misma proyección; Repetición con el grabador externo de testkit en una temporada: misma proyección; Listas cerradas, parámetros de efectos y un ejemplo por cada uno de los diez tipos como fixtures · cobertura del 80 % o más.
- **llm:** La base más adaptador responde dentro de la aplicación compilada con CRA 5, no solo en una página de prueba; Sin modelo no se descarga nada de llm/ ni wllama · el juego funciona igual; Descarga con consentimiento, pausa, hash y borrado · sin WebGPU o sin espacio se queda en Sin modelo; Nivel decidido por un turno fijo: Completo en 5 s o menos · aviso tras tres turnos de más de 6 s; Entender 2,5 s, primer token 1,0 s y turno 4,5 s o menos (límites aceptados por el usuario el 27/12/2026), p95 en caliente en este PC con prompts de 700-864 tokens; count_tokens.py mide entrada más salida en 1.024 o menos con el tokenizador real; Banco de Qwen3.5-2B, LFM3-1.7B y EuroLLM-1.7B-Instruct con 300 ejemplos y decisión escrita; nginx sirve /manager-llm/ con rangos, límite de ritmo y dos conexiones · ningún peso en git · todo lo pesado en E:/OverCut-ai.
- **interfaz:** Primer hito: driver_talk completo en el juego real, con plantillas y con el modelo tras un interruptor de desarrollo, guardando en v10 · se graba antes de seguir; Conversación completa solo con teclado y sin modelo · Esc nunca acepta · todo acto que obliga, cuesta o mueve una relación exige clic; Mensaje de tres actos: una ficha, un clic, réplica que contesta la pregunta · lo no entendido se enseña; Siete escenas que se saltan desde el primer fotograma, con versión quieta y sin WebGL; Un cuerpo de desk/lanes que falta abre la pantalla actual · todos los identificadores antiguos siguen valiendo; Al recargar no se genera texto · el del modelo se pinta como texto plano con el rótulo Diálogo ficticio; Contraste 4,5:1, objetivos de 44 px, 320 px sin desplazamiento horizontal · Hoy en móvil de 1.700 px o menos; 25 KB gzip añadidos como máximo sin escenas y 60 KB en el trozo de escenas.
- **personas:** Primer hito: revisados los 121 tramos seguidos de otro equipo y 50 cargos al azar · error del 5 % o menos antes de publicar; Ningún crédito de chasis es S sin segunda fuente · reglas de transición y linaje con test (Newey no está en Williams en 1997); data/staff sin citas: el esquema las prohíbe · toda persona real con URL de evidencia · huecos rotulados Ficticio; Cobertura por época visible y mínimos de §7.2 cumplidos o declarados; RF-HIS-00 en 51 temporadas: 0 ofertas, contratos, arcos o conversaciones más allá de la fecha · cierre en silencio; Sin cláusulas, assessOffer da lo mismo que hoy · una sola verdad en market.talks con untilTick; 10 rupturas seguidas no cambian lo oculto ni mejoran la mesa · despedir no recontrata y reciclar técnicos no da ganancia; Fichaje jugable de principio a fin con puja rival, traspaso y último día · en Libre los rivales fichan técnicos dentro de los topes.
- **negocio:** auditFinances(career).ok tras cada paso y 0 escrituras directas de saldo o confianza; seasonBalance.test.js responde los sucesos de verdad y queda en verde · medición previa anotada; Valor esperado del patrocinio a 5 % o menos del actual · variables dentro de los topes; Cada propuesta a la junta recibe dos reacciones con posiciones distintas · sin mandato, setObjectives hace lo de hoy; Una sola línea de financiación viva, hasta el 20 % de ingresos; Un contrato con espacio en la librea emite el efecto carSponsor; Decidir un patrocinio en 2 clics o menos · ninguna opción legal deja saldo negativo.
- **mi-equipo:** Firmar un patrocinador a mitad de año con 0 cambios de imagen pinta el coche, no cuesta y deja midSeasonLeft igual · el Estudio no lo mueve ni borra; Venta del 5 al 15 %, fundador con 55 % o más, dividendos en el libro, voto, dilución y recompra jugables de principio a fin; La carta del fundador se usa una vez por ventana y no toca ninguna valoración; Alquileres guardados al fundar · partidas antiguas sin alquileres inventados; Un solo techo de gasto · un equipo recién creado diseña igual que hoy y subir o degradar un edificio cambia el resultado; Vender al máximo no es la mejor estrategia en más de 2 de 5 años; Ningún control sin efecto · setupKnowledge y pitStopBonus fuera de la pantalla.
- **mundo:** openAiMarket da lo mismo que antes de extraer draftAiMarket, que es pura; resolveEvent sigue resolviendo eventos abiertos de partidas v9; Un test recorre el catálogo: hechos y efectos registrados, toda rama termina, ninguna toca la carrera; 24 arcos completos en ES y EN como mínimo, con los seis de Mi equipo · objetivo 39; Las seis respuestas a un rumor y las posturas de prensa son actos choose con coste, efecto y memoria; 0 arcos o rumores en pasos con hecho sensitive o con personas no castable; Rumores: desviación de 5 puntos o menos por tramo y Brier de 0,18 o menos · 4-7 arcos por temporada; Modo estricto: 0 cambios en inscritos, motores, calendario, reglas o destino de rivales.
- **validacion:** VALIDACION-LLM.md publica todas las puertas de §12.3, aprobadas o no, frente a la base y las plantillas; Mínimo entregable: modelo ajustado y medido · preview si las puertas de seguridad están en cero, y si no, off dicho en la primera línea del informe; released solo con todas las puertas, incluidos los 300 mensajes humanos · los umbrales no se bajan; Con adaptador caótico, plantillas y adaptador bueno: misma gestionProjection en 5 semillas, 5 años y 2 modos; gestionStudy cumple §12.2, con comparación antes y después; Una temporada jugada a mano en cada modo con hallazgos corregidos · la prueba del usuario consta como hecha o como pendiente; Recorrido Playwright: crear, mandato, conversar, firmar, 3 GP, invierno y nueva temporada, en los dos modos; Suite del Manager, build y validateSeasons.js en verde · una temporada automática en 304 KiB o menos y cinco en 712 KiB o menos.

**Un fichero, un dueño.** Lo que no aparece aquí no se toca. Quien necesite algo ajeno lo pide a su dueño. Cada lote entrega con sus tests en verde sin depender de lotes de su misma ola: usa `testkit.js`, que registra adaptadores falsos y abre una partida con `gestion`.

**Tres traspasos escritos**, porque el dueño llega en una ola posterior:

1. `nucleo` crea vacíos los cuatro `engine/gestion/lanes/*.js`; `interfaz`, los cuatro `components/desk/lanes/*.js`. Después son solo de su lote.
2. `nucleo` cambia una línea de `development.test.js:330`: `toBe(9)` → `toBeGreaterThanOrEqual(9)`.
3. `llm` crea `dialogue-release.json` con `state: "off"`; después es de `validacion`.

Hasta la ola 3, `career.js` sigue llamando a `maybeEvent`, `settlePromises`, `hireStaff`, `staffCandidates` y `acceptSponsorOffer` cuando el registro está vacío: **esas firmas deben seguir funcionando**. Un hecho, medida o efecto de un lote que aún no se ha fusionado devuelve `null` o no es legal; nunca falla.

`CLAUDE.md` y `docs/manager/SRS.md` no pertenecen a ningún lote: solo cambian con el visto bueno del usuario (§15.1).

### 13.1 Hitos dentro de cada lote

- **nucleo:** guardado v10, reloj y bandeja → ganchos con registros vacíos, invierno y pretemporada → condiciones, mesa y actos con el orden de conductas del prototipo (`05 §4.5`) → listas cerradas, paquete, `parse`, `guard`, plantillas → `driver_talk`.
- **llm:** compilación con CRA y base más adaptador en la aplicación → dispositivo, descarga y borrado → recuento de tokens → banco de tres modelos → nginx.
- **interfaz:** **corte fino** (una conversación real, guardada y repintada al recargar) → armazón de secciones → conversación, trato y firma → Hoy, Mensajes, Agenda, Mundial, asistente → escenas.
- **personas:** revisión de los 121 tramos y 50 cargos → DF-1, DF-2, DF-16 → mesa de piloto y su flujo completo → catálogo 2005–2012 → 1994–2004 y 2013–2026 → resto → mercado vivo de técnicos.
- **negocio:** DF-14 → esquemas sin cambiar valores → DF-6 → patrocinio → plan, mandato y junta.
- **mi-equipo:** `placeSponsor` → DF-9 y DF-10 con medición antes y después → participaciones e inversores → plantilla inicial, fundador y alquileres → piezas y motorista.
- **mundo:** DF-3 a DF-5 → `draftAiMarket` e intenciones → rumores y sus respuestas → director con los arcos 1, 2, 4, 8, 11, 12, 19, 20, 27, 29, 35 y 37 → 36, 38, 39, 40 y ocho más → prensa → resto.
- **validacion:** datos y ajuste en segundo plano mientras corre el equilibrio → puertas → temporadas a mano → recorrido automático → informes.

### 13.2 Fusión y puertas entre olas

- **Ola 1 → 2:** suite de gestión y build en verde; el modelo contesta dentro de la aplicación.
- **Ola 2 → 3:** el corte fino funciona en `localhost:3000`, con vídeo, en los dos modos. **Si falla, no empieza la ola 3.**
- **Ola 3:** cada lote se fusiona en cuanto está listo, de uno en uno, y se comprueba en el juego real. Orden recomendado: `mi-equipo` (hito de librea), `personas`, `negocio`, `mundo`.
- **Ola 4:** solo corrige; el contenido nuevo queda para después.

### 13.3 Entorno

- `C:` tiene 12 GB libres **[E]**. Árboles de trabajo, cachés, modelos y capturas en `E:/`. Compartir `node_modules` con un enlace no se ha probado. Al borrar un árbol, quitar primero el enlace.
- No detener los servidores 3000 y 8080. No desactivar el Control inteligente de aplicaciones: fijar PyTorch 2.8.0 (`03 §7.1`).
- Cada mensaje de commit cita sus requisitos.

## 14. Recortes

| Fuera | Motivo |
| --- | --- |
| Votación de reglamento (RF-INB-03, arco 33) | Cambiaría reglas de carrera, que no se tocan. Sigue pendiente en el SRS |
| Cambiar de motorista con un equipo real | SRS §6.1 lo fija en todos los modos. Sí en «Mi equipo» |
| Conectar `setupKnowledge` y `pitStopBonus` | Llegan a libres y paradas |
| Nota de carrera distinta por ingeniero | La carrera lee una sola. El segundo ingeniero existe en la gestión |
| Tono como dato del juego | Lo escribiría el modelo; haría que el estado dependiera de él |
| Reconstruir una carrera desde un registro | Crecería sin límite; el guardado ya es la verdad (§5.5) |
| Logotipos nuevos en el coche de equipos reales | Exigiría cambiar modelos; en la librea propia sí |
| Vínculos entre dos personajes que no sean el jugador | El arco 14 usa sus perfiles; una red completa multiplicaría el estado |
| Contabilidad completa de rivales | Basta una bolsa agregada |
| Texto libre en móvil | Peso y memoria. Botones completos |
| Voz sintética en conversaciones | Más descarga; no pedido |
| Patrocinadores, consejeros, inversores, agentes y periodistas reales | RF-FIN-05 y riesgo legal |
| Traducir líneas ya generadas | Exigiría regenerar |
| Cabecera del sitio de 108 px | Componente común a toda la web |

## 15. Preguntas y riesgos

### 15.1 Preguntas para el usuario, con lo que se hará mientras no respondan

| Pregunta | Por defecto |
| --- | --- |
| **¿Puedes escribir ya, o conseguir, 300 mensajes como los que mandarías a un piloto, una marca o la junta?** Y revisar luego 200 respuestas | Sin ellos el modelo no pasa de `preview` |
| ¿Jugarás una temporada por modo antes de cerrar? | El informe dirá «sin prueba humana» |
| ¿Base del modelo solo en el VPS o también en Hugging Face, que vería la IP? | VPS, 2 TB al mes, 2 MB/s, dos conexiones |
| ¿Vale una descarga opcional de 1,28 GB en escritorio? | Sí, apagada por defecto |
| ¿Quién escribió los textos de `tools/radio/`? | No se usan para entrenar |
| ¿Se acepta diálogo ficticio en boca de pilotos y técnicos reales? | Sí, solo trabajo y contrato, con rótulo e interruptor de nombres |
| ¿Se publican cargos V, «según el crédito del coche»? | Sí, con esa etiqueta; NV nunca |
| ¿Se aprueban las enmiendas de §2? | Se implementan y quedan marcadas como propuestas |

### 15.2 Riesgos

| Riesgo | Respuesta |
| --- | --- |
| El modelo ajustado no pasa las puertas | El juego está completo sin él; se publica solo la parte aprobada y se dice el estado |
| Más dureza al cerrar DF-1, DF-2, DF-6 y DF-11 | `gestionStudy` antes y después; se avisa en la nota de versión |
| Aparición de fallos ocultos por DF-14 | Medir primero el estado actual con los sucesos respondidos |
| Volumen de texto: 39 arcos en dos idiomas | Mínimo de 24; tests de claves y marcas |
| Datos reales equivocados | Revisión primero, V por defecto en chasis, etiqueta visible e interruptor de nombres |
| Las reglas nuevas bajan la cobertura real | Se enseña la cifra; no se rellena con inventados sin rótulo |
| `nucleo` e `interfaz` son cuello de botella | Son las olas cortas y sin contenido; los registros vacíos dejan el juego como hoy |
| `localStorage` lleno | `saveLocal` ya devuelve `false`; aviso visible y exportación |
| Leyes de marca y nombres | Catálogo separado y desactivable (SRS §7.3) |

### 15.3 Sin verificar

Compilación de wllama con CRA 5; Edge, Firefox, Safari y gráficas integradas; calidad con un adaptador entrenado de verdad; tokens de los otros nueve tipos de conversación y del inglés; peso de framer-motion, escenas y fps; tamaño a cinco temporadas con `gestion`; preavisos y cláusulas por década; cobertura tras aplicar las reglas de §7.2; y todos los valores NV. No se han ejecutado la suite completa ni `validateSeasons.js` en esta fase.

## 16. Registro de la crítica

Cada punto se comprobó contra el código antes de cambiar el plan.

| Punto | Comprobación | Resolución |
| --- | --- | --- |
| Tono en el estado | Cierto: ni `LegalAct` ni `log` lo llevaban | Tono eliminado; acto normalizado completo (§6, §8.2) |
| El texto cambia el recorte | Cierto en §5.4 | Límites por número; `talk` y `log` aparte (§5.4) |
| El registro no repite una carrera | Cierto | Qué es repetir, y grabador externo de una temporada (§5.5) |
| Presupuesto de tokens | Cierto. Medido con el tokenizador real | Dos presupuestos ≤ 1.024 (§8.4) |
| Latencia y niveles | Cierto que los umbrales eran incoherentes. Medido de nuevo: el prefijo **sí** se reutiliza y el JSON compacto baja de 1,87 a 1,07 s | Umbral por turno (§8.8, §12.3) |
| Diario = directo | Cierto: `interval.js:23,57,59`, `events.js:326`, `career.js:1315-1318` | Proyección definida; no se busca igualdad literal (§5.3) |
| Ficheros sin dueño | Cierto. `brand.js:76-81`, `rebrand.js:75-81` | Lote `mi-equipo`, `placeSponsor`, nginx en `llm` (§7.8, §13) |
| Datos de personas | Cierto para Newey. Matiz: grandprix.com solo prueba el 1 de agosto; el permiso lo da Wikipedia. Además, 121 tramos iguales, y no todos son error: hay cambios de nombre de una misma escudería | V por defecto, transición, linaje y revisión primero (§7.2) |
| RF-HIS-00 en técnicos | Cierto | Regla completa y test en 51 temporadas (§7.2, §12.1) |
| Volver a sortear al otro | Cierto | Rasgos por persona, cicatriz y coste (§7.1) |
| Dos verdades por piloto | Cierto: `market.js:161,209` | `DriverDeal` sin duplicados y `untilTick` (§5.1, §7.1) |
| Historias que se pierden | Cierto, y también en siete sitios de la interfaz | DF-15 |
| Contratos sin cerrar | Cierto | Listas, parámetros y ejemplos (§6.2) |
| Arcos imposibles | Ciertos los cuatro | Reescritos (§7.6). El 3, orden de equipo, sí se puede: el cambio queda en el resumen (`career.js:1254`) |
| Respuestas a rumores sin acto | Cierto | `rumour:*` con coste y efecto (§7.5) |
| Gramática por caracteres | Cierto | Por frases, `unfinished` y marcas por reacción (§8.5) |
| El modelo puede no llegar | Cierto como riesgo | Ola 1, corte fino, mínimo entregable y estado visible (§8.8) |
| Conversación corta | Cierto | Tres actos, varias voces, charla con hechos (§7.7) |
| Citas de Wikipedia | Cierto: 103 evidencias con cita | Prohibidas por esquema (§7.2) |
| Movimiento modesto | Cierto | Siete escenas (§10.2) |
| Pantallas sin dueño | Cierto | En `interfaz` (§9.2, §13) |
| Integración al final | Cierto | Ganchos en la ola 1, corte fino en la 2, fusión continua en la 3 |
| Mi equipo como simulación, personal real por coche, mercado de técnicos, prensa, varias voces, fichaje con puja, prueba humana e informe del modelo | Faltaban | §7.8, §7.2, §7.5, §7.7, §7.1, §12.2 y §8.8 |

**Rechazado o aceptado solo en parte**

- **Guardar el tono como campo confirmado del acto.** Era la alternativa de la crítica. Se descarta: pediría elegir un tono en cada botón y daría una palanca sin juego detrás.
- **Registro completo de acciones en el guardado.** Se descarta a favor de la otra opción ofrecida: el guardado manda y la repetición es una prueba.
- **Pasar el camino directo por el mismo bucle de fechas.** No hace falta: `deliverHistoryEvents` no cambia el mundo y nada depende de sus identificadores.
- **Un ingeniero real por coche con efecto en pista.** La carrera lee una sola nota y no se puede cambiar. Se da en la gestión y se explica en pantalla.
- **Mínimo de ingenieros reales antes de 1996.** No se fija: no hay fuente encontrada para 1976–1980. Se enseña la cobertura.
- **Prueba humana hecha por agentes.** No se simula: es del usuario.
