# Spa-Francorchamps · Atlas 87

SRS §7.2, RF-3D-02/03/04, RNF-05/07.

## Fuentes y alcance

- La [ortofoto de Valonia ORTHO 2024](https://geoportail.wallonie.be/catalogue/a12b5915-e56e-4827-8e4c-1f774934a2b1.html) de SPW, CC BY 4.0, permite contrastar los bordes de las gradas de Overture, los voladizos, los colores de la recta y la escapatoria de Eau Rouge. Se revisaron también tres recortes a 25 cm por píxel. Las sombras y el desplazamiento aparente de las cubiertas elevadas impiden usar sus contornos como cimientos.
- [Wust](https://www.wust.be/fr/projets/tribune-raidillon) documenta las dimensiones de las gradas modernas. El modelo adopta 125 m de frente para Raidillon y 100 m para Endurance. Se contrastaron la [ficha técnica de las tribunas](https://www.pierreberger.com/reference/nouvelles-tribunes-spa-francorchamps-test-1/), las [obras de Endurance](https://www.spa-francorchamps.be/fr/news/295_les-travaux-de-construction-de-la-tribune-et-des-gradins-endurance-ont-debute-au-circuit-de-spa-fran) y las [fotografías posteriores a la obra](https://www.endurance-info.com/auto/article/106792-la-nouvelle-tribune-endurance-en-place-pour-les-6-heures-de-spa-francorchamps).
- Las vistas de [Gold 1](https://oversteer48.com/gold-1-spa-francorchamps-pit-grandstand/), [Gold 2](https://oversteer48.com/gold-2-spa-francorchamps-gp2-grandstand/) y [Gold 3](https://oversteer48.com/gold-3-spa-grand-prix-grandstand/) orientan la distribución de los pasillos, las barandillas, los acabados y los soportes. Las fotos externas se usaron solo como referencia visual.
- La [vía 323851541 de OpenStreetMap](https://www.openstreetmap.org/way/323851541), © OpenStreetMap contributors, ODbL, delimita la calle de boxes de F1. La elevación de partida procede del modelo del terreno de Mapterhorn usado por el Atlas.

## Decisiones de reconstrucción

Las plataformas de las tres tribunas se nivelan sobre la ladera. La primera fila del Raidillon presentaba casi 10 m de desnivel de extremo a extremo al seguir el terreno. Los asientos, las escaleras y los sectores de público comparten ahora las cotas de los peldaños. La generación genérica conserva las cinco gradas restantes. Se mantienen los tres edificios singulares existentes. Se excluyen del arbolado las copas inferidas dentro de las cubiertas.

La calle de boxes cruzaba el límite entre el terreno y la plataforma de la pista. Esa transición creaba un desnivel transversal artificial. La corrección prolonga la pendiente longitudinal de la recta hasta la fachada de los garajes y se atenúa en los accesos y taludes. La malla de competición conserva sus cotas.

Las alturas de los pisos, el perfil de las cubiertas, los elementos ocultos, la separación entre plazas y la pendiente transversal de boxes son estimaciones visuales. Los recuentos de asientos sirven para distribuir al público en el juego. El terreno y los edificios carecen de un levantamiento láser específico de las obras recientes.

## Verificación reproducible

Con el [entorno del Atlas](../README.md) preparado, ejecuta desde la raíz del repositorio los siguientes comandos. El primero solo hace falta para regenerar el circuito.

```powershell
node tools/assets/atlas/compile.mjs 87 --jobs=1
node --test tools/assets/atlas/venues/spa.integration.mjs
```

La prueba abre el GLB de `tools/assets/.cache/atlas-stage/web` y decodifica sus mallas. Contrasta cada asiento con el sector y la fila correspondientes, detecta triángulos degenerados y verifica que las tres gradas tengan plataformas horizontales. Después mide la altura del pavimento de boxes cada 25 cm a 3,5 m de cada lado del eje. Exige una pendiente transversal inferior al 2,5 % y comprueba que la recta conserve su subida. Son tolerancias de regresión gráfica y no acreditan medidas de homologación.
