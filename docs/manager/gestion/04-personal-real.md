# 04 · Personal técnico real, 1976–2026

Fecha: 27/12/2026. Requisitos: RF-STF-01, RF-STF-03, RF-STF-06, RF-HIS-00, RNF-05, RNF-06, RNF-07. Rutas `engine/`, `components/` y `data/` relativas a `overcut/frontend/src/modules/overcutManager/`. Datos: [personal-muestra.json](personal-muestra.json).

## 1. Resultado

1. **El repo no tiene ni un técnico real.** f1db y los packs traen pilotos, equipos y chasis. El personal del juego es inventado.
2. **La mejor fuente es la ficha de cada monoplaza en Wikipedia.** El campo «Designer» da nombre y cargo por chasis, y el chasis ya está en nuestros packs. De 784 pares equipo-chasis, 731 tienen el campo relleno.
3. **Cobertura de cargos de coche: 614 de 667 equipos-temporada (92 %)** con al menos un director técnico, diseñador jefe o jefe de aerodinámica acreditado.
4. **Ingenieros de carrera y directores deportivos están peor:** 203 y 173 de 667. No hay ningún ingeniero de carrera documentado para 1976–1980.
5. **La muestra tiene 171 personas y 496 cargos**, de todas las décadas, con 1.162 evidencias enlazadas.
6. **Los resultados apenas miden a un técnico.** La mejor de cinco variantes probadas correlaciona 0,18 con el rendimiento del año siguiente. Los ratings deben ir en una banda estrecha y mostrar su incertidumbre (§6).
7. **Un crédito de chasis no es un contrato.** Llega con retraso de uno o dos años cuando alguien se va (§5.2).

## 2. Qué hay hoy en el repo

| Dónde | Qué hace | Consecuencia |
| --- | --- | --- |
| `engine/market.js:428` | `STAFF_ROLES`: `technical`, `engineering`, `operations`, `commercial` | No coincide con RF-STF-01: falta jefe de aerodinámica y sobra comercial |
| `engine/market.js:434-443` | `startingStaff`: persona inventada, rating desde el prestigio | El rating ya equivale a «equipo bueno, técnico bueno» |
| `engine/market.js:446-455` | `staffCandidates`: cinco inventados por cargo | Punto de entrada del catálogo real |
| `engine/market.js:457-466` | `hireStaff`: alta instantánea, finiquito de medio sueldo | Lo rediseña `05-sistemas.md` |
| `engine/names.js:1-8` | Declara que los ingenieros no son reales y no deben tomar nombres reales | Hay que cambiar esa regla: inventados solo como relleno |
| `engine/events.js:91-112` | `poach-staff`: el sustituto es inventado | Debe pedir primero a una persona real libre |
| `engine/offseason.js:370-379` | Suma un año de edad y recrea la plantilla al cambiar de equipo | Aquí entran altas y salidas reales |
| `engine/development/index.js:248`, `engine/car.js:108` | El director técnico escala el I+D con `0,7 + rating/170` | De 50 a 85 de rating, ×0,99 a ×1,20 |
| `engine/career.js:395-396, 471` | `operations` alimenta boxes y `engineering` la estrategia | Conservar estas lecturas: la carrera no cambia |
| `engine/finance/index.js:102-106` | Excluye del techo los tres sueldos más altos | Compatible con cargos nuevos |
| `engine/availability.js:1-19`, `data/driver-availability.json` | Fecha límite de cada piloto, nunca visible | Patrón que se copia para técnicos |

f1db v2026.20.0 (46 tablas, `tools/assets/.cache/f1db/f1db.db`) no tiene ninguna tabla de personal. `engine/world.js` solo construye pilotos y equipos.

## 3. Cargos

| Cargo del dato | RF-STF-01 | Cargo actual | Uso en el juego |
| --- | --- | --- | --- |
| `technical-director` | Director técnico | `technical` | I+D y proyecto del año siguiente |
| `chief-designer` | Sin fila propia; cantera del anterior | `technical` | Candidato a director técnico y diseñador en equipos pequeños |
| `head-of-aero` | Jefe de aerodinámica | No existe | Piezas de aero y túnel |
| `race-engineer` | Ingeniero de carrera, uno por coche | `engineering` | Relación con el piloto, puesta a punto, estrategia |
| `sporting-director` | Director deportivo | `operations` | Boxes, reglamento, logística |

- Antes de 1990 lo habitual en las fuentes es «team manager». Se guarda como `sporting-director` y la interfaz debe decir «jefe de equipo» en esa época.
- «Jefe de aerodinámica» apenas aparece antes de 1979. En esas temporadas el puesto debe quedar oculto o vacío, no relleno con un anacronismo.
- `commercial` se conserva con personas inventadas. No hay fuente equivalente y afecta a `engine/finance/index.js:193`.
- **Enmienda propuesta a RF-STF-01:** añadir «diseñador jefe» como cargo de cantera y mantener «comercial» como sexto cargo ficticio.

## 4. Fuentes

| Fuente | Qué da | Licencia | Resultado de la prueba |
| --- | --- | --- | --- |
| [Wikipedia en inglés](https://en.wikipedia.org/), ficha de monoplaza | Persona, cargo y chasis | CC BY-SA 4.0 | 3.730 créditos. Base del catálogo |
| Wikipedia, biografías | Ingeniero y piloto, jefes de equipo, fechas | CC BY-SA 4.0 | 572 páginas leídas; 168 mencionan esos cargos con año |
| [Wikidata](https://www.wikidata.org/) | Nacimiento, fallecimiento, país | CC0 1.0 | 563 entidades. No se usó para cargos |
| [f1db](https://github.com/f1db/f1db) | Chasis, inscritos y resultados | CC BY 4.0 | Ya está en los packs |
| [Grandprix.com, enciclopedia](https://www.grandprix.com/people/gerard-ducarouge.html) | Biografías hasta los 2000 | No comprobada | Válida para contrastar a mano. Devolvió 429 en peticiones seguidas |
| [Motor Sport](https://www.motorsportmagazine.com/archive/article/june-2010/56/lord-black-arts), [Autosport](https://www.autosport.com/f1/news/legendary-formula-1-designer-gerard-ducarouge-dies-5016942/5016942/) | Entrevistas y crónicas | Con derechos | Solo citar el hecho y enlazar. No probadas en serie |
| Webs de los equipos | Organigrama actual | Con derechos | No probadas |

**Uso legal.** Guardamos hechos, no textos. Las 91 filas tomadas de biografías llevan citas de hasta 260 caracteres. Si el fichero final conserva citas de Wikipedia, debe atribuirlas bajo CC BY-SA. Lo más simple es dejar las citas en `docs/` y publicar en el juego solo hechos y enlaces.

**Límites de uso observados.** La API de Wikimedia devolvió 429 con `Retry-After` de 19 a 38 s. Funciona en serie, con 30 títulos por petición, 3 s de pausa y caché en disco. Agente de usuario genérico, sin datos personales.

## 5. La muestra

### 5.1 Contenido

| Medida | Valor |
| --- | --- |
| Personas | 171 |
| Con cargo de director técnico / diseñador jefe / aero | 74 / 63 / 36 |
| Con cargo de ingeniero de carrera / director deportivo | 37 / 23 |
| Activas en los 70 / 80 / 90 / 2000 / 2010 / 2020 | 30 / 48 / 63 / 81 / 80 / 55 |
| Cargos por ficha de chasis / por biografía | 405 / 91 |
| Confianza S / V | 383 / 113 |
| Sin año de nacimiento / sin país | 7 / 10 |

Comprobaciones automáticas superadas: esquema con `ajv`; cada `teamId` existe en el pack de cada temporada; los 98 tramos ingeniero-piloto coinciden con los inscritos reales de ese equipo y año; edad de 20 a 80 años al empezar un cargo; ningún cargo posterior al fallecimiento (se recortó uno, Lotus 1983).

**Revisión humana:** se leyó la lista completa de nombres, equipos y años en busca de errores evidentes. No se contrastó cada cargo con una segunda fuente.

### 5.2 Qué significa la confianza

| Nivel | Significado |
| --- | --- |
| **S** | Visto con cargo explícito en una fuente fechada para esas temporadas |
| **V** | Visto, pero el cargo, el rango o la permanencia es inferido |
| **NV** | No verificado. No puede entrar en un pack |

S significa **una** fuente secundaria, no hecho probado. Con `basis: "chassis"` prueba el crédito en el coche, no el contrato. Dos contrastes lo muestran:

- **Gérard Ducarouge.** La ficha lo mantiene en Ligier hasta 1982. [Grandprix.com](https://www.grandprix.com/people/gerard-ducarouge.html) sitúa su salida a mediados de 1981 y su paso a Alfa Romeo después.
- **John Barnard.** La ficha lo mantiene en Ferrari hasta 1991. [Motor Sport](https://www.motorsportmagazine.com/archive/article/june-2010/56/lord-black-arts) sitúa su etapa en Benetton entre 1989 y 1991 (leído en el resumen del buscador, página no abierta).

En la muestra hay 30 solapes entre equipos, de 22 personas. Los 32 cargos afectados se rebajaron a V. Parte son legítimos: Red Bull y Toro Rosso compartieron diseño de 2006 a 2009.

**Regla para el generador:** si una persona aparece en dos equipos el mismo año, manda el equipo de llegada y el anterior termina el año previo. Excepción por lista: Red Bull y Toro Rosso, donde manda Red Bull. Un hueco de un año en el mismo equipo y cargo (16 casos) se rellena como V.

### 5.3 Personas reales

- Solo carrera deportiva: nombre, país, año de nacimiento, cargo, equipo y años.
- `availability.until` guarda el año del fallecimiento **solo** para dejar de ofrecer a la persona. El juego no lo muestra ni lo explica (RF-HIS-00). Lo tienen 21 personas. El generador debe pasar a fecha completa, como `driver-availability.json`, para cerrar a mitad de año.
- No se guardan ni se generan causas de fallecimiento, salud, vida privada, despidos, sanciones ni litigios. Wikipedia los menciona en varias biografías leídas, así que las citas necesitan filtro. Queda una cita sobre un cese deportivo (Fiorio, Ligier) que se debe acortar al pasar a producción.
- El LLM recibe solo los campos del catálogo. No recibe la biografía ni la evidencia. Lo que diga un técnico real en el juego se presenta como diálogo de ficción, nunca como cita.
- Nunca se muestra un rating bajo como juicio sobre la persona. La banda empieza en 55 y el texto habla de encaje y experiencia.

## 6. Atributos derivados

### 6.1 Qué se probó

Para cada equipo y temporada se tomó `paceIndex` del pack, normalizado por temporada. Se buscó cuánto añade el personal a lo que ya predice el ritmo del año anterior (persistencia 0,79). Prueba hacia delante: para predecir el año Y solo se usan datos hasta Y−1, de 1990 a 2026, 391 equipos-temporada.

| Variante | r, todos (IC 95 %) | r, equipos con alguna alta, n = 215 (IC 95 %) |
| --- | --- | --- |
| Efecto por persona, regularización baja | 0,07 (−0,04 a 0,18) | 0,12 (−0,01 a 0,25) |
| Efecto por persona, media | 0,13 (0,03 a 0,23) | 0,08 (−0,06 a 0,22) |
| Efecto por persona, alta | 0,13 (0,04 a 0,24) | 0,08 (−0,06 a 0,21) |
| **Nivel medio de sus equipos, encogido** | **0,18 (0,07 a 0,29)** | 0,11 (−0,05 a 0,27) |
| Nivel en el equipo A frente al equipo B, n = 124 cambios | 0,17 (0,02 a 0,32) | — |

Lectura:

- Repartir el mérito entre personas del mismo equipo no funciona. La primera variante empeora la predicción (R² incremental −0,12) y su lista de «mejores» es ruido.
- El nivel medio predice algo, pero poco. En equipos que incorporan a alguien, el intervalo incluye el cero.
- Se probaron cinco variantes y se eligió la mejor, así que 0,18 es algo optimista.

### 6.2 Fórmula propuesta

`z` = `paceIndex` normalizado en la temporada. `n` = temporadas acreditadas hasta Y−1. **Nunca se usan resultados del año en juego ni posteriores**: serían un adelanto del futuro para el jugador.

```text
nivel   = Σ z / (n + 4)
rating  = limitar(62 + 12 · nivel, 55, 82)
duda    = 9 / raíz(1 + n/3)          → la interfaz muestra «62 ± 9», no «62»
```

| Atributo | Derivación | Estado |
| --- | --- | --- |
| Concepto (director técnico, diseñador) | `nivel` | Probado, señal débil |
| Aerodinámica | `nivel` en temporadas como jefe de aero | Sin probar por separado |
| Fiabilidad | Abandonos mecánicos por salida, `ratings.teams[].reliability`, frente a la media del año | Sin probar |
| Cambio de reglamento | `z(Y) − z(Y−1)` en años de era nueva | Sin probar, muy pocos casos |
| Entendimiento con el piloto (ingeniero) | `teammateIndex` del piloto con él menos sus otras temporadas, encogido `n/(n+3)` | Sin probar |
| Boxes (director deportivo) | Paradas de f1db frente a la media de la carrera, desde 1994 | Sin probar. Antes de 1994, sin dato |
| Experiencia, versatilidad | Años en F1, número de equipos y de cargos | Hecho directo |

- Los pesos son **valores propuestos sin calibrar**. Van en `data/balance/staff.json` con esquema (RNF-07).
- Un debutante sin historia recibe 62 y duda máxima. No se inventa nada a mano.
- Lo que no sale de resultados (ambición, paciencia, estilo) es carácter de juego. Se genera con semilla y se rotula como ficción en la ficha.
- El efecto del técnico en el coche ya es moderado (`engine/car.js:108`). No conviene ampliarlo.
- El banco 7.2 debe repetirse si los rivales pasan a usar técnicos reales. Los coches rivales ya llevan ese mérito en `paceIndex`: sumarlo otra vez lo contaría dos veces. En los rivales, el técnico solo debe pesar cuando la historia se desvía.

## 7. Cobertura por temporada

En las tres primeras columnas de cargo, `a/b`: equipos cubiertos por la muestra / equipos con algún nombre acreditado en la fuente. La diferencia son nombres sin página propia o sin año de nacimiento. En las dos últimas, solo equipos de la muestra.

| Temporada | Equipos | Dir. técnico | Diseñador jefe | Jefe aero | Ing. carrera | Dir. deportivo | Equipos sin nadie |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1976 | 19 | 1/1 | 13/14 | 1/1 | 0 | 3 | boro, ensign, hesketh, kojima, maki |
| 1977 | 21 | 2/3 | 14/15 | 1/2 | 0 | 3 | apollon, boro, ensign, fittipaldi, kojima, lec |
| 1978 | 20 | 3/4 | 11/14 | 1/2 | 0 | 3 | ensign, fittipaldi, march, martini, merzario, theodore |
| 1979 | 18 | 7/9 | 9/15 | 3/4 | 0 | 2 | kauhsen, merzario, rebaque |
| 1980 | 15 | 7/7 | 8/12 | 2/4 | 0 | 2 | ats-wheels, ensign, osella |
| 1981 | 17 | 9/10 | 8/13 | 1/3 | 1 | 3 | ensign, fittipaldi, osella, theodore |
| 1982 | 17 | 7/8 | 5/12 | 1/3 | 3 | 3 | ensign, fittipaldi, osella, theodore |
| 1983 | 16 | 7/8 | 6/13 | 2/4 | 3 | 3 | osella, theodore |
| 1984 | 15 | 6/8 | 6/13 | 3/5 | 3 | 3 | osella |
| 1985 | 17 | 8/10 | 3/13 | 4/6 | 2 | 4 | osella, toleman |
| 1986 | 14 | 8/9 | 2/11 | 4/5 | 2 | 3 | osella |
| 1987 | 16 | 6/8 | 8/13 | 3/4 | 2 | 3 | coloni, osella |
| 1988 | 18 | 9/11 | 9/17 | 1/1 | 1 | 2 | coloni |
| 1989 | 20 | 10/13 | 10/17 | 3/3 | 2 | 2 | benetton, onyx, osella |
| 1990 | 19 | 10/11 | 10/15 | 3/4 | 3 | 2 | ags, onyx, osella |
| 1991 | 18 | 12/14 | 8/12 | 4/6 | 4 | 1 | fondmetal |
| 1992 | 16 | 13/13 | 7/11 | 3/7 | 1 | 1 | venturi |
| 1993 | 13 | 10/11 | 7/11 | 5/8 | 2 | 1 | — |
| 1994 | 14 | 12/12 | 9/13 | 4/11 | 5 | 2 | — |
| 1995 | 13 | 11/11 | 6/10 | 6/12 | 6 | 2 | — |
| 1996 | 11 | 9/10 | 6/8 | 6/10 | 4 | 3 | — |
| 1997 | 12 | 9/10 | 4/8 | 7/9 | 3 | 3 | lola |
| 1998 | 11 | 10/11 | 6/8 | 8/11 | 4 | 3 | — |
| 1999 | 11 | 10/11 | 7/8 | 7/10 | 5 | 4 | — |
| 2000 | 11 | 10/11 | 8/10 | 7/10 | 6 | 5 | — |
| 2001 | 11 | 11/11 | 8/10 | 8/10 | 5 | 4 | — |
| 2002 | 11 | 10/11 | 8/9 | 7/9 | 5 | 5 | — |
| 2003 | 10 | 8/9 | 8/8 | 9/10 | 5 | 5 | — |
| 2004 | 10 | 7/8 | 7/7 | 8/9 | 5 | 5 | — |
| 2005 | 10 | 8/8 | 7/8 | 9/10 | 5 | 6 | — |
| 2006 | 11 | 10/10 | 8/10 | 9/11 | 6 | 5 | — |
| 2007 | 11 | 8/9 | 9/11 | 9/11 | 5 | 5 | — |
| 2008 | 11 | 9/9 | 7/10 | 9/11 | 5 | 5 | — |
| 2009 | 10 | 8/8 | 7/8 | 9/10 | 6 | 4 | — |
| 2010 | 12 | 10/11 | 9/10 | 9/12 | 7 | 3 | — |
| 2011 | 12 | 11/11 | 7/10 | 7/10 | 6 | 3 | lotus-racing |
| 2012 | 12 | 10/11 | 7/11 | 8/12 | 7 | 5 | — |
| 2013 | 11 | 10/10 | 7/10 | 8/11 | 8 | 5 | — |
| 2014 | 11 | 9/9 | 8/10 | 7/11 | 7 | 5 | — |
| 2015 | 10 | 8/8 | 5/8 | 7/10 | 4 | 4 | — |
| 2016 | 11 | 10/10 | 7/10 | 7/10 | 6 | 3 | — |
| 2017 | 10 | 9/9 | 5/9 | 8/10 | 5 | 3 | — |
| 2018 | 10 | 9/9 | 6/9 | 7/10 | 5 | 3 | — |
| 2019 | 10 | 8/8 | 4/7 | 5/10 | 5 | 4 | — |
| 2020 | 10 | 7/7 | 5/7 | 6/9 | 5 | 4 | — |
| 2021 | 10 | 8/8 | 5/7 | 5/9 | 4 | 4 | — |
| 2022 | 10 | 9/9 | 4/5 | 3/8 | 5 | 4 | — |
| 2023 | 10 | 9/9 | 4/5 | 3/8 | 5 | 4 | — |
| 2024 | 10 | 9/10 | 4/6 | 3/8 | 5 | 3 | — |
| 2025 | 10 | 9/9 | 3/6 | 3/9 | 5 | 4 | — |
| 2026 | 11 | 10/10 | 3/8 | 4/10 | 5 | 2 | — |

De 1976 a 1984 la fuente suele dar el nombre sin cargo. Se asigna a diseñador jefe con confianza V.

## 8. Cobertura por equipo

Temporadas de cada equipo con al menos un nombre, usando la fuente completa para los tres cargos de coche y la muestra para los otros dos.

| Equipo | Temporadas | N.º | Dir. técnico | Diseñador jefe | Jefe aero | Ing. carrera | Dir. deportivo |
| --- | --- | --- | --- | --- | --- | --- | --- |
| ferrari | 1976–2026 | 51 | 38 | 44 | 33 | 32 | 23 |
| mclaren | 1976–2026 | 51 | 31 | 23 | 36 | 37 | 25 |
| williams | 1978–2026 | 49 | 46 | 40 | 47 | 14 | 18 |
| renault | 1977–1985, 2002–2011, 2016–2020 | 24 | 22 | 24 | 24 | 7 | 14 |
| tyrrell | 1976–1998 | 23 | 18 | 23 | 3 | 4 | 0 |
| sauber | 1993–2005, 2010–2018 | 22 | 19 | 14 | 21 | 4 | 11 |
| red-bull | 2005–2026 | 22 | 21 | 22 | 22 | 20 | 19 |
| ligier | 1976–1996 | 21 | 21 | 19 | 15 | 1 | 1 |
| minardi | 1985–2005 | 21 | 17 | 18 | 14 | 5 | 6 |
| lotus | 1976–1994 | 19 | 16 | 19 | 12 | 11 | 9 |
| arrows | 1978–1990, 1997–2002 | 19 | 12 | 19 | 6 | 0 | 0 |
| mercedes | 2010–2026 | 17 | 17 | 14 | 17 | 17 | 16 |
| brabham | 1976–1987, 1989–1992 | 16 | 13 | 15 | 3 | 2 | 12 |
| benetton | 1986–2001 | 16 | 12 | 15 | 10 | 7 | 0 |
| jordan | 1991–2005 | 15 | 14 | 9 | 11 | 1 | 1 |
| toro-rosso | 2006–2019 | 14 | 13 | 13 | 14 | 3 | 3 |
| alfa-romeo | 1979–1985, 2019–2023 | 12 | 12 | 12 | 5 | 0 | 0 |
| osella | 1980–1990 | 11 | 0 | 1 | 0 | 0 | 0 |
| force-india | 2008–2018 | 11 | 11 | 11 | 11 | 4 | 0 |
| haas | 2016–2026 | 11 | 6 | 11 | 11 | 10 | 2 |
| march | 1976–1978, 1981–1982, 1987–1989, 1992 | 9 | 1 | 7 | 0 | 0 | 0 |
| lola | 1985–1991, 1993, 1997 | 9 | 5 | 8 | 2 | 0 | 0 |
| toyota | 2002–2009 | 8 | 5 | 8 | 8 | 5 | 0 |
| ensign | 1976–1982 | 7 | 1 | 1 | 0 | 0 | 0 |
| fittipaldi | 1976–1982 | 7 | 0 | 3 | 0 | 0 | 0 |
| ats-wheels | 1978–1984 | 7 | 4 | 6 | 0 | 0 | 0 |
| bar | 1999–2005 | 7 | 7 | 0 | 3 | 7 | 0 |
| ags | 1986–1991 | 6 | 5 | 4 | 0 | 0 | 0 |
| footwork | 1991–1996 | 6 | 6 | 6 | 2 | 0 | 0 |
| alpine | 2021–2026 | 6 | 6 | 1 | 6 | 0 | 5 |
| aston-martin | 2021–2026 | 6 | 6 | 6 | 6 | 0 | 0 |
| shadow | 1976–1980 | 5 | 0 | 5 | 0 | 0 | 0 |
| toleman | 1981–1985 | 5 | 0 | 4 | 0 | 3 | 0 |
| zakspeed | 1985–1989 | 5 | 0 | 5 | 0 | 0 | 0 |
| coloni | 1987–1991 | 5 | 0 | 3 | 0 | 0 | 0 |
| dallara | 1988–1992 | 5 | 4 | 5 | 0 | 0 | 0 |
| prost | 1997–2001 | 5 | 5 | 3 | 4 | 0 | 2 |
| jaguar | 2000–2004 | 5 | 3 | 5 | 5 | 0 | 0 |
| theodore | 1978, 1981–1983 | 4 | 0 | 0 | 0 | 0 | 0 |
| bmw-sauber | 2006–2009 | 4 | 4 | 3 | 4 | 0 | 0 |
| lotus-f1 | 2012–2015 | 4 | 4 | 4 | 4 | 3 | 4 |
| marussia | 2012–2015 | 4 | 1 | 4 | 4 | 2 | 0 |
| alphatauri | 2020–2023 | 4 | 4 | 0 | 4 | 0 | 0 |
| hesketh | 1976–1978 | 3 | 2 | 2 | 0 | 0 | 0 |
| surtees | 1976–1978 | 3 | 0 | 3 | 0 | 0 | 0 |
| wolf | 1977–1979 | 3 | 0 | 3 | 0 | 0 | 0 |
| ram | 1983–1985 | 3 | 0 | 3 | 0 | 0 | 0 |
| spirit | 1983–1985 | 3 | 0 | 3 | 0 | 0 | 0 |
| eurobrun | 1988–1990 | 3 | 2 | 3 | 0 | 0 | 0 |
| stewart | 1997–1999 | 3 | 3 | 3 | 3 | 0 | 0 |
| honda | 2006–2008 | 3 | 3 | 3 | 3 | 3 | 1 |
| super-aguri | 2006–2008 | 3 | 3 | 3 | 3 | 0 | 0 |
| hrt | 2010–2012 | 3 | 3 | 2 | 2 | 0 | 0 |
| caterham | 2012–2014 | 3 | 3 | 3 | 3 | 0 | 0 |
| boro | 1976–1977 | 2 | 0 | 0 | 0 | 0 | 0 |
| brm | 1976–1977 | 2 | 0 | 2 | 0 | 0 | 0 |
| kojima | 1976–1977 | 2 | 0 | 0 | 0 | 0 | 0 |
| penske | 1976–1977 | 2 | 0 | 2 | 0 | 0 | 0 |
| merzario | 1978–1979 | 2 | 0 | 0 | 0 | 0 | 0 |
| rial | 1988–1989 | 2 | 0 | 2 | 0 | 0 | 0 |
| onyx | 1989–1990 | 2 | 0 | 0 | 0 | 0 | 0 |
| leyton-house | 1990–1991 | 2 | 1 | 1 | 0 | 0 | 0 |
| fondmetal | 1991–1992 | 2 | 1 | 1 | 1 | 0 | 0 |
| larrousse | 1993–1994 | 2 | 2 | 2 | 2 | 0 | 0 |
| pacific | 1994–1995 | 2 | 0 | 2 | 1 | 0 | 0 |
| simtek | 1994–1995 | 2 | 2 | 2 | 0 | 0 | 0 |
| forti | 1995–1996 | 2 | 2 | 2 | 2 | 0 | 0 |
| lotus-racing | 2010–2011 | 2 | 1 | 1 | 1 | 0 | 0 |
| virgin | 2010–2011 | 2 | 2 | 2 | 2 | 0 | 0 |
| racing-point | 2019–2020 | 2 | 2 | 2 | 2 | 0 | 0 |
| kick-sauber | 2024–2025 | 2 | 2 | 2 | 2 | 0 | 0 |
| racing-bulls | 2025–2026 | 2 | 2 | 2 | 2 | 0 | 0 |
| maki | 1976 | 1 | 0 | 0 | 0 | 0 | 0 |
| parnelli | 1976 | 1 | 0 | 1 | 0 | 0 | 0 |
| wolf-williams | 1976 | 1 | 0 | 1 | 0 | 0 | 0 |
| apollon | 1977 | 1 | 0 | 0 | 0 | 0 | 0 |
| lec | 1977 | 1 | 0 | 0 | 0 | 0 | 0 |
| mcguire | 1977 | 1 | 0 | 1 | 0 | 0 | 0 |
| martini | 1978 | 1 | 0 | 0 | 0 | 0 | 0 |
| kauhsen | 1979 | 1 | 0 | 0 | 0 | 0 | 0 |
| rebaque | 1979 | 1 | 0 | 0 | 0 | 0 | 0 |
| life | 1990 | 1 | 0 | 1 | 0 | 0 | 0 |
| modena | 1991 | 1 | 1 | 1 | 0 | 0 | 0 |
| andrea-moda | 1992 | 1 | 1 | 1 | 0 | 0 | 0 |
| venturi | 1992 | 1 | 0 | 0 | 0 | 0 | 0 |
| midland | 2006 | 1 | 1 | 1 | 1 | 0 | 0 |
| spyker | 2007 | 1 | 1 | 1 | 1 | 0 | 0 |
| brawn | 2009 | 1 | 1 | 0 | 1 | 1 | 1 |
| manor | 2016 | 1 | 1 | 1 | 1 | 0 | 0 |
| rb | 2024 | 1 | 1 | 1 | 1 | 0 | 0 |
| audi | 2026 | 1 | 1 | 1 | 1 | 0 | 0 |
| cadillac | 2026 | 1 | 1 | 1 | 1 | 0 | 0 |

**Huecos prioritarios:** Osella (11 temporadas, casi nada), Ensign, Theodore, Onyx, Merzario y los equipos de uno o dos años de 1976 a 1979. En equipos grandes faltan director deportivo de Tyrrell, Arrows, Benetton, Force India y Aston Martin, e ingenieros de casi todos antes de 1994.

## 9. Esquema

La muestra valida contra este esquema. `basis` distingue crédito de chasis y texto; `drivers` solo se usa con ingenieros de carrera.

```json
{
 "$schema": "http://json-schema.org/draft-07/schema#",
 "title": "OverCut Manager: personal técnico real (RF-STF-01, RF-STF-06)",
 "type": "object", "additionalProperties": false,
 "required": ["$comment", "schemaVersion", "generated", "sources", "people"],
 "properties": {
  "$comment": {"type": "string"},
  "schemaVersion": {"const": 1},
  "generated": {"type": "string", "pattern": "^\\d{4}-\\d{2}-\\d{2}$"},
  "sources": {"type": "array", "minItems": 1, "items": {"type": "object", "additionalProperties": false, "required": ["name", "license", "url"], "properties": {"name": {"type": "string"}, "license": {"type": "string"}, "url": {"$ref": "#/definitions/url"}}}},
  "people": {"type": "array", "minItems": 1, "items": {"$ref": "#/definitions/person"}}
 },
 "definitions": {
  "id": {"type": "string", "pattern": "^[a-z0-9]+(-[a-z0-9]+)*$"},
  "url": {"type": "string", "pattern": "^https://"},
  "year": {"type": "integer", "minimum": 1976, "maximum": 2026},
  "confidence": {"enum": ["S", "V", "NV"]},
  "person": {
   "type": "object", "additionalProperties": false,
   "required": ["id", "name", "wikidata", "country", "birth", "roles", "availability"],
   "properties": {
    "id": {"$ref": "#/definitions/id"},
    "name": {"type": "string", "minLength": 2},
    "wikidata": {"type": ["string", "null"], "pattern": "^Q\\d+$"},
    "country": {"type": ["string", "null"], "pattern": "^[a-z]{2}$"},
    "birth": {"type": "object", "additionalProperties": false, "required": ["year", "confidence", "url"], "properties": {"year": {"type": ["integer", "null"]}, "confidence": {"$ref": "#/definitions/confidence"}, "url": {"$ref": "#/definitions/url"}}},
    "roles": {"type": "array", "minItems": 1, "items": {"$ref": "#/definitions/role"}},
    "availability": {"type": "object", "additionalProperties": false, "required": ["from", "until", "lastKnownRole"], "properties": {"from": {"$ref": "#/definitions/year"}, "until": {"type": ["integer", "null"]}, "lastKnownRole": {"$ref": "#/definitions/year"}}}
   }
  },
  "role": {
   "type": "object", "additionalProperties": false,
   "required": ["role", "teamId", "from", "to", "basis", "confidence", "evidence"],
   "properties": {
    "role": {"enum": ["technical-director", "chief-designer", "head-of-aero", "race-engineer", "sporting-director"]},
    "teamId": {"$ref": "#/definitions/id"},
    "from": {"$ref": "#/definitions/year"}, "to": {"$ref": "#/definitions/year"},
    "basis": {"enum": ["chassis", "text"]},
    "confidence": {"$ref": "#/definitions/confidence"},
    "drivers": {"type": "array", "items": {"type": "object", "additionalProperties": false, "required": ["driverId", "from", "to"], "properties": {"driverId": {"$ref": "#/definitions/id"}, "from": {"$ref": "#/definitions/year"}, "to": {"$ref": "#/definitions/year"}}}},
    "evidence": {"type": "array", "minItems": 1, "items": {"type": "object", "additionalProperties": false, "required": ["url"], "properties": {"url": {"$ref": "#/definitions/url"}, "credit": {"type": "string"}, "chassis": {"type": "string"}, "season": {"$ref": "#/definitions/year"}, "quote": {"type": "string", "maxLength": 260}}}}
   }
  }
 }
}
```

En producción: `data/staff/people.json`, `engine/packs/schema/staff.schema.json` y `engine/staffCatalog.js`. Los `teamId` y `driverId` son los de los packs.

## 10. Plan de recogida repetible

Generador propuesto: `overcut/src/main/resources/scripts/generate_staff.py`, con salida idéntica byte a byte para la misma caché.

1. **Chasis.** Leer los pares equipo-chasis de `data/seasons/*.json`. Probar «Equipo Chasis» en Wikipedia, con redirecciones y una tabla de alias a mano (fueron necesarios unos 45: Mercedes, Osella, AGS, Coloni…).
2. **Créditos.** Leer el campo `designer`, resolver enlaces y plantillas, y fijar el número de revisión en la URL. Descartar cargos de motor, adjuntos, asesores y jefaturas parciales. Usar solo el chasis más nuevo de cada equipo en cada año.
3. **Identidad.** Enlace → Wikidata → nacimiento, fallecimiento y país. Los nombres sin página (114 de 268) van a una lista para identificar a mano. No se adivina: «John Davis» puede ser cualquiera.
4. **Ingenieros y jefes de equipo.** Listar frases con cargo y año de las biografías. Una persona fija cargo, equipo, años y piloto en un fichero curado. El script copia la cita literal y falla si la frase ya no existe.
5. **Validación.** Esquema, equipo en el pack, piloto inscrito con ese equipo, edad, fecha límite, solapes y huecos. Cualquier fallo detiene la generación.
6. **Contraste.** Segunda fuente para todo cargo V y para una muestra al azar de 50 cargos S. Publicar la tasa de error. Si pasa del 5 %, revisar todos los S.
7. **Actualización anual.** Rehacer la temporada en curso tras la última carrera. Las anteriores solo cambian si se actualiza la revisión fijada.

| Lote | Contenido | Criterio de cierre |
| --- | --- | --- |
| 1 | 2005–2012: temporadas con más coches y mejor fuente | Cinco cargos en el 80 % de los equipos |
| 2 | 1994–2004 y 2013–2026 | Tres cargos de coche en el 95 % |
| 3 | 1982–1993 | Responsable técnico en el 95 % |
| 4 | 1976–1981 y equipos pequeños | Responsable técnico en el 80 %; el resto, relleno ficticio marcado |

**Relleno.** Cuando falte alguien, `inventPerson` crea una persona con `real: false`. La interfaz la distingue y el mercado nunca la presenta como real.

## 11. Integración en el motor

1. `staffCatalog.js`: `staffOf(teamId, year, role)` y `freeStaff(career, role)`. Determinista y sin red.
2. `startingStaff` busca primero a la persona real del equipo y año. En «Mi equipo» no hay plantilla histórica: el jugador empieza con inventados y ficha en el mercado.
3. `staffCandidates` ofrece personas con `availability.from − 2 ≤ año` y fecha límite no superada. Los contratados piden negociación y preaviso, según `05-sistemas.md`.
4. **Modo estricto:** los rivales reciben cada invierno a su técnico real salvo que lo tenga el jugador. **Modo libre:** el historial real es el punto de partida y después decide el mercado. Cada desviación va al registro de historia alternativa.
5. **Retirada:** `lastKnownRole` no prueba jubilación, solo que la fuente se acaba. Propuesta: seguir disponible cinco años más o hasta los 70 de edad, lo que ocurra antes (sin calibrar).
6. **Migración (RNF-06):** la partida conserva a sus cuatro personas con `real: false`. El puesto de jefe de aerodinámica se crea vacante con un interino. Nadie es sustituido en una carrera ya empezada.
7. **Carrera sin cambios:** `operations` y `engineering` siguen dando el mismo número a `career.js:395-396`. Un test debe comprobar que una partida antigua produce los mismos resultados.

## 12. Riesgos y decisiones pendientes

| Tema | Estado |
| --- | --- |
| Nombres reales en una versión pública | Riesgo ya recogido en SRS 7.3. Propuesta: catálogo separado y desactivable, con ficticios en su lugar |
| Una sola fuente para la mayoría de cargos | Abierto hasta el paso 6 del plan |
| Temporadas recientes en Wikipedia | Más ediciones y más cambios de cargo. 2024–2026 requieren revisión manual |
| Ingenieros de 1976 a 1980 | Sin fuente encontrada. Pueden exigir hemeroteca (no probada) |
| Atributos del ingeniero y del director deportivo | Definidos, sin validar |
| Scripts de esta investigación | No están en el repo, porque esta fase solo permite documentos. El §10 describe lo necesario para rehacerlos |
