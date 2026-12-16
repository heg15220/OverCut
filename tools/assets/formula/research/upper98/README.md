# Entradas del motor y arcos, 1998–2009

El capítulo cubre los 93 chasis de creación propia de estas doce temporadas. El catálogo distingue evoluciones como EJ10/EJ10B y PS01/PS01B. Las 53 referencias 3D del [estudio de chasis](../chassis/README.md) permanecen fuera del generador. El asiento se comprueba sobre las carcasas incluidas en el juego.

## Cómo se modelan las formas

Se contrasta la vista frontal de cada toma con su tres cuartos. Se alinea la lateral a los centros de las ruedas mediante [las medidas de la serie](../v10/README.md). La sección en planta y la posición del ala superior se contrastan con vistas cenitales, de detalle y de salida de curva. Las fotografías originales y sus identificadores están en el inventario de investigación de cada coche. La cobertura de las fuentes varía entre carreras. Si aparecen dos soluciones incompatibles se elige una configuración coherente para el modelo del juego.

En el Jordan 198 el labio tiene más anchura que altura. El EJ10 pasa a dos patas en ángulo y un radio muy pequeño en la coronación. En el MP4-14 o el F2002B la anchura se mantiene cerca del talón. El R24B lleva dos pequeños planos en los hombros y el RB5 una sección ovalada estrecha delante de su aleta larga. De esta forma el borde, el conducto y la cresta del capó cambian juntos.

Cada ficha utiliza milímetros. El origen longitudinal es el eje trasero. Las medidas ajustadas por perspectiva tienen incertidumbre y las anchuras interiores de los conductos son estimaciones visuales. Se conservan las superficies de control de [la cubierta y las aletas](../aero/README.md) al construir el volumen.

| Campo | Función |
| --- | --- |
| `mouth` | Anchura y altura exteriores, avance de la coronación respecto de la base y grosor del labio |
| `span` | Semianchos porcentuales al 8, 25, 50, 75, 91 y 98 % del descenso vertical. El redondeo termina en tangente horizontal |
| `waist` | Semianchos de la cintura del motor en las secciones 240, 570, 910 y 1210 |
| `crest` | Semianchos del lomo a 240, 690 y 1087, antes de mezclar con la entrada |
| `camera` | Retraso del soporte respecto al arco y caída horizontal del pedestal |
| `vane`, `cheek` | Retraso, descenso, semienvergadura, cuerda, flecha, elevación de la punta, altura de la placa y acabado de los apéndices |
| `rim`, `bar`, `foot` | Acabado de la toma, cámara de televisión y soporte |
| `project` | Prolonga sobre el exterior del conducto la proyección lateral de la cubierta. Excluye el retorno y la garganta para mantener las inscripciones sobre la chapa pintada |
| `detail` | Rasgo que se ha usado para distinguir las entradas de la parrilla |

Los límites se comprueban en el modelo después de haber ajustado la altura de la cámara. `research/upper98/check.py` carga las geometrías de casco de 1997 y 2003 del propio Manager, aplica giros entre −15° y +15° y calcula un límite conservador de separación longitudinal. Lanza rayos desde delante del conducto a tres distancias del centro para detectar una placa, una aleta o un soporte que atraviesen la admisión. La prueba cubre las tres resoluciones. El informe local queda en `tools/assets/.cache/formula/upper98-audit.json`.

```powershell
# Desde tools/assets/formula, con Blender en PATH
blender --background --factory-startup --disable-autoexec --python-exit-code 2 --python research/upper98/check.py -- 1998 1999 2000 2001 2002 2003 2004 2005 2006 2007 2008 2009
```

## Referencias visuales adicionales de Sketchfab

Se consultaron también las vistas públicas siguientes. Las tomas frontales de resolución limitada sirven para contrastar proporciones generales. En el TF105, el TF106 y el PS04B se contrastó también la familia del chasis. El año de la ficha y el de la evolución de pista pueden diferir. El modelado de las superficies, los UV y los materiales es propio. Se excluyen del repositorio tanto las imágenes descargadas como las secciones de diagnóstico de las referencias originales.

| Chasis de trabajo | Modelo de consulta | Autor en Sketchfab |
| --- | --- | --- |
| `1998-minardi-m198` | [Minardi 1998](https://sketchfab.com/models/10773b6b874941ec99e7d3a61ce0b131) | pedrerolminero0 |
| `1999-bar-01` | [gp\_1999\_bar\_01](https://sketchfab.com/models/cd7fd55dc6794479b25c155760d44068) | MattDoesBlender |
| `1999-benetton-b199` | [gp\_1999\_b199](https://sketchfab.com/models/984772550dd747228925eedfe3ffd8e0) | MattDoesBlender |
| `1999-ferrari-f399` | [Ferrari F399 F1](https://sketchfab.com/models/eb47fd8f39954d619b935746445a83e2) | ricardokakazu |
| `1999-jordan-199` | [gp\_1999\_j199](https://sketchfab.com/models/698ed38657754ddd8acbfbfc012e118c) | MattDoesBlender |
| `1999-mclaren-mp4-14` | [gp\_1999\_mp4\_14\_2](https://sketchfab.com/models/5ec996ab4b764db480d196c24abef0ea) | MattDoesBlender |
| `1999-minardi-m01` | [gp\_1999\_m01](https://sketchfab.com/models/4f78c350ca074896966cd715453c41c0) | MattDoesBlender |
| `1999-prost-ap02` | [gp\_1999\_ap02\_2](https://sketchfab.com/models/bd799e1997644ee0a233301094dc4007) | MattDoesBlender |
| `1999-sauber-c18` | [gp\_1999\_c18](https://sketchfab.com/models/1998be28d077484a8af324a2b8a3e801) | MattDoesBlender |
| `1999-stewart-sf3` | [gp\_1999\_sf3](https://sketchfab.com/models/178659ebe2164cb0a37ee01787d4fb78) | MattDoesBlender |
| `1999-williams-fw21` | [gp\_1999\_fw21](https://sketchfab.com/models/a5ce6f624806469dabc745910ec87946) | MattDoesBlender |
| `2000-arrows-a21` | [Arrows A21](https://sketchfab.com/models/40dde004d8e84f779c335e7cd862562f) | ahurig |
| `2000-benetton-b200` | [gp\_2000\_b200](https://sketchfab.com/models/4e7b8f167d8b432699990bd1560bf836) | MattDoesBlender |
| `2000-jaguar-r1` | [gp\_2000\_r1](https://sketchfab.com/models/4bc1cd8440354ab9a94047bd488dba39) | MattDoesBlender |
| `2000-mclaren-mp4-15` | [gp\_2000\_mp4\_15](https://sketchfab.com/models/6949826f8e3b4f1fb63f9f1c26bbb38e) | MattDoesBlender |
| `2000-minardi-m02` | [gp\_2000\_m02](https://sketchfab.com/models/cb3b26fedaff4bdaa638c8b75f77a3c8) | MattDoesBlender |
| `2000-prost-ap03` | [gp\_2000\_ap03](https://sketchfab.com/models/8ded97960a3f4ca88d3346c7629dc9d8) | MattDoesBlender |
| `2000-sauber-c19` | [gp\_2000\_c19](https://sketchfab.com/models/4ff2a45f8e764e13a54ee117b1abb576) | MattDoesBlender |
| `2001-jordan-ej11` | [2001 Jordan EJ11](https://sketchfab.com/models/c0c761df6f2244aa9f5936cfef02163f) | Tyler_Dave |
| `2001-jordan-ej11` | [Jordan EJ11](https://sketchfab.com/models/87da163482184baa8969a89868f4d7d4) | jdaniel_gz |
| `2001-minardi-ps01` | [2001 Minardi PS01](https://sketchfab.com/models/185cc98fe27049d7bc73a395582f1ba7) | Tyler_Dave |
| `2001-minardi-ps01` | [MINARDI PS01 2001 · MUSEO F.ALONSO](https://sketchfab.com/models/0f9578cebfec4ae29c32c30d802b3365) | juanbrualla |
| `2003-mclaren-mp4-17d` | [McLaren MP4-17D Kimi Räikkönen](https://sketchfab.com/models/fa0e3c2d037e4256811b03595333083f) | Metazeon |
| `2003-minardi-ps03` | [f1\_2003\_minardi\_2](https://sketchfab.com/models/2929b4ac07174371b5bc9694b8ccd60f) | MattDoesBlender |
| `2003-renault-r23b` | [RENAULT R23B 2003 · MUSEO F.ALONSO](https://sketchfab.com/models/89906b6302de46279fc0d8177c8d8155) | juanbrualla |
| `2004-bar-006` | [BAR Honda 006 (2004)](https://sketchfab.com/models/2eb7135620654047b07818769b11f311) | ctdp |
| `2004-mclaren-mp4-19b` | [mclaren f1 mp4/19B lowpoly](https://sketchfab.com/models/322d7355a54b409baaea32e915fb5f74) | luis.adrian.designs3D |
| `2004-renault-r24b` | [RENAULT R24B 2004 · MUSEO F.ALONSO](https://sketchfab.com/models/cc01ede326174dc7a94d69362e19e2fa) | juanbrualla |
| `2004-williams-fw26` | [BMW Williams FW-26 (Early 2004)](https://sketchfab.com/models/9e85335bd77d46b59fd781517c0accc9) | ctdp |
| `2004-williams-fw26` | [Formula 1 Williams FW26](https://sketchfab.com/models/5f136b1bcb514169ba327cc0fd00a826) | 428147128417 |
| `2005-minardi-ps04b` | [msf\_2004\_min\_ps04b\_2](https://sketchfab.com/models/b1519e32d07b4ea49cd184d1c94faa1e) | MattDoesBlender |
| `2005-red-bull-rb1` | [2005 Red Bull RB1](https://sketchfab.com/models/894994be744a4621b2d997a690ddc57d) | Tyler_Dave |
| `2005-red-bull-rb1` | [Red Bull Racing RB1 (2005)](https://sketchfab.com/models/243e6e19581f48dcb4cc2df5e8f093ea) | ctdp |
| `2005-toyota-tf105b` | [Toyota TF105 (2005)](https://sketchfab.com/models/2e19869aa6ed4ed4baf459890444c2c7) | ctdp |
| `2006-bmw-sauber-f1-06` | [2006 BMW Sauber F1.06](https://sketchfab.com/models/27be0ec0b332444e9221f0746ac79471) | Tyler_Dave |
| `2006-bmw-sauber-f1-06` | [BMW-Sauber F1.06 (Bahrain 2006)](https://sketchfab.com/models/6d9af8c351e148438299ff46b0cceffe) | ctdp |
| `2006-super-aguri-sa05` | [Super Aguri SA05 (Melbourne 2006)](https://sketchfab.com/models/34b3cbeee987493587872fd6b40aa2d2) | ctdp |
| `2006-toyota-tf106b` | [Toyota TF106 (2006)](https://sketchfab.com/models/4ed5ca36cf96468184f0fbc1db0bb07a) | ctdp |
| `2007-bmw-sauber-f1-07` | [BMW-Sauber F1.07 (2007)](https://sketchfab.com/models/49b35c0478bc4174a16e622bf3f7586b) | ctdp |
| `2007-red-bull-rb3` | [Red Bull RB3 (2007)](https://sketchfab.com/models/acb29ff8ea4349c18988772e9a077fd0) | RG14 |
| `2009-force-india-vjm02` | [gp\_2009\_vjm02](https://sketchfab.com/models/19b7d353bcdb4d9eb407ec621f96dff1) | MattDoesBlender |
| `2009-mclaren-mp4-24` | [gp\_2009\_mp4\_24](https://sketchfab.com/models/0bfd58f74d294e4cb38054b077cc54d5) | MattDoesBlender |
| `2009-red-bull-rb5` | [gp\_2009\_rb5](https://sketchfab.com/models/330220ea6f8e4538b12eaf2c571d9337) | MattDoesBlender |
| `2009-toyota-tf109` | [gp\_2009\_tf109](https://sketchfab.com/models/a2f1c50e491b4f068ca82e85183ec24d) | MattDoesBlender |
| `2009-williams-fw31` | [gp\_2009\_fw31](https://sketchfab.com/models/e40ce22a2dda49a39fec90e6c8da7014) | MattDoesBlender |
