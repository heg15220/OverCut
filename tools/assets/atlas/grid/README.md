# Parrillas del Atlas

Ensayo local de RF-SIM-10, RF-3D-02/03/04, RNF-05/07 y SRS §7.2. Trabaja sobre las 149 sedes cerradas. La subida abierta queda fuera del calendario.

## Reproducción

Hace falta el staging del Atlas con sus mallas Web y metadatos, los once modelos de 2014 en el frontend, las dependencias de Node instaladas en frontend y tools/assets, Node con `registerHooks` y NumPy, SciPy y Shapely en el entorno Python o en `tools/assets/.cache/atlas-libs`. Se ha probado con Node 26 y Python de Blender 5.2.

Desde la raíz se puede ejecutar la prueba completa antes de instalar el Atlas o sobre los datos ya instalados.

```powershell
$python = 'C:/Program Files/Blender Foundation/Blender 5.2/5.2/python/bin/python.exe'
& $python -B tools/assets/atlas/grid/run.py
& $python -B tools/assets/atlas/grid/run.py --published
```

- El modo predeterminado redirige únicamente el catálogo y las fichas del Atlas al staging. El motor y el renderizador se cargan desde el frontend.
- `--published` exige que el catálogo y las fichas seleccionadas del frontend coincidan byte a byte con los del staging. En ambos modos se validan los SHA-256 de los GLB Web del staging y de los coches contra los manifiestos.
- Para un ensayo corto se pueden añadir identificadores al final, por ejemplo `8 43 70 74 93`. Se conserva el calendario completo para reproducir el mismo contexto. Con `--check-only` se reutilizan las muestras de la última ejecución con las mismas opciones. Conviene repetir la extracción completa tras cualquier cambio de código, datos o modelos.
- La salida se guarda en `tools/assets/.cache/atlas-grid` bajo `staged` o `published`, con el sufijo `-subset` si se seleccionaron sedes. `audit-grid.csv` contiene una fila por circuito y tamaño de parrilla. `audit-summary.json` resume los recuentos y mínimos de las pruebas superadas. Una aserción fallida interrumpe el proceso y puede quedar el informe de la ejecución anterior.

## Qué comprueba

1. `launch.mjs` usa la temporada personalizada de 2014 con sus 20 coches. La segunda inscripción, de 22 coches, comprueba la capacidad incorporando en memoria el plantel de la apertura del mundial en Albert Park. La semilla es `atlas-grid-7.2`, con cuatro vueltas programadas y salida directa. Se miden la parrilla y los primeros dos segundos en ocho pasos de 0,25 s.
2. Una sesión independiente interpola las poses a 60 Hz. Se aplican las funciones de trazada, orientación y separación de la vista. Se contrasta la posición con el motor cada 0,25 s con tolerancia de 0,4 mm, incluido el desplazamiento visual previsto al salir tras el coche de seguridad en mojado. Una pasada completa genera 50 064 posiciones del motor y 750 960 poses visuales.
3. `mesh.mjs` extrae triángulos cercanos del GLB y los vértices de los once monoplazas LOD0. `geometry.py` proyecta la envolvente convexa de la flota y la huella inferior de sus neumáticos, orientadas según guiñada, cabeceo y balanceo. El muestreo visual usa primero rectángulos conservadores y confirma todo posible contacto con el modelo concreto. Las separaciones en planta se miden en metros. Se comprueba que las huellas queden dentro de la pista y separadas de barreras y rivales.
4. Las líneas frontales de las casillas se contrastan con las tolerancias de `race-sim.json`. También se ejecuta `roadCoordinates` sobre la geometría pintada en Three, se comprueba que una segunda invocación no duplique las marcas y se exige que las esquinas y centroides suplementarios queden entre 0 y 5 cm sobre la malla, mediante interpolación baricéntrica. En tierra se exigen cero casillas.

En el CSV, `prior` reproduce la disposición genérica anterior como referencia, `parked` mide las posiciones actuales y `launch` resume los ocho pasos del motor. `Edge` y `Tread` indican distancia al borde de la carrocería y de los neumáticos respectivamente, `Wall` mide el margen a las barreras próximas y `Gap` el margen al rival más cercano. Una celda vacía en `Wall` indica ausencia de barreras en el recorte. `Close` cuenta coches a menos de 0,5 m del borde.

La prueba cubre esta semilla, estos modelos y las poses muestreadas. Quedan fuera los reinicios, la animación dinámica de alerones y la imagen final en la GPU.
