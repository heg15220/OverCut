# Trazados históricos del Atlas

RF-CAR-02, RF-3D-01/02/03, RF-SIM-12, RNF-03/05/07, SRS §6.1 y §7.2.

80 versiones anteriores de las sedes del Atlas, con los ID 164 a 217 (172 y 207 no se usan) y 255 a 283 (262 es [una sede propia](../courses/README.md)). Las del segundo grupo son los trazados de 1950 a 1975 y las otras versiones de las sedes que dejaron el calendario. Cada fila de `variants.json` indica la numeración de f1db, la sede actual (`base`), la longitud publicada y los años en que se usó. `same` recoge las versiones que coinciden con otra ya construida.

## De dónde sale el eje

1. `fit.py` coloca el dibujo de f1db (CC BY 4.0) sobre el eje medido del circuito actual.
2. `splice.py` conserva el eje medido donde la pista no ha cambiado y usa el dibujo solo en los tramos que sí. Donde el asfalto antiguo se ve en la ortofoto o en un mapa de la época, manda una guía revisada (`guides`). Resultado en `traces/periods.json`.
3. `window.py` amplía el terreno, la foto y el entorno de Hockenheim (52) y Spielberg (60), porque el trazado largo se salía de la ventana.

## Construcción

`mirror.py` prepara un árbol propio en `.cache/atlas-mirror/<id>` y genera allí el circuito con el número de la sede. Así se aplican las mismas reglas y controles que en el resto. Retira la pista, los edificios y los muros que llegaron después, y pinta terreno natural en su lugar. Reglas por época, todas de confianza visual o estimada:

- Antes de 2006 no hay escapatorias pintadas y las protecciones son de neumáticos.
- Antes de 2000 las escapatorias de asfalto pasan a grava, o a hierba si el trazado dejó de usarse antes de 1984.
- `kerbs`, `clear`, `pitOf`, `pitFromM`, `pitEndM`, `startAt`, `start`, `half` y `tolM` son ajustes por sede. `clear: "loop"` retira también los edificios del interior junto a la pista. Los pianos de `trackside/kerb_sheets.json` tienen preferencia sobre `kerbs` y, en los urbanos, cambian los colores de la hoja medida.
- `reverse` invierte el sentido de marcha del eje y de la calle de boxes (Indianápolis 2000–2007 rodaba al revés que el óvalo).
- `pitShift` mueve un vértice del eje de boxes (separa 0,8 m la calle de la base del pilar de tiempos del IMS).
- `moved` endereza tramos cuyo asfalto actual va por otro sitio (recta principal de Monza).
- `twin`, `crossing` y `banks` dan la doble calzada, el paso elevado y el peralte de Monza 1955–1961 (9,98 km). El puente usa las reglas de [BRIDGES.md](../../BRIDGES.md).
- `without`, `mouths`, `pitStart` y `pitRamp` abren y nivelan la entrada a boxes de Mónaco 1950–1975.

```sh
PY="C:/Program Files/Blender Foundation/Blender 5.2/5.2/python/bin/python.exe"
"$PY" -X utf8 periods/layouts/mirror.py --jobs 4 --to web 174
"$PY" -X utf8 periods/layouts/collect.py --jobs 4 174
"$PY" -X utf8 release_data.py --install
node ../custom_catalog.mjs
```

`collect.py` pasa la comprobación del máster, la calle de boxes y un fin de semana de carrera con los datos del propio trazado. Después le da su número y lo deja en `.cache/atlas-layouts/<id>`. No borrar `.cache/atlas-mirror` ni `.cache/atlas-wide` de forma recursiva: contienen enlaces a los originales.

## Límites

- Los edificios, tribunas y árboles son los actuales, salvo los que ocupan la pista antigua. No se reconstruyen edificios desaparecidos.
- La longitud medida difiere menos de un 3 % de la publicada, salvo en Spielberg 1976–1987 (−7 %, sigue el asfalto antiguo visible en la foto) , Zolder 1973–1984 (−4,8 %), Zandvoort 1952–1971 (−7 %), Brands Hatch 1964–1974 (−7,5 %), Estoril 1984–1993, Detroit 1982 (−4,8 %), Jarama 1968–1979, Watkins Glen 1961–1970 (+3,9 %), Kyalami 1967–1985 y Monza 1950–1954 (−3,2 %). El eje sigue el asfalto visible y no se ha escalado.
- En la Nordschleife de 1976 y en Paul Ricard quedan restos visibles de asfalto o pintura modernos en el suelo.
- Montreal 1978–1986 usa una zona de boxes provisional en la recta que sigue a la horquilla. No se ha localizado un plano fiable de la original.
