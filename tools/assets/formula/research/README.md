# Datos de referencia para modelado · 1988–2026

RF-3D-01, 02, 04, 05 y 06, RNF-02 a 04 y SRS §7.2. Se preserva todo GLB instalado.
El inventario común es `tools/assets/formula/catalog.json`, array de registros. Usar aquellos de vuestro intervalo donde `existing` sea false. Una entrada por año y chasis. No poner fotografías en Git ni en el asset.

Dentro de cada una de las carpetas `classic` (1988-1995), `v10` (1996-2009) y `modern` (2010-2026), generar **un archivo JSON por año** (`1992.json`, etc.). Objeto indexado por `id` del catálogo (año + guion + chassisId, por ejemplo `1992-benetton-b192`). Guardar también los scripts reproducibles de consulta y de preparación que uséis. Los datos se leen como sigue (ejemplo de estructura, colores de ejemplo):

```json
{
  "1992-benetton-b192": {
    "colors": ["#F4D510", "#107740", "#FFFFFF", "#141414"],
    "pattern": "belt",
    "paint": {"nose":"base","top":"base","tub":"base","pod":"second","cover":"base","fin":"base","frontWing":"dark","rearWing":"base","frontEnd":"second","rearEnd":"second","mirror":"second","halo":"dark","rim":"dark"},
    "labels": {"side":"Camel","cover":"Benetton","nose":"Ford","rear":"Camel","front":"Mobil 1","endplate":"Mobil 1","cockpit":"Ford"},
    "shape": {"nose":"high","intake":"oval","pod":"square","fin":"none","exhaust":"low"},
    "special": [],
    "notes": "Descripción en español de los rasgos visuales del modelo y su variante.",
    "sources": [{"url":"https://example.org/coche","views":["side","front3q"],"note":"Descripción breve opcional."}]
  }
}
```

- `colors` obligatorios en orden base, second, accent, dark (cuatro HEX #RRGGBB). Se pueden añadir colores específicos directamente a `paint` con código #RRGGBB. Paint usa también `carbon`, `silver`, `white`, `black`, `gold`. Omitir claves redundantes si opcionales. `pattern` enum de grafismo o líneas de contraste sobre estos colores: `solid`, `belt` (banda lateral), `diagonal`, `sweep` (banda curva), `spine` (franja longitudinal superior), `stripes` (líneas longitudinales dobles), `chevron`, `wedge` (cuña lateral), `waves`, `pinstripe`, `blocks`, `gradient`. Si hace falta un esquema distinto, proponerlo al agente principal.
- `labels` texto en las ubicaciones más destacadas (valor siempre cadena, vacía si no hay texto). No hace falta dibujar logotipos. `side` es el lateral de pontón, `cover` la tapa del motor lateral, `endplate` placa lateral del alerón trasero. En lo posible recoger el aspecto de inicio de temporada o de la decoración habitual.
- `shape` solo indicar rasgos conocidos, lo demás se infiere de la era. `nose` low, high, raised, flat, stepped, finger, twin, short, long, thumb, narrow, wide. `intake` (entrada sobre el piloto) oval, triangle, round, square, split, none, blade. `pod` square, rounded, slim, ramp, undercut, bathtub, zero, tall. `fin` none, small, full, cut. `exhaust` low, high, periscope, blown, coanda, single. Opcionales `wheelbaseM`, `widthM`, `lengthM` si hay fuentes (en metros y numéricos). `special` lista de identificadores en kebab-case para rasgos muy específicos (en inglés, como `t-wing`, `x-wings`, `walrus`, `twin-keel`, `tower-wings`, `double-floor`, explicar en notes). Avisadme para modelarlos.
- `sources` enlaces reales de referencia por coche, **no inventar**. `views` solo para ángulos vistos, enum side, front, rear, top, front3q, rear3q, cockpit, detail. Si se desconoce el ángulo usar array vacío. Se pueden añadir propiedades en cualquier nivel si son útiles. Incluid la consulta o una explicación en `notes` si faltan fotos. Los coches sin documentación fiable deben marcarse explícitamente.
- Facilitar primero un ejemplo real de un coche de vuestro periodo. Avisad al agente principal cuando haya un primer año íntegro. Presupuesto de disco orientativo 3 GB de imágenes de referencia por lote (revisable).
