// RF-3D-01/03. Each provider serves orthorectified, north-up geographic imagery.
// See README for licenses and source credits. Keep venue overrides explicit.
export const sources = [
  {ids:[9],source:"INEGI – Mapa Base Ortofoto",
    url:"https://gaiamapas2.inegi.org.mx/mdmCache/service/wms?",wmsTile:"MapaBaseOrtofoto",zoom:17,minZoom:15},
  {ids:[93],source:"AgEA – Ortofoto 2024 Lombardia",
    url:"https://geoportale.agea.gov.it/image/rest/services/AgEA/Ortofoto_AgEA_2024/ImageServer/WMTS/tile/1.0.0/AgEA_Ortofoto_AgEA_2024/default/GoogleMapsCompatible/{z}/{y}/{x}",zoom:17},
  {ids:[53],source:"Lechner Knowledge Center – Orthoimagery 2025, 2.5 m",composite:true},
  {ids:[75],source:"NSW Spatial Services – Bathurst ADS Towns 2022",
    url:"https://maps.six.nsw.gov.au/arcgis/rest/services/public/NSW_Imagery/MapServer/export",
    coverage:"https://maps.six.nsw.gov.au/arcgis/rest/services/public/NSW_Imagery_Dates/MapServer/0/query",
    arcgis:true,square:true,max:4096},
  {ids:[24],source:"Regione Toscana – Ortofoto 2021 RGB",url:"https://www502.regione.toscana.it/ows_ofc/com.rt.wms.RTmap/wms?map=owsofc_rt",layer:"rt_ofc.5k21.32bit",max:4096},
  {ids:[23],source:"Regione Emilia-Romagna – Ortofoto RER 2023–2024",url:"https://servizigis.regione.emilia-romagna.it/wms/rer2023_24_rgb",layer:"RER2023_24_RGB",square:true},
  {ids:[72],source:"Regione Emilia-Romagna – Ortofoto RER 2022 / 2023–2024",url:"https://servizigis.regione.emilia-romagna.it/wms/rer2022_rgb",layer:"RER2022_RGB",square:true,format:"image/png32",params:{TRANSPARENT:"TRUE"},
    underlay:{url:"https://servizigis.regione.emilia-romagna.it/wms/rer2023_24_rgb",layer:"RER2023_24_RGB"}},
  {ids:[45],source:"Scottish Government Phase 5 LiDAR intensity / ESA WorldCover Sentinel-2 2021",composite:true},
  {ids:[116],source:"USGS Landsat 7 ETM+ 2002-12-01",composite:true},
  {ids:[16,17,66,78,99,100,118,122],source:"Environment Agency 1 m LiDAR intensity / ESA WorldCover Sentinel-2 2021",composite:true},
  {ids:[95],source:"GeoSampa – PMSP, Ortofoto 2020 RGB (CC BY-SA 4.0)",url:"https://raster.geosampa.prefeitura.sp.gov.br/geoserver/geoportal/wms",layer:"ORTO_RGB_2020",params:{CRS:"EPSG:900913"}},
  {ids:[143],source:"© Digitaal Vlaanderen, Orthofotomozaïek winter meest recent",url:"https://geo.api.vlaanderen.be/OMWRGBMRVL/wms",layer:"Ortho",max:2048,square:true},
  {ids:[21],source:"Direção-Geral do Território – Ortofotomapas 2025",url:"https://cartografia.dgterritorio.gov.pt/wms/ortos2025",layer:"Ortos2025-RGB"},
  {ids:[107],source:"Contains information licensed under the Open Government Licence – Ontario, imagery 2018–2022",url:"https://ws.geoservices.lrc.gov.on.ca/arcgis5/services/AerialImagery/GEO_Imagery_Data_Service_2018to2022/ImageServer/WMSServer/",layer:"GEO_Imagery_Data_Service_2018to2022:None"},
  {ids:[60],source:"Land Steiermark – Orthophotos 2022–2024",url:"https://gis.stmk.gv.at/image/services/OGD_DOP/Flug_2022_2024_RGB/ImageServer/WMSServer",layer:"Flug_2022_2024_RGB",square:true},
  {ids:[38],source:"Virtual Shizuoka 2019 LP – orthophotography 20 cm",composite:true},
  {ids:[98],source:"CanElevation LiDAR RGB 2023–2024, Sentinel-2 inset",composite:true},
  {ids:[73,106,110,124],source:"Geospatial Information Authority of Japan (GSI) – Seamless photo",url:"https://cyberjapandata.gsi.go.jp/xyz/seamlessphoto/{z}/{x}/{y}.jpg",zoom:17},
];

export function isReviewedSource(id, source) {
  return sources.some(entry => entry.ids.includes(id) && entry.source === source);
}
