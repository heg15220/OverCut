# Estrategia con repostaje

31 de diciembre de 2026. Aplican RF-SIM-04/10/12/13/15, RF-CMD-02, RNF-05/07 y SRS §6.2. Afecta a 1982-83 y 1994-2009.

## Qué hace

- **Recálculo en carrera** (`engine/race.js refuelPlansFrom`): reparte el resto de la carrera en paradas, vueltas, neumáticos y carga. Cuenta el peso, el desgaste, la calle de boxes, el tiempo de parada (el mayor entre ruedas y gasolina), el tráfico y lo que queda en el depósito. Busca el óptimo exacto por programación dinámica.
- **Rivales en verde** (`strategyCall`): cerca de cada parada comparan parar ya o seguir, con más o menos paradas. Cambiar el número de paradas exige una ventaja de `countMarginSec`.
- **Coche de seguridad** (`scStopCall`): adelantan la parada cuando compensa y cargan para el plan nuevo.
- **2005**: los rivales también mueven sus paradas, solo de gasolina.
- **Paradas no previstas** (pinchazo, alerón, avería, cambio de neumático por lluvia): el rival recalcula el resto. El plan del jugador no se toca.
- **Tablero del jugador**: ofrece durante la carrera otros números de paradas, con tiempos reales.

## Opción al crear la partida

En el asistente y en el modo personalizado se elige entre el reglamento real (por defecto) y el depósito completo (`engine/refuelling.js`, `data/balance/refuelling.json`; RF-CAR-01/02/03/05/06). Solo aparece si la partida puede pasar por una temporada con repostaje. Se guarda y sigue al cambiar de temporada y de equipo.

Con depósito completo, en 1982-83 y 1994-2009:

- Todos salen con la gasolina de la carrera, son más lentos al principio y las paradas son solo por neumáticos o daños. No hay manguera en boxes.
- La clasificación de 2003-2009 se corre con poca gasolina.
- El resto del reglamento no cambia: dos compuestos en 2007-2009 y sin cambio de ruedas en 2005, así que ese año no hay paradas previstas.
- Las paradas reales de esos años se hacían por gasolina y no calibran el desgaste. En 2007-2009 el desgaste se ajusta a las paradas reales de 2010 (1,41): salen 1,42. En 1994-2004, entre 1,1 y 1,5.

Enmienda propuesta al SRS: añadir a RF-CAR-02 que el jugador puede quitar el repostaje. El SRS §6.1 lo trata como ancla fija. Los packs no cambian y el criterio 7.2 se mide con el reglamento real.

## Correcciones del motor

- La manguera añade solo lo que falta (`fuelToAdd`). Antes una parada adelantada pagaba el llenado completo y perdía lo que quedaba.
- Detrás del coche de seguridad también se gasta menos con repostaje (`fuel.scBurn`).
- El depósito tiene un límite (`race-strategy.json refuel.tank`).
- Con los boxes cerrados (2007-08), la parada prevista espera a la vuelta siguiente. Quien llega seco entra igualmente y la TIA lo sanciona con stop & go (`pitLaneClosed`).
- Una parada prevista en mojado ya no se pierde por llevar gasolina ahorrada, ni durante una salida tras el coche de seguridad.
- La parada se recalibra con el caudal máximo de la manguera, 12,1 l/s (`race-pit.json`).

## Valores pendientes de verificar

- Depósito de 1994-2009: 120 l. Las fuentes dan entre 80 y 120 l. El de 1982-83 (250 l) está puesto de memoria.
- `countMarginSec` (4 s) es de diseño, ajustado para conservar las paradas reales.
- El artículo del reglamento sobre los boxes cerrados está sin leer. La sanción se basa en la de Rosberg en Singapur 2008.

## Medición

Modo rápido, todas las carreras de cada año con dos semillas. Paradas por coche que termina, en seco:

| Año | Real | Antes | Ahora |
| --- | --- | --- | --- |
| 1994 | 1,62 | 1,83 | 1,85 |
| 1998 | 1,61 | 1,70 | 1,77 |
| 2002 | 1,70 | 1,73 | 1,80 |
| 2005 | 2,12 | 2,22 | 2,20 |
| 2007 | 1,91 | 1,97 | 1,99 |
| 2008 | 2,07 | 2,17 | 2,29 |
| 2009 | 1,96 | 2,03 | 2,07 |

Los rivales añaden paradas mucho más a menudo de lo que las quitan. En esta muestra ninguno terminó con menos paradas de las previstas en la parrilla: con la primera parada antes de un tercio de la carrera, lo que queda no suele caber en el depósito.

Criterio 7.2 en 1994, 1998, 2002, 2005, 2007, 2008 y 2009, con 20 temporadas por año: 6 de 7 campeones, igual que antes, y Spearman 0,932 (antes 0,931). Falla 1994 en lugar de 1998, con una muestra pequeña. Falta repetir la validación completa.

## Pruebas

`engine/refuelling.test.js` para la opción. `engine/refuelStrategy.test.js` (incluye la comprobación del óptimo por fuerza bruta). `engine/raceGolden.test.js`: solo cambian las 16 carreras de años con repostaje; las otras 32 siguen idénticas.
