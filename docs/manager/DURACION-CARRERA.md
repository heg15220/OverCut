# Duración de las carreras

31 de diciembre de 2026. Aplican RF-CAR-01/02/03/05/06, RF-WKD-02, RF-SIM-01/03/04/08/10/12/13/15 y RNF-05/06/07/08.

Al crear una partida se elige la duración de todas sus carreras: 5 vueltas, 25 %, 50 % o distancia completa (por defecto). La opción está en el asistente de nueva partida (equipo real o propio, histórico estricto o libre, calendario real o editado) y en el modo personalizado. Se conserva al cambiar de temporada y de equipo. Las partidas anteriores siguen con la distancia completa.

## Cómo funciona

- `engine/raceLength.js` recorta el calendario. Cada carrera guarda `laps` (lo que se corre) y `fullLaps` (la distancia real). Sin recorte no existe `fullLaps` y el motor da el mismo resultado que antes, byte a byte.
- Los valores están en `data/balance/race-length.json`. Son diseño propio (NV).
- Ninguna carrera baja de 5 vueltas. En un calendario editado, el porcentaje se aplica a las vueltas elegidas, y una carrera de 5 vueltas o menos se corre entera. El sprint se recorta en la misma proporción, con 3 vueltas como mínimo.

| Aspecto | Carrera recortada |
| --- | --- |
| Desgaste | Por vuelta, × 1,48 al 50 % y × 2,2 al 25 % y a 5 vueltas. La dureza del circuito se sigue calibrando con las paradas reales y la distancia real |
| Combustible | Se carga solo el de la carrera, así que el coche sale más ligero y es más rápido |
| Dos compuestos | Obligatorios desde 8 vueltas |
| Repostaje | Parada obligada desde el 40 % de la distancia; por debajo se puede correr con un solo depósito |
| Estrategia | El plan, las alternativas y las decisiones de la IA se calculan con las vueltas que se corren. Las ventanas de combustible, el cambio por desgaste y la parada bajo SC se acortan |
| Averías, accidentes y daños en el suelo | Misma probabilidad por vuelta que en la carrera real: hay menos abandonos por carrera. La salida no cambia |
| SC y VSC | La limpieza dura menos (× 0,71, × 0,5 y × 0,4) |
| Goma y temperatura de pista | Evolucionan al ritmo de la carrera real |
| Puntos, unidades y desarrollo | Sin cambios: una carrera corta cuenta como un GP completo |

## Enmienda propuesta al SRS

El §6.1 trata el calendario real como ancla fija y el §6.3 incluye las vueltas y la distancia en el pack. Se propone añadir a RF-CAR-01 que el jugador puede acortar la distancia de todas las carreras. Los packs no cambian. El criterio 7.2 se mide siempre con la distancia completa.

## Pruebas

`engine/raceLength.test.js` cubre las cuatro duraciones, las eras de 1998, 2005, 2008 y 2024, los dos modos de simulación, el sprint, el equipo propio, el guardado y el cambio de temporada. `engine/raceGolden.test.js` comprueba la distancia completa.
