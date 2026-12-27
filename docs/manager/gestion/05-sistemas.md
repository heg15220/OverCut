# Gestión · 05 · Sistemas de juego

Fecha: 27/12/2026. Estado: diseño, sin código. Rutas relativas a `overcut/frontend/src/modules/overcutManager/`.

Requisitos: RF-CAR-03/05/06, RF-STF-01/04/05/06, RF-FIN-01…05, RF-DEV-02…08, RF-HQ-01/02, RF-INB-01/02/03, RF-HIS-00, RF-SIM-15, RNF-05…09.

**Convenciones.** «Medido» = ejecutado hoy contra el motor o contra un prototipo desechable. «NV» = valor de diseño sin verificar, para calibrar. `I` = `finances.seasonIncome`. Los importes nuevos van en fracción de `I`, nunca en dólares, porque `moneyScale` cambia mucho entre 1976 y 2026 (`engine/economy.js:25`).

## 1. Resumen de decisiones

1. **Una sola mesa de negociación** (`engine/deals/`) para pilotos, técnicos, patrocinadores, proveedores y junta. Cambia el adaptador, no las reglas. Pilotos conserva `assessOffer` (`market.js:132`) como función de valor.
2. **Las promesas pasan a ser obligaciones con plazo, medida y prueba.** Se evalúan durante todo el periodo, no el último día.
3. **Los rumores nacen de intenciones reales del motor.** Hoy casi ninguno se cumple (§2.2).
4. **El presupuesto es un plan con compromisos y escenarios**, encima del libro que ya existe.
5. **Las historias son arcos de datos**, con un director que limita la presión. Los 12 eventos actuales pasan a ser arcos de una etapa.
6. **El LLM solo propone un acto de una lista cerrada y redacta la réplica.** El motor valora, decide y paga. Sin modelo, los mismos actos salen de botones.
7. **Antes de ampliar hay que cerrar seis agujeros** que ya existen (§2.2).

## 2. Punto de partida

### 2.1 Qué hay y qué se amplía

| Sistema | Hoy | Se amplía con |
| --- | --- | --- |
| Pilotos | `askingTerms`, `assessOffer`, `makeOffer`, `signDriver` (`market.js:77,132,181,264`). Paciencia de 2 a 4 rondas, contraoferta, caducidad a los 2 GP, prima ≤ 30 % | Cláusulas, información oculta, preguntas, ultimátum |
| Memoria | `paddock.memory[id].trust`, de −4 a 4 (`paddockLog.js:19-39`). Se borra al cambiar de equipo (`paddock.js:91`) | Relaciones con personas y organizaciones que siguen al jefe |
| Promesas | Solo «igualdad de rol» (`paddockDialogue.js:9`), liquidada al cerrar el año (`events.js:344`) | Doce tipos con evaluación continua |
| Técnicos | Cuatro cargos y candidatos inventados. Fichar es instantáneo (`market.js:446-466`) | Negociación, preaviso, personas reales por época |
| Patrocinio | 3 huecos, 3 ofertas al año, aceptar o rechazar (`finance/sponsors.js:46-113`) | Negociación, activación, satisfacción, renovación |
| Junta | Bandas, objetivos, confianza y despido (`board.js:72-222`) | Carta de mandato negociable |
| Dinero | Libro, previsión de caja, techo (`finance/index.js:180-300`) | Partidas, compromisos y escenarios |
| Piezas | Diseño, fabricación, montaje, daños (`development/design.js`) | Decisiones con consecuencia diferida |
| Eventos | 12 plantillas, probabilidad 0,42 por hueco, espera de 4 GP (`events.js:41-327`) | Arcos con etapas y memoria |
| Mercado rival | `openAiMarket` una vez al año (`marketAI.js:358`) | Intenciones previas y mismas cláusulas |

### 2.2 Defectos que hay que cerrar antes

Medido con sondas sobre el motor actual, temporada 2012.

| # | Defecto | Prueba | Arreglo |
| --- | --- | --- | --- |
| D1 | **Reciclar técnicos.** Cada fichaje renueva la lista (`market.js:464`) y el finiquito es medio sueldo del último, que puede ser el más barato | Force India: director técnico de 61 a 77 en 3 fichajes, por 0,4 M $ con unos ingresos de 78,3 M $ | Lista fija por ventana, preaviso y finiquito por contrato (§4.3) |
| D2 | **Patrocinios de evento sin hueco.** `addSponsor` no pone `tier` (`events.js:307`) y `packagedDeals` los ignora (`sponsors.js:32`) | 6 contratos firmados y 3 huecos aún libres | Todo contrato pasa por la mesa y ocupa hueco |
| D3 | **Los eventos que tocan el coche no hacen nada.** Escriben `team.car` (`events.js:119,127,163,240`), pero la carrera lee `parts.cars` (`parts.js:131`) y `syncCar` recalcula la cifra (`parts.js:141`) | Aero 88,9 con −2 vuelve a 88,9 tras un GP | Usar `applyAreaGain` (`development/index.js:549`). Hoy pagar la reconstrucción es tirar el dinero y negarse al proveedor es gratis |
| D4 | **Promesa de última hora.** Solo se mira el rol al cerrar el año | Subir a «igualdad» antes de liquidar y bajarlo después: confianza +2 | Evaluación por GP (§7.2) |
| D5 | **Patrocinios que siguen al jefe.** Al cambiar de equipo solo se filtran por fecha (`offseason.js:368`) | Un contrato firmado con Force India paga en McLaren | Los contratos pertenecen al equipo |
| D6 | **Rumores sin causa.** `updateLeads` elige con su propia semilla (`paddock.js:24-65`) y `openAiMarket` no la lee en estricto | Pistas del último GP antes del mercado que acaban en precontrato: 0 de 44 en estricto, 4 de 44 en Libre (4 semillas) | Las intenciones salen del plan real (§6.1) |

Otros dos, leídos en el código y sin ejecutar. El evento `investor` da 45 M $ de 2024 cada vez que la caja baja de 30 M, a cambio de un puesto en el objetivo, que nunca baja de 1 (`events.js:271-284`). `press-criticism` cambia la confianza sin pasar por `adjustConfidence` (`events.js:141,147`), así que no queda en el historial.

## 3. La realidad por época

Hechos que justifican cada mecánica. Los términos de contratos privados son información de prensa: el juego toma la forma, nunca la cifra como cláusula real de una persona.

| Hecho | Lección de diseño | Fuente |
| --- | --- | --- |
| El contrato de Verstappen hasta 2028 tendría salida si no está entre los tres primeros al parón de verano; para el año siguiente, entre los dos primeros. No es oficial y otros medios dan umbrales distintos | Salida por rendimiento con medida, umbral y fecha de corte | [The Race](https://www.the-race.com/formula-1/max-verstappen-locked-in-red-bull-f1-2026-season-performance-clause), [Crash](https://www.crash.net/f1/news/1075630/1/whats-situation-max-verstappens-red-bull-exit-clause) |
| Hamilton activó en febrero de 2024 una opción de salida anunciada por el propio Mercedes | Opción del piloto con ventana, que puede sorprender al jugador | [Sky Sports](https://www.skysports.com/f1/news/12433/13061567/lewis-hamilton-mercedes-confirm-seven-time-f1-world-champion-activated-release-clause-to-leave-team-and-join-ferrari) |
| McLaren y Ricciardo rompieron en 2022 con indemnización. La opción sería del piloto; la cifra varía entre medios | Una opción solo del piloto encarece despedir | [The Race](https://the-race.com/formula-1/ricciardo-agrees-early-mclaren-exit-plans-to-stay-in-f1), [AP en Fox](https://foxsports.com/articles/f1/mclaren-and-ricciardo-to-split-ahead-of-2023-after-buyout) |
| Senna corrió 1993 con un acuerdo cancelable si el pago no llegaba antes de cada carrera, a un millón por carrera | Contrato por GP: caro, flexible y ligado a la caja | [Autosport](https://www.autosport.com/f1/news/when-senna-signed-a-race-by-race-deal-for-1m-per-race-5477619/5477619/) |
| Räikkönen cobraba en Lotus 50.000 € por punto, según la prensa, y sumó 390 puntos en dos años | Un variable barato en papel puede hundir la caja si el coche va bien | [PlanetF1](https://www.planetf1.com/news/kimi-raikkonen-almost-bankrupted-lotus) |
| La CRB nació tras el caso Schumacher de 1991. Resolvió Button (BAR, 2004) y Piastri (McLaren, 2022) | Doble firma: árbitro, plazo corto y resultado por fecha y validez | [FIA](https://www.fia.com/news/decision-contract-recognition-board-02092022), [Wikipedia](https://en.wikipedia.org/wiki/FIA_Contract_Recognition_Board) |
| Preaviso de los técnicos: de unos seis a más de doce meses; el equipo sigue pagando | Fichar hoy rinde el año que viene | [Autosport](https://www.autosport.com/f1/news/does-gardening-leave-in-formula-1-still-make-sense/10652727/) |
| Newey quedó apartado de Williams desde finales de 1996 y empezó en McLaren el 1 de agosto de 1997 | El preaviso también existe en los noventa | [grandprix.com](https://www.grandprix.com/news/newey-joins-mclaren.html) |
| Red Bull y Fallows fueron a juicio en 2021; en enero de 2022 se pactó su salida para abril | La salida anticipada se negocia entre equipos | [Sentencia EWHC 3502](https://caselaw.nationalarchives.gov.uk/ewhc/qb/2021/3502/data.pdf), [F1](https://www.formula1.com/en/latest/article.red-bull-aero-chief-fallows-to-join-aston-martin-in-april-after-agreement-on.5SXTRYMbhlDMSmu1ZZuZC5.html) |
| ING y Mutua Madrileña dejaron Renault el 24/09/2009, tras el fallo sobre Singapur 2008 | Cláusula de imagen con salida inmediata | [Autosport](https://www.autosport.com/f1/news/ing-ends-renault-deal-immediately-4432986/4432986/) |
| Rich Energy anunció la ruptura con Haas en 2019 alegando malos resultados | Un patrocinador puede romper, y puede no ser solvente | [Autosport](https://www.autosport.com/f1/news/144704/rich-energy-says-it-has-terminated-haas-f1-deal) |
| Haas cortó con Uralkali en marzo de 2022. El laudo le dejó la parte devengada y devolvió el resto | Al romper se liquida por fecha | [Motorsport Week](https://www.motorsportweek.com/2024/06/23/arbitration-court-rules-in-haas-favour-over-uralkali-f1-sponsorship-termination) |
| PDVSA pagaba a Williams por el asiento de Maldonado y abonó una salida anticipada. Las cifras son filtraciones | Dinero ligado a un piloto: si él se va, se va el dinero | [Autosport](https://www.autosport.com/f1/news/113726/maldonado-payoff-aids-williams-profits) |
| El patrocinio comercial llega en 1968. La UE veta el del tabaco desde el 31/07/2005 | Categorías con fecha de entrada y de salida | [Motor Sport](https://www.motorsportmagazine.com/archive/article/july-2015/136/how-f1-picked-habit), [Tobacco Control](https://tobaccocontrol.bmj.com/content/14/5/296) |
| Lo que mide un patrocinador: objetivos pactados, valor en medios y hospitalidad. Fuente: una agencia, con interés propio | La activación cuesta tiempo y dinero y sube la renovación | [RTR Sports](https://rtrsports.com/en/blog/formula-1-sponsorship-roi/) |
| El DFV se vendía a cualquiera por 7.500 £ | Hasta los ochenta, el motor cliente es una compra | [Wikipedia](https://en.wikipedia.org/wiki/Cosworth_DFV) |
| Red Bull se quedó casi sin motor en 2015: Mercedes y Ferrari no le suministraron | Un rival fuerte paga más o recibe un no | [Motorsport](https://us.motorsport.com/f1/news/top-stories-of-2015-16-f1-s-biggest-saga-red-bull-v-renault/2963810/) |
| En 2026 cada fabricante debe poder suministrar a T = ⌈(11 − A)/(B − C)⌉ equipos. A = equipos con fabricante nuevo, B = fabricantes, C = fabricantes nuevos | Red de seguridad: nadie se queda sin motor, pero le toca el que menos clientes tiene | [Autosport](https://www.autosport.com/f1/news/what-f1s-rules-say-about-alpines-engine-choice-for-2026/10624547/) |
| Exceso menor del techo en 2021: 7 M $ y −10 % de ensayos | Ya está en `finance.json costCap.breaches` | [ESPN](https://www.espn.com/f1/story/_/id/34895717) |

**Cláusulas disponibles por época** (NV salvo lo citado): prima, fijo y duración siempre; por carrera y por punto siempre; opción de equipo o de piloto desde 1980; salida por rendimiento desde 1990; árbitro de contratos desde 1992 (antes, tribunales, más lento); preaviso de técnicos de 0–3 meses hasta 1989, 3–6 en 1990–2009 y 6–12 desde 2010; cláusula de imagen desde 1995; derechos digitales desde 2010.

### 3.1 Qué funciona y qué falla en el género

- **Una oferta exacta que siempre se acepta mata el mercado.** Pasó en Football Manager ([PC Gamer](https://www.pcgamer.com/football-manager-players-are-exploiting-a-bug-in-its-naive-ai-to-buy-the-best-players-in-history-for-less-than-1-of-their-value), solo titular; el detalle no se pudo leer). Aquí ninguna cláusula suma valor sin límite.
- **Promesas que se quitan en cada mesa sin coste son ruido.** Es una queja de jugadores de FM recogida en foros ([hilo](https://lr.eu.psf.lt/r/footballmanagergames/comments/1f6ek08/what_is_your_biggest_annoyance_of_football), opinión). Aquí el agente pide como mucho una condición extra, y sale de su interés real.
- **Patrocinio como tarea repetida.** Un análisis de F1 Manager 24 lo llama agotador ([GGRecon](https://www.ggrecon.com/reviews/f1-manager-2024-review/)). Aquí se planifica por trimestre y se delega.
- **Historias modulares.** Las piezas que se desbloquean por estado se combinan bien, pero piden muchas para no sentirse vacías; elegir solo por relevancia puede escoger un mal momento ([Emily Short](https://emshort.blog/2016/04/12/beyond-branching-quality-based-and-salience-based-narrative-structures/)). Por eso hay condición, relevancia y director.
- **Ritmo de tensión y descanso**, sin rematar a quien va mal ([RimWorld](https://rimworldwiki.com/wiki/Storyteller)).
- **Concesión en el tiempo.** La curva dura o blanda según el carácter viene de [Faratin, Sierra y Jennings](https://eprints.soton.ac.uk/252194/1/RAS.pdf).

## 4. La mesa de negociación

### 4.1 Modelo común

Una propuesta `x` es un vector de asuntos. Cada parte la valora entre 0 y 1:

```text
S(x)  = Σ wᵢ · vᵢ(xᵢ)                 Σ wᵢ = 1, vᵢ ∈ [0,1], monótona y con tope
R     = R₀ + a_alt·(2·alt − 1) − a_conf·τ − a_nec·nec + ε        límite de ruptura (oculto)
A₀    = min(0,95, R + 0,18 + 0,10·audacia)                       aspiración inicial
A(t)  = R + (A₀ − R)·(1 − (t/T)^(1/β))                           aspiración en la ronda t
acepta si S(x) ≥ A(t)
insulto si S(x) < R − 0,12  →  paciencia −2 y confianza −5
repetir la misma oferta     →  paciencia −1 adicional
```

| Símbolo | Qué es | Valor inicial (NV) |
| --- | --- | --- |
| `alt` | Su mejor alternativa, 0..1: rivales con intención real, contrato en vigor, ventas propias | Calculada |
| `τ` | Confianza en ti, −1..1 (§7.1) | Calculada |
| `nec` | Urgencia: contrato que acaba, asiento o hueco sin cubrir | Calculada, `a_nec` 0,08 |
| `R₀`, `a_alt`, `a_conf` | Base y sensibilidades | 0,50 / 0,10 / 0,06 |
| `ε` | Rareza del trato, fija por `dealId` | N(0; 0,04) |
| `T` | Paciencia en rondas | 3 a 6 |
| `β` | Carácter: < 1 aguanta hasta el final, > 1 cede pronto | 0,35 a 1,75 |

**Contraoferta.** Parte de tu última oferta y sube hasta `A(t)` por los asuntos donde más gana la otra parte. Así cada contraoferta enseña algo de sus prioridades y nunca pide algo inconexo.

**Azar.** `ε`, `T`, `β` y los pesos se sortean una vez con `substream(seed, "deal", dealId)` y se guardan. Las respuestas no llevan más azar: recargar no cambia el resultado (RF-SIM-15).

**Plazos.** Cuenta en GP, con el reloj que ya existe (`advanceNegotiations`, `market.js:157`). En pretemporada e invierno se usan 3 semanas de despacho. Un trato puede cerrarse por acuerdo, ruptura, caducidad, rival o hecho nuevo (lesión de calendario, cambio de reglamento, venta).

**Rivales.** Solo encarecen los que tienen intención real en fase de contacto. El jugador ve el número de interesados si lo ha contrastado. Afirmar un rival que no existe es un farol (§4.4).

**Levantarse.** Siempre disponible. Deja la última oferta de la otra parte viva 1 GP con probabilidad ligada a `nec`; si vuelve, vuelve con `A` más bajo. Una ruptura propia no resta confianza; una de las suyas por insultos, sí.

### 4.2 Información

| Capa | Contenido | Cómo se conoce |
| --- | --- | --- |
| Pública | Edad, resultados, fin de contrato, puesto | Siempre |
| Estimada | Pesos e intervalo de salario | Dossier: amplitud ±25 % sin trabajo, ±8 % con ficha completa |
| Privada | `R`, `β`, `T`, fecha límite real, alternativa | Preguntas, rumores fiables, conducta en la mesa |
| Secreta del motor | `ε`, plan de los rivales | Nunca se muestra ni se da al LLM |

Una pregunta (`ask`) gasta uno de los dos contactos por GP (`paddock.json market.contacts`). La respuesta es cierta, evasiva o interesada: `P(cierta) = 0,55 + 0,35·max(0, τ)`. Nunca hay una mentira rotunda de una persona real; la respuesta «interesada» exagera un interés que ya tiene.

### 4.3 Adaptadores

| Contraparte | Asuntos | Pesos según | Alternativa | Particular |
| --- | --- | --- | --- | --- |
| **Piloto** | Fijo, prima, variable, rol, años, asiento, opciones, salidas, días de promoción | Prioridad ya sembrada: `sport`, `stability`, `status` (`paddockDialogue.js:7`) | Intenciones rivales, renovación, continuidad (`marketIntelligence.js`) | Valor base = `assessOffer`; las cláusulas suman aparte |
| **Técnico** | Sueldo, años, autonomía, medios, rol, fecha de llegada | Perfil: constructor, gestor, artesano, ambicioso | Su equipo contraoferta una vez | Preaviso `L`; acortarlo se negocia con su equipo |
| **Patrocinador** | Fijo por GP, bonus, años, espacio, exclusividad, días de activación, salidas | Sector y objetivo: visibilidad, ventas, imagen, mercado local | Otro equipo de la parrilla | Verificación de solvencia |
| **Proveedor** | Precio, versión, mejoras, plazo de pago, exclusividad, datos | Fabricante, preparador, piezas | Cupo libre de clientes | Límite histórico (abajo) |
| **Junta o inversores** | Meta, dinero extra, paciencia, reserva mínima | Tipo de propietario | Otro jefe | Dos mesas al año (§5.4) |
| **Equipo rival** | Traspaso, salida anticipada de un técnico, cesión de joven | Necesidad y rivalidad | Quedarse con él | Un equipo con el que compites valora menos tu dinero |

**Valor de las cláusulas para un piloto**, que se suma a la nota de `assessOffer`:

```text
salida     = +0,10 · P_piloto(se dispara) · max(0, D_mejor − D_tuyo) / 0,3        tope +0,08
opción     = +0,05 si es suya; −0,05 si es del equipo
variable   → sueldo equivalente = (1 − ρ) · E_piloto[resultado] · importe,  ρ = 0,15 a 0,40
                                                             tope: 50 % del fijo
```

`D` es la deseabilidad (`marketAI.js:87`). `E_piloto` usa la opinión del piloto sobre el coche, que puede ser mejor que la tuya: de esa diferencia salen los tratos con variable alto. La oferta enseña siempre **coste esperado y peor caso** (percentil 90), y el 50 % de esa diferencia entra como compromiso en el plan (§5.1).

**Técnicos.** El preaviso es `L = L_época · (0,6 + 0,4·cargo)`. Hasta que llega, el puesto lo lleva un adjunto (−8 de rating, NV). Acortarlo cuesta `sueldo mensual · meses · 1,5`, que cobra su equipo. Un técnico real solo aparece en los años y equipos que documente el catálogo de personas, y la lista de candidatos queda fija por ventana (tres al año): cierra D1.

**Patrocinadores.** La cartera base sigue siendo `sponsorIncome`. El valor esperado total de lo negociado debe quedar a ±5 % del que dan hoy los 3 huecos (`sponsors.json`, cuotas 0,05, 0,025 y 0,012). Cada contrato lleva una satisfacción `Q` de 0 a 100, que empieza en 60:

```text
ΔQ por GP = 6·(objetivo cumplido − esperado) + 3·(activación hecha/pactada − 1) − 12·daño de imagen
renovación: precio × (0,75 + Q/200);  Q < 25 dos GP seguidos → pide renegociar;  Q < 10 → puede salir
```

La activación sale de una capacidad por trimestre: `2 + nivel de hospitality + (comercial − 50)/15` días. Pasarse baja la moral de los pilotos, no toca su ritmo: el código de carrera no cambia.

**Proveedor y ancla histórica.** Los motores inscritos son ancla fija (SRS §6.1). Con un equipo real solo se negocian precio, mejoras y pagos. Cambiar de motor queda para el equipo propio, para temporadas sin pack real o, si el usuario aprueba una enmienda, para Libre. Desde 2026 rige la fórmula de T.

### 4.4 Actos y papel del LLM

Lista cerrada. Cada acto tiene esquema JSON; lo que no encaja vuelve como «no entendido» y el juego pregunta.

`propose · ask · reveal · concede · trade · accept · reject · ultimatum · cite_rival · promise · apologise · remind · thank · small_talk · pause · walk`

1. El jugador escribe o pulsa.
2. El modelo devuelve `{ act, topics[], terms?, tone, quote }`. `quote` es el trozo del texto que lo justifica: si no aparece literal, se descarta.
3. El motor valida rangos, dinero y época.
4. **Todo acto que obliga (`propose`, `accept`, `promise`, `ultimatum`, `walk`) se enseña como ficha y se confirma con un clic.** Un texto nunca firma nada.
5. El motor responde `{ outcome, reason, facts[], stance }`. El modelo lo redacta sin añadir cifras, nombres ni compromisos que no estén en `facts`.
6. Se guardan el acto, el resultado y el texto mostrado. Al recargar no se vuelve a llamar al modelo.

El tono solo mueve ±2 puntos de confianza por conversación, con tope por trato. Así no se gana una mesa con halagos ni con instrucciones al modelo.

**Farol.** `cite_rival` sin rival real sube la aspiración de presión un 0,03 a tu favor. Se descubre con probabilidad `0,25 + 0,35·red de la contraparte`: entonces confianza −12 y queda en su memoria. Con rival real no hay riesgo.

### 4.5 Medición del prototipo

20.000 contrapartes sembradas, cuatro asuntos. «Excedente» es lo ganado sobre el límite del jugador, en puntos de valor.

| Conducta | Acuerdos | Excedente por acuerdo | Excedente por intento | Rondas |
| --- | --- | --- | --- | --- |
| Pregunta e intercambia asuntos | 0,90 | 0,207 | **0,186** | 3,4 |
| Intercambia sin informarse | 0,79 | 0,169 | 0,135 | 3,3 |
| Concede de forma lineal | 0,74 | 0,146 | 0,107 | 3,3 |
| Sondea de 0,02 en 0,02 | 0,37 | 0,191 | 0,071 | 4,1 |
| Solo sube el dinero | 0,59 | 0,096 | 0,057 | 3,5 |
| Acepta la primera contraoferta | 1,00 | 0,042 | 0,042 | 2,0 |
| Ancla con un insulto y sube | 0,04 | 0,198 | 0,008 | 2,7 |
| Paga el máximo | 1,00 | −0,130 | −0,130 | 1,1 |

El orden es el buscado: informarse y cambiar unas cosas por otras gana; insultar y sondear, no. **Límites:** la primera fila supone que las preguntas revelan los pesos exactos, así que es un techo. Son conductas fijas, no jugadores. Hay que repetirlo con los pesos reales de cada adaptador.

## 5. Presupuesto, piezas y objetivos

### 5.1 Plan de temporada

`budgetPlan` se apoya en `seasonBudget` (`finance/index.js:274`) y añade tres cosas.

**Partidas:** coche actual, coche siguiente, repuestos, instalaciones, pilotos, técnicos, comercial y reserva. Un apunte se asigna por `category` y `meta`, sin tocar el libro.

**Compromisos.** Lo ya firmado y no pagado, por GP: sueldos, finiquitos, cuotas, variables esperados, obras y plazos.

**Tres escenarios** de caja al final del año:

```text
C_q = caja + Σ ingresos_q − Σ compromisos_q − plan pendiente      q ∈ {P10, P50, P90}
meses de aire = caja / gasto neto medio por GP (si es negativo)
```

Los percentiles salen de la posición esperada ± la dispersión real del equipo en el año, no de otra simulación de carreras. El sistema avisa si `C_P10 < 0` o si el techo supera el 92 % (umbral `tight` actual, `finance/index.js:259`).

**Disciplina.** Mover dinero entre partidas es libre hasta el 10 % del plan. Más allá, en un equipo real la junta pide explicación (un correo, nunca un bloqueo). El dueño de su equipo mueve lo que quiera, pero responde ante los inversores por la reserva.

### 5.2 Los dilemas del dinero

| Dilema | A favor ahora | Se paga después | Dónde vive |
| --- | --- | --- | --- |
| Coche actual o siguiente | Puntos y confianza | `nextGains` menores, más en año de cambio | `design.js:59`, `development.json nextYear` |
| Pieza o fábrica | Mejora en 2 a 4 GP | La fábrica rinde varios años | `hq.json buildings` |
| Fijo o variable | Menos coste seguro | Peor caso si el coche va bien | §4.3 |
| Estrella o técnicos | Ritmo inmediato | El técnico rinde en cada diseño | `design.js:55` |
| Repuestos o diseño | Menos riesgo tras un golpe | Llega más tarde la mejora | `parts.spares` |
| Cobrar por adelantado | Caja | −12 % del contrato y menos `Q` | Patrocinio |
| Reserva | Aguanta un mal trimestre | Dinero parado | `freeBudget.reserveShare` 0,15 |

**Ayuda a decidir.** Cada opción muestra «puntos de coche por cada 1 % de `I`», con la misma fórmula de `expectedDesign`, descontando el riesgo de fallo. Ejemplo de coste: un suelo normal de 2012 vale 5,0 M $ × 0,454 = 2,27 M $, el 2,9 % de los ingresos de Force India (78,3 M $).

**Financiación.** Sustituye al evento `investor`. Una sola línea viva a la vez, hasta el 20 % de `I`:

| Vía | Coste | Quién |
| --- | --- | --- |
| Adelanto de premios | 8 % descontado del año siguiente | Todos |
| Aportación de la junta | Meta más alta; confianza −4 | Equipo real |
| Venta de participación | 5 a 15 % del reparto futuro de ambiciones y tienda, y un asiento con voto | Equipo propio |
| Piloto con dinero | Asiento ligado al patrocinador | Todos |

### 5.3 Decisiones de piezas con consecuencias

Modifican parámetros que ya existen en el encargo (`cost`, `rounds`, `quality`, `risk`, unidades). Ninguna escribe `team.car`.

| Decisión | Efecto inmediato | Consecuencia diferida |
| --- | --- | --- |
| Estrenar sin validar | −1 GP | Riesgo × 1,5; si falla, la correlación queda «en duda» 3 GP (riesgo × 1,15 en esa pieza) |
| Aligerar | Calidad × 1,06 | Desgaste × 1,3; `damage.js` la trata como «leve» desde el tercer GP |
| Copiar la tendencia de la parrilla | Riesgo × 0,8 | Calidad × 0,92; sin ganancia de *expertise* |
| Concepto propio | Riesgo × 1,25 | Si sale bien, *expertise* + 4; si no, vuelta atrás a mitad de precio |
| Una sola unidad | Paga una pieza | Uno de los pilotos corre con la vieja: relación y obligación de trato igual |
| Subcontratar | Libera un hueco de fábrica | Coste × 1,2 y filtración posible (nace un rumor cierto) |
| Interpretación atrevida del reglamento | Calidad × 1,10 | Consulta técnica: 30 % de tener que retirar la pieza en 2 GP. Solo Libre o equipo propio |
| Congelar el coche actual | Libera dinero y ensayos | Junta y patrocinadores revisan su expectativa; el equipo pierde moral |
| Volver a la versión anterior | Recupera fiabilidad | El técnico que la defendió pierde confianza |

### 5.4 Objetivos y condiciones

**Carta de mandato.** En pretemporada la junta pone una propuesta en la mesa; a mitad de año hay una revisión. Se parte de `setObjectives` (`board.js:72`), sin cambiar bandas ni pesos.

| Pides | Das | Límite |
| --- | --- | --- |
| +5 % de `I` | Meta un puesto mejor | Hasta 2 puestos sobre lo esperado |
| Un año de paciencia | Meta del año siguiente ya firmada, dos puestos mejor | Una vez cada 3 temporadas |
| Meta más baja | −5 % de presupuesto y revisión en el GP 6 | 1 puesto por debajo |
| Autonomía de fichajes | Reserva mínima del 20 % | Se pierde si la caja baja de ahí |

La recompensa por cumplir escala con la dificultad firmada: `confianza = base · (1 + 0,25·(esperado − meta))`. Pedir una meta fácil da menos confianza y menos reputación, así que no compensa esconder el nivel.

**Condiciones en cualquier contrato.** Una condición es `{ medida, comparador, umbral, ventana, consecuencia }`. Medidas cerradas: puesto en el Mundial, puntos, victorias, podios, delante del compañero, abandonos mecánicos, llegada de una mejora antes de un GP, asiento, activación y pago al día. El motor las comprueba tras cada GP. **Es la misma estructura para objetivos, salidas y promesas.**

## 6. Rumores

### 6.1 De dónde salen

Cada equipo guarda `intents`: lo que de verdad planea. En estricto se derivan del plan del año siguiente, que `openSeasonMarket` ya sabe calcular (`seasonMarket.js:21`), pero adelantado y oculto. En Libre salen de la IA, y `openAiMarket` debe respetarlas salvo que un hecho las rompa.

Un rumor es una **afirmación cerrada** sobre el mundo: `{ sujeto, predicado, objeto, fecha }`. Predicados: habla con, renueva, deja, ficha, lleva mejora, busca motor, busca comprador, recorta, consulta reglamentaria. Tiene una raíz (quién lo vio) y copias.

- **Cierto:** existe la intención.
- **Falso por error:** equipo o fecha equivocados sobre un hecho cierto.
- **Interesado:** lo suelta un agente para subir el precio. Solo desde personas ficticias.
- **Caducado:** fue cierto y se rompió.

Objetivo de cumplimiento (NV): pistas en «rumor», 25–35 %; en «contacto», 45–60 %; en «conversaciones», 70–85 %. Hoy es 0 % y 9 %.

### 6.2 Fuentes y credibilidad

`a` = probabilidad de publicarlo si es cierto; `b` = si es falso (NV).

| Fuente | a | b | Rasgo |
| --- | --- | --- | --- |
| Agente | 0,55 | 0,18 | Interesado |
| Prensa especializada | 0,40 | 0,05 | Tarda un GP más |
| Prensa sensacionalista | 0,50 | 0,35 | Alcance alto |
| Mecánico u hospitality | 0,25 | 0,08 | Solo piezas y ambiente |
| Directivo rival | 0,20 | 0,02 | Requiere confianza |
| Boca a boca o foros (desde 1995) | 0,35 | 0,30 | Casi ruido |

```text
logit p = logit(π) + Σ_raíces log(a/b) + Σ_que callan log((1−a)/(1−b))        π = 0,30
```

Solo cuentan **raíces distintas**. Medido en 200.000 casos: agrupando por raíz, lo que se muestra coincide con lo que pasa (0,85 → 0,85; error de Brier 0,150). Si cada copia cuenta como prueba nueva, un 0,87 mostrado acierta el 0,24 (Brier 0,362). Es la trampa que el jugador debe aprender a ver: muchas portadas pueden ser una sola fuente.

El jugador ve «sin confirmar», «probable» o «muy probable» y la lista de fuentes. El acierto pasado de cada una se aprende: `fiabilidad = (1 + aciertos)/(2 + casos)`.

### 6.3 Difusión y consecuencias

```text
alcance(t+1) = alcance + 0,6·interés·alcance·(1 − alcance) − 0,15·alcance        nace en 0,05–0,20
efecto = k · alcance · p̂(quien lo oye)
```

**El efecto depende de lo que se cree, no de lo que es verdad.** Máximos (NV): moral del piloto afectado −6, confianza de la junta −3, `Q` de un patrocinador −5, `alt` de la contraparte +0,15.

Respuestas: callar, desmentir, confirmar, contrastar (1 contacto), señalar la filtración o usarlo en una mesa. Desmentir algo cierto que luego se confirma cuesta reputación −3 y confianza −8 con quien te creyó. Filtrar tú es posible: 35 % de que se descubra el origen.

**Personas reales.** Solo mercado, contratos, resultados y piezas. Nada de salud, familia, delitos, adicciones ni vida privada. Ninguna frase entre comillas atribuida como cita auténtica; el juego muestra «en esta partida». En estricto no se rumorea la salida de alguien por un accidente real (RF-HIS-00).

## 7. Relaciones y promesas

### 7.1 Confianza

`relations[actorId] = { trust: −100..100, respect: 0..100, debts: [], memories: [≤ 8] }`. Actores: pilotos, agentes, técnicos, patrocinadores, proveedores, equipos, junta y medios.

```text
τ = trust / 100
trust ← trust + δ·(1 − |trust|/140)       cuesta más mover los extremos
por GP: trust ← trust · 0,985             olvida despacio; las memorias marcadas «grave» no decaen
contagio: 25 % del cambio llega a su agente y 10 % a su equipo
```

El respeto mide competencia (resultados, pagos, palabra) y no simpatía: un rival puede respetarte y desconfiar. La relación acompaña al jefe si cambia de equipo. `paddock.memory[id].trust` queda como proyección `round(trust/25)`, para no tocar el diálogo actual ni su límite de ±4.

| Hecho | Confianza | Respeto |
| --- | --- | --- |
| Obligación cumplida / incumplida | +10 / −22 | +4 / −8 |
| Avisar antes de incumplir y compensar | −8 | 0 |
| Pago tarde | −10 | −6 |
| Renovar / ruptura por insultos | +8 / −8 | +2 / −4 |
| Farol descubierto | −12 | −6 |
| Defenderlo en público | +6 | 0 |

### 7.2 Obligaciones

Una promesa es una condición (§5.4) con dueño, plazo y peso. Tipos: igualdad de rol, número uno, primera unidad de una mejora, asiento el año que viene, libertad para negociar, mejora antes de un GP, medios para un técnico, no vender a un rival, días libres, activación, pago puntual y reserva mínima.

- **Evaluación continua.** Las de estado (rol, trato igual) exigen cumplirse al menos el 80 % de los GP desde que empiezan. Esto cierra D4.
- **Tres activas por persona, ocho en total.** La novena exige soltar otra.
- **Contradicciones.** Prometer lo mismo a dos personas avisa antes; si se confirma, ambas podrán descubrirlo.
- **Credibilidad.** El valor de una promesa en la mesa es `peso · (0,3 + 0,7·cumplidas/(cumplidas + rotas + 1))`. Quien rompe su palabra deja de poder pagar con ella.
- **Aviso previo.** El juego avisa 2 GP antes del vencimiento y permite renegociar.

## 8. Motor de historias

### 8.1 Formato

Un arco es un dato validado por esquema, no una función:

```json
{
  "id": "mejora-unica", "scope": ["own", "normal"], "modes": ["strict", "free"], "years": [1976, 2100],
  "when": [{ "fact": "parts.singleUnit", "op": "=", "value": true }], "weight": 1.2, "tension": 0.8,
  "cooldownRounds": 12, "maxPerSeason": 1, "exclusive": ["compañeros"], "sensitivity": "career",
  "cast": { "a": "driver.first", "b": "driver.second" },
  "stages": [{ "id": "reparto", "deadlineRounds": 1, "default": "clasificacion",
    "choices": [{ "id": "a", "effects": [{ "type": "obligation", "kind": "nextUpgrade", "to": "b", "rounds": 4 }], "next": "seguimiento", "delay": [1, 3] }] }]
}
```

**Hechos** (`when`) son lecturas con nombre del estado. **Efectos** son tipados: `cash`, `trust`, `morale`, `confidence`, `reputation`, `fans`, `obligation`, `deal`, `part`, `rumour`, `relation`, `staff`, `flag`, `arc`. No hay código en los datos. Cada opción lleva su `default`: si vence el plazo, pasa algo razonable y nunca lo peor.

### 8.2 Director

```text
candidatos = arcos cuyo «when» se cumple, sin espera ni exclusión
puntuación = peso · relevancia · novedad · e^(−repeticiones)
tensión(t) = 0,72·tensión(t−1) + Σ tensión de los hitos del GP
P(abrir) = min(0,9; (0,12 + 0,10·GP desde el último)·max(0; 1 − tensión/3))
```

Límites: 3 arcos abiertos, 2 hitos por GP, 1 decisión con parada por hueco. Si la confianza de la junta baja de 25 o la caja da para menos de 3 GP, no se abren arcos de golpe; se favorecen los que ofrecen salida.

Medido en 4.000 temporadas de 23 huecos, con 14 arcos posibles: 5,0 arcos, 17,8 hitos y 8,3 huecos tranquilos por año. La racha tranquila más larga fue de 8 huecos: hay que añadir una garantía de un hito cada 4. Hoy hay 8,2 eventos sueltos por temporada (Sauber 2012, 6 semillas).

**Modos.** En estricto ningún arco cambia inscritos, motores, calendario ni reglamento reales, ni el destino de un rival. En Libre sí puede. Los 316 hechos curados (`data/seasons/curated/events.json`) actúan como contexto y nunca como tirada; los marcados `sensitive` no abren arcos ni los empujan, y en ese GP el director no abre nada.

### 8.3 Catálogo

Ámbito: **T** todos, **P** equipo propio, **N** equipo real. Modo: **E** estricto, **L** Libre. Efectos en puntos; dinero en % de `I`. «→n» = n GP después. Las esperas son por GP.

**Pilotos y vestuario**

| # | Arco | Disparo | Etapas | Opciones y efectos | Espera · límite |
| --- | --- | --- | --- | --- | --- |
| 1 | Una sola mejora | Una unidad y dos coches | Reparto → reacción → siguiente pieza | Al mejor clasificado: moral −6 al otro. Al que la necesita: moral −3 y obligación «la próxima es tuya» →4. Esperar a tener dos: −1 GP | 12 · T·EL |
| 2 | El segundo gana | N.º 2 con más puntos en 4 GP | Queja → prueba → final | Igualdad. Plazo de 5 GP con medida. Mantener: moral −8 y su agente escucha →2 | 16 · T·EL |
| 3 | Orden de equipo | Un cambio de posición ordenado (`swap`) | Enfado → reunión → deuda | Compensar en el siguiente. Explicar: depende de τ. Ignorar: confianza −10 | 8 · T·EL |
| 4 | Cláusula en el horizonte | Salida por rendimiento a ≤ 15 % de dispararse | Aviso → corte → decisión | Mejorar el trato. Llevar una pieza prometida. Dejarlo correr y abrir plan B | 1/año · T·EL, 1990+ |
| 5 | Dos firmas | Piloto con preacuerdo tuyo y rival con intención | Choque → árbitro → fallo | Pelear: 1 % y gana la fecha válida. Pactar: compensación. Retirarse | 40 · T·L |
| 6 | El joven aprieta | Júnior con formación ≥ 5 y titular bajo par | Test → presión → asiento | Libre 1. Cesión. Esperar: puede irse →6 | 20 · T·EL |
| 7 | Última temporada | Titular ≥ 36 años y contrato que acaba | Conversación → decisión → relevo | Un año más con rol pactado. Embajador: afición +. Cierre limpio | 1/persona · T·EL; en estricto respeta su año real |
| 8 | Coche contra piloto | 3 abandonos mecánicos seguidos | Paciencia → exigencia → acuerdo | Plan de fiabilidad con fecha. Salir en prensa a defenderlo. Culpar a la suerte: confianza −6 | 10 · T·EL |
| 9 | Piloto con patrocinador | Caja P10 negativa y asiento libre | Oferta → pagos → conflicto | Aceptar: +6 a 12 % ligado al asiento. Solo reserva. Rechazar. Si el pago falla →5, decidir | 30 · T·EL, piloto ficticio en E |
| 10 | Vestuario dividido | Diferencia de τ ≥ 50 entre pilotos | Roce → bandos → regla | Reglas de carrera escritas. Mediar. Elegir uno | 14 · T·EL |

**Técnicos y fábrica**

| # | Arco | Disparo | Etapas | Opciones y efectos | Espera · límite |
| --- | --- | --- | --- | --- | --- |
| 11 | Llaman a tu director técnico | Rating ≥ 66 y contrato ≤ 1 año | Rumor → oferta → salida | Mejorar. Más autonomía (obligación). Dejarlo ir y cobrar el preaviso | 16 · T·EL |
| 12 | La espera | Técnico fichado en preaviso | Espera → atajo → llegada | Pagar la salida anticipada. Aguantar con el adjunto. Pactar cesión de joven | 1/fichaje · T·EL |
| 13 | No correla | Diseño fallido o ensayo perdido | Dudas → prueba → rumbo | Gastar un GP en validar. Volver atrás. Insistir: riesgo × 1,25 | 8 · T·EL |
| 14 | Dos filosofías | Técnico y jefe con τ < 0 entre sí | Debate → concepto → resultado | Respaldar a uno: el otro −12. Hacer dos conceptos: coste × 1,6. Fijar criterio | 24 · T·EL |
| 15 | La grieta del chasis | Pieza en «leve» con más de 5 GP | Hallazgo → decisión → GP | Cambiarla. Reparar: riesgo × 1,2. Una carrera más | 10 · T·EL |
| 16 | Zona gris | Pieza con interpretación atrevida | Consulta → fallo → respuesta | Defender: 0,6 %. Retirar. Preguntar por la de otro: relación −10 | 20 · P·EL, N·L |
| 17 | El mejor mecánico | Obra o presupuesto recortado | Cansancio → petición → fin de año | Contratar. Rotar. Seguir: `pitCrew` −3 temporal | 14 · T·EL |
| 18 | Obra parada | Mejora de edificio y caja justa | Sobrecoste → ajuste → entrega | Pagar +15 %. Recortar un nivel de efecto un año. Aplazar 3 GP | 20 · T·EL |

**Dinero, marcas y proveedores**

| # | Arco | Disparo | Etapas | Opciones y efectos | Espera · límite |
| --- | --- | --- | --- | --- | --- |
| 19 | El socio quiere más | Q ≥ 80 a mitad de contrato | Propuesta → prueba → principal | Subir de nivel con exclusividad. Alargar. Mantener | 16 · T·EL |
| 20 | Marca incómoda | Daño de imagen o Q < 25 | Llamada → plan → revisión | Compensar con días. Rebajar un 10 %. Dejar que salga y liquidar por fecha | 12 · T·EL, 1968+ |
| 21 | Fin de una categoría | Sector con fecha de salida en ≤ 2 años | Aviso → sustitución → cambio | Buscar relevo pronto. Apurar: cobro +10 % y riesgo de hueco | 1/partida · T·EL, sector con campo `to` |
| 22 | Pago que no llega | Solvencia < 0,4 (solo ficticios) | Retraso → excusa → cierre | Esperar un GP. Quitar el logo. Reclamar: cobra el 60 % →8 | 24 · T·EL |
| 23 | Dos marcas, un sector | Exclusividad en conflicto | Aviso → elección | Renegociar la primera. Renunciar. Fingir: se descubre →2 | 20 · T·EL |
| 24 | El motor del año que viene | Contrato de motor ≤ 1 año | Sondeo → mesas → firma | Renovar. Cambiar. Ir con el asignado. En E y N solo precio y mejoras | 1/contrato · P·EL, N·condiciones |
| 25 | Versión antigua | Cliente con mejora retrasada 2 GP | Queja → respuesta | Pagar el adelanto. Reclamar contrato. Aliarse con otro cliente | 14 · T·EL |
| 26 | Al borde del techo | Techo > 92 % | Aviso → recorte → auditoría | Recortar repuestos. Congelar I+D. Pasarse y asumir la banda | 1/año · T·EL, 2021+ |
| 27 | Trimestre seco | Aire < 4 GP | Plan → medidas → salida | Adelanto. Vender un contrato. Recortar plantilla. Nunca aparece dinero gratis | 12 · T·EL |

**Junta, propiedad y paddock**

| # | Arco | Disparo | Etapas | Opciones y efectos | Espera · límite |
| --- | --- | --- | --- | --- | --- |
| 28 | Cambio en la junta | Dos temporadas bajo la meta | Relevo → presentación → mandato | Defender el plan. Aceptar meta nueva. Pedir medios | 40 · N·EL, consejero ficticio |
| 29 | El ultimátum | Confianza < 25 | Carta → 4 GP → veredicto | Plan medible. Pedir tiempo. Dimitir con reputación | 20 · N·EL |
| 30 | Oferta de otro equipo | Reputación sobre la de tu equipo | Contacto → secreto → decisión | Escuchar: riesgo de filtración. Usarlo para tu mandato. Rechazar: junta +4 | 20 · T·EL |
| 31 | Sospecha de filtración | Rumor cierto sobre una pieza tuya | Búsqueda → prueba → medida | Dosier falso para localizarla. Cerrar el círculo: diseño −5 % 3 GP. Dejarlo | 24 · T·EL, implicado ficticio |
| 32 | Enemistad con un rival | Relación con un equipo < −40 | Pullas → choque → tregua | Escalar: afición +2, rival −10. Pactar. Ignorar | 16 · T·EL |
| 33 | La votación | Mitad de año y reglas abiertas | Propuesta → votos → regla | Votar por interés. Canjear votos (obligación). Abstenerse | 1/año · T·**L** (RF-INB-03) |
| 34 | La portada equivocada | Rumor falso con alcance > 0,5 | Salida → respuesta → resto | Desmentir. Callar. Enseñar datos | 10 · T·EL |

**Solo equipo propio**

| # | Arco | Disparo | Etapas | Opciones y efectos | Espera · límite |
| --- | --- | --- | --- | --- | --- |
| 35 | El primer empleado | Temporadas 1 a 3 | Recuerdo → oferta rival → destino | Participación simbólica. Ascenso. Despedida: memoria «grave» | 1/partida |
| 36 | Un socio con ideas | Participación vendida | Petición → voto → pulso | Ceder el color o el nombre. Recomprar. Negarse: −6 | 20 |
| 37 | La oferta de compra | Puntos dos años seguidos | Carta → visita → firma | Vender una parte. Vender todo y seguir como jefe. Seguir solo: afición +5 % | 40 |
| 38 | Primer podio | Hito del historial (`ownTeam/history.js`) | Fiesta → expectativas → invierno | Bono a la plantilla 0,4 %. Reinvertir. Subir la ambición | 1/partida |
| 39 | La grada de casa | GP en el país del equipo | Entradas → semana → balance | Precio bajo. Precio alto. Día de fábrica: activación −2 | 1/año |
| 40 | Fábrica prestada | Edificios alquilados (`rentShare`) | Aviso → decisión → mudanza | Comprar. Renovar +20 %. Compartir con otro equipo: filtraciones | 1/partida |

Quedan fuera por norma: accidentes mortales, lesiones reales, dopaje, delitos, política y vida privada. Los arcos 9, 22 y 31 usan solo personas y empresas ficticias en el papel dudoso.

### 8.4 Ejemplo completo

GP 6. Llega un suelo y solo hay uno (arco 1). El jugador se lo da al primer piloto y promete la siguiente unidad al segundo: nace una obligación con plazo de 4 GP. GP 8: un mecánico comenta que la siguiente unidad se ha retrasado; es un rumor cierto. GP 9: el aviso previo permite adelantar la fabricación con ritmo acelerado (× 1,5) o renegociar. Si vence sin cumplirse, la confianza cae 22, su agente sube `alt` y, al abrir la renovación, pide una salida por rendimiento. La causa y el efecto quedan en la memoria y el LLM puede citarlos, porque son hechos guardados.

## 9. Los rivales juegan con las mismas reglas

- **Misma valoración.** `S`, `R` y las condiciones son idénticas. La IA no ve los datos ocultos del jugador.
- **Trato rápido entre IA.** Rejilla de hasta 200 propuestas y elección de `max (S_a − R_a)^½ · (S_b − R_b)^½`. Sin rondas.
- **Bolsa por equipo.** `ingresos · (0,85 a 1,05)` menos compromisos. Un rival no puede prometer más de lo que tiene. Es un agregado, no un libro completo.
- **Política.** Amplía `teamPolicy` (`paddockPolicy.js:15`) con paciencia, palabra y agresividad, sembradas por equipo.
- **Obligaciones.** También cumplen o rompen, y eso alimenta rumores y relaciones.
- **Te buscan.** Hasta dos propuestas al año: traspaso, técnico, cesión, motor o voto.
- **Estricto.** Las plantillas y motores reales mandan; la IA solo decide el precio y el momento. Las simulaciones de espectador del criterio 7.2 no ejecutan nada de esto (`closeSpectatorWeekend`, `career.js:1328`).

## 10. Carrera normal y Mi equipo

| Aspecto | Carrera normal | Mi equipo |
| --- | --- | --- |
| Quién manda | Una junta con mandato | Tú, con inversores que miran la caja |
| Presupuesto | Carta de mandato; mover más del 10 % se explica | Libre; la reserva es tu red |
| Fin de la partida | Confianza cero o dimisión; hay ofertas (`board.js:251`) | Quiebra o retirada de inversores (`board.js:194-220`) |
| Dinero extra | Aportación con meta más alta | Venta de participación, con voto |
| Pilotos y técnicos | El nombre del equipo atrae | Atrae el proyecto: autonomía, rol, participación |
| Motor | El real; se negocian condiciones | Mesa completa con fabricantes de la época |
| Patrocinio | Cartera heredada y 3 huecos | Marca propia: espacio en el coche y casco, tienda, sede |
| Objetivos | Bandas y metas de la junta | Ambiciones (`ownTeam/ambitions.js`) y metas de inversores |
| Relación | Con la persona y con la institución | La institución eres tú: todo recae en ti |
| Arcos | 28 y 29 | 35 a 40 |
| Fundador | — | Da una carta de mesa: piloto (rol), empresario (activación), ingeniero (autonomía), heredero (adelanto), mecánico (taller), promotor (afición) |

El fundador ya da ventaja y coste (`own-team.json founders`). La carta añade **un tipo de argumento** una vez por ventana, nunca más rating.

## 11. Estado, módulos y datos

```text
career.gestion = {
  v: 1,
  deals: { [id]: { kind, actorId, teamId, opened, deadline, status, hidden: { w, R, beta, T, eps },
                   table: x, rounds: [{ by, act, terms, outcome, reason, round }], known: { w, range } } },
  contracts: { [id]: { ref, clauses: [condición], paid, due } },
  obligations: [{ id, to, condición, from, until, held: [n, total], state }],
  relations: { [actorId]: { trust, respect, memories: [] } },
  intents: { [teamId]: [{ kind, target, since, until, broken? }] },
  rumours: [{ id, claim, truth, roots: [], reach, born, state }],
  sources: { [id]: { hits, cases } },
  budget: { plan: {…}, moved, commitments: [], line: null },
  arcs: { open: [{ id, arc, stage, cast, due, flags }], done: [{ arc, year, choice }], cooldown: {}, tension },
  talk: [{ dealId | arcId, turn, act, text, shown, model }]
}
```

**Módulos nuevos:** `engine/deals/{core,clauses,acts}.js` y `adapters/{driver,staff,sponsor,supplier,board,team}.js`; `engine/relations.js`; `engine/rumours.js`; `engine/budgetPlan.js`; `engine/stories/{director,facts,effects}.js`.

**Datos:** `data/balance/{deals,relations,rumours,budget-plan,stories}.json` con su esquema en `engine/packs/schema/`; arcos en `data/stories/*.json`; textos ES y EN en `components/gestion/texts.js`, con claves comprobadas por test.

**Enganches**

| Momento | Sitio | Añade |
| --- | --- | --- |
| Tras cada GP | `career.js:1298` | Condiciones, variables, `Q`, pagos |
| Después de la junta | `career.js:1301` | Obligaciones y relaciones |
| Tras el paddock | `career.js:1320` | Intenciones, rumores y plazos |
| Hueco entre GP | `events.js:313` | El director sustituye al sorteo; misma parada única |
| Fin de temporada | `career.js:1425` | Liquidación final |
| Temporada nueva | `offseason.js:408` | Ventanas, mandato, plan; los contratos de equipo no viajan |

**Guardado.** Versión 10. La migración de la 9 crea `gestion` vacío, pasa `promises` a obligaciones, copia `paddock.memory` a `relations` (× 25), da `tier: "supplier"` a los patrocinios de evento y conserva las negociaciones abiertas. Límites: 24 tratos cerrados, 40 rumores, 60 arcos terminados y 200 turnos de charla. Objetivo: menos de 60 KB por temporada antes de comprimir (sin medir).

**Azar.** Flujos nuevos con nombre propio (`deal`, `rumour`, `story`…). No se toca ninguno de los actuales: el resultado de una carrera no cambia.

## 12. Equilibrio y abusos

| Abuso | Defensa |
| --- | --- |
| Guardar y recargar para sondear | El límite está fijado por `dealId`; recargar solo da información. Se guarda tras cada acto. Opción de partida de un solo guardado |
| Sondeo fino | Medido: 0,071 por intento frente a 0,186. Repetirse gasta paciencia |
| Variables imposibles («1 M por victoria» con un coche último) | Cuenta la expectativa del piloto, con tope del 50 % del fijo y del 8 % de `I` en el peor caso |
| Cobrar dos veces por el mismo resultado | Suma de bonus por GP ≤ 1,5 veces el fijo del contrato |
| Prometer de todo | Tres por persona, ocho en total, y la credibilidad cae |
| Bajar la meta a propósito | Menos presupuesto, confianza y reputación |
| Vivir de financiación | Una línea viva, 20 % de `I`, coste creciente |
| Reciclar técnicos (D1) | Lista por ventana, preaviso y contrato |
| Fichar y vender pilotos | Sin traspaso en 6 GP; compensación ligada al salario pagado |
| Rumores propios en bucle | 35 % de ser descubierto y fuente quemada |
| Convencer al modelo con texto | Acto cerrado, `quote` literal, ficha y clic |
| Ignorar todos los correos | Opción por defecto razonable, siempre algo peor que decidir |
| Saber historia real | Es parte del modo. En estricto los fichajes reales de rivales no se bloquean, pero el precio refleja `alt` |

**Metas de calibración** (100 carreras por perfil: prudente, agresivo, tacaño y automático; años 1980, 1994, 2005, 2012 y 2024):

- Mesas con acuerdo: 55–75 % con un jugador razonable.
- Diferencia de puntos entre el mejor y el peor perfil sensato: ≤ 20 %. Ningún perfil domina en más de 3 de los 5 años.
- Caja al cierre dentro de ×0,8 a ×1,5 de la inicial en automático, como exige hoy `seasonBalance.test.js`.
- Automático nuevo frente a la versión actual: ±1 puesto medio de constructores.
- Obligaciones cumplidas por el jugador prudente: ≥ 85 %.
- Rumores: lo mostrado se desvía ≤ 5 puntos de lo ocurrido en cada tramo.
- Arcos: 4 a 7 por temporada; el mismo arco, como mucho en el 25 % de las temporadas seguidas.

## 13. Entrega y pruebas

1. **Arreglos** D1 a D6, con un test por defecto. Cambian el equilibrio: repetir `seasonBalance` y `ownTeamStudy`.
2. **Núcleo:** condiciones, obligaciones, relaciones, guardado v10.
3. **Mesa** con pilotos; `negotiations.test.js` debe seguir en verde sin cláusulas nuevas.
4. **Patrocinio y técnicos**, con el catálogo de personas reales.
5. **Plan de presupuesto y mandato.**
6. **Intenciones y rumores.**
7. **Director** con los 12 eventos migrados y los arcos 1, 2, 4, 8, 11, 12, 19, 20, 27, 29, 35 y 37. Después, el resto.
8. **LLM** encima de actos que ya funcionan con botones.

Pruebas obligatorias: determinismo con la misma lista de actos; recarga a mitad de mesa; cada arco alcanza un final por todas sus ramas; ningún arco ni cláusula fuera de su época (1976–2026); estricto no altera inscritos, motores ni calendario; una GP con hecho `sensitive` no abre arcos; todo se puede jugar sin WebGPU; paridad ES/EN; carreras idénticas con y sin gestión para el mismo coche y pilotos.

## 14. Decisiones para el usuario y puntos abiertos

1. **Cambio de motor en Libre con un equipo real.** El SRS §6.1 lo fija «en ningún modo». Propuesta de enmienda: permitirlo desde la segunda temporada de Libre.
2. **Quinto cargo.** El SRS pide cinco roles (RF-STF-01) y hay cuatro cargos técnicos y comerciales en `STAFF_ROLES`. El adaptador admite cualquiera; el catálogo de personas debe decidir la correspondencia.
3. **Los arreglos D1 y D2 quitan dinero y rating fáciles.** Las partidas en marcha se notarán más duras.
4. **Sin verificar:** duración del preaviso y cláusulas por década, pesos por sector, solvencia, las fechas de salida de cada sector, fiabilidad de fuentes, y qué temporadas tuvo cada opción de contrato. Son diseño, no historia.
5. **Tabaco.** No está entre los sectores de `sponsors.json` y no se propone añadirlo. El arco 21 funciona con cualquier sector que lleve fecha de salida.
6. **Tamaño del guardado y coste por GP** del director y los rumores, sin medir. Meta: < 20 ms por GP.
7. **Volumen de texto.** Cuarenta arcos con unas tres etapas y tres opciones son unas 360 opciones, en dos idiomas. Sin modelo, la variedad depende de ese texto.
