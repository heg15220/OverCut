/** RF-3D-03 §7.2. Periodic survey loop on a north-up pixel board whose
 * bounds are EPSG:3857. Pixel positions refer to edges of the recut.
 * For metric inner and outer edge pairs use throughEdges instead.
 */
import {closedCurve} from './corridor.mjs';

export function surveyLoop(anchors,[x,y,u,v],imageWidth) {
  return closedCurve(anchors,6).map(([px,py])=>{
    const lon=(x+(u-x)*px/imageWidth)/6378137;
    const lat=Math.atan(Math.sinh((v-(v-y)*py/imageWidth)/6378137));
    return [lon,lat].map(q=>Number((q*180/Math.PI).toFixed(7)));
  });
}
