# 01 · El motor de gestión tal como es

27/12/2026 · rama `wp/urban-rebuild`, commit `eee5a0f2b` · fase de investigación, sin cambios de código.

Rutas relativas a `overcut/frontend/src/modules/overcutManager/`, salvo que se indique otra. Requisitos afectados: RF-CAR-03/05/06, RF-DEV-01…08, RF-STF-01…08, RF-HQ-01…03, RF-FIN-01…05, RF-INB-01…03, RF-HIS-00, RF-SIM-15, RNF-01, 05, 06, 07, 08, 09 y 11.

Cada afirmación lleva una de estas marcas cuando importa:

- **[E]** ejecutado hoy con un guion de Node sobre el motor real.
- **[L]** deducido leyendo el código, sin ejecutarlo.
- **[P]** propuesta de este documento. No existe todavía.

## 1. Conclusiones

1. La base es sólida: un único objeto JSON, azar sin estado, migraciones y separación entre hechos (motor) y frases (interfaz). Cuatro GP con guardado y carga tras cada uno dan un estado idéntico al de la partida sin guardar **[E]**.
2. La profundidad es desigual. I+D, contratos de pilotos y libro contable son hondos. Personal, patrocinio, junta, rumores y sucesos son superficiales.
3. El invierno y la pretemporada no tienen calendario. Solo existen días entre dos GP (`engine/interval.js:14`). Es el mayor hueco para negociar, presupuestar y contar historias.
4. Los sucesos son 13 plantillas sueltas (`engine/events.js:41`), sin cadenas, personajes ni memoria. Tres de ellas cambian el coche en un campo que la carrera no lee **[E]**.
5. Siete de los doce efectos de los edificios no hacen nada y la sanción por superar el techo no afecta al jugador **[E]**.
6. Ya existe un filtro de hechos para las conversaciones (`supported`, `engine/paddockDialogue.js:36`). El LLM debe entrar por ahí.
7. El guardado tiene margen, pero finito: 443 KiB tras tres temporadas **[E]**, con un tope de 960 KiB en el servidor.

## 2. Línea temporal

### 2.1 Fases y ciclo

`PHASES` (`engine/career.js:81`): `preseason → racing → review → offseason`, más `ended`. `nextAction` (`:1472`) decide el botón Continuar: `ended`, `review`, `new-season`, `calendar` o `race`.

| Momento | Función | Qué pasa |
| --- | --- | --- |
| Creación | `createCareer` `career.js:121` | Mundo, equipo propio, objeto `career` (`:176`), I+D, finanzas, objetivos, bienvenida, historia, paddock (`:238`) |
| Fin de semana | `startWeekend` `:406` → `completeRace` `:1120` | **Fuera de alcance.** `completeRace` llama a `afterRaceMorale` (`:1238`) |
| Cierre del GP | `closeWeekend` `:1281` | Orden fijo, ver 2.2 |
| Días hasta el siguiente GP | `beginInterval` / `advanceInterval` `interval.js:14/:46` | Avance día a día. Una oportunidad de suceso por hueco |
| Fin de temporada | `endSeason` `:1421` | Revisión, premios y techo, promesas, equipo propio, ofertas de trabajo |
| Entre temporadas | `openOffseason` `:1466` → `startNextSeason` `offseason.js:95` | Una sola transacción. El jugador solo pulsa botones entre ambas |

### 2.2 Orden exacto de `closeWeekend`

1. Atajo de espectador (`career.js:1288`). Usa `closeSpectatorWeekend` y omite la gestión. La validación 7.2 depende de ello.
2. `progressDevelopment` (`:1290`), `hqAdvance` (`:1292`), `developmentAfterRace` (`:1294`), `rivalDevelopment` (`:1295`).
3. `financeAfterRace` (`:1298`), `ownTeamAfterRace` (`:1300`), `boardAfterRace` (`:1301`), `fileRaceReport` (`:1302`).
4. Ofertas si te despiden (`:1303`). Correos «market-open» (`:1306`) y «expiring» (`:1307`).
5. `weekend = null`, `round++`, `globalRound++` (`:1312`).
6. Con interfaz, `beginInterval`. Sin ella, `maybeEvent` y `deliverHistoryEvents` de golpe (`:1315`).
7. `closeUnavailable`, `advancePaddock` (`:1320`), `openSeasonMarket` (`:1321`) y `endSeason` si era el último GP.

**Consecuencia:** hay dos caminos, interactivo y directo. Todo paso con fecha debe dar el mismo resultado en ambos. Hoy lo protege `interval.test.js`.

### 2.3 Dónde caben pasos nuevos

| Hueco | Estado | Uso posible [P] |
| --- | --- | --- |
| Días entre GP | Existe, si hay más de 3 días entre carreras | Reuniones, plazos, respuestas de agentes y patrocinadores, capítulos de historia |
| Tras `boardAfterRace`, antes de `fileRaceReport` | Existe | Condiciones de patrocinio y objetivos. Así entran en el informe del GP |
| Tras `advancePaddock` | Existe | Rumores nuevos y avance de arcos, con el resultado y el mercado ya resueltos |
| Mitad de temporada | Parcial: `midSeasonReview` (`board.js:173`) y tercera ronda de patrocinio | Reunión con la junta y revisión del presupuesto |
| Invierno | **No existe** | Plan anual, contratación y renovación de patrocinio |
| Pretemporada antes de la ronda 1 | **No existe** | Presentación, objetivos negociados y primer arco |

Para el invierno, la vía de menor riesgo es un intervalo con el mismo cursor que `career.interval`, abierto en `openOffseason` y servido por `nextAction` como `calendar`. `currentInterval` exige hoy que el cursor corresponda a la ronda en curso, así que hay que ampliarlo con un tipo (`race`, `winter`, `preseason`). El modo espectador y la temporada personalizada no deben abrirlo.

## 3. Estado por sistema

Escala de profundidad: 0 no existe, 1 decorativo, 2 funcional simple, 3 con consecuencias, 4 sistema completo.

### 3.1 Decisiones y sucesos · 1,5

- **Existe.** 13 plantillas en `TEMPLATES` (`events.js:41-303`): sponsor-offer, driver-role, poach-staff, rule-clarification, press-criticism, supplier-price, facility-upgrade, junior-test, fan-day, reliability-scare, poach-driver, investor (solo dueño) y driver-unhappy.
- **Mecánica.** `maybeEvent` (`:313`) tira un 42 % por hueco, con enfriamiento de 4 rondas por plantilla y máximo una. `resolveEvent` (`:330`) aplica la opción. Sin resolver bloquea el avance (`pendingDecision`, `interval.js:36`).
- **Frecuencia medida [E].** Entre 9 y 12 sucesos por temporada en Williams y en un equipo propio (2020–2022, una semilla), y 8,2 de media en Sauber 2012 (seis semillas).
- **Falta.** Cadenas, consecuencias diferidas, personajes recurrentes, plazos, condiciones por época o por historia propia y sucesos fuera de los huecos entre GP.
- **Balance en código.** Pesos, importes y probabilidades están en `events.js`. Incumple RNF-07.
- **Textos duplicados a mano.** Los efectos se repiten en `components/eventEffects.js` y las frases en `components/texts.js`. Un efecto nuevo puede no coincidir con lo que se anuncia.

**Historia real.** `data/seasons/curated/events.json` tiene 316 eventos de 1976 a 2026, de 5 a 8 por año, 8 sensibles [E]. `deliverHistoryEvents` (`history/index.js:132`) los entrega como lectura. Solo seis tienen efecto. `effectOf` (`:69`) nunca lo da a uno sensible (RF-HIS-00). El voto de reglamento (`:43-46`) solo lo usan los tests: RF-INB-03 está sin hacer.

### 3.2 Presupuesto · 3 en contabilidad, 1 en decisión

- **Existe.** `postTransaction` (`finance/ledger.js:125`) mueve saldo y registra. 12 categorías, auditoría (`:155`), límite de 1.200 filas. `raceCostLines` (`finance/index.js:113`), `costCapStatus` (`:248`), previsión `seasonBudget` (`:274`) y cierre con sanciones (`:315`).
- **Falta.** Reparto por áreas decidido por el jugador, reserva, préstamos, flujo de caja, aprobación de la junta y revisión a mitad de año. Los rivales no tienen caja: sus ingresos salen del prestigio.
- **Dos techos a la vez [E].** En McLaren 2024 el techo legado de desarrollo dejaba 60,8 M y el completo 73,3 M (`economy.js:88` y `development/index.js:151` frente a `finance/index.js:248`). Se gasta contra uno y se juzga con el otro. `costCapLeft` (`finance/index.js:264`) solo lo usan los tests.

### 3.3 Instalaciones · 2

- **Existe.** 9 edificios, niveles 1–5, estado, dos obras a la vez (`startUpgrade`, `hq/index.js:218`; `repairBuilding`, `:239`; `hqAdvance`, `:265`).
- **Efectos vivos.** forecastAccuracy, hospitalityIncome y fanGrowth. La fábrica actúa por otra vía, `team.facility`.
- **Efectos sin consumidor.** manufacturingSlots, manufacturingCost, designSpeed, expertiseGain, setupKnowledge, pitStopBonus y reliabilityGain. Solo los pinta `components/Office.js:479`.
- **Túnel y CFD.** Solo los leen los rivales (`paddockPolicy.js:65`) y el informe del paddock (`paddock.js:158`). Subir centro de diseño, túnel y CFD de nivel 1 a 5 deja `designQuote` igual: mismo coste, plazo, riesgo y ganancia **[E]**.
- **Límite.** setupKnowledge y pitStopBonus llegarían a sesiones y paradas, fuera del alcance decidido.

### 3.4 Piezas e I+D · 4

- **Existe.** `designQuote` (`development/index.js:242`), `startDesign` (`:282`), `manufactureParts` (`:317`), `fitPart` (`:338`), `fitNewUnitNow` (`:344`), recursos aerodinámicos desde 2021 (`:196`), daño, repuestos, unidades, madurez, *expertise*, coche del año siguiente y mejoras del proveedor (`design.js:174`). `canFitNow` (`design.js:135`) cierra el montaje durante la sesión.
- **Falta.** Negociar o cambiar de motorista (viene del pack o de la fundación), asignar técnicos a un proyecto, elegir concepto y enterarse de las piezas rivales.
- **Precaución.** `projectQuote` y `startProject` (`career.js:1373/:1398`) son legado de la v1. No construir sobre ellos.

### 3.5 Patrocinio · 1,5

- **Existe.** Tres huecos (major, partner, supplier), tres ofertas por temporada y una a mitad de año, bonus por victoria, podio, puntos, llegar con los dos coches, batir al rival o salir entre los diez primeros. `acceptSponsorOffer` (`finance/sponsors.js:97`) es tomar o dejar. Marcas inventadas y sectores con fechas (RF-FIN-05).
- **Falta.** Negociación, satisfacción, condiciones, penalizaciones, exclusividad por sector, actividades, renovación y competencia con otros equipos.
- **Segundo sistema paralelo.** El suceso `sponsor-offer` crea acuerdos fuera de los huecos (`addSponsor`, `events.js:307`). Ese importe supera con mucho a una oferta normal: en McLaren 2024, entre 0,87 y 3,48 M por GP frente a 0,40 M del patrocinador principal **[E]**. Aceptar seis sucesos seguidos deja libres los tres huecos **[E]**.
- **Contratos que siguen al jugador [E].** Al cambiar de McLaren a Williams, el patrocinador de McLaren vigente hasta 2026 sigue pagando.
- **Sin enlazar.** Los logotipos del coche propio (`ownTeam/brand.js:77`) no dependen de los contratos. `career.sponsorPack` (`sponsors.js:54`) se lee, pero ninguna pantalla lo rellena.

### 3.6 Junta y objetivos · 2

- **Existe.** Rating (`board.js:26`), objetivos según banda (`:72`), estado (`:105`), confianza tras cada GP (`:148`), revisión (`:173`), despido con aviso previo (`:190`), nota de fin de año (`:225`) y ofertas de trabajo (`:251`).
- **Son cuatro objetivos impuestos.** Clasificación de constructores, victorias/podios/puntos, rival directo y saldo no negativo.
- **Falta.** Negociar metas, cambiar presupuesto por resultado, condiciones con plazo, objetivos de cantera o de piezas y propietarios con carácter. La reputación solo se mueve al cerrar el año, salvo por ambiciones.

### 3.7 Personal técnico · 1

- **Existe.** Cuatro puestos (`market.js:428`), una sola nota por persona, plantilla inicial (`:434`), cinco candidatos por puesto (`:446`) y contratación inmediata (`:457`).
- **Usos.** Técnico → ganancia y fallo de diseño. Ingeniería → reglaje y estrategia. Operaciones → fiabilidad y paradas. Comercial → patrocinio.
- **Falta.** Personas reales, contrato con plazo, negociación, rechazo, preaviso, permanencia obligatoria, rasgos, moral y evolución. Solo sube la edad (`offseason.js:370`). RF-STF-01 pide además jefe de aerodinámica e ingeniero de carrera por piloto.
- **Los rivales no tienen técnicos.** Su nivel se deriva del prestigio (`career.js:330`, `:390`). No se puede fichar a nadie *de* un rival.
- **Abuso [E].** Contratar al más barato renueva la lista. En Force India 2012 bastaron tres intentos y 0,4 M para pasar de nota 61 a 77.
- **Datos.** Ningún pack incluye personal. Los nombres se inventan en `names.js`, cuya cabecera prohíbe usar nombres reales de ingenieros. Hay que enmendar esa regla para admitir personal con fuente.

### 3.8 Rumores y paddock · 2

- **Existe.** Una pista por rival que pasa de rumor a contacto y a conversaciones (`updateLeads`, `paddock.js:24`), consultas (`askPaddock`, `:172`, dos por GP), informes técnicos (`:149`) y memoria de confianza entre −4 y 4 (`paddockLog.js`).
- **Diálogo.** 30 intenciones con 4 líneas cada una en `data/paddock-dialogue.model.json`. Los pesos se entrenaron sin conexión. En el navegador no hay LLM ni texto libre.
- **Falta.** Rumores falsos o dudosos, fuentes con fiabilidad, filtraciones propias y temas distintos de los pilotos. Hoy todo rumor refleja la intención verdadera de la IA.
- **IA de desarrollo rival.** Política, foco y reparto en `paddockPolicy.js:15/:23/:41`, con aprendizaje en `:83`. Cantera en `academy.js:36/:50/:78`.

### 3.9 Pilotos y mercado · 3,5

- **Existe.** `askingTerms` (`market.js:77`), `makeOffer` con validación estricta (`:181`), `assessOffer` como única función de aceptación (`:132`), contraofertas (`:203`), paciencia, cláusulas de salida, papeles, reservas y rescisiones. La IA usa `fillRivalSeats` (`marketAI.js:181`) y `openAiMarket` (`:358`), calibrados con f1db.
- **Falta.** Cláusulas de rendimiento y de salida negociables, promesas distintas del papel, representantes con carácter, varios equipos pujando a la vez y charla con efecto. La opción «hablar» de `driver-unhappy` es una moneda al 55 %.
- **Promesas.** Solo existe `role` (`settlePromises`, `events.js:344`). Se juzga el último día: cambiar el papel justo antes del cierre cuenta como cumplida y suma confianza **[E]**.

## 4. Defectos que conviene corregir antes de ampliar

| Id | Defecto | Prueba | Arreglo [P] |
| --- | --- | --- | --- |
| D1 | `rule-clarification` (`events.js:118`), `supplier-price` (`:163`) y `reliability-scare` (`:240`) cambian `team.car`. La carrera lee las piezas (`career.js:336`) y `syncCar` (`development/parts.js:141`) borra el cambio | [E] en las dos primeras: aero 83 → 81,8, nota en pista intacta en 86,054; el GP siguiente repone el coche. La tercera, [L] | Aplicar con `applyAreaGain` (`development/index.js:549`) |
| D2 | Opciones de sucesos cobran sin comprobar el saldo (`events.js:124/:158/:175/:201/:238`) | [E]: saldo 0 → −5 M con `rebuild` | Validar en el motor y mostrar la opción como no disponible |
| D3 | Siete efectos de edificios sin consumidor y túnel/CFD ajenos al jugador | [E] y búsqueda en el código | Conectarlos a `designQuote` y fabricación, con recalibrado |
| D4 | La sanción aerodinámica del techo (`capPenaltyFactor`, `hq/index.js:143`) no cambia el diseño del jugador | [E]: factor 0,75, mismo presupuesto de pieza | Entra con D3 |
| D5 | Dos techos de gasto simultáneos | [E] | Una sola fuente, `costCapStatus`, conservando el límite legado como reparto recomendado |
| D6 | Patrocinio del suceso fuera de los huecos y desproporcionado | [E] | Convertir el suceso en una oferta normal negociable |
| D7 | Patrocinadores que cambian de equipo con el jugador | [E] | Cerrar o traspasar en `offseason.js:374` |
| D8 | Lista de candidatos renovable a bajo coste | [E] | Lista por periodo, no por contratación |
| D9 | `press-criticism` cambia la confianza sin dejar rastro (`events.js:141`) | [L] | Usar `adjustConfidence` (`board.js:51`) |
| D10 | `facility-upgrade` (`events.js:169`) sube la fábrica al instante, sin obra ni plazo | [L] | Usar `startUpgrade` con descuento |

D3, D4 y D6 alteran el equilibrio. Hay que volver a pasar `finance/seasonBalance.test.js` y mover los números a JSON en el mismo cambio.

## 5. Azar y determinismo (RF-SIM-15, RNF-05)

`substream(seed, ...partes)`, en `modules/overcutTrayectoria/engine/rng.js`, crea un generador a partir de un texto. No guarda estado, así que recargar no cambia nada.

**Etiquetas de gestión en uso, que no se pueden reutilizar:** `event`, `event-choice`, `diary`, `sponsor-offers`, `jobs`, `staff`, `candidates`, `rd`, `design`, `ai-dev`, `damage`, `units`, `paddock`, `priorities`, `correlation`, `recruitment`, `ambition`, `paddock-line`, `scouts`, `assessment`, `academy`, `market-ai`, `turnover`, `next-car`, `free`, `junior`, `invented-juniors`, `talent`, `parts-seed`, `pack-cover`, `car-areas`. Las del fin de semana cuelgan de `semilla::año::ronda`.

Reglas:

1. Sistema nuevo, etiqueta nueva. Prefijo propuesto [P]: `story::`, `sponsor-talk::`, `staff-market::`, `rumour::`, `board-talk::`.
2. No añadir tiradas dentro de un flujo existente. Añadir una plantilla a `TEMPLATES` ya cambia todas las elecciones de `event`. Los sucesos nuevos van en un catálogo y un flujo aparte, o se asume el cambio y se regeneran las pruebas.
3. `market-ai` comparte clave a propósito entre `marketAI.js:394` y `offseason.js:305`. No separarlas.
4. Abrir una pantalla no tira dados ni avanza el estado.
5. La salida del LLM nunca forma parte de una semilla. Tampoco el número de mensajes de una charla, o reformular una frase sería volver a tirar. La clave debe depender del asunto, la fecha y el intento aceptado.
6. El motor recibe `{ intent, params }` validado, venga del modelo, de los botones o de un guardado. La repetición usa la intención guardada, no el texto.

## 6. Guardado y migraciones (RNF-06)

- `MANAGER_VERSION = 9` (`career.js:66`). `MIGRATIONS` (`save.js:40`) va de 1 a 8. `migrateCareer` (`:85`) encadena y `validateCareer` (`:95`) rechaza versiones futuras y deja pasar campos desconocidos. **Un guardado importado no es de fiar:** los textos y las intenciones nuevas se validan al cargar.
- Local: una ranura en `localStorage`. `saveLocal` (`save.js:134`) devuelve `false` si no cabe.
- Nube: 960 KiB de JSON y 256 KiB con gzip (`overcut/src/main/java/overcut/model/services/CareerModeSaveService.java:26-27`).

| Tras la temporada | Williams | Equipo propio |
| --- | --- | --- |
| 2020 (17 GP) | 310 KiB · 57 gzip | 331 KiB · 60 gzip |
| 2021 (22 GP) | 412 KiB · 78 gzip | 436 KiB · 82 gzip |
| 2022 (22 GP) | 443 KiB · 85 gzip | 466 KiB · 88 gzip |

Medido hoy con una semilla [E]. `world` ocupa unos 250 KiB, la bandeja unos 50. `manager.test.js:219` exige menos de 240 KiB en su caso de una temporada.

**Paso a la v10 [P].** `MIGRATIONS[9]` llama a un `ensureManagement(career)` que se puede repetir sin efectos. Crea campos vacíos: relaciones con patrocinadores, contratos de personal, arcos, presupuesto por áreas y registro de charlas. No reconstruye el pasado, no tira dados con etiquetas viejas y no altera saldo ni confianza. Los tests que fijan el 9 (`development.test.js:330`, `seasonValidation.test.js:104`) se actualizan en ese cambio.

**Presupuesto de espacio [P].** 64 KiB como máximo para todo lo nuevo. Se conservan siempre intención, parámetros, fecha y resultado. El texto literal solo de las últimas charlas, y se recorta por antigüedad. Los importes exactos se fijan en JSON tras medir cinco temporadas.

## 7. «Mi equipo» frente a la carrera normal

| Aspecto | Mi equipo | Equipo real |
| --- | --- | --- |
| Detección | `career.owner` y `ownTeamOf` (`ownTeam/state.js:17`) | Resto |
| Confianza inicial | 70 más el fundador | 62 |
| Caja inicial | La de fundación | 40 % de los ingresos |
| Reputación inicial | 22 más el fundador | 25 + 35 × prestigio |
| Quién juzga | Inversores, con paciencia de varios años (`boardPlaceOf`, `board.js:64`) | Junta |
| Final | Quiebra o salida de inversores (`board.js:190-221`) | Despido y ofertas de trabajo |
| Metas propias | 3 ambiciones de 9, solo entre temporadas (`ownTeam/ambitions.js:64`) | No hay |
| Afición | Miles de seguidores y tienda (`ownTeam/fans.js`) | `career.fans` de 0 a 100, casi sin efecto |
| Historia real | Sin anclas de rendimiento (`career.js:289`) ni ausencias (`history/index.js:201`) | Con anclas |
| Motor | Elegido al fundar y sin cambio después | El real de cada año |
| Marca | Logotipo, librea y rediseño anual | Fija |
| Suceso exclusivo | `investor` | Ninguno |

Aceptar otro empleo pone `owner = false` y congela `ownTeam` (`offseason.js:374`). La temporada personalizada no tiene mercado, correos históricos, ofertas ni despido.

**Propuesta de personalización [P].** Un solo motor con dos perfiles de datos, sin duplicar código:

- **Mi equipo:** rondas de inversión con condiciones, cambio de motorista, plantilla desde cero, patrocinio ligado a los logotipos y arcos de fundación, crecimiento y supervivencia.
- **Equipo real:** mandato de la junta, herencia de contratos y conflictos, técnicos reales de la época, presión de la prensa y arcos de continuidad o reconstrucción.

## 8. Puntos de extensión

| Necesidad | Punto exacto | Contrato |
| --- | --- | --- |
| Estado inicial | Final de `createCareer`, tras `initPaddock` (`career.js:238`) | `ensureX(career)`, reutilizado por la migración |
| Paso por GP | Entre `career.js:1301` y `:1302`, y tras `:1320` | No correr en espectador. No usar `context` obligatorio |
| Paso por día | Bucle de `advanceInterval` (`interval.js:46`) | Una vez por fecha. Los plazos se comparan con `cursor.today` |
| Invierno | `openOffseason` (`career.js:1466`) y `nextAction` (`:1472`) | Cursor con tipo nuevo |
| Cierre y apertura de año | `endSeason` (`career.js:1421`) y tras `financeNewSeason` (`offseason.js:406`) | Los contratos se resuelven antes de crear el mundo nuevo |
| Dinero | `postTransaction` (`finance/ledger.js:125`) | Nunca tocar `finances.balance` directamente |
| Confianza | `adjustConfidence` (`board.js:51`) | Siempre con motivo |
| Rendimiento del coche | `applyAreaGain` (`development/index.js:549`) | Nunca `team.car` |
| Negociar personal o patrocinio | Patrón de `assessOffer` (`market.js:132`) y `makeOffer` (`:181`) | Función pura de aceptación, separada de la validación |
| Conversación | `askPaddock` (`paddock.js:172`), `intentOf` (`paddockDialogue.js:14`), `supported` (`:36`), `logPaddock` | Hechos primero, texto después |
| Avisos | `addInbox` (`inbox.js:7`), `addNews` (`:24`) | Tipo más parámetros. Texto ES/EN en `texts.js` |
| Objetivos | `setObjectives` (`board.js:72`), `objectiveStatus` (`:105`) | Tipo nuevo en los dos y en los textos |
| Personal real | JSON nuevo por año con esquema, junto a los packs | URL y nivel de confianza por fila. No editar packs a mano |
| Interfaz | Secciones en `components/Hub.js:45-55`, `act` en `components/OvercutManager.js:194` | Todo cambio de estado pasa por `act` |

### Contrato propuesto entre LLM y motor [P]

1. El motor crea el contexto: interlocutor, hechos permitidos, intenciones posibles y límites.
2. El modelo o los botones producen `{ topic, intent, params }`, dentro de una lista cerrada.
3. El motor valida esquema, rangos, fecha, saldo y permisos. Si falla, pide aclaración y no cambia nada.
4. Una función pura decide y devuelve hechos nuevos.
5. El modelo redacta desde esos hechos. Se comprueba que toda cifra y todo nombre estén en ellos. Si no, se usa la plantilla.
6. Se guarda la intención aceptada con su fecha. Oferta en firme, firma o despido exigen confirmación con botón y cifras del motor.

## 9. Invariantes y pruebas

**Deben seguir siendo ciertas:**

1. Misma semilla y mismas órdenes dan el mismo estado, con guardado intermedio o sin él.
2. El motor no contiene frases ni importa React o three.js.
3. Todo es JSON plano, sin funciones, `Date` ni `undefined` significativo.
4. El camino con días y el directo no aplican nada dos veces.
5. El espectador no gestiona. La validación 7.2 no se mueve (35 de 38 temporadas en lo documentado).
6. Ningún evento sensible tiene efecto, decisión ni charla (RF-HIS-00).
7. Nada fuera de su época, incluidos cargos, edificios y sectores de patrocinio.
8. El saldo coincide con el libro contable (`auditFinances`).
9. `entrantsFor` conserva su forma. Es la frontera con el código de carrera, que no se toca.

**Pruebas que lo guardan:**

| Área | Ficheros en `engine/` salvo indicación |
| --- | --- |
| Ciclo, guardado y tamaño | `manager.test.js`, `interval.test.js`, `customSeason.test.js`, `availability.test.js` |
| Dinero y equilibrio | `finance/finance.test.js`, `finance/seasonBalance.test.js` (9 casos) |
| Coche | `development/development.test.js` |
| Mercado | `marketAI.test.js`, `negotiations.test.js`, `paddock.test.js` |
| Historia y equipo propio | `history/history.test.js`, `ownTeam/ownTeam.test.js`, `ownTeam/brand.test.js` |
| Frontera con la carrera | `raceGolden.test.js`, `sim/equivalence.test.js`, `validation/seasonValidation.test.js` |
| Pantallas | Pruebas de `components/`: bandeja, oficina, mercado, contrato, paddock, guardado y render general |

Ejecutadas hoy: finance, negotiations, paddock, interval, availability, history y ownTeam. **7 suites y 106 pruebas en verde.** El resto y `scripts/validateSeasons.js` no se han ejecutado.

**Pruebas nuevas necesarias [P]:** guardar y repetir una carrera con charlas sin modelo; migrar un guardado v9 real; equivalencia entre camino diario y directo con arcos; una prueba por suceso que mida el efecto en `entrantsFor` o en el libro; cinco temporadas por debajo del límite de guardado; y que ninguna opción deje el saldo en negativo sin avisar.

**Esquemas (RNF-07).** `board.json`, `finance.json`, `hq.json`, `sponsors.json` y `development.json` no tienen esquema en `engine/packs/schema/`. Quedan números en `events.js`, en el personal de `market.js:428-466` y en `board.js:243-262`.

## 10. Orden recomendado

1. Corregir D1, D2, D7, D8, D9 y D10, con una prueba para cada uno.
2. Esquemas y traslado de números a JSON, sin cambiar resultados.
3. Versión 10 del guardado, registro de intenciones y calendario de invierno.
4. Negociación común para patrocinio, personal y junta, jugable con botones.
5. Personal real con fuentes, mercado de técnicos y rumores con fiabilidad.
6. Arcos de historia sobre ese estado, con perfiles de «Mi equipo» y equipo real.
7. LLM encima del contrato de la sección 8. Los pasos 1 a 6 deben funcionar sin él.
8. D3, D4, D5 y D6 en un cambio propio de equilibrio, con medición antes y después.

## 11. Enmiendas al SRS que hay que proponer

- **RF-STF-01:** detallar jefe de aerodinámica e ingeniero por piloto, y admitir personas reales con fuente.
- **RF-FIN-04:** objetivos negociables con condiciones.
- **RF-INB-01:** sucesos encadenados y conversaciones con intención cerrada.
- **RF-CAR-03:** invierno con fechas.
- **RF-INB-03:** decidir si el voto de reglamento entra o se retira del alcance.

## 12. Sin verificar

- El comportamiento en el navegador. No se ha abierto la aplicación.
- El tamaño del guardado a más de tres temporadas. Los 515 KiB de cinco temporadas proceden del comentario del servicio y de `SPEC-VPS-MANAGER.md`.
- La frecuencia de sucesos en otras épocas y equipos.
- El efecto de D3 a D6 sobre el equilibrio.
- Una anomalía menor: con la confianza forzada a 0 y el aviso ya dado, `finishSeasonWithout` (`offseason.js:436`) se detuvo una carrera después, en la 6 de 20. En dos despidos provocados bajando la confianza en cada GP, la temporada sí se completó. Conviene una prueba específica.
