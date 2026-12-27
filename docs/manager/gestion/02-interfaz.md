# Gestión 02 · Interfaz: auditoría, arquitectura, conversación y movimiento

- Fecha: 2026-12-27. Estado: **propuesta**, sin código escrito.
- Ámbito: todo lo que no es pista. Libres, clasificación, carrera, HUD en vivo y `engine/sim*` no se tocan.
- Requisitos: RF-CAR-06, RF-DEV-01..08, RF-STF-01..08, RF-HQ-01..03, RF-FIN-01..05, RF-INB-01..03, RF-HIS-00, RF-3D-06, RNF-02, RNF-05..09, RNF-11.
- Rutas relativas a `overcut/frontend/src/modules/overcutManager/` salvo que se diga otra cosa. `C/` = `components/`.
- Las decisiones de motor (fórmulas, esquemas de intención, modelo) corresponden a los otros documentos de esta carpeta. Aquí se fija **qué necesita la pantalla**. Los nombres de API nuevos son propuestas.

## 0. Resumen

1. El lenguaje visual es bueno y propio. **No hay que rediseñarlo**: hay que quitarle ruido y darle personas.
2. El problema de fondo es de contenido e interacción. Tras cuatro GP simulados, la partida medida tenía 9 mensajes nuevos, **0 decisiones y 0 conversaciones**. El jugador consulta tablas; nadie le pide nada.
3. Cada sección gasta el 44–46 % de la primera pantalla antes de su contenido (1440×900).
4. Hay tres conversaciones distintas (Paddock, mesa del agente, dilema) y ninguna conversa.
5. Oficina junta cuatro trabajos distintos; el patrocinio, que debe ser un sistema central, vive en su quinta pestaña.
6. La firma de contrato (`C/Contract.js`) y el Estudio de Mi equipo son el nivel de calidad al que debe llegar el resto.
7. Se propone: 6 áreas, una pantalla «Hoy» basada en asuntos pendientes, **un único componente de conversación** para todas las personas, mesas de trato con cláusulas y un sistema de movimiento de 12 gestos con significado.
8. Se han encontrado dos defectos que conviene arreglar antes que nada: despedir a un piloto no pide confirmación y, sin reserva, **el juego lo vuelve a fichar al momento** con el 60 % del sueldo (§3.1).

## 1. Método y evidencia

Se leyó el código citado y se jugó en `localhost:3000` con Chromium: Ferrari 2024 y 2026, y un equipo propio. Tamaños: 1440×900 y 390×844. Capturas en `E:/OverCut-ai/capturas`:

| Prefijo | Contenido |
| --- | --- |
| `setup-1440x900-*` | Secciones al empezar, Ferrari 2024 |
| `real-*` | Bienvenida, patrocinio, contrato, momento de carrera, pasaje; `real-despido-sin-confirmar.jpg` |
| `full-*` | Página completa de cada sección tras 4 GP de 2026 |
| `own-*` | Estudio, firma, bienvenida y Mi equipo |
| `movil-*` | 390×844: Central, Bandeja, «Más», Paddock, Mercado, Oficina, Personal, negociación |

**No visto:** un dilema en su momento a pantalla completa (no salió ninguno en 4 GP), el invierno (`C/Central.js:498-569`), la revisión de fin de año, el despido del jugador, Safari y un móvil real. Lo que se dice de ellos sale solo del código. No se midieron fps.

### 1.1 Mediciones

| Medida | 1440×900 | 390×844 |
| --- | --- | --- |
| Cabecera del sitio + barra de contexto | 108 + 80 px | — |
| Cabecera de sección | 181 px en todas | 134 px (190 Bandeja, 218 Mercado) |
| Inicio del contenido | y = 398–418 (44–46 %) | y = 291–387 (34–46 %) |
| Altura total | Coche 3189, Paddock 2525, Mundial 2515, Central ~2300, Mercado 1826, Bandeja ~1640 | Central 4113, Paddock 2790, Mercado 2767 |
| Controles con relleno dorado a la vez | 2–4 | — |
| Scroll horizontal | ninguno | ninguno |

En móvil, la barra inferior y el botón fijo tapan desde y ≈ 732: quedan unos 350–440 px útiles.

## 2. Lenguaje de diseño

### 2.1 Qué es y debe seguir siendo

Un despacho de escudería de noche con papeles encima de la mesa. Reglas intocables:

- **Color.** Azul noche `#08182E`, azul profundo `#040E1C`, marfil `#F3F1E9`, oro `#F2B705`. El color de equipo es solo franja, filo o coche, nunca fondo de texto (`readableOn`, `C/atoms.js:324`).
- **Tipografía.** Anton solo en titulares; Archivo en interfaz; Chivo Mono en cifras que se comparan. Caveat solo en firmas.
- **Forma.** El corte a 45° (`--mn-cut`) en Continuar y en la valoración. Es la firma de la marca.
- **Papel.** Lo que obliga (contrato) es marfil; lo que informa es azul. Esa diferencia material ya comunica y se extiende a toda oferta escrita.
- **Imagen.** Ilustraciones propias oro/azul, coche 3D y trazados. Nunca fotografías de personas reales.
- **Movimiento** sobrio: 120/200/280 ms, una entrada por pantalla, nada en bucle (`docs/manager/DESIGN.md` §2.6).
- HUD en vivo: conserva el lenguaje HUD-R2 y queda fuera de este documento.

### 2.2 Contradicciones que hay que cerrar (enmienda a DESIGN.md)

La revisión de diciembre convive con la base de noviembre sin derogarla. Se propone:

| Tema | Hoy | Regla propuesta |
| --- | --- | --- |
| Oro | Carril activo, pestaña activa, Continuar y CTA a la vez | **Un solo relleno dorado por vista**: la decisión de la pantalla; si no hay, Continuar. Con decisión abierta, Continuar pasa a contorno. Carril y pestañas: texto marfil y filo dorado de 3 px |
| Mayúsculas espaciadas | §2.3 las prohíbe; `C/styles/desk.css:12,28,75,127` y `presentation.css:102-107` las usan | Fuera, también en cabeceras de tabla. Minúscula normal, 12 px, peso 650 |
| Numeración «EQUIPO — 07» | Decorativa | Fuera: no es una secuencia |
| Radios | «Nada de píldoras» frente a 100 px (`presentation.css:46-52`) | 12 px paneles, 8 px controles, corte a 45° en la acción principal; píldora solo para respuestas sugeridas y filtros |
| Hover | `translateY(-2px)` (`presentation.css:59-63`) | Solo color o borde |
| Entrada | `oc-reveal` (`desk.css:25`) pisa a `mn-rise` | Una sola, la de §7 |
| Tokens | `marketDesk.css` con hexadecimales sueltos | Solo tokens de `.mn-root` |
| Rótulos | «Contacto», «AHORA», «INFORME DE CARRERA» en oro y mono en cada fila | El oro queda para lo que exige acción |

### 2.3 Cabecera de sección

- **Compacta, 64 px**: título en Anton 32 px, un dato vivo y la acción de la sección. Sin ilustración.
- La ilustración aparece en Hoy, los momentos, los sucesos y el estado vacío que lo merezca. Hoy `garage.webp` se repite en siete secciones: solo Calendario/Mundial y Coche/Pilotos tienen otra (`desk.css:26-37`).
- Objetivo: contenido desde y ≤ 270 (30 %) con la cabecera del sitio. Reducir también esa cabecera de 108 px dentro del Manager llevaría a ≤ 25 %, pero es un componente del sitio: decisión aparte.

### 2.4 Contraste comprobado (calculado con los tokens)

Marfil 14,5:1 y texto terciario `#99AEC9` 7,2:1 sobre superficie: correctos. Rojo `#EF5B52` sobre la superficie más clara da 3,3:1: no usarlo allí para texto. **Contador de la pestaña activa: 1,25:1** (`rgb(153,174,201)` sobre oro, medido en Mercado): ilegible.

## 3. Auditoría por pantalla

Gravedad: **A** rompe o engaña · **B** estorba la tarea · **C** acabado.

### 3.1 Dos defectos de función (primero)

| Gr. | Defecto | Prueba |
| --- | --- | --- |
| A | «Despedir» ejecuta y cobra al primer clic, sin confirmación | `C/Drivers.js:200`; al pulsar no aparece ningún diálogo |
| A | Sin reserva, el despedido vuelve al equipo en el acto. `releaseDriver` lo deja `free` y `promoteReserve` ficha al mejor libre, que es él, como segundo y al 60 % | `engine/market.js:354-395`. Leclerc: antes «equal», 8,13 M; después «Piloto n.º 2», 4,9 M, tras pagar 3,4 M de indemnización. Captura `real-despido-sin-confirmar.jpg` |

El segundo es del motor y **no se ha corregido** en esta fase. Arreglo sugerido: excluir al saliente de los candidatos y cubrirlo con un test. La interfaz debe además mostrar quién ocupará el asiento antes de confirmar.

### 3.2 Armazón (`C/Hub.js`, `C/OvercutManager.js`)

| Gr. | Defecto | Arreglo |
| --- | --- | --- |
| B | Solo Bandeja tiene contador (`Hub.js:148`); tres ofertas de patrocinio esperaban sin aviso fuera de Oficina | Contador por área con **asuntos que requieren acción**, no con lo no leído |
| B | `go(id, params)` (`OvercutManager.js:207-210`) no guarda historial: Atrás no vuelve de sección ni se recuerda el scroll | `params` en la query del hash, más scroll por sección en memoria |
| B | Tras cambiar de sección el foco queda en `BODY` (medido) | Foco en el `h1` (`tabIndex=-1`) sin mover el scroll |
| B | «Avanzar calendario» y «Hasta la próxima novedad» llaman al mismo `advance()` | Un solo botón, el de la barra |
| C | En móvil, Paddock, Mercado, Oficina y Personal están tras «Más» (`Hub.js:68`) | §4.3 |

### 3.3 Central (`C/Central.js`)

| Gr. | Defecto |
| --- | --- |
| B | No responde a «¿qué me toca hacer hoy?»: informa de todo y no prioriza nada |
| B | La tarjeta del coche dedica unos 230 px a la licencia del modelo. También en la bienvenida y en Coche |
| B | Paneles repetidos: Caja dos veces, confianza tres, y las noticias (`:473-494`), no pulsables, duplican la Bandeja |
| C | Zona muerta en la tarjeta del próximo GP; la agenda gasta diez de catorce casillas en días pasados |

Los créditos pasan a un control «Créditos del modelo», siempre accesible (RF-3D-06 pide que se muestren en el showroom, donde siguen completos).

### 3.4 Bandeja (`C/Inbox.js`)

| Gr. | Defecto |
| --- | --- |
| B | El remitente es un departamento, no una persona (`:48-58`). No se puede contestar |
| B | Las consecuencias se enseñan antes de elegir (`EventChoices` `:138-188`): se compara una etiqueta, no se decide |
| B | Tres informes vivos marcados «AHORA» ocupan sitio de correo |
| C | Todos los remitentes en oro y mono: nada destaca |

Se conserva el patrón lista + lector, la búsqueda y las liquidaciones de GP, que son claras.

### 3.5 Paddock (`C/Paddock.js`)

| Gr. | Defecto |
| --- | --- |
| B | Diez rumores en columna con la misma forma; cuatro equipos dicen «Contacto · Max Verstappen». Agrupados por piloto serían una historia |
| B | Conversación sin texto libre, con preguntas fijas, orden inverso y el hilo remontado por `key` (`:231`) dentro de una región viva |
| B | Interlocutor «Representante» sin nombre; columna vacía mientras no se pregunta |
| B | Duplica tres sitios: el radar de Mercado, las mejoras de Instalaciones (`:138`) y el desarrollo de Coche |
| C | Muestra la **semilla** de la partida como subtítulo (`:220`); `<select>` nativo con todos los pilotos (`:69`) |

### 3.6 Pilotos (`C/Drivers.js`)

Ver §3.1. Además (B): doce barras por piloto antes de contrato y acciones, que quedan bajo el pliegue; no hay relación, promesas pendientes ni ánimo en palabras. (C) Existen cascos fieles y `HelmetProfile` y aquí no se usan.

### 3.7 Coche e I+D (`C/Car.js`)

La sección visualmente más fuerte. (B) 3189 px y nueve paneles seguidos: diseñar, fabricar y montar no se leen como un flujo. (B) «En la fábrica» vacío ocupa un panel grande. (C) `:251` toma la última palabra del nombre: Carlos Sainz Jr. queda en «Jr.»; un selector «Cambiar…» se solapa con la fila siguiente.

### 3.8 Personal (`C/Staff.js`)

| Gr. | Defecto |
| --- | --- |
| A | Personas inventadas (`engine/market.js:446-455`): incumple lo que pide el usuario, técnicos reales por época |
| B | Cuatro roles; RF-STF-01 pide cinco |
| B | Una cifra por persona: sin atributos, trayectoria ni motivo para elegir. En la partida medida todos los candidatos eran peores |
| B | Se contrata sin negociar |

### 3.9 Mercado y negociación (`C/Market.js`, `C/MarketDesk.js`, `C/Negotiation.js`)

| Gr. | Defecto |
| --- | --- |
| B | La tabla empieza en y ≈ 700; el radar, repetido, va delante |
| B | La negociación es un formulario que enseña precio pedido, interés y paciencia exactos (`:111,139-166`): no hay nada que averiguar |
| B | Aceptada la oferta quedan los controles desactivados y la respuesta en un recuadro pequeño |
| B | `AgentDesk` (`MarketDesk.js:114-139`) es una segunda conversación con otro aspecto |
| C | Contador ilegible en la pestaña activa (§2.4) |

### 3.10 Oficina (`C/Office.js`)

| Gr. | Defecto |
| --- | --- |
| B | Cinco pestañas (`:29-35`) para cuatro trabajos; la pestaña es estado local, así que ningún enlace abre Patrocinio |
| B | El presupuesto solo se mira: no hay nada que repartir |
| B | Patrocinio: aceptar o rechazar. Con ofertas pendientes, la columna ancha enseña el estado vacío y las ofertas van en la estrecha |
| B | La directiva es un porcentaje, no una persona con quien hablar |
| C | El jugador lee «RF-FIN-05» |

### 3.11 Lo que ya funciona: conservar y ampliar

- **Contrato**: papel, cláusulas numeradas, importes sin abreviar, Escape no firma. Falta el gesto de firmar: hoy la rúbrica ya está puesta antes de aceptar.
- **Momento de carrera**: cartel y podio en 3D. **Pasaje del calendario**: breve y se puede saltar.
- **Mi equipo**: coche sobre la diagonal y precio antes de pagar. Sobra la cabecera de sección encima de su héroe y las nueve ambiciones pesan igual (jerarquizar: una fijada, el resto en lista).
- **Mundial** y **Calendario**: legibles; ganan con cabecera compacta.
- **Momentos** (`C/Moments.js`): cola en serie; los sucesos son texto estrecho, sin persona, lugar ni imagen.

## 4. Arquitectura de información

### 4.1 Seis áreas

```text
DESPACHO     Hoy · Mensajes · Agenda
PERSONAS     Pilotos · Técnicos · Mercado (Rumores | Pilotos | Técnicos | Cantera)
COCHE        Coche · Fábrica e I+D · Instalaciones
NEGOCIO      Presupuesto · Patrocinio · Directiva
TEMPORADA    Mundial · Crónica
MI EQUIPO    (solo propietario; sustituye a Directiva por Inversores y consejo)
```

En el carril se ven los seis nombres de área con sus secciones. Principio: **una sección, un trabajo**. Conversar no es una sección: se abre encima de donde esté el jugador.

### 4.2 De lo antiguo a lo nuevo

| Hoy | Mañana | Código que se amplía |
| --- | --- | --- |
| `central` | Hoy | `Central.js`: se queda con próximo GP, Hoy y tres indicadores |
| `inbox` | Mensajes | `Inbox.js` + hilos |
| `calendar` | Agenda | `SeasonDiary.js`, calendario actual |
| `paddock` · fichajes | Mercado › Rumores | `Transfers` |
| `paddock` · ingeniería | Fábrica e I+D | `Engineering`; se elimina la mejora duplicada |
| `paddock` · academia | Mercado › Cantera | `Academy` |
| `drivers`, `staff`, `market` | Pilotos, Técnicos, Mercado | mismos ficheros |
| `car` | Coche + Fábrica e I+D | `Car.js` se parte por los componentes que ya tiene |
| `office` · hq | Instalaciones | `Office.js` se parte por pestaña |
| `office` · budget, ledger | Presupuesto | ídem |
| `office` · sponsors | Patrocinio | ídem |
| `office` · board | Directiva | ídem |
| `standings` | Mundial | igual |
| — | Crónica | nueva: lee `HistoryLog`, momentos y sucesos |

Los `id` antiguos siguen valiendo mediante un mapa de alias en `Hub.js` (`office` + `tab` → sección nueva): los usan `Central.js`, `Inbox.js:222-224`, `InboxReports.js:115,197,224`, `MarketDesk.js:46` y mensajes ya archivados.

### 4.3 Móvil

Barra inferior: **Hoy · Mensajes · Coche · Mercado · Más**. «Más» lista áreas con su contador. El botón fijo es Continuar, salvo dentro de una conversación o un trato, donde lo sustituye la acción del trato.

### 4.4 «Asunto»: la unidad de la interfaz

Todo lo que pide algo al jugador se muestra con la misma forma. Se **deriva** del estado; no se guarda aparte:

```js
{ id, kind, from: personRef, title, why, due: { date, daysLeft }, stake: [{ label, value }], open: { section, params } }
```

Fuentes ya existentes: decisiones de `engine/inbox.js`, ofertas de patrocinio, contratos que vencen, talks abiertas, `lead` sobre pilotos propios, asientos sin cubrir, piezas listas sin montar y avisos de la junta. Orden: vence antes, luego mayor consecuencia. Límite visible: 5 y «ver todos».

## 5. Pantallas

`[ORO]` marca el único relleno dorado de la vista.

### 5.1 Hoy

```text
+--------+---------------------------------------------------------------+
| carril | Ferrari · 21 may 2026 · Ronda 5/23    Caja  Directiva  [ORO: Continuar] |
|        +---------------------------------------------------------------+
|        | HOY                                         3 asuntos          |  64 px
|        +-----------------------------------------+---------------------+
|        | (1) Vence en 2 días                     | GP de Canadá  24 may|
|        |  Casco  Charles Leclerc quiere hablar   | [trazado]           |
|        |  Su contrato acaba en 2026. Tres equipos| Previsión · formato |
|        |  han llamado a su representante.        | Objetivo: P4        |
|        |                     Hablar · Más tarde  +---------------------+
|        | (2) Patrocinio: 3 ofertas para el pontón| Coche [3D pequeño]  |
|        | (3) Suelo nuevo listo: sin montar       | 3.º · -0,18 s       |
|        +-----------------------------------------+---------------------+
|        | Lo último: 3 titulares con enlace a su hilo o crónica          |
+--------+---------------------------------------------------------------+
```

- (1) El primer asunto es grande y con persona; los demás son filas. Sin asuntos: «Nada pendiente. Próxima fecha: …» y Continuar.
- «Más tarde» no oculta la fecha límite. Continuar **avisa si salta un vencimiento** y lo nombra.
- Sin repetir Caja, confianza ni clasificación completa.
- 390 px: asunto principal, resto de asuntos, GP, titulares. El coche se quita. Objetivo ≤ 1700 px (hoy 4113).

### 5.2 Mensajes

```text
+----------------------+-----------------------------------------------+
| Buscar               | Casco  Charles Leclerc · piloto n.º 1         |
| Pendientes | Todo    | Relación: tensa · Promesa: trato de igual      |
|----------------------|-----------------------------------------------|
| Leclerc     Vence 2 d|  14 may  Él   …                                |
| Rep. de Norris       |  14 may  Tú   …                                |
| Jefa de aerodinámica |  21 may  Él   …                                |
|  -- Informes --      |  -------------------------------------------- |
| GP de Miami   3 may  |  [sugerencia] [sugerencia] [sugerencia]        |
|                      |  Escribe tu respuesta…              [ORO: Enviar]|
+----------------------+-----------------------------------------------+
```

Hilos por persona, ordenados por vencimiento y luego fecha. Los informes de GP se quedan en su grupo con el lector actual. En móvil: lista → hilo a pantalla completa con Atrás.

### 5.3 Conversación (única para todos)

Interlocutores: piloto, representante, técnico, director deportivo, patrocinador, directiva o inversor, jefe de otro equipo, periodista. Se abre como panel derecho de 520 px sobre cualquier sección (escritorio) y a pantalla completa (móvil).

```text
+-----------------------------------------------------+
| Casco  Carlos Sainz                     Cerrar      |
| Piloto · Relación: cordial · Te pide: 2 años        |
+-----------------------------------------------------+
| SOBRE LA MESA        tú            él               |
| Duración             1 año         2 años   (1)     |
| Rol                  n.º 2         igualdad         |
+-----------------------------------------------------+
|                         registro (log)              |
|  Él  «Si no hay igualdad por escrito, prefiero…»    |
|  Tú  «Te doy igualdad si aceptas un solo año»       |
|      +------------------------------------------+   |
|      | El juego ha entendido              (2)   |   |
|      | Oferta · 1 año · igualdad                |   |
|      | [ORO: Decirlo así]  Corregir             |   |
|      +------------------------------------------+   |
+-----------------------------------------------------+
| [Pedir tiempo] [Preguntar por el sueldo] [Dejarlo]  |  (3)
| Escribe con tus palabras…                    Enviar |
| Respuestas con IA local · Cómo funciona             |  (4)
+-----------------------------------------------------+
```

1. **Sobre la mesa** solo lo rellena el motor. Es la verdad; el chat es la voz. Las cifras de una respuesta que no estén en la mesa no se muestran (validación previa; si falla, sale la plantilla).
2. **Paso de confirmación.** El texto libre se convierte en una intención cerrada y se enseña antes de aplicar nada. Lo que obliga (ofertas, promesas, rupturas) exige confirmar; preguntas y comentarios pasan directos. Baja confianza o dos lecturas posibles: se ofrecen como botones, nunca se adivina.
3. **Sugerencias siempre presentes**, generadas por el motor con las acciones legales del momento. Sin modelo son la forma completa de jugar.
4. Rótulo permanente: el texto es ficción del juego, no una cita. Con personas reales, además: «Diálogo ficticio».

**Estados**

| Estado | Qué se ve |
| --- | --- |
| Sin modelo (por defecto) | Sugerencias y plantillas (`C/paddockTexts.js:44-114`). El campo de texto se sustituye por «Activar conversación libre» |
| Consentimiento | Tamaño exacto de la descarga, espacio en disco, que corre en este equipo y que nada se envía. «Descargar» o «Seguir sin IA»: mismo peso visual |
| Descargando | Barra con MB reales y Cancelar; se puede seguir jugando |
| Preparado | Campo de texto |
| Pensando | El nombre y «está respondiendo», sin puntos animados. A los 4 s, «Usar respuesta rápida» |
| Escribiendo | Texto por tramos; Enter o clic lo completa |
| Fallo o sin WebGPU | Plantilla en el mismo sitio. Un aviso discreto una vez, no por mensaje |
| Fuera de tema | El personaje reconduce y vuelven las sugerencias; no gasta contacto |

**Reglas de datos.** Se guardan texto del jugador, intención aceptada, línea mostrada y modelo o plantilla usados. Al recargar se pinta lo guardado y **no se vuelve a generar** (RF-SIM-15, RNF-05). Hoy `logPaddock` guarda 48 entradas (`data/balance/paddock.json market.history`) y traduce al pintar (`engine/paddockLog.js`): las líneas de plantilla siguen así; las del modelo guardan su idioma y no se traducen, lo que se indica si se cambia de idioma.

**Relación.** Se muestra en palabras (rota, tensa, neutra, cordial, de confianza) a partir de `paddock.memory[id].trust`, con el motivo: «Tensa: no cumpliste el trato de igual en 2025».

### 5.4 Mesa de trato: pilotos y técnicos

```text
+------------------------------------+---------------------------------+
| CONVERSACIÓN (5.3)                 | HOJA (papel marfil)             |
|                                    | 1. Duración    hasta 2028       |
|                                    | 2. Sueldo      USD 12.500.000   |
|                                    | 3. Rol         igualdad         |
|                                    | 4. Salida      si no top 4 (nuevo)|
|                                    | 5. Bonus       por podio        |
|                                    |---------------------------------|
|                                    | Coste 2027: … Caja tras firmar:…|
|                                    | [ORO: Presentar oferta]         |
+------------------------------------+---------------------------------+
```

- Se elige cláusula en la hoja o se dice en la conversación: las dos editan el mismo borrador.
- **Tensión.** El precio exacto deja de darse gratis. Se ve un rango que se estrecha al preguntar, ojear o hablar con el representante. El interés pasa a palabras con sus razones; la paciencia sigue visible como marcas porque es una regla que el jugador debe conocer.
- Al aceptar, los controles desaparecen y la hoja ocupa el centro para firmar con `ContractButton`.
- Las cláusulas nuevas se enseñan **solo si el motor las aplica**; nunca casillas decorativas.

### 5.5 Técnicos

```text
| Tu equipo (5 puestos)                | Mercado de técnicos · 1998              |
| Director técnico   Nombre   A · 2000 | Filtros: puesto · disponible · época    |
| Jefe de aero       vacante           |-----------------------------------------|
| Ing. de carrera 1  …                 | Nombre real     Aerodinámica            |
| Ing. de carrera 2  …                 | En su equipo hasta 1999 · interés medio |
| Director deportivo …                 | Fortaleza: … · Efecto en tu coche: …    |
```

**Ficha:** nombre; puesto y equipos con años (hechos con **fuente enlazada**); atributos del juego, bajo el rótulo «Valoración del juego» y separados de los hechos; efecto concreto si entra («diseño del suelo −4 días»); con quién trabajó en tu plantilla; botón Hablar. Sin fuente verificada, la persona no se publica. Sin fotografía: monograma sobre el corte a 45° con franja de equipo. Para huecos sin datos: puesto genérico («Equipo de aerodinámica»), nunca un nombre inventado con apariencia de real.

### 5.6 Mercado › Rumores

```text
| Max Verstappen                                   4 equipos preguntan |
|  Mercedes   rumor ──● contacto ── conversaciones ── firmado          |
|  McLaren    rumor ──● contacto                                       |
|  Fuente: representante · confirmado 18 may    [Contrastar] [Hablar]  |
| Tu asiento libre 2027: 2                                             |
```

Agrupado por piloto, con primero lo que afecta a tus pilotos u objetivos. Fiabilidad en palabras («sin contrastar», «dos fuentes», «confirmado»); un rumor falso se tacha y se queda una semana, para que la fiabilidad se aprenda. Todo rumor se rotula como del juego. Pilotos y Técnicos abren directamente en la tabla.

### 5.7 Patrocinio

```text
| EL COCHE COMO TABLERO (3D o silueta)      | OFERTAS PARA: Pontón         |
|  Alerón delantero   libre                 | Marca A    Marca B    Marca C|
|  Pontón             3 ofertas  <- elegido | Fijo  …    …      …          |
|  Alerón trasero     Marca X · hasta 2028  | Bonus …    …      …          |
|  Mono               libre                 | Pide  podio  imagen  piloto  |
|                                           | Riesgo si fallas: …          |
| Objetivos vivos: 2 en marcha · 1 en riesgo|        [ORO: Negociar]       |
```

- Comparar tres ofertas en columnas alineadas por concepto. La celda mejor se marca con texto, no solo con color.
- Negociar mueve fijo ↔ bonus ↔ condición: es la mesa de §5.4 con otra hoja.
- Cada objetivo vivo dice progreso, fecha y qué pasa si se incumple.
- Marcas ficticias (RF-FIN-05), con un «Marcas ficticias» sin código de requisito. Los espacios del coche solo se muestran si el motor los usa.

### 5.8 Presupuesto

```text
| Resto de temporada: USD 164.000.000      Techo de gasto: 71 %  (solo desde 2021)|
| Desarrollo   ─────●────   64,0 M   +2 piezas antes de agosto        |
| Personal     ───●──────   38,0 M   fijo por contrato: 31 M          |
| Instalaciones ─●───────   12,0 M                                    |
| Reserva      ──●───────   20,0 M   cubre 3 accidentes medios        |
| Caja prevista [línea hasta diciembre: actual · con este plan]       |
| Deshacer                                     [ORO: Aprobar reparto] |
```

Cada control muestra consecuencia en juego, no solo importe; el tramo comprometido por contratos no se puede bajar y lo dice. Aprobar pasa por la directiva: puede objetar, y eso abre su conversación. El libro de transacciones queda como segunda vista. Reutiliza `C/lineChart.js`; en móvil, controles de paso además del deslizador. Los ejemplos de cifras de este documento son de maqueta.

### 5.9 Directiva o inversores

Quién preside (cargo; nombre real solo con fuente), estado en palabras, objetivos con progreso y **el porqué del último cambio de confianza** (lista de hechos con puntos). Acciones: pedir presupuesto, renegociar objetivo, explicar un mal resultado. En Mi equipo: inversores con su participación y lo que esperan; el despido se sustituye por perder control o financiación, si el motor lo define.

### 5.10 Suceso

```text
| [ilustración 40 %] | Fábrica · 21 may                                  |
|                    | Titular del suceso (Anton)                        |
|                    | Dos o tres frases con los hechos                  |
|                    | Quién opina:  Ing. jefa: «…»   Dir. deportivo: «…»|
|                    | Opción A   Coste seguro: USD …   Riesgo: medio    |
|                    | Opción B   Coste seguro: nada    Riesgo: alto     |
|                    | Decidir más tarde (vence 24 may)                  |
```

- Se enseña lo **seguro** (coste, plazo); lo incierto en palabras. Al resolver, el resultado se explica y se archiva en Crónica.
- Los sucesos encadenados enlazan al anterior: «Viene de: …».
- Eventos históricos reales con fuente. Accidentes mortales: solo nota sobria, sin opciones, ilustración ni animación (RF-HIS-00).

### 5.11 Crónica

Línea temporal por temporada: carreras, fichajes, promesas (cumplidas o rotas), sucesos y desviaciones de la historia («En la realidad: …»). Filtros por tipo; cada punto abre su hilo o informe.

### 5.12 Fábrica e I+D

Tablero de tres columnas (Diseño · Fabricación · Listo para montar) con pieza, fecha y piloto que la recibirá. Coche conserva escena 3D, rendimiento y piezas montadas. Lista vacía: una línea, no un panel. Los avances de un proyecto llegan como mensaje del responsable real del área.

## 6. Mi equipo y carrera normal

| | Carrera normal | Mi equipo |
| --- | --- | --- |
| Tono | Te han contratado: objetivos heredados | Es tuyo: ambiciones propias |
| Hoy | Asuntos + directiva | Asuntos + caja en meses de margen |
| Negocio | Directiva | Inversores y consejo |
| Patrocinio | Marcas que ya están | Convencer a los primeros; imagen del equipo |
| Personas | Relaciones previas | Equipo por construir, vacantes visibles |
| Identidad | Franja del equipo real | Librea y escudo propios en hoja, mensajes y crónica |

Son las mismas pantallas con distinto contenido, según `ownTeam`; no se bifurcan componentes. Mi equipo pierde la cabecera genérica: su héroe es la cabecera.

## 7. Movimiento

### 7.1 Principios

1. Se anima un cambio de estado del juego o de lugar; nada más.
2. Toda animación se puede interrumpir: una nueva orden parte del valor actual, y clic o tecla la completa. Nunca bloquea la entrada ni retrasa la escritura del estado: el motor resuelve primero.
3. Solo `transform` y `opacity`. Nada de `filter`, sombras, altura ni rótulos en bucle.
4. Una entrada por pantalla; las listas no se escalonan elemento a elemento.
5. Con `prefers-reduced-motion`: sin desplazamiento; cambio instantáneo o fundido ≤ 120 ms. Se conserva la información (el número final, la marca).

Tokens: 120, 200 y 280 ms ya en `C/motion.js`; se añade `scene` = 450 ms solo para firma, suceso y estreno de pieza. Curva actual `cubic-bezier(0.2,0.7,0.2,1)`. Muelle sin rebote para arrastres.

### 7.2 Catálogo

| # | Gesto | Significado | Cómo | ms | Movimiento reducido |
| --- | --- | --- | --- | --- | --- |
| 1 | Cambio de sección | Otro lugar | Contenido 0→1 y 6 px; el filo dorado del carril se desliza | 200 | Instantáneo |
| 2 | Abrir conversación | Alguien se acerca | Panel desde la derecha; Esc lo revierte desde donde esté | 280 | Fundido 120 |
| 3 | Mensaje nuevo | Ha hablado | Solo el último mensaje entra 8 px; los previos no se mueven | 200 | Aparece |
| 4 | «El juego ha entendido» | Tu frase se vuelve propuesta | La tarjeta crece desde el mensaje con `scale` 0,97→1 | 200 | Aparece |
| 5 | Contraoferta | Se mueven hacia ti o no | La marca del otro se desliza en la escala; la antigua queda como huella | 280 | Salta, con huella |
| 6 | Paciencia gastada | Has perdido margen | Una marca se vacía | 200 | Cambia |
| 7 | **Firma** | Compromiso | Trazo de la rúbrica (`pathLength`), sello y entrada en la plantilla | 450+280 | Rúbrica puesta |
| 8 | Asunto resuelto | Uno menos | La fila sale y las demás suben (FLIP en ≤ 5 filas) | 200 | Instantáneo |
| 9 | Dinero | Entra o sale | `TweenNumber`, con el concepto al lado | 280 | Cifra final |
| 10 | Rumor avanza de fase | Va en serio | El punto recorre un tramo | 280 | Salta |
| 11 | Pieza terminada y montada | El trabajo llega al coche | La ficha pasa de columna; en Coche, la pieza se resalta en la escena 3D ya abierta | 450 | Cambio de estado |
| 12 | Suceso | Algo cambia el día | Ilustración con recorte a 45° y texto después | 450 | Fundido 120 |

La rúbrica es `stroke-dashoffset`, un repintado pequeño de un SVG: única excepción al punto 3. Se mantienen el pasaje del calendario y el podio.

### 7.3 framer-motion

Está en 12.6.2 y lo usan otros módulos, no el Manager. Uso previsto: **salidas interrumpibles, FLIP corto y firma**; los estados simples siguen en CSS.

- `LazyMotion` con `domAnimation` y componentes `m`, `strict`, cargado en el trozo de gestión; `MotionConfig reducedMotion="user"` en la raíz de Hub.
- El FLIP de framer (`layout`) necesita `domMax`, más grande: evitarlo. El gesto 8 se resuelve con un gancho propio y pequeño, `useFlip`, en `motion.js` (nuevo: el módulo no tiene hoy ninguno reutilizable).
- No se importa en `Race3D`, sesiones ni HUD. El peso añadido al paquete **no está medido**: medirlo con el build antes y después, con tope propuesto de 25 KB gzip en el trozo de gestión. Si lo pasa, los 12 gestos caben en CSS y Web Animations.

### 7.4 Presupuesto de 60 fps

- Tarea de script por fotograma < 6 ms y ninguna tarea > 50 ms durante un gesto. Animar listas de más de 5 filas está prohibido.
- Una escena 3D por pantalla (RNF-02), **detenida** mientras hay conversación abierta. La inferencia compite por la GPU con el 3D: al generar, la escena queda en su último fotograma.
- El modelo corre en un Web Worker. El texto se vuelca como mucho cada 80 ms.
- Medida: traza de rendimiento con Playwright sobre los gestos 2, 3, 5, 7 y 8, con CPU ×4; guion nuevo junto al de capturas. Los fps no se han medido todavía.

## 8. Componentes

### 8.1 Nuevos (`C/desk/` y `C/talk/`)

| Componente | Props | Uso |
| --- | --- | --- |
| `MatterList`, `MatterLead` | `matters, onOpen, onSnooze` | Hoy y contadores |
| `PersonHeader` | `person, relation, reason, asks` | Conversación, fichas, sucesos |
| `PersonMark` | `person, size` | Casco (`HelmetProfile`) o monograma |
| `Conversation` | `thread, table, suggestions, engine, onIntent, onClose` | Única conversación |
| `Transcript` | `lines, streaming` | `role="log"`, solo añade, claves estables |
| `IntentCard` | `intent, alternatives, onConfirm, onEdit` | Confirmación |
| `Composer` | `disabled, onSend, maxLength` | Texto libre |
| `ModelConsent`, `ModelStatus` | `status, bytes, onDownload, onCancel` | También en Ajustes, con «Borrar modelo» |
| `TermsTable` | `rows:[{label, mine, theirs, moved}]` | Sobre la mesa |
| `DealSheet` | `draft, clauses, costs, onChange, onSubmit` | Pilotos, técnicos, patrocinio |
| `OfferCompare` | `offers, criteria` | Patrocinio |
| `SalaryScale` | `range, mine, theirs, ghost` | Gesto 5 |
| `RumourTrack` | `driver, leads` | Rumores |
| `AllocationSlider` | `value, locked, max, effect` | Presupuesto |
| `ReasonList` | `items:[{text, delta, date}]` | Confianza, relación, interés |
| `ScenePlate` | `art, place, date, title, children` | Suceso |
| `Timeline` | `items, filter` | Crónica |
| `SourceNote` | `url, checkedAt` | Hechos reales |
| `Disclosure` | `label` | Créditos del modelo |
| `ConfirmSheet` | `title, consequences, confirmLabel` | Despidos y rupturas |

`Conversation` no conoce al modelo: recibe un adaptador con `parse(text, context)` y `phrase(facts)`; el de plantillas y el de IA cumplen el mismo contrato, así que los tests usan el de plantillas.

### 8.2 Ampliados

`atoms.js`: `PageHeader` compacta con `art` opcional, `Tabs` con `value` externo, contador legible y flechas de teclado (hoy `role="tab"` sin ellas, `:443`), `Sheet` lateral. `Contract.js`: firma animada y cláusulas nuevas. `Hub.js`: alias, contadores, historial y foco. `Moments.js`: suceso con `ScenePlate`. `Inbox.js`: hilos. `Drivers.js`, `Staff.js`, `Market.js`, `Car.js`: contenido de §5. `motion.js`: token `scene` y `useFlip`.

### 8.3 Retirados cuando su sustituto esté probado

`AgentDesk` y `Reply` (`MarketDesk.js:102-139`), el chat de `Paddock.js:227-241`, `EventChoices` como lista de efectos, `News` en Central, mejora de instalaciones en `Paddock.js:138`, segundo botón de avance de `SeasonDiary`.

Estilos en `C/styles/talk.css`, `deal.css`, `today.css`, solo con tokens. `OvercutManager.css` ya es enorme: no crece. Textos por `t(es, en)`, como el módulo (RNF-08). Iconos de `C/icons.js`; faltan persona, conversación, firma y rumor: mismo trazo.

## 9. Accesibilidad

- `Transcript` con `role="log"` y `aria-live="polite"`; mientras se escribe por tramos lleva `aria-busy` y solo se anuncia la frase completa.
- Todo se hace con teclado: Enter envía, Mayús+Enter salta de línea, Esc cierra sin aceptar nada (misma regla que el contrato). El foco vuelve al origen (`Sheet` ya lo hace).
- Estados con palabra o forma además de color. Objetivos táctiles de 44 px.
- Deslizadores nativos con `aria-valuetext` («64 millones, dos piezas más»).
- Zoom al 200 % y 320 px de ancho sin scroll horizontal.
- Textos en inglés y español con +30 % de longitud sin cortar.

## 10. Orden de entrega

| Paso | Contenido | Depende de |
| --- | --- | --- |
| 1. Arreglos | Despido (confirmación y recontratación), contador, semilla, «RF-FIN-05», créditos plegados, foco, «Jr.», avance duplicado | Nada |
| 2. Base | Cabecera compacta, un solo oro, tokens, alias y enlaces a pestañas | 1 |
| 3. Hoy + asuntos | `MatterList`, contadores | 2 |
| 4. Conversación con plantillas | `Conversation` completa **sin IA** | 3 y esquema de intenciones |
| 5. Tratos | `DealSheet`: piloto, técnico, patrocinio | 4 y motor |
| 6. Negocio | Presupuesto, Directiva, Inversores | Motor |
| 7. Mundo vivo | Rumores, sucesos, Crónica | Motor |
| 8. IA local | Adaptador, consentimiento, estados | 4 y modelo validado |
| 9. Movimiento | Gestos 5, 7, 11, 12 y trazas | 5–7 |

Los pasos 4 y 8 van separados a propósito: si el modelo no llega a la calidad exigida, el juego está completo.

### 10.1 Tests que condicionan

`C/office.test.js` busca las pestañas de presupuesto, transacciones, instalaciones y patrocinio y el diálogo de contrato; `C/Paddock.test.js` busca «Driver», «Talk to driver», «Promise equal status», «Grant equal status now» y «Talk to agent». Al mover pantallas se **mueven** esos tests conservando el comportamiento comprobado, no se borran.

Tests nuevos: alias de rutas; asuntos derivados; ninguna intención se aplica sin confirmar; cerrar no acepta; recargar pinta el mismo hilo sin modelo; todas las acciones alcanzables sin IA; ninguna cadena visible con `RF-` o la semilla; despedir no recontrata al mismo piloto.

### 10.2 Aceptación

| Criterio | Hoy | Meta |
| --- | --- | --- |
| Inicio del contenido, 1440×900 | 44–46 % | ≤ 30 % |
| Rellenos dorados por vista | 2–4 | 1 |
| Clics de Hoy a decidir una oferta de patrocinio | No enlazable | ≤ 2 |
| Asuntos con acción en 4 GP | 0 decisiones | ≥ 1 por GP de media (balance del motor) |
| Altura de Central en móvil | 4113 px | ≤ 1700 px |
| Contraste de texto | mínimo 1,25:1 | ≥ 4,5:1 |
| Sistemas de conversación | 3 | 1 |
| Gestos jugables sin IA | — | 100 % |
| Gestos a 60 fps en la traza | Sin medir | p95 ≤ 16,7 ms |
| Capturas revisadas | — | 1440×900 y 390×844, ES y EN, normal y movimiento reducido |

## 11. Enmiendas y cuestiones abiertas

**Enmiendas propuestas.** `DESIGN.md`: §2.2 y §2.3 de este documento. SRS: ninguna obligatoria; los cinco roles de RF-STF-01 se cumplen, no se cambian.

**Por decidir**

1. Cabecera del sitio de 108 px dentro del Manager: reducirla afecta a un componente común.
2. Cuánta información de la negociación se oculta. Propuesta: rango y razones siempre; cifra exacta solo si se averigua. Puede ir por dificultad (RF-CAR-07).
3. Diálogos generados en boca de personas reales. Propuesta: rótulo fijo, temas cerrados a trabajo y contrato, y nada compartible como cita. Requiere el visto bueno del usuario.
4. Ilustraciones nuevas para sucesos: hay seis (362–442 KB cada una). Hacen falta al menos fábrica, sala de juntas, prensa y negociación, originales y comprimidas.

**Sin verificar:** peso de framer-motion en el paquete, fps, convivencia de WebGPU y WebGL en equipos modestos, momento de dilema e invierno en pantalla, y Safari.
