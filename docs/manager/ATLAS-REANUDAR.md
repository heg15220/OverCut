# Atlas de OverCut · reanudación del 13 de diciembre de 2026

## Objetivo y alcance

Reconstruir en Blender todos los trazados geográficos del catálogo a partir de datos contrastables. La lista de iRacing se usa para los nombres y el contexto. Las escenas, el trazado de simulación, el relieve y la ubicación del entorno se generan a partir de fuentes independientes. Aplican [CLAUDE.md](../../CLAUDE.md), [SRS §7.2](SRS.md), [ADR-001](ADR-001-pila-3d.md), RF-3D-01 a 05, RF-SIM-10/11/12, RF-CAR-02/03 y RNF-02 a 09.

## Punto de control de producción

La rama de trabajo es `wp/overtake-ai`. El primer lote completo de 150 sedes está en `4cb599ee8`. Se cerraron Daytona Rallycross, Pocono 2009, Michigan 2009, Long Beach y New Jersey. El visor admite los 150 recorridos y el calendario personalizado admite 149. Mount Washington (55) es una subida abierta. Las dos referencias ficticias (56 y 148) carecen de reconstrucción geográfica.

El segundo lote incorpora el registro de las 149 calles de boxes, sus rampas y la simulación de espera y servicio. Hay 117 recorridos documentados con cartografía, fotografías o planos y 32 soluciones provisionales. La calibración de Winton conserva las coordenadas horizontales y ajusta 35 cotas a los cruces de ICESat-2. También se revisaron las rasantes de tierra, la posición de meta de Crandon, la variante de Firebird, el paddock de Adelaida, las alturas noruegas, las colinas de espectadores y los entornos de Chicago, Montreal, México, Nürburgring y Rudskogen. Se completaron las capas de agua y edificios hasta el horizonte urbano donde hay datos.

## Reanudación si se interrumpe la publicación

1. Desde la raíz revisar `git status --short --branch`, la etiqueta de código `atlas-20261213-survey` y la release privada homónima de `heg15220/overcut-manager-assets`. El borrador inicial contiene 31 archivos de una compilación anterior. Hay que renovar cada paquete y verificar las 31 sumas antes de publicarlo.
2. Seguir la [guía del proceso](../../tools/assets/atlas/README.md). La compilación de Blender y las vistas de revisión se reanudan con huellas en `tools/assets/.cache/atlas-stage`. Completar la compilación, instalar el conjunto validado, ejecutar las pruebas de boxes y la auditoría de navegador. Repetir las tres vistas de cada maestro modificado.
3. Generar los 24 ZIP y los siete ficheros auxiliares comprobados. Publicar código y modelos juntos manteniendo la versión estable anterior. La siguiente mejora geométrica se debe centrar en las ocho trazadas aproximadas, las siete zonas de imagen menos detallada y las 32 vías provisionales. Los datos municipales del centro de Adelaida se contrastaron en `tools/assets/atlas/context/ADELAIDE.md` sin sustituir la cartografía reciente por edificios de 2016.

## Límites de fidelidad

Ocho trazados conservan la indicación de aproximación (4, 6, 43, 47, 68, 74, 145 y 147). La fotografía de 6, 8, 37, 40, 41, 54 y 105 conserva la resolución de Sentinel en zonas sin ortofoto reutilizable. Las campañas de imagen, alturas, huellas y el año de competición pueden diferir. El control de exportación mide la coincidencia entre malla y eje digital. El catálogo no acredita un levantamiento láser integral. Mantener `tools/assets/.cache/` en local y las licencias por sede en cada entrega.
