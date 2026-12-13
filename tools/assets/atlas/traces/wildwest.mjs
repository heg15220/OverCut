/** RF-3D-03 §7.2. The OSM way west of the paddock is not the championship
 * course. Survey of the eastern grandstand loop on USDA NAIP 2017.
 * Measurements (pixels) on the 880 × 380 crop at (2100,1650) of the
 * 4096-square WMS-compatible mosaic in EPSG:3857. Counterclockwise with
 * the high eastern hairpin opening to the middle straight. */
import {surveyLoop} from './survey-oval.mjs';
const bbox=[-13319763.082617963,4795789.7461751755,-13316008.332119208,4799559.551137531];
// Re-centred the three approaches against the shoulders measured in the
// 2018 3DEP ground returns. Half-pixel readings represent interpolation,
// not the accuracy of this temporary dirt course.
const stations=[
  [486,276.5],[556,279],[627,285],[685,289],[728,294],[752,295],
  [764,293],[775,287],[782,279],[784,268],[781,256.5],[774,248],
  [763,243.5],[747,241.5],[696,239.5],[639,235],[587,233],[525,230.5],
  [456,225],[417,224],[398,222],[385,217],[378,209],[376,201],
  [378,192],[385,185],[394,180],[407,177],[430,177],[481,179],
  [518,179],[540,177],[557,171],[571,161],[581,148],[586,132],
  [586,113],[580,95],[570,82],[555,73],[536,69],[511,69],
  [466,78],[424,88],[356.5,103.5],[276.5,123],[213.5,136.5],[165.5,148.5],
  [132.5,158.5],[112,169],[99,179],[93,190.5],[91,203],[92.5,217],
  [100,232],[112,243],[126,249],[145,252.5],[169,255],[218,257],
  [291,260.5],[361,265.5],[424,271]
];
export const ground='https://usgs-lidar-public.s3.us-west-2.amazonaws.com/USGS_LPC_NV_Reno_Carson_QL2_2017_LAS_2018/ept.json';
export function wildwest(){
  return surveyLoop(stations.map(([x,z])=>[x+2100,z+1650]),bbox,4096);
}
export const flights=['nv_m_3911927_se_11_1_20170730_20171128','nv_m_3911928_sw_11_1_20170620_20171128'];
