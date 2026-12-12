# Clima en directo de OverCut Manager 3D

## Cómo leer el radar

En el fin de semana jugable, abre **Radar** en la retransmisión de libres, clasificación, clasificación sprint, sprint o carrera. El botón plegado da el riesgo a cinco minutos con el umbral inicial de 0,1 mm/h. Pulsa Esc con el foco dentro del panel para cerrarlo.

| Lectura | Interpretación para el muro |
|---|---|
| Ahora | Intensidad local en mm/h. La flecha indica el desplazamiento del campo y su velocidad en m/s. |
| +5, +10, +15 y +30 min | Porcentaje de escenarios que alcanzan el umbral en ese instante. El color del mapa corresponde a cada punto. |
| Umbrales de 0,1, 1,5 y 5 mm/h | Permiten distinguir el riesgo de cualquier lluvia detectable del de lluvia más intensa. |
| S1, S2 y S3 | Media de lluvia actual, riesgo de alcanzar el umbral en algún punto del sector y agua actual en trazada y bordes. |
| Trazada y bordes | Espesor equivalente de agua en mm. Puede seguir habiendo agua y espray después del último chubasco. |

Por ejemplo, con +10 min y 1,5 mm/h, un 75 % significa que 36 de los 48 escenarios alcanzan esa intensidad en algún punto de la zona a los diez minutos. La probabilidad para el circuito cuenta cada escenario una sola vez. No se deben sumar los porcentajes de los sectores ni interpretar el 75 % como duración de la lluvia o proporción de asfalto mojado.

**Decisión de neumáticos.** Si cae la probabilidad de lluvia pero S2 conserva mucha agua, compara su trazada con la de los otros dos sectores. El promedio de vuelta puede ocultar un tramo resbaladizo. Al comenzar a secarse, salir de la línea para adelantar puede implicar más pérdida de agarre y más espray.

## Plan y requisitos

Se amplía el módulo existente de Three.js y React según el ADR-001 y el SRS del Manager. Los nombres de archivo siguientes son relativos a `overcut/frontend/src/modules/overcutManager/`, salvo los de herramientas y documentación.

| Ámbito | Requisitos | Implementación |
|---|---|---|
| Clima y previsión | RF-SIM-11, RF-HQ-02, RNF-05 | `engine/weather/live.js`, `radar.js`, `components/WeatherRadar.js` |
| Fin de semana | RF-WKD-02/03/05, RF-SIM-01 | `engine/career.js`, `engine/sessionSim/sessionClimate.js`, `engine/sim/raceField.js` |
| Superficie y neumáticos | RF-SIM-11, RNF-05 | `engine/weather/surface.js`, `engine/sim/stepRace.js`, `engine/sim/lapModel.js` |
| Luz, visibilidad y materiales | RF-3D-04, RNF-01/02 | `three/sky.js`, `three/lighting/`, `three/rain/` |
| Reproducibilidad y revisión | RNF-05/07/08/09 y SRS §7.2 | Semillas, esquemas, regresiones y pruebas del contrato entre simulación, worker y cámara |

### Del clima al asfalto

1. La cadena climática existente del circuito y mes proporciona el estado regional. La lluvia y la nubosidad se suavizan con constantes de 28 y 75 segundos. La simulación en carrera integra cada 0,25 s y las sesiones cada 0,5 s. El reloj de renderizado no decide la física.
2. El viento desplaza tres campos de ruido correlacionado a escalas de 1.710, 620 y 185 m. Se muestrean 96 posiciones de la vuelta para el radar. Los huecos en las precipitaciones permiten que un sector se seque mientras llueve en otro.
3. La previsión usa el estado observado, la matriz climática y perturbaciones de velocidad e intensidad. La instalación meteorológica del equipo afecta al error. El radar se actualiza cada cinco segundos simulados y no consulta la lista futura de la carrera. La resolución estadística nominal es de 1/48, unos 2,08 puntos porcentuales antes del redondeo.
4. El agua se integra en 144 secciones de distancia por nueve franjas laterales. El campo suma lluvia y descuenta evaporación, drenaje y agua evacuada por los coches. Una parte del agua acaba en celdas vecinas. Las depresiones retienen agua. La evaporación depende de la temperatura del aire y de la pista, el viento y la humedad.
5. Cada paso de coche barre la distancia recorrida, ponderada por desplazamiento lateral, velocidad y compuesto. Los coches parados o en boxes no secan la pista de carrera. Al repetir un recorrido, la vía más transitada suele secarse antes. Puede persistir un charco si el aporte supera la evacuación.
6. La carrera ajusta el agarre por el contacto local sin cobrar dos veces la penalización media. El worker entrega la superficie una vez por actualización y conserva muestras de interpolación ligeras. En las sesiones se actualizan condiciones, ritmo, elección de neumáticos y paso de coches. Los intervalos entre tandas del mismo día siguen evolucionando sin tráfico.

### Iluminación y visibilidad

El cielo integra densidad a través de una capa de nubes, con erosión tridimensional, transmisión, dispersión direccional de Henyey-Greenstein y cirros elevados. La cobertura se desplaza con el viento. La capa de lluvia desciende y gana espesor. La atenuación cerca del sujeto afecta a la luz solar y a las sombras. El entorno de reflexión, la iluminación hemisférica, la pérdida de rebote desde el suelo mojado y los focos del circuito completan la transición del día a la noche.

| Ajuste | Muestras de vista | Muestras hacia la luz por paso |
|---|---:|---:|
| Bajo | 1 | 0 |
| Medio | 7 | 1 |
| Alto | 15 | 3 |
| Reflexión del entorno | 3 | 0 |

La calidad baja simplifica el cielo y puede desactivar el espray. La simulación de contacto permanece igual. La superficie de los circuitos GLB y de la carretera procedural usa la misma película de agua para variar el albedo, la rugosidad, la reflexión y las ondulaciones de las gotas. Los chorros y la neblina salen de las ruedas traseras según el agua disponible y el movimiento. La lluvia de cámara responde a la intensidad local, al viento y al desplazamiento.

## Datos y límites

- Este radar representa el universo de la partida. Funciona sin API externa. Las probabilidades son estimaciones del modelo y carecen de validación meteorológica operativa. El método usa un conjunto simplificado de extrapolaciones.
- Se incluyen perfiles centrales de 35 trazados. Para regenerarlos desde la raíz tras cambiar los perfiles, ejecutar `node tools/assets/weather_heights.mjs`. Los circuitos sin perfil usan un relieve reproducible. Las depresiones finas, el ancho de referencia de 13 m y los coeficientes de salpicadura son aproximaciones. Los mm conservan la escala equivalente del modelo anterior. No hay un levantamiento hidráulico por curva.
- La simulación rápida conserva el modelo agregado. Una sesión configurada explícitamente con humedad fija conserva su escenario controlado. Las sesiones de días distintos arrancan con su propio estado previo.
- Los ajustes de `data/balance/` son `live-weather.json`, `radar.json`, `hydrology.json`, `atmosphere.json`, `wet-optics.json` y `precipitation.json`. Sus esquemas están en `engine/packs/schema/`. Los valores marcados NV o de diseño quedan pendientes de validación empírica.

## Verificación

Desde `overcut/frontend` con las dependencias del proyecto instaladas, ejecutar en PowerShell

```powershell
node node_modules/react-scripts/scripts/test.js --watchAll=false --maxWorkers=3 --testTimeout=90000 --testPathPattern "overcutManager/(engine/(weather|worker/raceWorker.hudPit|sessionSim/sessionClimate)|three/(rain|lighting|sky)|components/(WeatherRadar|hudC2|hudC3|hud4))"
```

La selección cubre el radar, los contratos del worker, los compuestos, las sesiones, los materiales y la iluminación. Incluye la comparación de 30 s de carrera con y sin tráfico bajo la misma lluvia. Las tres regresiones de secado de Silverstone y Montreal exigen una desviación inferior al 15 % respecto a los objetivos de juego heredados.

### Validación del radar y secado

Desde la raíz, `node tools/assets/weather_validation.mjs` reproduce la evaluación con el cargador ESM del proyecto. Se usó Node 26. El argumento opcional `development` selecciona las semillas de ajuste. La ejecución por defecto usa un conjunto distinto, `validation`.

La matriz regional del mes se integra ahora en pasos de un minuto para admitir cambios indirectos de estado. Se compararon siete combinaciones de incertidumbre de viento e intensidad. Se mantuvo una desviación de 180 m por eje a 30 minutos para el centro meteorológico de precisión media, aproximadamente la escala más pequeña de las células de lluvia. Es una elección de jugabilidad. La opción de menor dispersión habría acercado más el pronóstico al viento determinista del simulador y habría reducido la diferencia entre instalaciones.

La comprobación usa 4 circuitos (Silverstone, Spa, Montreal e Interlagos), 7 estados iniciales equiponderados y 24 semillas por combinación. Son 672 trayectorias simuladas y 8.064 comprobaciones al combinar cuatro horizontes y tres umbrales. Las comprobaciones de una misma trayectoria están correlacionadas. Se evalúa la superación en algún punto de la pista y se usan probabilidades sin redondear. La puntuación de Brier es la media de (probabilidad − resultado binario)². Cuanto menor, mejor.

| Horizonte | Probabilidad media | Frecuencia simulada | Brier | Brier si se mantiene el tiempo actual |
|---|---:|---:|---:|---:|
| 5 min | 41,10 % | 41,12 % | 0,01428 | 0,04018 |
| 10 min | 39,92 % | 39,98 % | 0,02554 | 0,04762 |
| 15 min | 39,18 % | 38,99 % | 0,03558 | 0,06349 |
| 30 min | 37,57 % | 37,45 % | 0,06574 | 0,08978 |

En las mismas semillas de evaluación, la puntuación conjunta pasó de 0,041661 en la primera versión del radar a 0,035283 tras el ajuste (−15,3 %). La persistencia obtuvo 0,060268. Estas cifras miden coherencia interna al inicio de una sesión y no acreditan precisión sobre tormentas reales ni sobre cada porcentaje individual.

La prueba de secado usa los perfiles de elevación de los circuitos, 20 coches uniformemente repartidos, pasos de 0,25 s y las condiciones ambientales de referencia. Los objetivos son espesores equivalentes inferidos del ritmo en los datos OpenF1 del proyecto.

| Circuito y compuesto | Minutos | Inicio | Objetivo | Trazada final | Bordes finales |
|---|---:|---:|---:|---:|---:|
| Montreal, intermedio | 17 | 0,475 mm | 0,210 mm | 0,217 mm | 0,264 mm |
| Montreal, seco | 9,5 | 0,105 mm | 0,044 mm | 0,047 mm | 0,053 mm |
| Silverstone, intermedio | 35 | 0,630 mm | 0,105 mm | 0,117 mm | 0,188 mm |

Los tres casos conservan más agua fuera de la trazada. El mayor error frente al objetivo equivalente es del 11,1 %. El programa devuelve error si se supera el margen de la prueba del proyecto o se invierte la relación entre pista y bordes.

### Prueba gráfica en el equipo de desarrollo

La selección de pruebas de clima e integración ha superado 274 pruebas en 19 suites. Se comprobó el radar en Chromium y el cambio hasta +30 minutos. El ensayo de renderizado de Silverstone empleó la RTX 5070 Ti con controlador 621.47, WebGL 2 sobre ANGLE y D3D11. Se comprobó la resolución efectiva del búfer de dibujo.

Se usó la vista de persecución con 22 coches de un mismo modelo, trayectorias sintéticas, la geometría GLB del circuito, clima a 4 Hz y el radar desplegado. Cada muestra cubrió unos 10,5 s tras el calentamiento. Se midieron intervalos de animación del navegador con una cadencia cercana a 60 Hz. Estas cifras describen la vista 3D del ensayo. La carrera completa con IA, diversidad de modelos, audio e interfaz adicional puede variar.

| Resolución | Calidad | Tiempo | FPS medios | Percentil 95 del intervalo |
|---|---|---|---:|---:|
| 1920 × 1080 | Media | Lluvia moderada | 59,87 | 17,0 ms |
| 2560 × 1440 | Alta | Seco | 59,95 | 16,8 ms |
| 2560 × 1440 | Alta | Lluvia moderada | 59,94 | 17,5 ms |
| 2560 × 1440 | Media | Lluvia moderada | 59,95 | 16,8 ms |
| 2560 × 1440 | Baja | Lluvia moderada | 59,85 | 17,1 ms |
| 2560 × 1440 | Alta | Lluvia fuerte, pruebas concurrentes | 56,78 | 20,1 ms |
| 2560 × 1440 | Alta | Lluvia fuerte, repetición aislada | 59,95 | 16,8 ms |
| 2560 × 1440 | Alta | Lluvia moderada, repetición aislada | 59,95 | 16,8 ms |

Las dos repeticiones aisladas incorporan el ajuste final del radar. Ninguna de las ocho muestras registró intervalos superiores a 50 ms tras el calentamiento. Quedan pendientes las pruebas de larga duración y la validación histórica completa de §7.2.

### Incidencias de la revisión original

En el conjunto de pruebas ampliado se ha comprobado la revisión base por separado. En ella también fallan `managerRender.test.js`, `raceView.test.js` y `sessionSim/session.test.js`. Se mantienen visibles esas incidencias de interfaz, posición en pista y tiempos de sesiones.

## Referencias de diseño

- [Pulkkinen et al. y ejemplo de previsión probabilística de pySTEPS](https://pysteps.readthedocs.io/en/latest/auto_examples/plot_steps_nowcast.html). Perturbaciones en la extrapolación de lluvia y probabilidades de superación.
- [Colas et al., modelización del efecto del tráfico sobre la calzada](https://gmd.copernicus.org/articles/18/9945/2025/) y [Gallaway et al., textura y pendiente del pavimento](https://rosap.ntl.bts.gov/view/dot/84801). Evacuación y retención de agua.
- [FAO 56, capítulo 3](https://www.fao.org/4/x0490e/x0490e07.htm). Presión de vapor saturante para el término de evaporación.
- [Pirelli, Silverstone 2022](https://press.pirelli.com/2022-british-grand-prix--saturday/). Diferencias entre intermedios y neumáticos de lluvia. Los factores de juego no reproducen un caudal homologado por neumático.
- [Guerrilla, nubes volumétricas en tiempo real](https://www.guerrilla-games.com/read/the-real-time-volumetric-cloudscapes-of-horizon-zero-dawn). Referencia técnica de iluminación y representación del volumen.
