# Comprobación de las calles de boxes del Atlas

RF-SIM-10/12/15, RF-WKD-01/02/03/05, RF-3D-02/03/04/05, RNF-02/05/06/07 y SRS §7.2.

## Ejecución

Desde la raíz del repositorio, con [las dependencias del Atlas](../README.md), Node compatible con `registerHooks`, las dependencias del frontend y de `tools/assets`, Python de Blender, NumPy y Shapely 2. La comprobación de geometría necesita los GLB web locales. El simulador de fines de semana funciona sin ellos.

```powershell
$python = 'C:\Program Files\Blender Foundation\Blender 5.2\5.2\python\bin\python.exe'
& $python -B tools/assets/atlas/pit/geometry_audit.test.py
& $python -B tools/assets/atlas/pit/check.py --stage --tag geometria
node tools/assets/atlas/pit/weekend-audit.mjs --stage --tag=temporada
node tools/assets/atlas/pit/weekend-audit.mjs --stage --tag=lluvia --green --laps=16 3 53 108
node tools/assets/atlas/pit/weekend-audit.mjs --stage --tag=impar --teams=9
node tools/assets/atlas/pit/weekend-audit.mjs --stage --tag=minima --teams=2
node tools/assets/atlas/pit/weekend-audit.mjs --stage --strict --tag=minima2 --teams=2 --seed=aps-2014.1 3 10 53 64 100 108 122
```

La primera prueba de integración recorre los 149 trazados cerrados y mide las cuatro ruedas por defecto. El segundo comando de integración ejecuta los 149 fines de semana. El tercero prolonga tres carreras que empezaban con neumáticos de lluvia y coche de seguridad. Envía las órdenes tras la neutralización para alcanzar paradas simultáneas. Se puede seleccionar otra muestra con `--seed=texto` y otra duración con `--laps=N` a partir de cuatro vueltas. `--quick` resuelve los entrenamientos y la clasificación por la vía rápida y mantiene la carrera paso a paso.

Las últimas ejecuciones usan una parrilla impar de nueve equipos con dieciocho pilotos y la mínima de dos equipos con cuatro pilotos. `--teams=N` selecciona los primeros N equipos disponibles de la temporada, entre dos y diez. La semilla alternativa prueba simultaneidad en las siete carreras de la parrilla mínima sin dos equipos a la vez en la primera simulación. Ambos programas aceptan `--strict` para rechazar una calle de reserva generada al faltar el registro Atlas. La huella `routes` de la simulación incluye los identificadores, las revisiones de trazado y las huellas individuales del registro de boxes.

`--stage` usa las copias de `data/atlasCatalog.json`, `data/atlasPitLanes.json`, `data/atlasModels.json` y `data/atlas/<id>.json` en `tools/assets/.cache/atlas-stage`. Resuelve cada GLB por `scene/<id>/web.json` y `web/`, de modo que se puede comprobar una sede recién compilada. Por defecto y con `--published` se leen los datos instalados en el Manager y los modelos locales de `public/manager-assets`. No se descarga ni instala nada.

La etiqueta separa comparativas dentro de `tools/assets/.cache/atlas-pit-audit/<etiqueta>[-stage][-subset]/`. Los identificadores numéricos al final limitan el análisis. Usar etiquetas distintas al comparar subconjuntos, porque comparten el sufijo `-subset`. Para probar el lote instalado o repetir solo una parte se puede ejecutar lo siguiente.

```powershell
& $python -B tools/assets/atlas/pit/check.py --published --tag final --strict --strict-wheels
node tools/assets/atlas/pit/weekend-audit.mjs --published --tag=final
& $python -B tools/assets/atlas/pit/check.py --stage --tag sector --strict --strict-wheels 14 22 84 130
& $python -B tools/assets/atlas/pit/check.py --stage --tag sector --reuse-routes 14 22 84 130
& $python -B tools/assets/atlas/pit/check.py --stage --tag sector --check-only 14 22 84 130
```

`--reuse-routes` vuelve a leer los modelos y conserva las poses. Solo sirve cuando ha cambiado la malla, sin cambios de trazada, simulación ni cámara. `--check-only` repite las mediciones de Python sobre la captura binaria de la caché. Los SHA-256 enlazan las poses con los triángulos y alturas y detectan ficheros mezclados. Después de un cambio de código, parámetros o itinerario, repetir la ejecución completa.

## Qué miden los informes geométricos

- `audit-pit.csv` resume cada sede y `audit-phases.csv` desglosa entrada, tramo limitado, salida y maniobras de parada. Se extrae la calle de una carrera personalizada de 2014 con veinte coches. Un control de capacidad añade los boxes de la parrilla de veintidós. Las diez y once plazas comparten los extremos y producen diecinueve posiciones únicas. El paso sin parada cubre toda la calle. Cada maniobra conserva las dos transiciones laterales, con la posición detenida una vez. Los recorridos se solapan y sus distancias no deben sumarse como longitud de calle.
- Se muestrea a 60 Hz a partir de `buildProfile`, `sampleProfile` y la conversión de metros a progreso del simulador. Se reproducen la interpolación de las posiciones en decímetros al parar, el desplazamiento del carril de trabajo y la orientación amortiguada. `kmhIn`, `kmhOut`, `kmhMax` y `elapsed` corresponden al tramo registrado. Las transiciones de box excluyen el tiempo de servicio. Las poses inmediatas anterior y posterior a la calle se conservan en `route-<id>.json` como referencias de unión.
- `fastM` y `workM` miden la semianchura mínima por lado al proyectar las cuatro esquinas de la envolvente sobre los segmentos locales del eje. `requiredM` duplica la mayor para una franja simétrica. `widthAllM` toma el peor caso incluyendo las maniobras. `nominal` es la anchura prevista por la vista. Parte de la franja puede compartir firme con la berma o con la pista.
- `gradePct` localiza la mayor pendiente aparente del paso sin parada entre dos fotogramas consecutivos a más de 5 cm de distancia. `gradeS` da su estación y `riseFrameM` el mayor cambio vertical absoluto entre fotogramas. `entryJoinM` y `exitJoinM` son las distancias horizontales entre la posición de pista adyacente y el extremo de la calle. `entryRiseM` y `exitRiseM` son sus incrementos de altura contra la referencia analítica de la pista. Son indicadores para revisar costuras y desniveles en Blender. Incluyen el avance natural del coche.
- Se decodifican los triángulos del GLB y los troncos instanciados en el entorno de la trayectoria. El centro y las ruedas consultan el índice de altura empleado en carrera. Una segunda implementación en NumPy y Shapely compara las cotas por interpolación baricéntrica. Incluye tierra, berma, pianos, accesos, explanadas y calle, y excluye pintura, agua, techos y barreras. Si hay pisos separados al menos 3 m se toma como guía la calle específica y, en su ausencia, la referencia de la carrera.
- `audit-wheels.csv` recoge el peor punto de cada rueda por maniobra. Se emplean las mayores batalla y vías de los once coches de 2014. `s` mide metros desde la entrada y `x,z` corresponden a este y sur locales. `gap` es la altura calculada menos la del apoyo, en metros. Valores positivos indican separación y negativos, penetración. Cuenta muestras por encima de 5 y 25 cm tras aplicar cabeceo, peralte y corrección individual limitada de la suspensión. Las cuatro esquinas se prueban sin gato, daños, balanceo dinámico ni deformación del neumático.
- `events-<id>.json` localiza los tramos con interferencias contra geometría estática. Se comprueban triángulos contra una caja orientada por la guiñada mediante ejes separadores, subdividiendo entre fotogramas cada 30 cm o 4 grados. La envolvente de la flota de 2014 mide 5,539 × 1,823 m con alturas entre 0,04 y 1,456 m. `body` la coloca a la altura calculada, `seated` sobre el firme de referencia y `core` comprueba la zona central de 1,50 × 0,44 × 0,40 m a partir de 15 cm de altura. Las detecciones separadas hasta 60 cm forman un intervalo. El número de intervalos no identifica objetos únicos. La caja conservadora puede incluir espacios vacíos entre alerones y ruedas.
- `audit-summary.json` consolida cobertura y anomalías. `--strict` rechaza la ausencia de firme, una interferencia de la envolvente o una desviación de altura central mayor de 10 cm. `--strict-wheels` añade el rechazo independiente si falta una muestra de rueda o el residuo supera 5 cm. Por defecto se escribe el informe aun si una sede necesita corrección.

## Simulación, cronometraje y guardado

`audit-weekends.csv`, `weekend-<id>.json` y `weekend-summary.json` recogen las carreras de la temporada personalizada de 2014, con veinte coches, cuatro vueltas y semilla `atlas-pit-weekend-7.2`. Se copia la misma partida inicial al comienzo de cada ronda para aislar los resultados. Se validan libres, clasificación, parrilla, espejo del trabajador, comandos de parada a seis equipos, carrera paso a paso, resultados y cierre de fin de semana. También se comprueban el código largo, un guardado local en memoria y la conservación de las pruebas ya disputadas o iniciadas de una partida anterior. El almacenamiento del navegador del usuario queda al margen.

Se mide el instante de meta según el perfil físico más la espera y servicio si la parada precede al cruce. Las paradas concluidas con el piloto en carrera deben cruzar una sola vez, respetar el tiempo con tolerancia de 1 ms, detenerse donde indica el motor y permanecer en boxes hasta completar el recorrido. Los abandonos se cuentan aparte. Se distinguen las infracciones de velocidad previstas por el simulador y los excesos imprevistos. Cuando todas las calles son Atlas también se rechazan retrocesos longitudinales de más de 1 mm. La concurrencia cuenta equipos distintos en calle en el mismo paso. El [control de tráfico entre coches](traffic.md) añade la comprobación de colas y cruces durante el servicio.

La corrección física se limita a perfiles con parada interior y `pit.atlas`. Mueve el nodo de velocidad cero a los metros efectivos de la parada y conserva la posición de los dos vecinos. Frenada, aceleración, cronómetro, muestreo y salida de garaje comparten esa coordenada. El caso 14 de Road America incluía la espera de un segundo coche de Force India a 7 m de su box. El caso 84 de Myrtle Beach correspondía a la plaza del equipo. En ambos la referencia redondeada al metro quedaba al otro lado de meta. Las calles anteriores y el paso sin parada mantienen su malla uniforme. En la vista se interpola la tangente de la calle Atlas para mantener la continuidad del desplazamiento lateral en curva y se normaliza el tramo final de longitud fraccionaria.

Si el box coincide con la línea, el crono se toma en el instante de llegar y la parada pertenece a la vuelta que comienza. El motor normaliza solo diferencias de precisión de máquina en las posiciones del Atlas. `onLine` identifica estos cruces. Las pruebas directas de las sedes 42, 43 y 103 verifican el box central con una parrilla impar. Con dos equipos se comprueban las posiciones extremas y el tiempo del mismo servicio antes y después de meta.

```powershell
Set-Location overcut/frontend
node node_modules/react-scripts/scripts/test.js --watchAll=false --runInBand "engine/(sim/(atlasPitProfile|atlasPitTiming|pitLane|pitStop|lineFrame)|customSeason)\.test\.js|three/atlas/(pitLaneContinuity|pitSurface)\.test\.js"
```
