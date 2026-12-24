# Estrategia de carrera y neumáticos · 24/12/2026

[SRS §7.2](../SRS.md) · RF-SIM-03/04/11/12/13/15, RF-CMD-01/02 y RNF-05/07.

## Cómo probarlo

1. Antes de la carrera, abrir el muro de estrategia de cada piloto. Comparar los cinco ritmos. El delta de ritmo usa Normal como referencia. El delta hasta meta compara el plan seleccionado con el actual manteniendo el mismo ritmo.
2. En carrera, abrir **Opciones de parada** y **Simular estrategias y desgaste**. El gráfico prolonga el juego montado sin parar. La línea de boxes marca la primera parada prevista. El plan hasta meta sí cambia de juego en las vueltas indicadas.
3. Aplicar solo el plan conserva el control de ritmo. Aplicar un ritmo manual sustituye al ingeniero en esa orden. Volver a automático en la parrilla o en la tarjeta de piloto devuelve el control.
4. Comprobar la salida de boxes, el tren de coches, la espera por el compañero, la autonomía y las vueltas que excederían la vida prevista. Con el coche ya comprometido en boxes la consulta es informativa.

## Modelo y límites

El motor evalúa alternativas en copias del estado, sin adelantar el reloj ni consumir aleatoriedad de la carrera. Usa el cálculo de vuelta, desgaste, temperatura, combustible, energía, goma depositada y aire sucio del simulador. Los parámetros de decisión están en `data/balance/race-strategy.json`. La puntuación interna da prioridad a los planes viables y al valor de recuperar posición. Los deltas visibles se expresan en segundos de simulación y excluyen esos pesos de decisión.

La previsión meteorológica puede fallar. La estimación de reincorporación proyecta las distancias, ritmos y paradas cercanas. No anticipa futuros incidentes ni garantiza una posición. La simulación en vivo usa el desgaste ya presupuestado para la vuelta en curso y recalcula para la siguiente. La IA compara alternativas en la ventana de parada y cuando peligra la duración del juego. También valora el coste de perder posiciones con neutralización y la duración probable de un cambio de condiciones.

## Evidencia reproducible

- `engine/strategyWindow.test.js` cubre el efecto de los cinco ritmos, la independencia del tiempo futuro, neutralización, tráfico, doble parada, undercut, overcut, cobertura, lluvia breve y persistente, validez de órdenes y traspaso entre parrilla y worker.
- En el escenario controlado de la vuelta 25, el piloto detrás de un rival a 0,3 s adelanta su parada prevista en la 27. Con blandos frescos y el rival recién salido de boxes alarga la tanda. Con medios gastados intenta cubrir la parada.
- `engine/sim/energyFuel.test.js` y `engine/sim/defects.test.js` comprueban consumo, neutralizaciones y regresiones. `engine/raceGolden.test.js` y `engine/worker/raceWorker.hudPit.test.js` fijan las huellas deterministas de ambos modos. El escenario 2026 del worker arranca con intermedios y ahora utiliza su desgaste efectivo.
- En Chrome con Playwright se probaron el selector previo a la salida y el diálogo de boxes con ancho móvil en un montaje local de los componentes del juego.
