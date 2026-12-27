# Mi equipo: equilibrio de las opciones de partida

26 de diciembre de 2026 · RF-CAR-06, RNF-05, RNF-07 · valores en `data/balance/own-team.json`

## Cómo se ha medido

`overcut/frontend/scripts/ownTeamStudy.js` juega carreras completas en modo rápido con un piloto automático, que firma los patrocinios ofrecidos y diseña y fabrica piezas mientras le queda una reserva del 12 % de los ingresos. Reparte las partidas entre procesos en paralelo y compara cada opción con las demás en el mismo año y con la misma semilla. Salvo en la tabla de respaldos, el equipo es siempre «corporate», con los mismos dos pilotos libres por año y semilla.

- **Puesto medio**: diferencia en el puesto medio de los dos coches, en % de la parrilla. Un valor negativo es mejor. En una parrilla de 22 coches, 4,5 % es un puesto. Un abandono cuenta como último.
- **±**: error estándar de esa diferencia. Las diferencias de menos de dos errores no se distinguen del azar.
- **Caja**: diferencia al terminar, en % de los ingresos de una temporada.
- **Salida**: puesto que da el coche entre los equipos del año (1988, 2012 y 2024, en ese orden).

## Fundadores

| Fundador | Puesto medio | ± | Caja | Partidas |
| --- | --- | --- | --- | --- |
| business | -1,2 | 0,7 | +1 | 42 |
| mechanic | -1,4 | 1,1 | 0 | 15 |
| engineer | -1,1 | 1,0 | -1 | 15 |
| heir | -0,6 | 0,9 | +3 | 15 |
| driver | -0,1 | 0,4 | -1 | 15 |
| sin fundador | 0 | | 0 | |
| promoter | +0,8 | 1,3 | +1 | 15 |

Una temporada por partida. Ninguno se separa dos errores del equipo sin fundador. El coste técnico de `business` pasó de -4 a -5 tras la primera medida, y la fila recoge el valor definitivo.

## Filosofías del coche

| Filosofía | Salida | Puesto medio | ± | Partidas |
| --- | --- | --- | --- | --- |
| tyreCare | 16/19 11/13 9/11 | -1,5 | 0,9 | 42 |
| reliability | 17/19 11/13 10/11 | -1,0 | 0,8 | 42 |
| lowDrag | 16/19 10/13 8/11 | -0,7 | 0,9 | 42 |
| mechanical | 16/19 10/13 8/11 | -0,3 | 1,3 | 15 |
| balanced | 16/19 10/13 8/11 | 0 | | |
| downforce | 16/19 10/13 8/11 | +0,3 | 0,9 | 15 |

**Corrección hecha.** `reliability` dominaba en la primera medida: -3,3 ± 0,8 en 42 partidas. Ahora da 8 puntos de fiabilidad en vez de 10 y cada punto se paga más caro en ritmo (`worth.reliability` de 0,055 a 0,25).

## Reparto del presupuesto

Cinco puntos en un apartado y el resto repartido, frente al reparto igual. Tres temporadas, 1988 y 2012, cinco semillas (10 partidas por fila).

| Reparto | Puesto medio | ± | Caja | Despidos |
| --- | --- | --- | --- | --- |
| igual (2 en cada uno) | 0 | | 0 | 0 |
| todo al coche | 0,0 | 1,0 | +5 | 0 |
| todo a la caja | +0,8 | 1,3 | +5 | 1 |
| todo al diseño | +1,0 | 1,1 | +4 | 1 |
| todo a boxes | +1,6 | 1,6 | -3 | 0 |
| todo a la plantilla | +2,0 | 1,6 | +3 | 0 |
| todo a la fábrica | +2,9 | 1,4 | -5 | 1 |

Concentrar los puntos no mejora al reparto igual. La fábrica a tope es la única que queda por detrás con dos errores. También se midieron 36 repartos al azar durante una temporada, con 6 partidas cada uno. Quedaron entre -3,2 ± 1,0 y +3,5 ± 0,9, y los tres mejores no comparten un patrón: 4-1-1-3-1-2, 3-2-2-1-4-0 y 2-2-0-4-2-2 (coche, fábrica, diseño, plantilla, boxes, caja). Con 36 comparaciones, algunos extremos así salen por azar.

## Respaldos: dónde empieza el equipo

Dos temporadas, tres semillas por año (9 partidas por fila). Aquí el puesto medio se compara con la media de las seis filas.

| Respaldo | Salida | Puesto medio | ± | Mejor puesto en el Mundial | Despidos antes | Despidos ahora |
| --- | --- | --- | --- | --- | --- | --- |
| manufacturer | 12/19 7/13 6/11 | -11,7 | 2,5 | 5.º | 1 | 0 |
| manufacturer, coche a 5 | 9/19 5/13 5/11 | -8,7 | 2,2 | 5.º | 4 | 0 |
| corporate, coche a 5 | 14/19 10/13 8/11 | +0,5 | 1,3 | 7.º | 1 | 0 |
| corporate | 16/19 10/13 8/11 | +2,1 | 1,2 | 9.º | 2 | 1 |
| garagiste, coche a 5 | 16/19 12/13 10/11 | +7,5 | 1,7 | 11.º | 0 | 0 |
| garagiste | 19/19 13/13 11/11 | +10,3 | 1,5 | 11.º | 0 | 0 |

«Antes» y «ahora» se refieren al cambio del apartado siguiente.

El respaldo es una elección de dificultad, no una opción equilibrada: el constructor corre más y sus inversores exigen más.

## Lo que esperan los inversores

Los objetivos salían del puesto que marca el coche entre los de la parrilla. En la primera temporada coincidía con el resultado. En la segunda, el coche del constructor pasaba de media al 5.º puesto y el equipo acababa el 9.º, porque sus pilotos son peores y los rivales se guían por su ritmo real en modo estricto. Se le pedía estar arriba y se le despedía por acabar donde podía.

`investors.patience` de `own-team.json` perdona una parte de los puestos que hay entre el del coche y el último: 10 %, 45 %, 25 % y 10 % en las cuatro primeras temporadas, y nada después. Solo se aplica al equipo propio. Las juntas de los equipos reales no cambian.

| Respaldo | Temporada | Puesto del coche | Le piden | Acaba | Confianza | Despidos |
| --- | --- | --- | --- | --- | --- | --- |
| manufacturer | 1 | 8,3 | 9,3 | 8,1 | 89 | 0/9 |
| manufacturer | 2 | 4,8 | 9,4 | 9,0 | 83 | 0/9 |
| manufacturer | 3 | 5,2 | 7,8 | 7,9 | 62 | 0/9 |
| manufacturer | 4 | 4,3 | 5,4 | 7,3 | 43 | 2/9 |
| manufacturer, coche a 5 | 1 | 6,3 | 7,3 | 6,9 | 90 | 0/9 |
| manufacturer, coche a 5 | 2 | 5,0 | 9,4 | 9,8 | 93 | 0/9 |
| corporate | 1 | 11,3 | 11,3 | 12,1 | 80 | 0/9 |
| corporate | 2 | 11,3 | 12,8 | 12,7 | 69 | 1/9 |
| garagiste | 2 | 13,1 | 13,6 | 13,4 | 70 | 0/9 |

Con solo dos temporadas de margen, los despidos se movían a la tercera (3 de 9 con el constructor). Por eso el margen baja poco a poco.

## Repetir ambiciones

Cada vez que se cumple de nuevo una ambición, su premio se queda en la mitad (`repeatReward`). Al retomar cada invierno puntos, podio y victoria, el constructor cobra entre el 1,1 % y el 2,6 % de los ingresos por temporada (36 partidas de cuatro temporadas). Sin el recorte, un equipo que las cumpliera las tres cobraba el 10 % cada año. El efecto en el puesto medio, -1,3 puntos porcentuales con el constructor, no supera el error de la medida.

## Dónde empieza

Se comprobaron 16.362 combinaciones: las 51 temporadas de 1976 a 2026, los tres respaldos, todos los motores de cada año, las seis filosofías y tres repartos del presupuesto. El mejor puesto de salida es el 4.º (constructor), el 5.º (corporate) y el 8.º (garagiste, 2020 con motor Honda). En ninguna el equipo nuevo empieza entre los tres primeros.

Antes de fichar, la caja inicial nunca baja del 6 % de los ingresos de la temporada (`cash.floor`). La indemnización por quitar pilotos a otros equipos se paga aparte y puede dejarla en negativo: con los dos mejores de la parrilla llega al -61 % con el garagiste y al -16 % con corporate, los dos en 1988.

La tienda ingresa entre el 0,7 % y el 1,7 % de los ingresos de una temporada.

## Límites

- El piloto automático no usa la estrategia, el setup ni los fichajes: un jugador puede sacar más partido a unas opciones que a otras.
- Las filas con 15 partidas o menos solo descartan ventajas grandes, de unos 3 puntos porcentuales o más.
- Los fundadores y las filosofías se midieron durante una temporada. El efecto de la filosofía se apaga con los años.
- Las filas con 15 partidas y la tabla de repartos al azar son anteriores a los dos ajustes de fiabilidad y de `business`, que no las afectan.

## Repetirlo

```bash
cd overcut/frontend
node scripts/ownTeamStudy.js choices --seeds 14 --seasons 1
node scripts/ownTeamStudy.js allin --years 1988,2012 --seeds 5 --seasons 3
node scripts/ownTeamStudy.js backers --seeds 3 --seasons 4
node scripts/ownTeamStudy.js ambitions --seeds 3 --seasons 4
node scripts/ownTeamStudy.js budget --seeds 2 --seasons 1
```
