# Sedes históricas del Atlas

RF-CAR-02, RF-3D-01/02/03, RF-SIM-12, RNF-03/05/07/08, SRS §6.1 y §7.2.

38 sedes de Gran Premio que solo tenían trazado generado o un GLB histórico ajeno al Atlas. Usan los ID 218 a 254 y 262. Sus otras versiones y las de 1950 a 1975 de las sedes ya existentes (255 a 283) se construyen con [los trazados históricos](../layouts/README.md). El Atlas cubre así todas las versiones de f1db salvo Sochi, excluida por decisión del usuario.

## Orden de trabajo

1. `fetch.mjs` descarga las vías de OpenStreetMap (ODbL) de cada sede desde el centro que da f1db.
2. `locate.py` coloca el dibujo de f1db (CC BY 4.0) sobre esas vías. `guides.json` manda donde hubo que marcar el recorrido a mano.
3. `register.py` escribe la sede en `sites.json`, `names.json` y `traces/`, con la salida, la anchura y el paisaje de `course.json`.
4. `ground.py` retira lo que se construyó después sobre Jacarepaguá, Caesars Palace, Nivelles y Riverside.
5. `../../pit/registry.py` registra las calles de boxes y `frontage.py` recorta los edificios que invaden la calle.
6. Sigue la construcción normal del Atlas: `compile.mjs`, `pit/check.py`, `pit/weekend-audit.mjs` y `release_data.py`.

## Límites

- La foto de Sepang, Shanghái, Estambul, Yas Marina, Yeongam, Baréin, Kyalami, Anderstorp, Jacarepaguá, Buenos Aires, Mont-Tremblant, East London, Aintree, Ain-Diab y Pescara es de Sentinel-2 (10 m). El suelo de cerca es interpretado. En el resto hay ortofoto de detalle de cada país.
- La foto, el relieve y los edificios son actuales. No se reconstruyen edificios desaparecidos. Los bordes, muros y tribunas de época son estimados (NV).
- En Baréin y Yas Marina el desierto sale casi blanco en Sentinel-2, igual que en Lusail (157).
- 16 calles de boxes de las 38 están registradas con cartografía. Las demás son una solución provisional para la simulación.
- La longitud medida difiere menos de un 3 % de la publicada, salvo en Monsanto (−9,8 %), Bugatti (−6,2 %), Sebring (−5,7 %) y Estoril (−4,5 %). El eje sigue las vías que existen hoy y no se ha escalado.
- En Pescara (25,3 km) el paisaje exterior tiene menos detalle para no pasar de 60 MB.
- RF-HIS-00: ninguna escena representa accidentes.
