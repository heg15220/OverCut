# Fuentes del kit de borde de pista

RF-3D-02, RNF-07, SRS §7.2. Fotografías consultadas para leer colores y disposición. No se copia ni se distribuye ninguna imagen, logotipo ni anuncio. Los rótulos de los muros usan solo el nombre de la sede y la marca OverCut.

Confianza: **S** fotografía a pie de pista, **V** imagen aérea o indicios indirectos, **NV** criterio artístico pendiente de verificar.

La paleta de los pianos de `data/balance/atlas-kerbs.json` identifica el tono por sede. El contraste de `trackside/kerb_audit.py` junto a la línea blanca requiere una ortofoto de 0,7 m por píxel o mejor. Si falta resolución se puede contrastar el color con una referencia externa o indicar una estimación NV. La confianza en el color no se extiende a la altura, la longitud, el patrón exacto de módulos ni el año de la pintura.

## Permanentes de asfalto

Las 66 fichas de [permanent.json](permanent.json) recogen los parámetros de respaldo y, donde se dispone de ellas, las referencias por sede. Para los muros se priorizan las barreras de OpenStreetMap. En Jerez, el tramo derecho entre los metros 3444 y 3525 toma los puntos del muro en coordenadas locales este/sur porque los radios de la curva convergen antes de alcanzar la barrera. Los dos extremos se enlazan con el corredor. Las superficies se infieren de los polígonos, la imagen registrada y el espacio disponible. Los tramos sin evidencia se aproximan mediante el perfil de la sede.

Las referencias incluyen la [ficha de Jerez de la RFME](https://rfme.com/wp-content/uploads/2024/07/4_CircuitoJerezAngelNieto_DC_InfoDeportiva.pdf#page=8), los [colores de Spa](https://www.spa-francorchamps.be/en/news/275_the-spa-francorchamps-track-is-decked-out-in-new-colours), la [señalización de Zandvoort](https://roadgrip.co.uk/projects/f1-line-marking-zandvoort-netherlands/), los [trabajos de pintura en Lusail](https://roadgrip.co.uk/projects/kerb-wall-and-track-painting-lusail-qatar/) y las [escapatorias de Paul Ricard](https://www.ffsatourisme.fr/documents/notice/919/Briefing%2BPresentation%2BTC%2BPaul%2BRicard.pdf#page=31).

En las 16 sedes con WMS de detalle, `detail.mjs` conserva la fuente de la ortofoto base y solicita teselas del corredor. Se almacenan localmente para medir el color y los límites. Los créditos de cada vuelo y del relieve se conservan en el manifiesto. En `survey.trackside`, `detailSamples` cuenta consultas, `contrastM` mide el tramo de piano con contraste cercano y `mappedBarrierShare` estima la proporción con referencia cartográfica. Las áreas estimadas y las inferidas por imagen pueden solaparse con las capas de terreno base.

## Pianos por trazado y época

[kerb_sheets.json](kerb_sheets.json) recoge, para cada trazado actual o histórico con fotografías, la longitud del bloque, el perfil, los colores de salida, los tonos de grava y hierba, la confianza y los enlaces. El tono de los bloques está en `atlas-kerbs.json` con el mismo número. `kerb_import.py` incorpora fichas nuevas a los dos ficheros. Las longitudes y los colores se leen a ojo sobre las fotos. Cuando un circuito cambió de pintura dentro del mismo trazado se usa un solo esquema: Interlagos, Hockenheim 1982–2001, Silverstone, Albert Park, Brands Hatch, Kyalami y el A1-Ring lo hicieron. Una ficha sin colores indica que las fotos no enseñan pianos pintados.

## 154 · Baku · S

Azerbaijan Grand Prix 2019, Wikimedia Commons.

- [Four Seasons Hotel Baku during 2019 Formula-1 Azerbaijan Grand Prix.jpg](<https://commons.wikimedia.org/wiki/File:Four_Seasons_Hotel_Baku_during_2019_Formula-1_Azerbaijan_Grand_Prix.jpg>), 2019-04-28
- [Ilham Aliyev watched the opening ceremony of the 2019 Formula-1 Azerbaijan Grand Prix and final race 04.jpg](<https://commons.wikimedia.org/wiki/File:Ilham_Aliyev_watched_the_opening_ceremony_of_the_2019_Formula-1_Azerbaijan_Grand_Prix_and_final_race_04.jpg>), 2019-04-28
- [Ilham Aliyev watched the opening ceremony of the 2019 Formula-1 Azerbaijan Grand Prix and final race 05.jpg](<https://commons.wikimedia.org/wiki/File:Ilham_Aliyev_watched_the_opening_ceremony_of_the_2019_Formula-1_Azerbaijan_Grand_Prix_and_final_race_05.jpg>), 2019-04-28
- [Ilham Aliyev watched the opening ceremony of the 2019 Formula-1 Azerbaijan Grand Prix and final race 06.jpg](<https://commons.wikimedia.org/wiki/File:Ilham_Aliyev_watched_the_opening_ceremony_of_the_2019_Formula-1_Azerbaijan_Grand_Prix_and_final_race_06.jpg>), 2019-04-28
- [Ilham Aliyev watched the opening ceremony of the 2019 Formula-1 Azerbaijan Grand Prix and final race 19.jpg](<https://commons.wikimedia.org/wiki/File:Ilham_Aliyev_watched_the_opening_ceremony_of_the_2019_Formula-1_Azerbaijan_Grand_Prix_and_final_race_19.jpg>), 2019-04-28
- [Ilham Aliyev watched the opening ceremony of the 2019 Formula-1 Azerbaijan Grand Prix and final race 21.jpg](<https://commons.wikimedia.org/wiki/File:Ilham_Aliyev_watched_the_opening_ceremony_of_the_2019_Formula-1_Azerbaijan_Grand_Prix_and_final_race_21.jpg>), 2019-04-28
- [Ilham Aliyev watched the opening ceremony of the 2019 Formula-1 Azerbaijan Grand Prix and final race 24.jpg](<https://commons.wikimedia.org/wiki/File:Ilham_Aliyev_watched_the_opening_ceremony_of_the_2019_Formula-1_Azerbaijan_Grand_Prix_and_final_race_24.jpg>), 2019-04-28
- [Ilham Aliyev watched the opening ceremony of the 2019 Formula-1 Azerbaijan Grand Prix and final race 25.jpg](<https://commons.wikimedia.org/wiki/File:Ilham_Aliyev_watched_the_opening_ceremony_of_the_2019_Formula-1_Azerbaijan_Grand_Prix_and_final_race_25.jpg>), 2019-04-28
- [Ilham Aliyev watched the opening ceremony of the 2019 Formula-1 Azerbaijan Grand Prix and final race 28.jpg](<https://commons.wikimedia.org/wiki/File:Ilham_Aliyev_watched_the_opening_ceremony_of_the_2019_Formula-1_Azerbaijan_Grand_Prix_and_final_race_28.jpg>), 2019-04-28
- [Ilham Aliyev watched the opening ceremony of the 2019 Formula-1 Azerbaijan Grand Prix and final race 29.jpg](<https://commons.wikimedia.org/wiki/File:Ilham_Aliyev_watched_the_opening_ceremony_of_the_2019_Formula-1_Azerbaijan_Grand_Prix_and_final_race_29.jpg>), 2019-04-28
- [Ilham Aliyev watched the opening ceremony of the 2019 Formula-1 Azerbaijan Grand Prix and final race 30.jpg](<https://commons.wikimedia.org/wiki/File:Ilham_Aliyev_watched_the_opening_ceremony_of_the_2019_Formula-1_Azerbaijan_Grand_Prix_and_final_race_30.jpg>), 2019-04-28
- [Ilham Aliyev watched the opening ceremony of the 2019 Formula-1 Azerbaijan Grand Prix and final race 31.jpg](<https://commons.wikimedia.org/wiki/File:Ilham_Aliyev_watched_the_opening_ceremony_of_the_2019_Formula-1_Azerbaijan_Grand_Prix_and_final_race_31.jpg>), 2019-04-28

## 158 · Monaco · S

Circuit de Monaco, Wikimedia Commons (barreras, fachadas y aceras).

- [Circuit de Monaco, April 1, 2018 SkySat.jpg](<https://commons.wikimedia.org/wiki/File:Circuit_de_Monaco,_April_1,_2018_SkySat.jpg>), 2018-04-01
- [Circuit de Monaco, April 1, 2018 SkySat (cropped).jpg](<https://commons.wikimedia.org/wiki/File:Circuit_de_Monaco,_April_1,_2018_SkySat_(cropped).jpg>), 2018-04-01
- [Circuit de Monaco - Sortie du virage du Tabac (54783935639).jpg](<https://commons.wikimedia.org/wiki/File:Circuit_de_Monaco_-_Sortie_du_virage_du_Tabac_(54783935639).jpg>), 2022-05-23
- [Circuit de Monaco 1986.png](<https://commons.wikimedia.org/wiki/File:Circuit_de_Monaco_1986.png>), 2010-05-12
- [Circuit de Monaco 2004-2014.png](<https://commons.wikimedia.org/wiki/File:Circuit_de_Monaco_2004-2014.png>), 2020-01-19
- [Liebherr Kran Monaco IMG 1195.jpg](<https://commons.wikimedia.org/wiki/File:Liebherr_Kran_Monaco_IMG_1195.jpg>), 2019-06-02
- [Pit Lane Monaco IMG 1194.jpg](<https://commons.wikimedia.org/wiki/File:Pit_Lane_Monaco_IMG_1194.jpg>), 2019-06-02
- [Rond-Point du Portier Monaco IMG 1147.jpg](<https://commons.wikimedia.org/wiki/File:Rond-Point_du_Portier_Monaco_IMG_1147.jpg>), 2019-06-02
- [Rond-Point du Portier Monaco IMG 1231.jpg](<https://commons.wikimedia.org/wiki/File:Rond-Point_du_Portier_Monaco_IMG_1231.jpg>), 2019-06-02
- [Start-Ziel Monaco IMG 1193.jpg](<https://commons.wikimedia.org/wiki/File:Start-Ziel_Monaco_IMG_1193.jpg>), 2019-06-02
- [Start-Ziel Monaco IMG 1198.jpg](<https://commons.wikimedia.org/wiki/File:Start-Ziel_Monaco_IMG_1198.jpg>), 2019-06-02
- [Start-Ziel Monaco IMG 1200.jpg](<https://commons.wikimedia.org/wiki/File:Start-Ziel_Monaco_IMG_1200.jpg>), 2019-06-02

## 159 · Jeddah · V

Imagen de satelite del circuito, Wikimedia Commons (pintura de escapatorias).

- [Jeddah.circuit.jpg](<https://commons.wikimedia.org/wiki/File:Jeddah.circuit.jpg>), 2021-03-18
- [Jeddah Corniche Circuit 2022.png](<https://commons.wikimedia.org/wiki/File:Jeddah_Corniche_Circuit_2022.png>), 2022-08-20
- [Jeddah Corniche Circuit viewed from above.png](<https://commons.wikimedia.org/wiki/File:Jeddah_Corniche_Circuit_viewed_from_above.png>), 2026-06-10
- [Jeddah Corniche FE.png](<https://commons.wikimedia.org/wiki/File:Jeddah_Corniche_FE.png>), 2025-05-14
- [Jeddah FE.png](<https://commons.wikimedia.org/wiki/File:Jeddah_FE.png>), 2025-01-06
- [Jeddah Formula E Layout.png](<https://commons.wikimedia.org/wiki/File:Jeddah_Formula_E_Layout.png>), 2024-12-03
- [Saudi Arabia F1 GP (2024-03-09-06-37-08 UMBRA-05).tiff](<https://commons.wikimedia.org/wiki/File:Saudi_Arabia_F1_GP_(2024-03-09-06-37-08_UMBRA-05).tiff>), Taken on 9
- [Saudi Arabian Grand Prix-2021.png](<https://commons.wikimedia.org/wiki/File:Saudi_Arabian_Grand_Prix-2021.png>), 2021-12-19

## 160 · Las Vegas · NV

Sin referencia fotográfica utilizable. Muros, escapatorias y luces estimados.


## 161 · Melbourne · NV

Sin referencia fotográfica utilizable. Muros, escapatorias y luces estimados.



## 155 · Singapore · S

Marina Bay Street Circuit, Wikimedia Commons (pintura verde, pianos rojiblancos, torres de luz).

- [1 - F1 Stand Area 2.JPG](<https://commons.wikimedia.org/wiki/File:1_-_F1_Stand_Area_2.JPG>), 2008-08-12
- [1 - F1 Track Turn 22.JPG](<https://commons.wikimedia.org/wiki/File:1_-_F1_Track_Turn_22.JPG>), 2008-08-12
- [Chicane Kerbs Singapore GP.jpg](<https://commons.wikimedia.org/wiki/File:Chicane_Kerbs_Singapore_GP.jpg>), 2008-09-28
- [Digiflag at marina bay circuit turn 9.JPG](<https://commons.wikimedia.org/wiki/File:Digiflag_at_marina_bay_circuit_turn_9.JPG>), 2008-09-26
- [Esplanade Drive with Marina Bay Sands - panoramio.jpg](<https://commons.wikimedia.org/wiki/File:Esplanade_Drive_with_Marina_Bay_Sands_-_panoramio.jpg>), Taken on 2
- [Esplanade Drive with Singapore Skyline - panoramio.jpg](<https://commons.wikimedia.org/wiki/File:Esplanade_Drive_with_Singapore_Skyline_-_panoramio.jpg>), Taken on 2
- [F1 Singapore last corner.jpg](<https://commons.wikimedia.org/wiki/File:F1_Singapore_last_corner.jpg>), 2008-09-24
- [Ferrari garage at marina bay street circuit 2008.JPG](<https://commons.wikimedia.org/wiki/File:Ferrari_garage_at_marina_bay_street_circuit_2008.JPG>), 2008-09-28
- [Leong IMG 1030 (7181077172).jpg](<https://commons.wikimedia.org/wiki/File:Leong_IMG_1030_(7181077172).jpg>), 2011-07-27
- [Marina Bay Sands - panoramio (6).jpg](<https://commons.wikimedia.org/wiki/File:Marina_Bay_Sands_-_panoramio_(6).jpg>), 5 November
- [Marina Bay Singapore, route of F1 Grand Prix (3365973781).jpg](<https://commons.wikimedia.org/wiki/File:Marina_Bay_Singapore,_route_of_F1_Grand_Prix_(3365973781).jpg>), 2009-03-15
- [Marina Bay Street Circuit Grand Stand.JPG](<https://commons.wikimedia.org/wiki/File:Marina_Bay_Street_Circuit_Grand_Stand.JPG>), 2012-02-22

## 151 · Long Beach · S

Grand Prix of Long Beach, Wikimedia Commons (muro claro, pianos rojiblancos, neumaticos).

- [2012 Grand Prix of Long Beach P1020041 (6935705814).jpg](<https://commons.wikimedia.org/wiki/File:2012_Grand_Prix_of_Long_Beach_P1020041_(6935705814).jpg>), 2012-04-13
- [2026 Acura Grand Prix of Long Beach (Arrow McLaren).jpg](<https://commons.wikimedia.org/wiki/File:2026_Acura_Grand_Prix_of_Long_Beach_(Arrow_McLaren).jpg>), 2026-04-17
- [2026 Acura Grand Prix of Long Beach (Lexus RC F GT3).jpg](<https://commons.wikimedia.org/wiki/File:2026_Acura_Grand_Prix_of_Long_Beach_(Lexus_RC_F_GT3).jpg>), 2026-04-17
- [Acura NSX Grand Prix of Long Beach 2023.jpg](<https://commons.wikimedia.org/wiki/File:Acura_NSX_Grand_Prix_of_Long_Beach_2023.jpg>), 2023-02-26
- [Choura Events Large Rental Tent Built on Top of Hotel in Long Beach during the Acura Grand Prix of Long Beach.jpg](<https://commons.wikimedia.org/wiki/File:Choura_Events_Large_Rental_Tent_Built_on_Top_of_Hotel_in_Long_Beach_during_the_Acura_Grand_Prix_of_Long_Beach.jpg>), 2023-04-16
- [Grand Prix of Long Beach 2009.jpg](<https://commons.wikimedia.org/wiki/File:Grand_Prix_of_Long_Beach_2009.jpg>), 2009-04-19
- [Lexus LFA Long Beach Grand Prix Official Pace Car.jpg](<https://commons.wikimedia.org/wiki/File:Lexus_LFA_Long_Beach_Grand_Prix_Official_Pace_Car.jpg>), 2011-04-16
- [Long Beach Grand Prix 2014 - Day 3 (13923835254).jpg](<https://commons.wikimedia.org/wiki/File:Long_Beach_Grand_Prix_2014_-_Day_3_(13923835254).jpg>), 2014-04-13
- [Marcus Armstrong at Grand Prix of Long Beach 2024 (53672352806).jpg](<https://commons.wikimedia.org/wiki/File:Marcus_Armstrong_at_Grand_Prix_of_Long_Beach_2024_(53672352806).jpg>), 2024-04-21
- [Marcus Ericsson at Grand Prix of Long Beach 2024 (53671472082).jpg](<https://commons.wikimedia.org/wiki/File:Marcus_Ericsson_at_Grand_Prix_of_Long_Beach_2024_(53671472082).jpg>), 2024-04-21
- [Mark Smith Long Beach Grand Prix 1993 Indy car race CART.jpg](<https://commons.wikimedia.org/wiki/File:Mark_Smith_Long_Beach_Grand_Prix_1993_Indy_car_race_CART.jpg>), 1993
- [Nolan Siegal at Grand Prix of Long Beach 2024 (53672344236).jpg](<https://commons.wikimedia.org/wiki/File:Nolan_Siegal_at_Grand_Prix_of_Long_Beach_2024_(53672344236).jpg>), 2024-04-21

## 7 · Miami · V

Miami Grand Prix 2022, Wikimedia Commons (franja turquesa junto al muro, pianos azules y blancos).

- [Circuito Internacional de Miami.jnp.jpg](<https://commons.wikimedia.org/wiki/File:Circuito_Internacional_de_Miami.jnp.jpg>), 2023-01-19
- [Start of the Porsche Sprint Challenge North America at the F1 Miami GP - 2022.jpg](<https://commons.wikimedia.org/wiki/File:Start_of_the_Porsche_Sprint_Challenge_North_America_at_the_F1_Miami_GP_-_2022.jpg>), 2022-05-07
- [2022 Miami GP - Red Bull RB18 of Sergio Pérez.jpg](<https://commons.wikimedia.org/wiki/File:2022_Miami_GP_-_Red_Bull_RB18_of_Sergio_P%C3%A9rez.jpg>), 2022-05-07
- [2022 Miami Grand Prix.jpg](<https://commons.wikimedia.org/wiki/File:2022_Miami_Grand_Prix.jpg>), 2026-05-04

## 153 · Madrid · NV

Sin referencia fotográfica utilizable. Muros, escapatorias y luces estimados.


## 4 · Coronado · NV

Sin referencia fotográfica utilizable. Muros, escapatorias y luces estimados.


## 5 · St Pete · S

Grand Prix of St. Petersburg 2012 y 2016, Wikimedia Commons (muro rojo, pianos rojiblancos, filas de neumaticos, palmeras).

- [2012 Honda Grand Prix of St. Petersburg Progress Energy Corners.jpg](<https://commons.wikimedia.org/wiki/File:2012_Honda_Grand_Prix_of_St._Petersburg_Progress_Energy_Corners.jpg>), 2012-03-22
- [Firestone Grand Prix of St. Petersburg 160313-F-GH858-086.jpg](<https://commons.wikimedia.org/wiki/File:Firestone_Grand_Prix_of_St._Petersburg_160313-F-GH858-086.jpg>), 2016-03-13
- [TurnTen.jpg](<https://commons.wikimedia.org/wiki/File:TurnTen.jpg>), Photo by R

## 6 · Adelaide · NV

Sin referencia fotográfica utilizable. Muros, escapatorias y luces estimados.


## 47 · Chicago · NV

Sin referencia fotográfica utilizable. Muros, escapatorias y luces estimados.


## 82 · Detroit · NV

Sin referencia fotográfica utilizable. Muros, escapatorias y luces estimados.


## Trazados y terreno de las sedes 158–161

- Eje: [bacinger/f1-circuits](https://github.com/bacinger/f1-circuits) y, en Las Vegas, OpenTrackData.
- Elevación: Mapterhorn. Edificios y contexto: Overture Maps y OpenFreeMap/OpenStreetMap.
- Ortofotos: IGN BD ORTHO (Mónaco) y USGS/NAIP (Las Vegas). El resto usa Sentinel-2, que no resuelve pintura.
- Valencia queda fuera: el eje disponible es el Ricardo Tormo, no el circuito del puerto.
