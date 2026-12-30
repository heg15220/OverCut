# Neumáticos de OverCut Manager · 1976–2026

[Release privada de neumáticos](https://github.com/heg15220/overcut-manager-assets/releases/tag/formula-20261230-1976-2026-neumaticos) · RF-SIM-03, RF-3D-01/02/05/06, RNF-02/03/04/07, SRS §7.2 y ADR-001.

## Instalación en el juego

Conservar los [monoplazas instalados](../identity/README.md) y los modelos de Mi equipo. Actualizar el código a la revisión indicada en la Release y volver a compilar el frontend si se usa una distribución estática. Los coches conservan sus propios perfiles de rueda. El juego aplica el material del compuesto al cargar cada nivel de detalle y al cambiar neumáticos. Los identificadores internos de proveedores siguen vinculados a los datos históricos.

Desde 2011 el aro continuo identifica el blando en rojo, el medio en amarillo, el duro en blanco, el intermedio en verde y el de lluvia en azul. En 2026 también se conserva el dibujo a cuadros. En 2009–2010 el blando lleva banda verde y en 2007–2008 se pinta una ranura blanca. Hasta 2006 se mantiene el rotulado de época.

## Modelos independientes

El ZIP de modelos sirve para inspección en un visor 3D y para trabajo local. Se extrae en una carpeta independiente. El juego genera las bandas en el cliente y no necesita descargar este ZIP. Las ruedas se han extraído de las 15 bases originales de Mi equipo en calidad máxima. Cada GLB contiene una goma delantera y una trasera a escala métrica, con sus flancos y bandas de rodadura, sin llantas ni carrocería.

En `catalog.json`, buscar por año (`year`), identificador del proveedor (`supplier`) y compuesto (`compound`). Las rutas `glb` y `png` llevan al par de neumáticos y al dibujo plano del flanco. `dry` es la representación genérica de seco. El índice incluye los seis estados visuales para cada proveedor del reglamento, aunque una temporada concreta solo ofrezca algunos en carrera. Los archivos idénticos se comparten por SHA-256. Los campos `sources` y `files` permiten verificar los originales y los archivos exportados.

## Reproducción

Desde la raíz, con las dependencias de herramientas y frontend, los GLB de Mi equipo instalados y Chrome disponible, ejecutar el siguiente comando indicando un directorio vacío.

```powershell
node tools/assets/formula/export-tyres.mjs outputs/neumaticos
```

Se puede definir `CHROME_PATH` para usar otra instalación de Chrome. El proceso comprueba la huella de cada coche, aplica las texturas del juego y vuelve a abrir cada GLB exportado en Three.js. Los archivos de origen permanecen intactos.
