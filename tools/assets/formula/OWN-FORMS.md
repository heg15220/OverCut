# Coches de Mi equipo por formas

Requisitos: RF-CAR-06, RF-3D-01/02/05, RNF-02/03. Contrato del coche en
[MI-EQUIPO](../../../docs/manager/MI-EQUIPO.md); medidas y escuelas de cada normativa en
[docs/manager/own-car](../../../docs/manager/own-car/).

`ownform.py` construye los quince coches. Cada normativa tiene su módulo en `own_forms/<era>.py`, con `SPEC`, las
superficies y `build(d)`. `kit.py` trae las primitivas y `chassis.py` los conjuntos comunes. Los módulos que empiezan por
`_` son la base de un grupo: `_e1994` (1994–2008), `_e2009` (2009–2014) y `_e2015` (2015–2021). `own_forms/catalog.json`
fija normativas y piezas, y debe coincidir con `data/own-team.json`.

```text
blender -b --factory-startup --python-exit-code 2 --python ownform.py -- e1983 --clay --views hero back --sheets
blender ... -- e1983 --levels 0 1 2 --glb --ao 24 --views hero back      GLB, medidas y miniatura
blender ... -- e1983 --clay --sheets --pixels 480                        tiras de las piezas para el estudio
cd .. && node own_car_pack.mjs all --install && node own_car_check.mjs all && node own_car_view.mjs all --pick bcabcabc
```

Un coche tarda unos segundos en arcilla y cerca de un minuto con oclusión. Lanzar varios a la vez, no más de cuatro.

- Ejes: x a la derecha, y hacia delante desde el eje trasero, z desde el suelo, en metros.
- `to_side(perfil, lado)` pasa un `Foil` al lado izquierdo. Cambiar solo el signo de x invierte su paso y su curvatura.
- `hem_up` sube el borde inferior de las láminas del difusor hacia la salida. Sin él cuelgan hasta el suelo como un peine.
- Las variantes a, b y c de una pieza comparten unión. Al cambiar una, mirar `--sheets` de esa pieza y la vecina.
