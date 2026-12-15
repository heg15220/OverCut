/**
 * RF-3D-01, RNF-03. Reproducible image measurements for the V10 catalogue.
 * Camera coordinates in image pixels, all car dimensions in mm. Never add a
 * regulation maximum in place of an unknown measurement.
 */
const q=(field,mm)=>Math.round(mm/(field.startsWith('wing')?10:5))*(field.startsWith('wing')?10:5);

export function localSpan({px,mm,trace},key) {
  const [a,b,lens]=trace[key];
  return q(key,Math.abs(b-a)*mm/Math.abs(px[1]-px[0])/(1+lens/1000));
}

/**
 * Axle gauge independent of body width, tread width and wing span. In each
 * row [centre x, crown y, contact y] mark the tyre, not the visible wheel
 * face. A null contact is permitted for one obscured patch. In that case
 * only the exposed tyre sets the scale, using the other crown for roll.
 * The opposite axle's midpoint gives a first-order yaw correction against
 * a separately determined wheelbase. The baseline uses no track estimate.
 * See README.md for limits on oblique views and the tolerance convention.
 */
export function trackGauge({left,right,other,diameter,wheelbase,rim}) {
  const [a,h,b]=left, [c,k,d]=right;
  const heights=[b===null?null:b-h,d===null?null:d-k].filter(v=>v!==null);
  if(!heights.length || heights.some(v=>!Number.isFinite(v)||v<=0) ||
     c<=a || diameter<=0 || wheelbase<=0)
    throw Error('Unresolved wheel gauge');
  const scale=diameter*heights.length/heights.reduce((s,n)=>s+n,0);
  const dy=b===null||d===null?k-h:(k+d-h-b)*.5;
  // When the second axle is out of shot use the minor and major axes
  // of the nearest circular rim. Applicable only on a straight wheel.
  const sine=rim?rim[0]/rim[1]:other===null?0:((a+c)*.5-other)*scale/wheelbase;
  if(!Number.isFinite(sine)||Math.abs(sine)>.72)
    throw Error('Axle foreshortening is too large');
  return Math.round(Math.hypot(c-a,dy)*scale/Math.sqrt(1-sine*sine)/10)*10;
}

/**
 * Estimate longitudinal change in perspective scale in a near-frontal view.
 * Both track widths are measured through the estimated tread centres. Using
 * wheel silhouettes would introduce the projected diameters when yawed.
 * This is a pinhole approximation, with larger uncertainties for steer,
 * elevated cameras, lens distortion, cropping and off-axis views.
 */
export function axleSpan({marks,datum,centre,trace},key) {
  const [fl,fr,fy,rl,rr,ry]=marks;
  const [front,rear,wb,diamF,diamR]=datum;
  const [a,b,dist,z]=trace[key];
  const sf=front/(fr-fl), sr=rear/(rr-rl);
  const sine=((fy-centre)*sf-(ry-centre)*sr)/wb;
  if (!Number.isFinite(sine)||Math.abs(sine)>=.85||sf<=0||sr<=0)
    throw Error('Unresolved axle marks');
  const tangent=sine/Math.sqrt(1-sine*sine);
  const delta=(sr-sf)/(wb+tangent*(diamF-diamR)*.5);
  const atFront=key==='wingF';
  const base=atFront?sf:sr;
  const rise=(atFront?diamF:diamR)*.5-z;
  const scale=base+delta*((atFront?-1:1)*dist+rise*tangent);
  return q(key,(b-a)*scale);
}
