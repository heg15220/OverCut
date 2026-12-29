# Libreas alternativas de OverCut Manager

Se conservan los GLB de partida y se sustituyen las imágenes de color y, en Studio, las máscaras de acabado que seguían mostrando el texto anterior. Los emblemas se dibujan en el espacio de las superficies originales. Las mallas, los índices, las coordenadas UV, los nodos y las animaciones permanecen idénticos. En el SF90 de archivo se elimina la transparencia errónea de la pintura base. Las calcas conservan su propio canal alfa. El BAR 01 usa las dos decoraciones asimétricas a igual resolución.

SRS §3.3, §7.2 y §7.3, RF-3D-01/02/04/05/06, RNF-02/03/04 y ADR-001. La [memoria de trabajo](../../../docs/manager/MONOPLAZAS-REANUDAR.md) identifica la base y los detalles visuales pendientes. Las nuevas inscripciones no cambian las licencias, las atribuciones ni la autorización de distribución de las fuentes.

## Instalación y recuperación

La entrega de esta edición es la [Release privada](https://github.com/heg15220/overcut-manager-assets/releases/tag/formula-20261229-1976-2026-libreas). Los paquetes Web contienen las carpetas `cars/` y `thumbs/` relativas a `overcut/frontend/public/manager-assets/`. Los dos manifiestos de la edición corresponden a `overcut/frontend/src/modules/overcutManager/data/`. Conservar el resto de los recursos instalados de Studio y Mi equipo.

La copia local independiente se encuentra en `outputs/OverCut-Libreas-20261229/backup/`. Conservar también los dos ficheros `installation.json` e `installation.sha256` junto a la carpeta. El registro recoge los tamaños y SHA-256 anterior y nuevo. Desde la raíz, con Python 3.11 o posterior, se puede comprobar el estado o ver qué se restauraría sin modificar los archivos.

```powershell
python tools/assets/identity/vault.py verify
python tools/assets/identity/install.py check
python tools/assets/identity/install.py preview-restore
```

Para volver deliberadamente a los originales se usa `python tools/assets/identity/install.py restore` y a continuación `python tools/assets/identity/install.py check-original`. Para reaplicar la edición local se usa `python tools/assets/identity/install.py install`, que requiere la carpeta de preparación de esa misma tirada. La sustitución es atómica por archivo. El instalador comprueba primero los dos estados admitidos y rechaza cualquier cambio posterior ajeno al registro. Una edición distinta debe tener su propio registro antes de sustituir la instalada.

## Reproducción en el entorno de trabajo

La construcción utiliza Blender 5.2, las dependencias de Studio, la caché original de los modelos, KTX-Software, las tipografías locales de Windows y las dependencias Node del proyecto y del frontend. La preparación se realiza en `tools/assets/.cache/identity/`. La compilación no forma parte del arranque del juego. `vault.py backup` y `vault.py intermediates` corresponden a la primera captura de la edición original. No se repiten sobre una instalación actualizada. Las guías de proyección históricas se recuperan de la revisión `06a6ec9bd`.

```powershell
Set-Location tools/assets/identity
python vault.py verify
node external_sources.mjs --public ../../../outputs/OverCut-Libreas-20261229/backup/overcut/frontend/public/manager-assets
python zones.py
node print.mjs
node print.mjs --verify
blender --background --factory-startup --disable-autoexec --python-exit-code 2 --python studio.py -- --all
python models.py external
python models.py formula
node gallery.mjs all --from=stock
node gallery.mjs all --all-levels
python install.py prepare
python install.py install
python install.py check
```

El comando `prepare` comprueba cada variante, genera los manifiestos y sella el plan antes de modificar el juego. La restauración solo necesita el código Python y la copia sellada. Para inspeccionar un subconjunto se admite un año o identificador en `models.py`, `gallery.mjs` y `audit.py`. En Blender se puede seleccionar por año con `--years 1976:1979`, o repartir la misma selección con `--shard 0/3`, `1/3` y `2/3`. El detalle de colocación está en [zonas UV](zones/README.md).

La distribución privada se reproduce con `python release.py all`. Los siete ZIP Web se extraen sobre los recursos del juego. Los dos ZIP de texturas son de trabajo y se extraen bajo `tools/assets/.cache/identity/`. El índice comprueba el SHA-256 de cada miembro frente a la instalación local y rechaza omisiones y duplicados. Los originales de respaldo se mantienen aparte.

Pruebas rápidas desde `tools/assets/` con `python -B -m unittest identity.brands_test` y `node --test identity/brands_gradients_test.mjs`. Las verificaciones de catálogo requieren la copia local. La galería utiliza el cargador Three.js con Chrome en la dirección local de bucle invertido.
