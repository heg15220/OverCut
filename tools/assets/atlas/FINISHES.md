# Acabados del máster de Blender

SRS §7.2, RF-3D-02/04, RNF-05/07.

`finishes.detail(site)` aplica materiales de revisión a las mallas ya exportadas. El grupo editable **OverCut · Ground texture** recibe el color original de la ortofoto, el mapa del arcén o el atributo de color. Usa la posición en metros para modular el brillo en tres escalas. El tono sigue procediendo de la imagen. Se conserva la proyección, el trazado y la geometría del terreno.

- Las frecuencias de 0,315, 1,95 y 7,5 m⁻¹ representan variaciones de suelo, grupos de césped o áridos y fibras o grano fino. El límite suave de ganancia mantiene la textura entre el 48 % y el 152 % de su valor lineal antes de ponderar la mezcla.
- El cromatismo local modula la intensidad. En recortes con más de 3 m por píxel se refuerza el contraste de cerca. El material conserva los tonos secos de la vegetación y las zonas minerales. Es una interpretación visual, sin añadir mediciones a las fuentes.
- La capa más fina desaparece gradualmente entre 34 y 144 m de cámara. El resto se desvanece entre 115 y 480 m. A distancias grandes se usa el color original. Se modifica la normal de sombreado. El desplazamiento geométrico y los contactos sobre la pista permanecen intactos.

`finishes.daylight(site)` actúa una vez creado el estudio. Calcula un vector solar común para la atmósfera de dispersión múltiple y la única luz solar. El estudio ilustra una mañana de referencia a las 09:50 solares con declinación de 16° hacia el hemisferio local. El eje X apunta al este, el Y al norte y el Z al cenit. El azimut del cielo gira en sentido horario desde el norte. El disco de la atmósfera se desactiva para evitar un segundo emisor directo. El cielo aporta luz difusa y el sol produce las sombras de las piezas y del relieve. La sede cubierta 74 mantiene su iluminación original. Las cámaras de juego, la hora, la meteorología y los materiales del GLB siguen su propio proceso.

## Comprobaciones

```powershell
blender -b --factory-startup --threads 3 --python-exit-code 1 --python test_finishes.py -- 8 87 105 74 54
```

La prueba abre los másteres sin guardarlos. Verifica las huellas SHA-256 de las imágenes empaquetadas, las posiciones y las UV de las superficies, el número de bandas del material, la coincidencia entre el sol y el cielo y la excepción del recinto cubierto. Para la comparación visual se usan las vistas Grid y Sector de The Bend, Spa y Phillip Island con Cycles, 960 × 540, cinco muestras, tres rebotes y reducción de ruido.
