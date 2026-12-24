# Metodología

Cómo se obtuvo cada dato, qué es medición y qué es interpretación. [English summary](#english-summary) al final.

## 1. Trazo y estaciones

El eje sale de siete relaciones de OpenStreetMap, 16306076 a 16306082. `pipeline/01_route.py` arma un grafo con las vías reales y toma el camino más corto que pasa, en orden, por las estaciones de cada tramo. Ninguna geometría se dibujó a mano.

| Tramo | Eje medido en OSM (km) | Longitud oficial (km) |
|---|---:|---:|
| 1 · Palenque a Escárcega | 226.2 | 226 |
| 2 · Escárcega a Calkiní | 240.9 | 234 |
| 3 · Calkiní a Izamal | 142.5 | 159 |
| 4 · Izamal a Cancún | 245.6 | 239 |
| 5 · Cancún a Tulum | 112.0 | 111 |
| 6 · Tulum a Chetumal | 252.6 | 255.8 |
| 7 · Chetumal a Escárcega | 273.5 | 254.5 |
| **Total** | **1,493.4** | **1,554** |

Las cifras no coinciden por dos motivos. El eje no suma laderos, patios ni segundas vías, y los límites entre tramos no siempre caen en la misma estación. Las longitudes oficiales por tramo tampoco suman 1,554 km: provienen de documentos de fechas distintas.

La cuenta oficial es de 34 puntos de servicio: 20 estaciones y 14 paraderos.

## 2. Fechas y etapas de obra

La línea de tiempo muestra cinco etapas por kilómetro: trazo, desmonte, terraplén o viaducto, vía y operación.

- **Apertura**: documentada. Procede de comunicados y prensa fechada.
- **Desmonte**: año en que Hansen detecta más pérdida arbórea en ese kilómetro, a 60 m o menos del eje. Sin señal clara, se usa una ventana editorial por tramo. **El momento dentro del año es ilustrativo**: Hansen solo informa el año. La fecha se ajusta para no salir de la ventana del tramo ni rebasar la apertura.
- **Terraplén y vía**: **interpolados** al 32% y al 68% del lapso entre desmonte y apertura.

Las etapas intermedias son una ayuda visual, no un registro de obra. El kilometraje por etapa que aparece junto a la línea de tiempo hereda esa limitación.

## 3. Imágenes satelitales

### Esri World Imagery Wayback: capturas únicas

Wayback publica **versiones**, no capturas. Entre el 20 de febrero de 2014 y el 17 de diciembre de 2026 hay 200, y la mayoría repite en cada lugar la misma foto. Elegir dos versiones distintas puede mostrar dos veces la misma imagen.

`pipeline/05_wayback.py` revisa el catálogo completo en diez sitios y deja una entrada por toma satelital:

1. Recorre las 200 versiones en la tesela central, nivel 17. El índice de teselas de Esri indica en qué versión cambió cada una.
2. Lee la fecha de adquisición, `SRC_DATE2`, en los metadatos de cada versión con tesela propia. La contrasta con los metadatos de la última versión que conserva esa tesela.
3. Agrupa por fecha de adquisición. Una foto que Esri volvió a procesar cuenta una sola vez.
4. Compara los píxeles de todas las parejas con fechas distintas, para confirmar que son imágenes distintas.
5. De cada toma usa la versión con más detalle y mejor cobertura. Limita el acercamiento al nivel donde la fecha sigue siendo la misma y descarga las teselas del encuadre para comprobar que existen y no están vacías.

| Sitio | Capturas únicas | Desde 2014 | Primera | Última |
|---|---:|---:|---|---|
| Tramo 5 Sur | 11 | 9 | 2010-04-11 | 2025-08-08 |
| Aeropuerto de Tulum | 6 | 4 | 2010-12-03 | 2026-02-07 |
| Estación Cancún Aeropuerto | 13 | 11 | 2010-06-02 | 2025-10-18 |
| Puente Boca del Cerro | 7 | 5 | 2012-07-16 | 2024-02-10 |
| Estación Palenque | 6 | 5 | 2012-04-04 | 2025-03-09 |
| Estación Mérida Teya | 12 | 10 | 2010-03-14 | 2025-09-15 |
| Xpujil, Tramo 7 | 7 | 6 | 2011-10-30 | 2024-02-07 |
| Conhuás, Calakmul, Tramo 7 | 5 | 4 | 2012-03-03 | 2024-02-07 |
| Estación Bacalar | 8 | 6 | 2008-04-25 | 2025-05-12 |
| Estación Edzná | 10 | 8 | 2010-11-08 | 2026-01-06 |
| **Total** | **85** | **68** | | |

Las tomas anteriores a 2014 están en el catálogo porque Esri las publicaba en 2014 o después. El comparador abre con la primera captura desde 2014, siempre previa a la obra, y la más reciente.

**Límites**

- La lista vale para el punto central de cada sitio. En los bordes del encuadre puede verse otra toma: por ejemplo, la del 8 de agosto de 2025 cubre el 76% del encuadre en el Tramo 5 Sur. Al alejarse del punto, el comparador vuelve a consultar la fecha y avisa si es otra.
- Dos versiones de 2019 declaran dos fechas para el mismo punto, sin decir cuál se ve. Son ocho casos en siete sitios. Se resolvieron comparando píxeles: si la imagen coincide con una toma ya identificada (correlación mayor a 0.8) es esa; si no, es la otra. El umbral se fijó después de ver los resultados. Todos los casos quedaron por debajo de 0.63 o por encima de 0.92, así que cualquier valor intermedio da la misma lista.
- La versión del 20 de febrero de 2014 se descartó en Tramo 5 Sur y Tulum: su imagen no corresponde a la fecha que declara.
- En Tramo 5 Sur, Xpujil y Conhuás el punto se eligió sobre el eje de la vía, donde hay más capturas. No coincide con el centro del recuadro de Sentinel-2.
- En Boca del Cerro, Xpujil y Conhuás no hay capturas posteriores a febrero de 2024. En Tulum no hay ninguna entre abril de 2019 y febrero de 2026, así que la construcción del aeropuerto no aparece.
- Varias tomas tienen nubes. No se excluyen.

En el resto del mapa el comparador ofrece 14 versiones publicadas y consulta la fecha de captura en el centro de la vista. Si los metadatos dan dos fechas, muestra ambas. La reconstrucción 3D se oculta al comparar capturas o mosaicos, para no tapar la imagen.

### Mosaicos anuales Sentinel-2 cloudless

El modo «Península anual» usa los mosaicos sin nubes de EOX, a 10 m por píxel. `pipeline/06_cloudless.py` prueba cada año con 225 teselas a lo largo del trazo, en cinco niveles de zoom, y solo publica los que pasan todas.

- **Disponibles**: 2016, 2018, 2019, 2020, 2021, 2022, 2023, 2024 y 2025.
- **Omitido, 2017**: el servicio responde, pero las teselas de México están en blanco. No existe mosaico de 2026.
- El mosaico de 2018 combina tomas de 2017 y 2018.
- Cada píxel procede de fechas distintas dentro del año. Sirve para ver cambios de un año a otro, no para fechar una obra. El tono varía entre años por el procesamiento.
- Licencia: CC BY 4.0 para 2016 y CC BY-NC-SA 4.0 de 2018 en adelante. **Estos últimos no permiten uso comercial.**

### Sentinel-2 con NDVI

Diez sitios con tres escenas cada uno. `pipeline/04_sentinel.py` elige la escena con menos nubes **dentro del recuadro**, no en la escena completa.

Para cada fecha se calcula el NDVI mediano a 20 m o menos del eje y en una franja de referencia de 500 a 1,000 m. La referencia separa el efecto de la obra del efecto de la temporada. En la selva del Tramo 5 Sur:

| Fecha | NDVI en el eje | NDVI de referencia |
|---|---:|---:|
| 3 de diciembre de 2019 | 0.957 | 0.952 |
| 1 de mayo de 2023 | 0.126 | 0.762 |
| 30 de enero de 2026 | 0.142 | 0.898 |

Las imágenes tienen ajuste de tono para que se lean bien. El NDVI se calcula con los datos originales. Identificador, enlace y nubosidad de cada escena están en `public/data/satellite_evidence.json`.

## 4. Pérdida de cobertura arbórea

`pipeline/02_corridor.py` cuenta los píxeles de Hansen/UMD v1.13 dentro de franjas de 50, 100, 250 y 1,000 m a cada lado del eje. Un píxel cuenta si tenía 30% o más de dosel en 2000 y registró pérdida.

Pérdida de 2019 a 2025 a 100 m por lado:

| Tramo | 1 | 2 | 3 | 4 | 5 | 6 | 7 | Corredor (unión) |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Hectáreas | 547 | 1,166 | 577 | 659 | 1,081 | 2,084 | 1,841 | 7,860 |

Pérdida de cobertura arbórea mapeada por cualquier causa. No prueba causalidad ni ilegalidad.

**Corrección (2026-12-24):** el total del corredor se corrigió de 7,955 ha a 7,860 ha (1.2% menos) tras deduplicar ~18.2 km de derecho de vía compartido entre los Tramos 6 y 7 (Chetumal, ~15.9 km) y los Tramos 1 y 7 (Escárcega, ~2.3 km). Las cifras por tramo conservan el total individual de cada tramo, por lo que no deben sumarse entre sí para obtener el total del corredor.

**Límites de la medición**

- La pérdida no se atribuye solo al tren. Incluye incendios, agricultura, urbanización y otras obras.
- La franja incluye pérdidas ajenas a la vía y excluye bancos de material y caminos alejados.
- Hansen no distingue selva de plantaciones ni mide la recuperación posterior.
- Desde 2015 el algoritmo detecta mejor la pérdida, así que comparar con años previos exige cautela.

## 5. Cifras que no miden lo mismo

El panel de cobertura arbórea pone tres tipos de cifra lado a lado:

1. **Oficial**: superficie forestal declarada en una manifestación de impacto o autorizada por SEMARNAT.
2. **Independiente**: superficie transformada que CCMSS, SICAMFOR o CartoCrítica identificaron en imágenes.
3. **Propia**: pérdida de dosel dentro de una franja fija.

La diferencia entre ellas no equivale por sí sola a una irregularidad ni a un error. Los periodos y los límites también difieren. Donde no encontramos una cifra pública, el panel dice «sin dato».

Las cifras del INAH por tramo tienen fechas de corte distintas y no deben sumarse. El balance final de marzo de 2026 se cita aparte.

## 6. Áreas protegidas y karst

Los polígonos son los oficiales de CONANP (232 áreas federales, 2026), simplificados para la web. Kilómetros del eje dentro de cada una, con sus límites actuales:

| Área | km |
|---|---:|
| Balam Kú | 51.0 |
| Calakmul | 10.8 |
| Los Petenes | 7.7 |
| Wanha' | 5.0 |
| Cañón del Usumacinta | 4.8 |
| Felipe Carrillo Puerto | 0.8 |

Algunas áreas se decretaron o ampliaron durante la obra. Balam Kú pasó a ser federal en agosto de 2023.

La zona kárstica es una envolvente de los accesos a cuevas y cenotes registrados en OSM. **No representa la extensión real de los sistemas subterráneos.** El sitio no publica coordenadas de cavernas sensibles.

## 7. Modelos 3D

Hay 21 archivos GLB en dos grupos:

- **Doce modelos de detalle** hechos en Blender, en `public/models/blender/`. Se usa la versión ligera de cada uno, de 16 a 28 mil triángulos. Triángulos, peso y suma SHA-256 están en su `manifest.json`.
- **Nueve modelos genéricos** hechos con código en `pipeline/models/`: vía, terraplén, viaducto, pilotes, cabezal, catenaria, estación tipo y puente de 1950.

Cada ficha del sitio repite qué se construyó y qué es interpretación:

| Modelo de detalle | Base | Interpretación |
|---|---|---|
| Tren X'Trapolis, cuatro coches | Fotografías de trenes en servicio | La franja dorada. Mide 98 m; los coches publicados suman unos 102 m |
| Viaducto del Tramo 5 Sur | Trabe cajón, pilas y pilotes, módulo de 80 m | **Cenote ilustrativo**, no una caverna concreta |
| Puente Boca del Cerro | Ubicación y claros de 30, 160 y 30 m | **Arco blanco y doble vía. El puente construido es una armadura metálica verde** |
| Estación Palenque | Plantas y cortes publicados | Jardines, bordes e interiores |
| Estación Tulum | Diseño publicado por Aidia Studio en 2021 | **La estación abierta en 2024 tiene otra planta** |
| Estación Cancún Aeropuerto | Andenes, columnas y extensión de la cubierta | Las dos alas en arco: la cubierta real es un solo plano |
| Estación Mérida Teya | Vestíbulo, celosías, cuatro andenes y siete vías | Arcadas y arco del acceso: el portal real es liso |
| Estación Chichén Itzá | Materiales y volumen general | Todo el edificio. Omite la pasarela de unos 111 m a los andenes |
| El Castillo, Chichén Itzá | Planta y orientación de OSM, 91 peldaños por lado | Cuatro fachadas y almenas completas |
| Templo de las Inscripciones | Nueve cuerpos, 27.2 m | Crestería restituida |
| El Castillo, Tulum | Castillo y acantilado | El Templo del Dios del Viento está a 59 m; en el sitio, a unos 115 m |
| Estructura II, Calakmul | Fotografías aéreas, unos 45 m de altura | Volumen, mascarones y estelas |

Las otras 29 estaciones usan el modelo tipo, orientado a la vía. **No reproducen cada edificio.**

**Cómo se colocan**

- La posición y el rumbo salen de OSM. Palenque, Teya, Tulum, el puente y el viaducto se alinean con la vía. Cancún Aeropuerto y Chichén Itzá se separan del eje, como en el sitio. Los monumentos conservan su orientación real.
- El relieve se nivela bajo cada modelo, salvo en el puente, y vuelve al terreno natural entre 45 y 120 m después. Sin ese ajuste, las celdas de 30 m dejarían edificios hundidos o flotando.
- La rasante de la vía sube o baja cerca de estaciones, puente y viaducto para coincidir con los rieles del modelo.
- En el viaducto, el corte del cenote se apoya sobre el terreno para que se vea por dentro. Por eso la vía pasa ahí a 26 m del suelo, más alta que en la obra, con rampas de 2.4 km. Sobre la caliza del modelo quedan 14 m.
- Del puente Boca del Cerro no se dibujan el cañón, el agua ni la vegetación que trae el archivo: se usan el relieve y la imagen satelital.
- El sol gira en cada modelo para iluminar la fachada principal. No corresponde a una hora concreta.

**Otras convenciones de la escena**

- De lejos, trenes y edificios se dibujan ampliados. Recuperan su escala al acercarse.
- El relieve procede de un modelo global con celdas de unos 30 m. La altura del terraplén es aproximada. Donde la vía corre en corte, el relieve se rebaja junto al eje para que la vía no quede enterrada; el ancho del corte es ilustrativo.
- La posición, la frecuencia y la velocidad de los trenes son simuladas. No reflejan el horario real.

## 8. Precisiones

- El puente ferroviario nuevo de Boca del Cerro es una **armadura metálica**. El arco que aparece en muchas fotografías es el puente de 1950. El modelo 3D del puente nuevo también es un arco: es una interpretación de diseño y no reproduce la armadura.
- Al 22 de diciembre de 2026 el transporte de carga no opera. Su inicio se reprogramó para enero de 2027.
- Varios documentos oficiales se consultaron en copias alojadas por terceros. `SOURCES.md` lo indica en cada caso.

## English summary

- **Alignment**: shortest path over real OpenStreetMap tracks through each section's stations. The measured axis is 1,493.4 km against an official 1,554 km, because sidings, yards and second tracks are excluded.
- **Dates**: opening dates are documented. Clearing dates come from the Hansen loss peak, or from an editorial window where the signal is unclear. The position within the year is illustrative. Embankment and track stages are interpolated and serve only as a visual aid.
- **Imagery**: Esri Wayback publishes releases, not captures. All 200 releases from 2014 to 2026 were checked at ten sites, leaving 85 distinct images dated by acquisition (`SRC_DATE2`), 68 of them taken since 2014. Lists hold for each site's central point; away from it the comparator looks the date up again. Yearly EOX Sentinel-2 cloudless mosaics cover 2016 and 2018 to 2025. 2017 is omitted because its tiles over Mexico are blank. Mosaics from 2018 on are CC BY-NC-SA. Individual Sentinel-2 scenes were chosen for low cloud inside each frame, and NDVI is compared against a reference band 500 to 1,000 m away.
- **Tree-cover loss**: Hansen/UMD v1.13, canopy of 30% or more, inside fixed bands. Deduplicated corridor union: 7,860 ha within 100 m of each side from 2019 to 2025 (correction 2026-12-24: updated from 7,955 ha after deduplicating ~18.2 km of shared right of way between Sections 6 and 7 near Chetumal and Sections 1 and 7 near Escárcega). Mapped tree-cover loss from any cause. Not proof of causation or illegality.
- **Comparing figures**: official, independent and own figures measure different things over different periods. A gap between them is not by itself evidence of wrongdoing or error.
- **Models**: twelve detailed Blender models plus nine generic ones. 29 of the 34 stations use one generic model. Several detailed models are interpretations. The new Boca del Cerro bridge is shown as a white double-track arch, but the built bridge is a green steel truss. Tulum station shows the 2021 design by Aidia Studio, not the station that opened in 2024. The Chichén Itzá station is an architectural interpretation. The cenote under the viaduct is illustrative and stands above ground, so the track there is higher than in reality. Terrain is levelled under each model except the bridge and lowered where the track runs in a cutting, and the sun turns to light each main facade. The karst overlay is an envelope of mapped entrances, not the true extent of the caves. Train positions and speeds are simulated.
