# Dirección de carrera, neumático gastado y depósito vacío

26 de diciembre de 2026 · RF-SIM-03, RF-SIM-04, RF-SIM-09, RF-SIM-10, RF-CMD-02, RF-3D-04, RNF-07

## Qué decide la respuesta a un incidente

`engine/raceControl.js`, en los dos modos. Valores en `data/balance/race-eras.json raceControl.response`.

- Cuenta si es un choque o una avería, dónde queda el coche, la fuerza del golpe y cuántos coches hay implicados.
- En el modo por pasos hay amarilla al momento. La decisión llega cuando el coche se ha parado, entre 3 y 15 s después. Los coches que paran juntos son un solo incidente.
- Con una neutralización en marcha, un incidente peor convierte el VSC en coche de seguridad o alarga la limpieza.
- `response.eras` ajusta la frecuencia por época. Sin coche de seguridad antes de 1993 ni VSC antes de 2015.
- Cada carrera tiene su propio carácter (`temper`, media 1). El riesgo sube cuando la pista cambia de agua y tras una reanudación.

Errores corregidos: la respuesta era un sorteo que no miraba el incidente, un segundo accidente con el VSC o el SC fuera se ignoraba, las averías no sacaban amarilla y casi no había choques en la salida del modo por pasos (entre el 11 y el 45 % de los reales).

## Salidas

- **Tras el coche de seguridad.** Solo la deciden el agua de la pista al empezar, la capacidad del intermedio y el reglamento del año. No hay sorteo. El coche espera parado delante de la pole con las luces encendidas y arranca con el grupo. Antes no se dibujaba: faltaba la fase `START_BEHIND_SC` en `broadcast.json`.
- **Tras bandera roja.** Siempre parada y desde la parrilla, en todas las temporadas, con los semáforos de la época. Es una decisión de diseño que se aparta de la historia: antes de 2005 se sumaban los tiempos de las dos partes y hasta 2017 se reanudaba tras el coche de seguridad (enmienda a RF-SIM-10 y a la tabla 6.2 del SRS).

## Neumático gastado

`race-eras.json tyres.worn`. Por debajo del 20 % de vida, cada punto cuesta más que el anterior y el neumático puede reventar, más cuanto menos queda y más se aprieta. La estrategia cobra la misma curva. La IA cambia el juego antes de agotarlo, también el de lluvia. Al jugador no se le llama a boxes: la decisión es suya.

El desgaste de la IA depende de su carrera: aprieta al atacar o defender, y guarda cuando rueda sola o va justa de goma.

## Depósito vacío

El coche se para donde se acaba el combustible, sea la vuelta que sea, también en la última. Con repostaje, el coche del jugador ya no entra solo si se ha quitado la parada: avisa el ingeniero (`fuel-dry`) y, si no entra, abandona. La IA sigue entrando.

## Referencias

- Incidentes: f1db y tiempo de cada carrera, `overcut/src/main/resources/scripts/wet_incidents_from_f1db.py`. En mojado, los accidentes en solitario se multiplican por 2,5 y las colisiones por 1,6.
- SC y VSC de 2023 a 2025: OpenF1. Años anteriores y banderas rojas: TracingInsights RaceData, `safety_cars.csv` y `red_flags.csv`.

## Comprobado y pendiente

- En mojado, 220 carreras de cinco temporadas dan 2,55 veces más accidentes en solitario y 1,49 veces más colisiones que en seco.
- Los choques de la salida quedan entre el 63 % (1996) y el 92 % (2018) de los reales. El coche de seguridad de 1996 sale más de lo real (0,26 por carrera frente a 0,11).
- Pasan `wornAndDry`, `raceControl`, `rules`, `pitSanctions`, `safetyCar`, `stepEras`, `contact`, `crash`, `mistakes` y `tacticsDamage`. `mistakes`, `tacticsDamage`, `stepEras`, `contact` y `crash` se lanzaron antes del último ajuste del riesgo en mojado.
- Detenidos a petición del usuario, sin resultado: la validación 7.2, `incidents`, `simBalance`, `equivalence` y `stepRace`. La última validación 7.2 es anterior a estos cambios.
- Siguen fallando, como antes, `hud7` y tres casos de `raceWorker.hudPit`.
- Las salidas tras el coche de seguridad y tras bandera roja no se han visto todavía en el juego.

## Pantalla de estrategia (2026-12-26, RF-SIM-13, RF-CMD-02, RNF-07)

`StrategyBoard.js` compara hasta tres planes con la vida de cada neumático, las paradas y la zona de riesgo por debajo del
20 %. El plan recomendado se usa mientras el jugador no elija otro. `strategyScales` descarta los desgastes con los que
ningún plan aguanta. Baja el desgaste de todos los coches en Australia y Baréin 2013 (escala de 2,61 a 1,96). La validación
7.2 no se ha repetido con este cambio.
