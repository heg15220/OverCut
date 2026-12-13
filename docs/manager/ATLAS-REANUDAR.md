# Atlas de OverCut · reanudación del 13 de diciembre de 2026

## Objetivo y alcance

Reconstruir en Blender todos los trazados geográficos del catálogo a partir de datos contrastables. La lista de iRacing se usa para los nombres y el contexto. Las escenas, el trazado de simulación, el relieve y la ubicación del entorno se generan a partir de fuentes independientes. Aplican [CLAUDE.md](../../CLAUDE.md), [SRS §7.2](SRS.md), [ADR-001](ADR-001-pila-3d.md), RF-3D-01 a 05, RF-SIM-10/11/12, RF-CAR-02/03 y RNF-02 a 09.

## Punto de control

- Concluida la reconstrucción de las 150 entradas geográficas. Incluye las cinco pendientes de la pausa anterior, Daytona Rallycross, Pocono 2009, Michigan 2009, Long Beach y New Jersey. El visor admite también la subida abierta a Mount Washington (55). Quedan 149 circuitos cerrados para el calendario personalizado. Las entradas 56 y 148 son ficticias.
- La instalación local verificada `94e6487c83df91dd` incluye 150 GLB web (3.859.441.164 bytes), otros tantos archivos Blender y originales GLB-PNG. Se completaron las 450 vistas de la galería. Las nubes de Charlotte, los puentes de Suzuka y Oran Park, los paddocks de Le Mans y Spa, los muros de los óvalos asfaltados, el perfil de Monza, The Bend, Winton y Hungaroring y los graderíos de Lédenon, Road Atlanta y Summit Point se revisaron después de la pausa.
- Las 149 carreras personalizadas de prueba pasaron por el Worker. Se comprobaron 298 salidas con 750.960 posiciones y las 88 pruebas de integración de malla. La selección ampliada de 61 suites del Manager pasó 727 pruebas. Cinco fallos preexistentes se reproducen por separado en `fe04fbb06` en los tests de `calibratedCircuit` y `raceWorker.hudPit`.
- El borrador privado `atlas-20261213-survey` contiene una compilación previa. No publicar esas sumas. La versión anterior sigue disponible.

## Siguiente trabajo

1. Registrar las calles de boxes sobre el mismo sistema de coordenadas que el eje de pista. La calle paralela calculada para las 149 sedes puede atravesar muros. Los accesos y el contorno físico ya están en el GLB. Usar planos de eventos y ortofotos para las ramas dudosas. El plan está en `tools/assets/atlas/pit/README.md`.
2. Revisar la resolución del vuelo noruego de 2022 en 54 y la disponibilidad para 37. Los datos de 54 ya se recalcularon en la caché. Delimitar las colinas abiertas a espectadores en 54, 55, 64, 107 y 141 con fuentes del organizador.
3. Recompilar y revisar las escenas que cambien, instalar, repetir los controles de navegador, motor y geometría. Completar la galería, los 24 ZIP y los 7 ficheros adicionales, comparar las huellas SHA-256 de GitHub, etiquetar el código y publicar la versión preliminar privada. Ver [guía del proceso](../../tools/assets/atlas/README.md).

## Límites de fidelidad

Ocho trazados conservan la indicación de aproximación (4, 6, 43, 47, 68, 74, 145 y 147). La fotografía de 6, 8, 37, 40, 41, 54 y 105 conserva la resolución de Sentinel en zonas sin ortofoto reutilizable. Las campañas de imagen, alturas, huellas y el año de competición pueden diferir. El control de exportación mide la coincidencia entre malla y eje digital. El catálogo no acredita un levantamiento láser integral. Mantener `tools/assets/.cache/` en local y las licencias por sede en cada entrega.
