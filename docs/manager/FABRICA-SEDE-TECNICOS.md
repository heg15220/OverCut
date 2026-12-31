# Fábrica, instalaciones y técnicos

Estado a 31/12/2026, rama `wp/urban-rebuild`. Requisitos: RF-DEV-01 a 08, RF-HQ-01 a 03, RF-STF-01, 03, 04, 05, 06 y 08, RF-HIS-00, RF-3D-02, RNF-02, RNF-05 a 09. De F1 Manager 24 solo se han tomado ideas de estructura.

## Instalaciones

- **Vista.** La sede se ve en 3D (`three/campus/`). Cada edificio tiene su parcela y cada nivel añade un módulo visible. Una obra pasa por cimientos, estructura, fachada e interiores, con grúa. La arquitectura cambia con la época (antes de 1985, 1985–2003 y desde 2004) y lleva los colores del equipo. Sin WebGL hay un plano 2D con la misma información (`components/facilities/SitePlan.js`).
- **Edificios.** Once. Nuevos: taller de composites (desde 1981), que hace rendir más cada pieza, y residencia y formación, que atrae a los técnicos.
- **Simulación.** Tres planes de mantenimiento, reparar todo, etapas de obra y posición en la parrilla de cada edificio (`engine/hq/`, `data/balance/hq.json`). Los catorce efectos se leen en algún motor; lo comprueba `three/campus/campus.test.js`.

## Fábrica e I+D

- **Vista.** El coche del equipo en tres salas: taller, túnel de viento y CFD (`three/factory/`). Cada pieza tiene un botón y la cámara va hasta ella. Las líneas de aire siguen la silueta medida del modelo: son un dibujo, no un cálculo aerodinámico.
- **Encargo.** Pieza, prioridad, coche, reparto entre túnel y CFD, tamaño del grupo y ritmo, con el coste y el plazo siempre visibles (`components/factory/Factory.js`).
- **Simulación** (`engine/development/programme.js`, `development.json programme`). Lo que dará un diseño se sortea al encargarlo y no se enseña. Tras cada GP llega un informe con una banda que se estrecha y, a veces, un aviso de que los datos no cuadran, cierto o falso. Se puede repetir las pruebas, trabajar horas extra o cancelar.
- La pantalla Coche conserva el estado, el montaje, las unidades y la parrilla. Los diseños nuevos se encargan en Fábrica.

## Técnicos

- **Catálogo real.** 528 personas y 1.460 cargos de la F1, con equipo, años, cargo y enlace a su fuente (`data/staff/`). Lo generan `staff_fetch.py` y `generate_staff.py` (en `overcut/src/main/resources/scripts/`) a partir de Wikipedia, Wikidata y f1db. No se edita a mano. Hay 236 sin país y 299 sin año de nacimiento: la ficha lo dice.
- **Ficticios.** Personas inventadas para cada puesto que empiezan, mejoran y se jubilan durante la partida. Llevan siempre el rótulo «Ficticio». El director comercial es siempre ficticio.
- **Puestos.** Se añade jefe de aerodinámica desde 1979. Pesa la mitad en las piezas aerodinámicas.
- **Valoración.** Es del juego, con su margen («62 ± 9»), y sale de los resultados de los coches en los que trabajó cada persona antes de la temporada que se juega (`engine/staffCatalog.js`, `staff-catalog.json`). La escala está ajustada con 1.638 puestos de 1976 a 2026 para que un equipo grande o pequeño tenga, de media, técnicos tan buenos como los que se atribuyen a sus rivales. Con la escala anterior, los equipos punteros perdían puntos y confianza de la junta.
- **Fichar.** A una persona real se le puede enviar una oferta directa o sentarse a negociar, con el rótulo «Diálogo ficticio». A tres ofertas bajas en un año deja de contestar. Si se ocultan los nombres reales en Ajustes, también desaparecen aquí.
- **RF-HIS-00.** `availability.json` fija la última temporada de cada persona. El juego nunca la enseña ni explica por qué alguien no está.
- **Pantalla** (`components/staff/Technicians.js`). Búsqueda, filtros, ficha con trayectoria y fuentes, seguimiento y técnicos de los equipos rivales.

## Pendiente

- Valores de `development.json programme`, `hq.json` y el resto de `staff-catalog.json` sin calibrar.
- La cobertura real baja en ingeniería y operaciones, sobre todo antes de 1996. La pantalla da la cifra de cada temporada.
- Los rivales no fichan técnicos: cada equipo sigue su historia documentada.
- Validación 7.2 sin repetir tras estos cambios.

## Pruebas

`engine/staffCatalog.test.js`, `engine/development/programme.test.js`, `three/campus/campus.test.js`, `components/carScreen.test.js`, `components/dataScreens.test.js` y `components/managerRender.test.js`.
