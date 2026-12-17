# OverCut Manager — Dirección de arte y sistema de diseño

## Asistente y agenda · 2026-12-18

En el asistente de partida, la selección de año presenta la apertura y el cierre del calendario,
las plazas que puntúan y las reglas del pack. Las flechas horizontales cambian de año y las
verticales cambian de década. Inicio y Fin saltan a los extremos. La pantalla de partida distingue
la gestión de un equipo real o propio de la evolución histórica o libre. La búsqueda de equipo
admite pilotos y chasis. El orden de ritmo siempre es el de la parrilla completa de equipos elegibles.
La vista previa se distingue de la selección confirmada.

Central y Calendario comparten la agenda de `components/SeasonDiary.js`. Al cerrar el GP, el
modo interactivo guarda la fecha del resultado y abre el intervalo hasta tres días antes del
siguiente GP. Se puede avanzar un día, elegir una fecha de la tira o avanzar hasta la próxima novedad.
Una decisión pendiente sigue disponible al recargar la partida. Si no hay novedades se llega
a la preparación del fin de semana. Las notas históricas sensibles se leen en la bandeja.

`engine/interval.js` usa fechas UTC y una semilla separada para elegir cuándo comprobar si hay
un dilema de gestión. Avanzar día a día conserva la frecuencia de oportunidades por ronda.
Los ciclos de I+D, mercado, ojeo y caja siguen vinculados al cierre del GP. La simulación por lotes
y el espectador conservan su avance por rondas. Las partidas anteriores empiezan a usar la agenda
interactiva al cerrar el siguiente GP, sin volver a generar los eventos ya entregados.

Aplican RF-CAR-01/02/03/05/06, RF-INB-01/02, RF-HIS-00, RNF-05/06/08/09 y SRS §7.2.

## Interfaz de gestión · 2026-12-17

Esta revisión sustituye las pautas visuales de noviembre para la portada, la creación de partida,
el despacho, el fin de semana fuera del directo y los resultados. El HUD de las sesiones conserva su diseño.
La referencia de composición es [Rockstar Games VI](https://www.rockstargames.com/VI).
Las ilustraciones son originales de OverCut y los iconos proceden de la biblioteca SVG del mánager.

- La portada usa una ilustración a sangre, título condensado y llamadas a la acción redondeadas.
  Los fondos azul noche (#08182E) y azul profundo (#040E1C) separan los datos de las ilustraciones.
  El dorado de la marca (#F2B705) señala la acción principal y el marfil (#F3F1E9) da contraste al texto.
- Anton se sirve en local con su licencia y se reserva para titulares. Los datos y controles
  mantienen las fuentes de lectura del juego. Los iconos de sección acompañan al nombre.
- La clasificación oficial alimenta la pantalla del GP y los dos títulos se resuelven por separado
  al abrir el balance de temporada. Si coinciden, se muestra una sola celebración de doble corona.
  La evaluación de la directiva permanece accesible después de la celebración.
- Las superficies ilustradas conservan el contenido en español e inglés, la reducción de movimiento
  y una alternativa sin WebGL. El garaje mantiene visibles los créditos de los modelos.

La implementación está en `components/styles/presentation.css`, `desk.css`, `honours.css` y
`components/Honours.js`. Aplican RF-CAR-01, RF-CAR-03, RF-WKD-07, RF-3D-06, RNF-08 y RNF-09.

### Hojas de firma

Las inscripciones y los contratos de dirección, pilotos, personal y patrocinio usan
`components/Contract.js` y `components/styles/contract.css`. La hoja marfil presenta el equipo,
las partes, las cláusulas numeradas y una vista previa de la firma en Caveat, servida en local.
Los importes se expresan en USD sin las abreviaturas de las tablas de gestión.

La firma se confirma con el botón de acción. Volver o pulsar Escape conserva la negociación
sin efectuar el fichaje ni el pago. La contraoferta de patrocinio en la bandeja identifica
el importe propuesto y avisa de que la otra parte puede rechazarlo.
Aplican RF-CAR-01/03/06, RF-STF-04, RF-FIN-01/03, RF-INB-02 y RNF-08/09.

## Base de noviembre de 2026

2026-11-22 · paso 1 del rediseño de la interfaz. Requisitos afectados: RNF-08 (ES + EN, todo texto por `t(es, en)`),
RNF-09 (legible sin 3D, colores de equipo con contraste suficiente), RNF-02 (fps: el 3D solo donde aporta),
SRS §2.4 (mapa de pantallas de F1 Manager 24: **solo estructura e ideas**; ningún asset, texto, logo, fuente ni
código suyo), §5 (pantallas de WKD, STF, FIN, INB, 3D).

Código de referencia: `components/OvercutManager.css` (capas 1–5), `components/atoms.js`, `components/icons.js`,
`components/Hub.js` (shell) y `components/Central.js` (pantalla de referencia). Cuando este documento y el código
discrepen, manda este documento y se corrige el código.

---

## 1. Dirección

| | |
| --- | --- |
| **Producto** | Un despacho de director de equipo para llevar una escudería real de F1, temporada a temporada, desde 1976 hasta 2026 |
| **Carácter** | Exacto, de retransmisión, con nervio (decisiones con dinero y puntos en juego) |
| **Mundo** | El muro de boxes de noche: monitores de tiempos, el azul marino de la librea del logo, el amarillo de señal (el oro del logo, el de la bandera amarilla y el del cronometraje), el flanco de un neumático |
| **Momentos** | 1) El coche real del equipo girando en su peana (GLB del manifiesto, o el procedural de su era). 2) El trazado del próximo GP dibujado con su zona DRS y la línea de salida. 3) Las tablas de clasificación con la franja de color de cada equipo |
| **Firma** | La diagonal del logo como **un corte de 45°** en el borde de salida de la acción principal (`--mn-cut`), en la ficha de valoración y en el marcador de sección activa del raíl. En ningún otro sitio |

### Por qué, desde el logo

`public/LogoOverCut.png` es un cuadrado partido por una diagonal dura: azul marino `#10294f` arriba a la izquierda,
oro `#f2b705` abajo a la derecha, letras de palo seco muy pesadas en hueso `#f3f1e9` y tinta `#0e0f12`, un
neumático como «O» y un monoplaza en silueta. De ahí salen cuatro decisiones:

1. **Superficies oscuras con tinte marino**, no el marino puro: el jugador mira tablas durante horas y el color
   tiene que estar en los datos. El marino del logo queda como tinte del grafito (`--mn-bg #0b111b`…`--mn-surface-3`).
2. **Un solo acento: el oro.** Marca la acción que mueve la temporada (Continuar), la selección y la cifra que
   importa. Nunca fondos dorados grandes, nunca degradados, nunca brillo.
3. **Bordes duros.** Radios de 2–8 px, nada de píldoras; el corte diagonal es la única forma «expresiva».
4. **Tipo ancho y pesado solo en titulares.** Archivo con su eje de anchura (`font-stretch: 112%`) y peso 700 para
   el nombre del GP y del equipo, como el rótulo del logo; el resto de la interfaz en 400–600.

Lo que se ha quitado del estado anterior (auditoría *unslop*): el gran lavado diagonal semitransparente sobre todo
el contenido (`.mn-cut` ahora solo en el asistente de inicio), títulos en mayúsculas con tracking en cada panel y
etiqueta, monoespaciada en mayúsculas para todos los rótulos, botones con corte por todas partes, el pulso del
botón «Volver al fin de semana» y del segmento actual de la tira de temporada, la cabecera tapada por la barra
fija del sitio.

---

## 2. Tokens

Todos viven en `.mn-root` (capa 1 de `OvercutManager.css`). Una regla de componente lee tokens, nunca valores
sueltos. Los nombres antiguos (`--mn-navy`, `--mn-gold`, `--mn-bone`, `--mn-line`, `--mn-panel`…) siguen como
alias para las pantallas aún no migradas; **no usarlos en código nuevo**.

**Tema.** Solo oscuro. Es un muro de boxes, la vista 3D y los coches se leen mejor sobre oscuro y el resto de
OverCut (cabecera y pie del sitio) ya es oscuro. Un tema claro no aporta y duplica la verificación de contraste.

### 2.1 Color

| Rol | Token | Valor | Uso |
| --- | --- | --- | --- |
| Fondo | `--mn-bg` | `#0b111b` | Página |
| Superficie 0 | `--mn-surface-0` | `#0e1520` | Raíl, barra de contexto, pozos (mapa, peana del coche) |
| Superficie 1 | `--mn-surface-1` | `#131c2b` | Tarjetas (`Panel`, `StatTile`) |
| Superficie 2 | `--mn-surface-2` | `#1a2436` | Hover, elementos dentro de una tarjeta, item activo |
| Superficie 3 | `--mn-surface-3` | `#222e43` | Pistas de barras, segmento activo, presionado |
| Línea | `--mn-hairline` / `--mn-hairline-strong` | 8 % / 14 % de `#e2e8f2` | Separadores / bordes de controles y cabecera de tabla |
| Texto 1 | `--mn-text` | `#f1efe8` (hueso del logo) | Contenido, cifras |
| Texto 2 | `--mn-text-2` | `#a9b2c1` | Secundario, etiquetas de barra |
| Texto 3 | `--mn-text-3` | `#808ca2` (4,9:1 sobre surface-1) | Meta, cabeceras de tabla, rótulos de grupo |
| Acento | `--mn-accent` (+`-hover`, `-ink`, `-soft`, `-line`) | `#f2b705` | Acción principal, selección, fila propia (`-soft`), cifra clave |
| Positivo | `--mn-pos` | `#4cc38a` | Mejora, objetivo en camino, DRS en el plano |
| Negativo | `--mn-neg` | `#ef5b52` | Pérdida, caja negativa, fin de semana en vivo |
| Aviso | `--mn-warn` | `#f0a43a` | Decisiones pendientes, objetivo «cerca», sin conexión |
| Info | `--mn-info` | `#5aa2e6` | Lluvia, datos neutros con significado |
| Mejor | `--mn-best` | `#b07cf2` | Mejor vuelta/sector absoluto (convención de cronometraje); solo en tiempos |
| Dato neutro | `--mn-data` | `#8a9cbc` | Serie «resto», barras de perfil |

**Neumáticos** (`--mn-tyre-soft/medium/hard/inter/wet`: `#e8463c`, `#f2c230`, `#ebe8df`, `#3fae4a`, `#3d8fe0`;
`TYRE_COLORS` en `atoms.js` los refleja). Siempre con la letra del compuesto (`Tyre`), nunca solo color.

**Banderas y dirección de carrera** (`--mn-flag-green/yellow/red/blue/sc`). Siempre con texto o icono además del color.

### 2.2 Colores de equipo (RNF-09)

- `--team` / `--team2` se fijan en `.mn-root` desde la partida. Son **identidad, no interfaz**: no tiñen fondos de
  tarjeta ni botones.
- Donde pueden aparecer: franja de 3 px en tablas (`TeamStripe`), borde superior de 3 px de la tarjeta del próximo
  GP y de las hojas, la línea superior de 2 px de la barra de contexto, librea del coche.
- **Contraste:** cualquier color de equipo usado como línea o texto sobre superficies oscuras pasa por
  `readableOn(hex, fondo = SURFACE, min = 3)` (`atoms.js`), que aclara el mismo tono hasta 3:1. Si se rellena una
  superficie con el color del equipo y lleva texto, el texto usa `inkOn(hex)` (`engine/identity.js`).
- El color nunca es el único portador de información: la franja va junto al nombre del equipo.

### 2.3 Tipografía

Familias (enlazadas en `public/index.html` desde Google Fonts; sin dependencias npm):

- `--mn-font`: **Archivo** (variable, `wdth 62–125`, `wght 400–800`), con pila de sistema de respaldo.
- `--mn-mono`: **Chivo Mono** (400–600): tiempos, gaps, códigos, pie de los mapas. No para rótulos.

Escala (rem sobre 16 px; la raíz del módulo es 14 px):

| Token | px | Uso |
| --- | --- | --- |
| `--mn-fs-40` | 40 | Titular héroe (nombre del GP), 700, `font-stretch: 112%`. 28 en móvil |
| `--mn-fs-28` | 28 | Título de página (`PageHeader`), cifra de `StatTile`; 600, ancho 108–112 % |
| `--mn-fs-20` | 20 | Cifras secundarias, títulos de hoja en móvil |
| `--mn-fs-16` | 16 | Título de tarjeta, nombre del equipo en la barra |
| `--mn-fs-14` | 14 | Texto base, filas de lista |
| `--mn-fs-13` | 13 | Tablas, botones, navegación |
| `--mn-fs-12` | 12 | Etiquetas, meta |
| `--mn-fs-11` | 11 | Cabeceras de tabla, contadores, pie mono. **Mínimo absoluto** (también en móvil) |

Reglas: pesos 400/500/600; 700 solo en titular héroe, nombre del equipo y marca del raíl. Mayúsculas de frase
siempre (nada de `text-transform: uppercase` con tracking). Sin cursiva. `font-variant-numeric: tabular-nums` en
todo el módulo. Un formato por magnitud: dinero con `money()`, posiciones con `ordinal()`, fechas con `shortDate()`.

### 2.4 Espacio, radios, elevación

- Rejilla de 4 px: `--mn-s-1` 4 · `-2` 8 · `-3` 12 · `-4` 16 · `-5` 20 · `-6` 24 · `-8` 32 · `-10` 40 · `-12` 48.
- Densidad: navegación filas de 36 px con 2 px entre ellas; filas de tabla 36 (32 en `dense`); tarjetas padding 20
  (24 el héroe, 16 en móvil); separación entre tarjetas 16 (12 en móvil); márgenes de página 24 (16 en móvil).
- Radios: `--mn-r-1` 2 (barras, fichas, chips) · `-2` 4 (controles, botones) · `-3` 6 (tarjetas) · `-4` 8 (hojas).
  Radio interior = exterior − padding, mínimo 2.
- Elevación: la profundidad sale de los pasos de superficie y las líneas. Sombra solo en lo que flota: `--mn-e-2`
  (popover) y `--mn-e-3` (hoja/modal).

### 2.5 Iconografía

- Solo `components/icons.js`: dibujos propios en rejilla 24, trazo 1,6, puntas y uniones redondeadas,
  `currentColor`. Tamaños: 16 en botones y tablas, 18 en el raíl, 20 en la barra inferior móvil.
- El icono toma el rol de texto de su etiqueta (normalmente texto 2/3). Única excepción: el icono del item activo
  del raíl y de la barra inferior va en acento.
- Columna fija para iconos (18 px en el raíl) y separación fija de 12 px con la etiqueta.
- Nada de emoji. Las pantallas que aún importan `react-icons/lu` deben pasar a `icons.js` al migrar; si falta un
  icono, se dibuja en `icons.js` con las mismas reglas.
- Tampoco glifos de texto como icono (`◆`, `◉`, `↑`): el HUD en directo los ha cambiado por iconos de la familia
  (HUD-R). Queda la flecha de sentido de la batería (`energyGauge.js`), que se pinta por DOM directo cada fotograma.
- **Incidentes (HUD-R, `ICONS_INCIDENT`)**: trompo, choque, alerón delantero y trasero, suspensión, pinchazo, humo de
  motor, vapor, fuego, caja, frenos, comisario, bandera, doble amarilla, restos, boxes, sanción y retirado. El coche se
  dibuja siempre en planta y con el morro arriba, como el mapa de daños. Qué icono va con cada marca de la torre y cada
  banner está en `incidentIcons.js`; el icono toma el tono de su marca (neg, warn, info, best) y siempre lleva sus
  palabras en `title` o en el texto (RNF-09).
- **Retransmisión (HUD-R2, `ICONS_BROADCAST`)**: DRS (alerón con el flap abierto), batería con rayo (KERS/ERS), lucha
  (dos coches en planta, el de detrás saliendo del rebufo), hueco que se cierra y que se abre, pizarra de boxes, coche de
  seguridad en planta y torre de dirección de carrera. Mismas reglas; dentro de una losa de color (§6.5) el icono va en
  tinta (`--mn-text-inverse`), nunca en su tono sobre su tono.

### 2.6 Movimiento

- Una curva: `--mn-ease` `cubic-bezier(0.2, 0.7, 0.2, 1)`. Duraciones: `--mn-dur-1` 120 ms (hover, color),
  `--mn-dur-2` 200 ms (hojas, menús), `--mn-dur-3` 280 ms (entrada del contenido, barras que cambian de valor).
- Se animan solo `color`, `background-color`, `border-color`, `opacity` y `transform` (nombrados, nunca `all`).
- Una entrada por pantalla (`mn-rise`: 6 px y fundido). Presionar = `translateY(1px)`. Sin escalados en hover.
- Nada en bucle salvo lo que está vivo de verdad (crono en marcha en la sesión en vivo). El botón «Volver al fin de
  semana» es rojo y fijo, con icono de radio; no late.
- `prefers-reduced-motion` anula duraciones (regla ya presente al final de la capa de respuesta).
- **HUD en directo (HUD-R)**: lo que se mueve explica algo y luego se queda quieto.
  - Entrada con la firma: banners, bandera y placa de radio entran tras un barrido del color de su tono cuyo borde de
    ataque es el corte de 45° del logo (`translateX` de 0 a 101 % en `--mn-dur-3`); en ningún otro sitio.
  - Bandera: entrada, **un** golpe de atención del bloque de bandera (`flagBanner.motion.beatMs`) y quieta. Fuera el
    pulso, las franjas que corren y el barrido de brillo.
  - Torre: las filas que cambian de puesto se deslizan a su sitio (FLIP con `transform`, `--mn-dur-3`; la que gana
    pasa por encima); la marca nueva de un incidente cae 4 px una vez.
  - Números que cambian (hueco en la torre, huecos de la tarjeta) hacen *tween* en `--mn-dur-3` con `--mn-ease`
    (`motion.js TweenNumber`, escribe en el DOM sin render de React, RNF-02).
  - Radio: la onda solo se mueve mientras se habla (`broadcast.radio.speakSecPerChar`, acotado); después queda plana.
  - Nada anima `width`, `height`, `top` ni `left`. `motion.js` replica `--mn-dur-1..3` y `--mn-ease` para lo que hace
    JavaScript; con `prefers-reduced-motion` no se mueve nada.
- **HUD-R2 (`styles/hudR2.css`)**: un solo lenguaje de entrada para todas las placas. La placa llega 12 px desde la
  izquierda con fundido (`r2-plate-in`), su losa de color cae desde arriba (`r2-tile-in`) y las palabras suben 4 px
  detrás (`r2-rise`, +60 y +120 ms): losa, título, línea. La cuenta atrás de vueltas entra tras el barrido en hueso con
  el borde a 45° (`r2-wipe`). La losa de posición de la torre pasa a verde o rojo los 3 s de la flecha cuando el coche
  gana o pierde un puesto (`background-color`, `--mn-dur-3`) y la regla del hueco cambia de largo con `transform:
  scaleX`. Solo `transform` y `opacity` en los `@keyframes` (lo comprueba `hudR2.test.js`), nada en bucle.

---

## 3. Rejilla y shell

### 3.1 Escritorio (≥ 1280 px)

```text
┌ cabecera fija del sitio (OverCut) ─────────────────────────────────────────────────────┐
├──────────┬─────────────────────────────────────────────────────────────────────────────┤
│ RAÍL 232 │ BARRA DE CONTEXTO 60 (sticky): equipo · temporada/ronda · próximo GP ·        │
│ marca    │   caja · directiva · guardar · [Continuar]                                    │
│ Despacho │ tira de temporada (un segmento por ronda)                                     │
│ Equipo   ├─────────────────────────────────────────────────────────────────────────────┤
│ Temporada│ CONTENIDO  máx. 1480, márgenes 24, rejilla de 12 columnas, gap 16             │
│ ─────    │                                                                              │
│ guardar  │                                                                              │
│ salir    │                                                                              │
└──────────┴─────────────────────────────────────────────────────────────────────────────┘
```

- `Hub.js` mide la cabecera fija del sitio y publica `--mn-site-top` (para los `sticky`) y `--mn-site-pad`
  (lo que tapa en el scroll 0). Cualquier elemento fijo o pegajoso del módulo usa `top: var(--mn-site-top)`.
- Raíl agrupado: **Despacho** (Central, Bandeja), **Equipo** (Pilotos, Coche e I+D, Personal, Mercado, Oficina),
  **Temporada** (Mundial, Calendario). Contador de la bandeja en acento. Pie: guardar (punto de estado), salir al
  Modo Carrera, menú principal, fuente de datos.
- 761–1279 px: el raíl se queda en 64 px solo con iconos (etiquetas accesibles ocultas, `title` con el nombre).
  La barra de contexto suelta la directiva por debajo de 1100 y el próximo GP por debajo de 960.

### 3.2 Móvil (360–760 px)

- Sin raíl. Barra inferior fija de 5: Central, Bandeja, Coche e I+D, Mundial, Más (hoja con el resto, exportar,
  Modo Carrera, menú principal). Contador sobre el icono.
- **Continuar** acoplado encima de la barra inferior, a todo el ancho (`.mn-dock`); el contenido reserva 136 px
  abajo. Respeta `--mn-ad-space` cuando hay anuncio inferior.
- Barra de contexto en una fila: escudo, equipo, «gestor · año · ronda», caja y guardar.
- Todo en una columna, en orden de lectura; las tablas se simplifican (menos columnas), no se encogen; nada bajo 11 px.
- Probado a 390×844; no hay scroll horizontal a 360.

### 3.3 Rejilla de contenido

12 columnas en escritorio, colapsos a 2 columnas (≤ 1200: héroe y coche a ancho completo) y a 1 columna (≤ 760).
Las tarjetas de una fila se estiran a la misma altura (`align-items: stretch`). Ritmo: una pieza ancha + una
estrecha, nunca filas de tarjetas iguales salvo la fila de cifras.

---

## 4. Inventario de componentes (`atoms.js`)

| Componente | Props clave | Cuándo |
| --- | --- | --- |
| `PageHeader` | `title`, `meta`, `actions` | Primera fila de cada pantalla del HQ. Título = nombre de la sección; `meta` = contexto concreto (temporada, recuento). Máx. 1 acción primaria + 1 secundaria. En móvil la Central lo oculta (la barra de contexto ya lo dice) |
| `Panel` | `title`, `meta`, `action`, `flush`, `className` | La tarjeta. `action` es un enlace discreto (`mn-link`) o un `Tabs`/`Segmented` pequeño. `flush` cuando el cuerpo es una tabla o imagen a sangre |
| `StatTile` | `label`, `value`, `unit`, `delta`, `trend`, `hint`, `accent`, `onClick` | Cifras que importan. Siempre dicen con qué se comparan (`hint`: «a 12 pts del líder», «vs. año pasado»). Sin mini-gráficos ni iconos. `accent` solo para una cifra por pantalla |
| `DataTable` | `columns`, `rows`, `rowKey`, `highlight`, `onRowClick`, `dense`, `empty`, `caption` | Toda tabla nueva (ver §5) |
| `Tabs` | `options [{value,label,count}]`, `value`, `onChange` | Cambiar de vista dentro de una tarjeta o página (constructores/pilotos) |
| `Segmented` | (sin cambios) | Elegir un valor de un control (ritmo, compuesto, foco). No para navegar |
| `IconButton` | `icon`, `label` (obligatorio), `active` | Acciones de icono solo; `label` es el nombre accesible y el `title` |
| `Badge` | `tone` (neutral, accent, pos, neg, warn, info), `dot` | Estado en texto discreto con punto opcional. Sustituye a `Pill` en código nuevo |
| `Pill` | `tone` | Heredado: caja de línea fina. Se mantiene para pantallas antiguas |
| `EmptyState` | `title`, `body`, `action`, `compact` | «Nada aún», dicho llano y con lo que hay que hacer |
| `Meter` | `value` 0–100, `tone` auto (neg < 30 ≤ warn < 50 ≤ pos) | Confianza, moral, fiabilidad. 6 px |
| `Bar` | `value`, `marker`, `tone`, `label`, `caption` | Atributos y perfiles con escala; `marker` = mejor de la parrilla |
| `Rating` | `value`, `size` | Valoración 0–100 con corte diagonal; banda por color, texto siempre oscuro |
| `TeamBadge` | `team`, `size` | Escudo del equipo (logo real o siglas con `inkOn`) |
| `TeamStripe` | `color`, `height` | Marca del equipo en filas de tabla y listas; aplica `readableOn` |
| `Flag`, `Tyre` | | Bandera de país; neumático con letra del compuesto y vueltas |
| `Livery` | `teamRef`, `year`, `color(2)`, `width`, `height` | El coche: GLB del manifiesto si existe, procedural si no, perfil 2D sin WebGL. Una sola instancia 3D visible por pantalla (RNF-02). Relación de aspecto ≥ 2,1:1 (ver problemas conocidos) |
| `Sheet` | `open`, `onClose`, `title`, `wide` | Detalle o confirmación modal; hoja inferior en móvil |
| `Kbd` | | Tecla de atajo |
| `readableOn`, `contrastRatio`, `SURFACE` | | Utilidades de contraste para colores de equipo |

Botones (`mn-btn`): primario (oro con corte; uno por vista), normal (superficie 2), `--ghost` (transparente),
`--danger` (línea roja), tamaños `--sm` 28 px, normal 36, `--xl` 48. `ContinueButton` es el primario global y vive
en la barra de contexto (y en el héroe de la Central / el dock en móvil).

Iconos (`icons.js`): `IconHome, IconInbox, IconHelmet, IconTyre, IconTransfer, IconHeadset, IconTrophy,
IconCalendar, IconBriefcase, IconSave, IconDownload, IconExit, IconMore, IconPlay, IconFastForward,
IconChevronRight, IconChevronLeft, IconClose, IconRail, IconGauge, IconAlert, IconRain, IconWallet, IconFlag,
IconClock, IconRadio, IconCheck, IconArrowUp, IconArrowDown` (todos con `size` y `title` opcional).

---

## 5. Tablas de datos

Aplican a torres de tiempos, clasificaciones, resultados, mercado, transacciones.

1. **Columnas:** posición (mono 12, texto 3, 44 px) → identidad (franja de equipo + nombre, 500) → datos →
   la cifra que se ordena, a la derecha y en 600. Números siempre a la derecha, texto a la izquierda.
2. **Cabecera:** 11 px, 500, texto 3, frase («Pos», «Equipo», «Pts»), línea inferior fuerte. Sin mayúsculas.
3. **Filas:** 36 px (32 en `dense`), separador de 8 %. Hover = superficie 2. Fila propia = `--mn-accent-soft` y
   2 px de oro a la izquierda (`highlight`). Foco de teclado = contorno oro de 2 px. Seleccionada (si hay
   selección distinta de «propia») = superficie 3 + línea fuerte.
4. **Tiempos y gaps:** Chivo Mono 12, `tabular-nums`; `+1.234`, vueltas como `+1 v`/`+1 L`. Mejor absoluto en
   `--mn-best`, mejor personal en `--mn-pos`; peor/retirado en texto 3.
5. **Torre de tiempos (en vivo):** 32 px por fila, posición · franja · código de 3 letras · gap · marca (16 px).
   Los cambios de posición deslizan la fila a su sitio (HUD-R, §2.6) y se marcan además con `IconArrowUp/Down` en
   pos/neg durante 3 s. La marca es **una** por coche (`incidentModel.rowMarkOf`, orden en `hud.json
   incidents.marks.order`): retirado, accidente, avería, trompo, fuera de pista, renquea, contacto, daños, sanción,
   investigación, en boxes, vuelta rápida; icono de `ICONS_INCIDENT` en su tono y palabras en `title`. El hueco hace
   *tween*. Un coche en lucha pone su hueco en hueso (antes, un punto naranja en cada fila).
   **HUD-R2: la torre es la pizarra de boxes.** Cabecera = pizarra de vuelta (la vuelta en cifras de 40 px con Archivo
   al 125 % de ancho, «/57» en mono; con la cuenta atrás de 15, 10, 3 y última, la pizarra se vuelve oro y dice las
   vueltas que quedan con palabras). Fila de 26 px: losa de posición (hueso sobre tinta; **oro con cifra en tinta para
   tus coches**: el oro significa «tuyo» en todo el HUD), borde de equipo de 4 px, código ancho, hueco en mono con su
   **regla** debajo (largo = hueco entre 0 y `hud.json tower.ruler.fullSec`; por debajo de `closeSec`, regla y cifra en
   hueso), neumático (anillo del compuesto con su letra y las vueltas que lleva), marca. Los coches en lucha contiguos
   llevan **un corchete** en hueso por el borde izquierdo y el icono de lucha en la primera fila; DRS abierto es una
   etiqueta verde con la palabra (solo 2011-2025, la vista no la manda en otras eras); los retirados caen bajo una línea
   discontinua, con el código tachado, sin neumático y con el icono de su motivo.
6. **Clasificaciones:** fila propia siempre visible: si cae fuera del top N, se añade al final (ver `MiniStandings`).
7. **Transacciones:** fecha (mono) · concepto · categoría (`Badge`) · importe a la derecha, positivo en
   `--mn-pos`, negativo en `--mn-neg`, con signo; total al pie en 600 con línea fuerte encima.
8. **Móvil:** quitar columnas secundarias (victorias, podios, chasis) antes que reducir tamaño; scroll horizontal
   solo dentro de `.mn-dt-wrap` y nunca para la columna de identidad.

---

## 6. Plantillas de pantalla

### 6.1 Shell — `Hub.js`

Ya implementado (§3). Las pantallas no pintan su propia cabecera de equipo ni su navegación; empiezan con
`PageHeader` dentro de `.mn-main`.

### 6.2 Dashboard — `Central.js` (referencia implementada)

```text
PageHeader  Central · Temporada 2012 · 20 Grandes Premios
[ PRÓXIMO GP (8) ─ bandera + nombre 40/700 · meta    ][ COCHE (4) ─ peana 3D ]
[  plano del circuito │ perfil (4 barras)            ][  valoración · pilotos ]
[  Continuar · Simular · aviso de decisiones         ][                       ]
[ Constructores ][ Mejor piloto ][ Última carrera ][ Confianza ]   ← StatTile × 4
[ Mundial (5) Tabs+DataTable ][ Último resultado (3) ][ Directiva (4) ]
[ Bandeja (6) ][ Paddock (6) ]
```

Invierno: el héroe pasa a «Preparando 20xx» con `StatTile` de balance, lista de tareas y ofertas.

### 6.3 Pantalla de datos — Mundial, Mercado, Personal, Calendario, Oficina (finanzas)

- `PageHeader` con `Tabs` o `Segmented` de vista y, a la derecha, filtros.
- Una tabla principal a ancho de 8–12 columnas (`Panel flush` + `DataTable`), con un panel lateral de 4 para el
  detalle de la fila elegida o un resumen (`StatTile` en vertical).
- **Mundial:** tabla completa de constructores/pilotos; lateral con gráfico de puntos por ronda (una línea en
  `readableOn(team)` para el equipo propio, el resto en `--mn-data`).
- **Mercado / Personal:** tabla de candidatos (rol, edad, valoración `Rating`, salario, contrato); lateral con la
  ficha y el botón de negociar; la negociación abre `Sheet wide`.
- **Calendario:** lista de rondas (fecha mono, bandera, GP, formato, resultado propio como `Badge`); la ronda actual
  con borde oro; detalle con `CircuitCard`.
- **Oficina:** fila de `StatTile` (caja, techo de gasto si la era lo tiene, ingresos, gastos), tabla de
  transacciones (§5.7), patrocinadores y junta en paneles de 4.

### 6.4 Detalle / Hoja — Pilotos, Coche e I+D, ficha de persona, Negociación

- Cabecera de detalle: identidad grande (nombre 28/600 ancho 112 %, `TeamBadge`/bandera, `Rating lg`), meta
  (edad, contrato, rol) y acciones.
- Cuerpo en dos columnas 7/5: izquierda atributos (`Bar` con `marker` = mejor de la parrilla), derecha contrato,
  moral (`Meter`), historial (`DataTable dense`).
- **Coche e I+D:** el `Livery` grande es el único 3D de la pantalla; debajo, áreas como `Bar` con posición en la
  parrilla; proyectos como tabla (pieza, ritmo, coste, días, riesgo) con un único botón primario «Encargar diseño».
- En móvil una columna y las acciones fijas abajo, encima de la barra inferior (mismo patrón que `.mn-dock`).
- `Sheet` para confirmaciones y formularios cortos; nunca para una pantalla completa.

### 6.5 Sesión en vivo — `Weekend.js`, `SessionLive.js`, `LiveRace.js`

- Pantalla completa sobre el HQ, con `top: var(--mn-site-top)` para no quedar bajo la cabecera del sitio.
- Tres zonas: torre de tiempos a la izquierda (§5.5, 280–320 px), vista central (3D `Race3D` o mapa 2D
  equivalente; RF-3D-04 y RNF-09: el 2D debe bastar para jugar), panel de órdenes a la derecha (pilotos propios:
  neumático, ritmo `Segmented`, energía si la era la tiene, parada).
- Barra inferior de reproducción: pausa, velocidad (`Segmented` ×1…×16), cámara, saltar al siguiente evento.
- Banderas y SC como franja de estado arriba con el color de bandera y texto («Coche de seguridad», «VSC»).
- Los grafismos tipo retransmisión (rótulos de piloto, torre) usan las superficies y tipos de este sistema, no
  blanco puro con cursivas: texto hueso sobre `--mn-surface-0` al 92 %, franja de equipo, cifras mono.
- Móvil: la vista arriba (16:9), la torre como lista desplegable de 5 filas alrededor del piloto propio y las
  órdenes en hoja inferior.
- **HUD-R (INCIDENTS.md §7, 2026-12-09).** Dirección: un manager de F1 de todas las épocas que se juega viendo la
  carrera como en la tele y dando órdenes desde el muro; exacto, nocturno, con nervio; el muro de boxes de noche
  (telemetría, cinta de cronometraje, banderas de comisario, el ámbar del SC). Dos momentos:
  1. **La torre** se mueve de verdad (filas que se deslizan, huecos que hacen *tween*) y marca con un icono lo que le
     pasó a cada coche.
  2. **La tarjeta del piloto** lleva el coche en planta (`CarDamageMap.js`, SVG propio): mini en la cabecera, siempre;
     grande en la fila de daños cuando hay algo encendido. Cada pieza del contrato §3 se enciende en su sitio (alerón
     delantero y trasero 0-3, fondo 0-2, suspensión por esquina 0-2, neumático pinchado, motor con vapor, aceite o
     fuego) y el contorno entero pasa a aviso cuando renquea; 1 = aviso, 2 = negativo, 3 = perdida (solo queda su
     contorno discontinuo). Al lado, cada pieza encendida en palabras.
  - Banners: placa de retransmisión con el corte, icono del tipo en su tono, título en hueso 600 y línea en texto 2;
    tipos nuevos `damage`, `failure`, `dnf` y `crash` (eventos `partLost`, `failure`, `dnf`, `impact` del §3.2).
  - Herramienta de desarrollo: `window.__ocHud` (`hudPreview.js`, solo con `NODE_ENV=development`) inyecta daños,
    movimiento, humo, cojera y eventos del §3 para revisar los estados en la app antes de que el motor los mande.
- **HUD-R2 (2026-12-09, `styles/hudR2.css`, INCIDENTS.md §8).** HUD-R cambió los detalles pero no la pantalla: cinco
  cajas navy flotando con 8 px de margen, la misma densidad, la misma cara que cualquier otro juego de gestión. HUD-R2
  cambia la composición y el lenguaje gráfico:

  | | |
  | --- | --- |
  | **Producto** | El muro de boxes de un director de equipo: ves la carrera como en la tele y das las órdenes desde ahí |
  | **Carácter** | Exacto, de pizarra, con nervio |
  | **Mundo** | La pizarra de boxes que el equipo saca por encima del muro (losas con la posición, el hueco y las vueltas), los monitores de tiempos de noche, las banderas de los comisarios |
  | **Momentos** | 1) La torre como pizarra: pizarra de vuelta, losas de posición, reglas de hueco, corchetes de lucha. 2) La tarjeta del piloto: la losa de oro con su posición, los instrumentos (anillo de neumático con la vida, batería), el coche en planta grande cuando hay daños |
  | **Firma** | El corte de 45° del logo en el borde de cada placa que mira a la imagen |

  - **Composición: el marco.** Todos los bloques van pegados al borde de la ventana (`hud.json layout.edgePx` 0; 8 px
    solo entre bloques) y miran a la imagen con el corte: la torre baja por el borde izquierdo con el corte al pie, las
    condiciones y la reproducción cuelgan del borde superior (la reproducción como pestaña con los dos pies cortados), el
    mapa ocupa la esquina inferior derecha con la cabeza cortada y tus tarjetas se apoyan en el borde inferior con la
    esquina interior cortada. El 3D es el protagonista; el HUD es su marco (≥ 65 % libre con todo plegado, VIEW-01).
  - **Anatomía de placa, una para todo.** Tinta (`rgba(7, 9, 13, 0.92)`, no navy) en vez de superficie con borde; a la
    izquierda una **losa** sólida del color que significa algo (oro = tuyo, el equipo, la bandera, el tono del
    incidente, hueso = posición ajena) con la cifra o el icono en tinta; palabras en hueso; cifras en Chivo Mono;
    códigos, posiciones y cifras grandes en Archivo al 125 % de ancho, peso 600. Sin bordes ni sombras: la profundidad
    sale de la tinta y de las losas (`--r2-slot` 6 %, `--r2-slot-2` 11 % de hueso). Lo siguen la torre, las condiciones,
    la reproducción, las tarjetas (losa de posición en oro, columnas como ranuras, neumático como instrumento
    `TyreGauge`), las etiquetas 3D sobre los coches, el rótulo inferior (losa de posición en hueso), la radio, el
    banner de evento (losa del tono con el icono en tinta), el temporizador de boxes, «Se apagan los semáforos», el ×N
    de velocidad y la placa de bandera.
  - **Gráfico de lucha** (`BroadcastHud.js BattleGraphic`, `hud.json broadcast.battle`): sobre el rótulo inferior (o la
    banda onboard), «Lucha por Pn», el perseguidor a la izquierda y el de delante a la derecha (como van en pista), cada
    uno con su losa de posición, su franja y su código, y entre ellos el hueco con su tendencia (se acerca en verde, se
    aleja en ámbar, estable; icono y palabras), del hueco de ahora contra el de hace `windowSec` s de carrera.
  - `window.__ocHud.lapsLeft(n | "last" | null)` enseña la pizarra de la cuenta atrás en la app para revisarla.

### 6.6 Clasificación en vivo — `SessionLive.js` con `QualiHud.js` (Q-HUD, 2026-12-10)

El muro de la carrera no sirve para clasificar: la carrera se lee por intervalos y vueltas, la clasificación por el
reloj y por una línea. Q-HUD (QUALI-DRIVERS.md §2, RF-WKD-03, RF-WKD-07, RF-3D-04) da a las sesiones un HUD propio,
con la misma marca y la misma anatomía de placa que HUD-R2 y otro lenguaje.

| | |
| --- | --- |
| **Producto** | El director en el muro durante la clasificación: decide cuándo sacar a sus pilotos y ve si pasan el corte |
| **Carácter** | Tenso, exacto, a contrarreloj |
| **Mundo** | La pantalla de tiempos de la clasificación: el reloj de la sesión, la línea de corte bajo el último que pasa, las luces de sector moradas, verdes y amarillas, la bandera a cuadros con coches aún en vuelta |
| **Momentos** | 1) La torre del corte: la cabecera es el reloj, la línea de corte atraviesa la torre con su tiempo y la zona de eliminación queda debajo. 2) La placa de la vuelta lanzada: el crono, los tres sectores encendiéndose y el delta a su mejor y a la pole, con el puesto que vale la vuelta |
| **Firma** | El corte de 45° del logo como **la pestaña de la línea de corte** (el nombre del juego, literal): «Corte 1:31.571». En el resto, el corte de HUD-R2 de siempre |

- **Qué usa este HUD.** `hud.json quali.kinds`: clasificación, shootout y libres (variante sin corte). La carrera no
  cambia (`LiveRace.js` y `TimingTower` siguen igual). Variantes (`qualiModel.qualiVariantOf`): `knockout` (Q1/Q2 con
  corte), `final` (Q3 o SQ3: por la pole), `shootout` (SQ1/SQ2), `single` (vuelta única 2003-2005: el reloj cuenta los
  coches por salir), `open` (una hora o dos sesiones antiguas: mejor vuelta, nadie cae) y `practice`.
- **La torre (`QualiTower`).** Cabecera de 72 px: losa hueso con el segmento («Q1», «SQ2», «FP») y el tiempo que
  queda en Chivo Mono de 32 px; debajo, en palabras, cuántos caen y cuántos pasan. En los últimos
  `quali.clock.tensionSec` (120 s) de un segmento con corte o de la final, la losa y las cifras pasan a rojo una vez,
  tras el barrido con el borde a 45°, y la línea de corte también («Zona de eliminación · pasan 15»). Con el reloj a
  cero y coches aún en vuelta lanzada, la losa es la bandera a cuadros y las palabras dicen cuántos quedan en vuelta.
  Filas por mejor vuelta: losa de posición (oro = tuyo; rojo suave en la zona de eliminación, rojo lleno en la tensión
  o si eres tú), franja del equipo, código ancho, el estado del coche en palabras cortas (Box, Sale, Salida, Prepara,
  Enfría, Aborta, Entra, Calle) o, en vuelta lanzada, sus **tres luces de sector** (vacías hasta pasar cada línea;
  morado mejor de la sesión, verde mejor propio, amarillo más lento; la vuelta recién hecha sigue encendida
  `quali.sectors.holdSec`), y el tiempo del P1 o el hueco al P1; sin tiempo, una raya con «Sin tiempo» para el lector.
  Los eliminados de segmentos anteriores bajan bajo «Eliminados» con su segmento y su tiempo, en texto 3. Plegada,
  la torre enseña las `foldTop` primeras y la ventana del corte (desde `foldAbove` puestos por encima de la línea hasta
  el final de la zona de eliminación), más las tuyas y la que sigues: el corte se ve siempre.
- **La placa (`QualiPlate`, zona central, 720 × 88).** Del coche que sigues, tres modos: en vuelta lanzada, la losa
  dice el puesto que vale la vuelta («Vale 3») si la mantiene, el crono en décimas, los tres sectores con su tiempo y su
  tono, y dos deltas: «A su mejor» y «A la pole» (verde si gana, rojo si pierde, con signo). Al cruzar la línea, la
  vuelta hecha `quali.plate.resultHoldSec` con la losa del tono (morado pole provisional, verde mejora, amarillo no
  mejora, ámbar anulada). Fuera de una vuelta lanzada, su estado, su mejor tiempo, el hueco y el neumático.
- **El delta en directo (`qualiModel.liveDeltaOf`).** El motor da los sectores pasados y la pose; la vista no inventa
  tiempos: en cada línea de sector el delta es exacto (suma de los sectores pasados frente a los de la referencia);
  entre líneas, el sector de la referencia se reparte sobre la cuota de tiempo de la traza del circuito
  (`timeShareAtDistance`) a la distancia que lleva el coche. Referencias: la mejor vuelta propia y la del P1.
- **Banners (`QualiBanner`, bajo la reproducción, 480 × 66).** Pole provisional (o «Más rápido de la sesión» en
  libres), «X mejora a Pn» (tuyos, diciendo si sale o sigue en la zona de eliminación), vuelta anulada (tuyos) y
  eliminados al final del segmento (los tuyos primero). Uno a la vez por `quali.banners.priority`, `holdSec` segundos
  de sesión y al menos `minShowMs` reales. Losa del tono con la cifra o el icono en tinta, título en hueso, línea en
  texto 2. La tarjeta de fin de segmento baja bajo el banner mientras está.
- **Tus tarjetas (`RunCard` con `qh-card`).** Las mismas tandas y órdenes; el estado en la ficha de la cabecera en el
  lenguaje de la torre (hueso con tinta en vuelta lanzada, rojo en la zona de eliminación, ámbar si aborta), las luces
  de sector con sus tiempos y, en pista, los **juegos que quedan** de cada compuesto (nuevos y usados, `TyreSets`).
- Movimiento: una curva y las tres duraciones; filas que se deslizan con `transform` (FLIP de `Broadcast.useSlidingRows`),
  placas que entran una vez (placa, losa, palabras), cambios de estado del reloj una vez; nada en bucle; con
  `prefers-reduced-motion` nada se mueve (lo comprueba `qualiHud.test.js`). Hoja `styles/qualiHud.css`.
- Por debajo de 1101 px (disposición apilada) la torre de clasificación sigue en su columna; la placa y los banners,
  como los de la carrera, no se pintan.

---

## 7. Comprobación antes de dar una pantalla por terminada

- [ ] Todo texto por `t(es, en)`; nombres reales sin traducir (RNF-08)
- [ ] Solo tokens; espaciados en la rejilla de 4; radios de la tabla
- [ ] Un primario por vista; un `accent` de cifra como mucho
- [ ] Colores de equipo vía `TeamStripe`/`readableOn`/`inkOn` (RNF-09); nada que dependa solo del color
- [ ] Iconos de `icons.js`, 16/18/20, color del texto
- [ ] Sin mayúsculas con tracking, sin cursiva, sin texto < 11 px, sin signos de exclamación
- [ ] Sin animaciones en bucle ni `transition: all`
- [ ] 1440×900 y 390×844 vistos en navegador; sin scroll horizontal a 360
- [ ] Una sola escena 3D a la vez (RNF-02); la pantalla funciona sin WebGL
- [ ] `CI=true npx react-scripts test --watchAll=false --testPathPattern overcutManager` en verde
