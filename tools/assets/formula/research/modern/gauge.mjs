/**
 * RF-3D-01/02/04/05/06 and RNF-02/03/04, SRS §7.2.
 *
 * Only the stored pixel stations are needed to audit the dimensions offline.
 * Grid review requires the user's private reference cache, never bundled in GLB.
 * node gauge.mjs grid fw48 side 1200 270 530
 * node gauge.mjs audit 2026
 */
import {createHash} from 'node:crypto';
import {readFileSync as read, existsSync, mkdirSync} from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';

const root=import.meta.dirname;
const cache=path.resolve(root,'../../../.cache/formula');
const field=path.join(cache,'modern-qa');
const json=file=>JSON.parse(read(path.resolve(root,file),'utf8'));
export const entries=json('../../catalog.json').filter(c=>c.year>=2010&&!c.existing);
export const data=key=>json(key.slice(0,4)+'.json')[key];
export const sheet=year=>'dimensions/'+year+'.json';
export const records=year=>existsSync(path.join(root,sheet(year)))?json(sheet(year)):{};
export function record(tag) {
    const choices=entries.filter(c=>c.id===tag||c.id.endsWith('-'+tag));
    if(choices.length!==1) throw Error('Provide one new chassis: '+tag);
    return choices[0];
}
const urlIndex=(r,url)=>r.sources.includes(url)?r.sources.indexOf(url):r.sources.push(url)-1;
const mm=x=>Math.round(x/5)*5;
const length=([x,y],[u,v])=>Math.hypot(u-x,v-y);

export function reference(id,view) {
    const refs=data(id).sources.filter(q=>q.image);
    const ref=/^\d{1,2}$/.test(String(view))?refs[Number(view)-1]:
        refs.find(q=>q.sha256.startsWith(view)||q.views.includes(view));
    assert(ref,'Missing '+view+' for '+id);
    return ref;
}

export function linkAnchor(id,r,view,points) {
    const ref=reference(id,view);
    return {sha256Prefix:ref.sha256.slice(0,16),source:urlIndex(r,ref.url),...points};
}

// Two distinct camera fits to the same launch body. Coordinate system of
// the mesh, in mm: transverse, forward from the rear axle, up from the road.
// The gap is a check on the agreement of the rays, not a machining tolerance.
// In particular a tiny gap cannot remove systematic errors in both cameras.
export function pairStation(row,key) {
    const views=row.pairGuide.cameras;
    assert.equal(views.length,2);
    const [u,v]=views.map(({anchor,shift,height,perspective,matrix})=>{
        const chart=row.anchors[anchor], [x,y]=chart[key];
        const a=(x/chart.width-.5+shift[0])/perspective;
        const b=(.5*height+shift[1]-y/chart.width)/perspective;
        return matrix.map(([i,j,k])=>i*a+j*b-k);
    });
    const [a,b]=views.map(x=>x.eye);
    const dot=(u,v)=>u.reduce((n,x,i)=>n+x*v[i],0);
    const diff=b.map((x,i)=>x-a[i]);
    const p=dot(u,u),q=dot(v,v),t=dot(u,v),det=p*q-t*t;
    assert(det>.04,'camera directions too similar');
    const first=(dot(u,diff)*q-t*dot(v,diff))/det;
    const second=(dot(u,diff)*t-dot(v,diff)*p)/det;
    assert(first>0&&second>0,'landmark behind a camera');
    const pos=a.map((x,i)=>(x+b[i]+first*u[i]+second*v[i])*.5);
    const gap=Math.hypot(...diff.map((x,i)=>x+second*v[i]-first*u[i]));
    return [...pos,gap].map(x=>Math.round(x*1000));
}

// On the independent overhead view the diameter is measured parallel to
// the centreline. When the wheels are steered use the rear axle alone.
export function overhead(row) {
    const p=row.anchors.plan;
    if(!p||!p.diameterF&&!p.diameterR)return null;
    const diam=[];
    if(p.diameterF)diam.push(row.spec.diamF[0]/length(...p.diameterF));
    if(p.diameterR)diam.push(row.spec.diamR[0]/length(...p.diameterR));
    const scale=diam.length===2?Math.sqrt(diam[0]*diam[1]):diam[0];
    const wb=length(p.front,p.rear)*scale;
    const error=(p.error||1)*Math.hypot(wb*.019,scale*13.8);
    return {wb,error};
}

// Estimate the centre-to-centre distance of a *single* axle. The ruler
// is the local tyre diameter. The wing, the assembled width, the proposed
// tyre section and the other axle's track are deliberately never read.
export function trackEstimate(row,key,obs) {
    const ref=row.anchors[obs.anchor];
    assert(ref && ref.width>0,'unregistered axle photograph');
    const front=key==='trackFront';
    const diameter=row.spec[front?'diamF':'diamR'][0];
    const plan=obs.axis==='plan';
    const segments=obs.segments??(plan?[ref[front?'diameterF':'diameterR']]:ref.vertical);
    assert(segments?.length&&segments.every(s=>s?.length===2),'missing tyre edges');
    const spans=segments.map(pair=>length(...pair));
    const mean=spans.reduce((a,b)=>a+b)/spans.length;
    const k=diameter/mean;
    // Measure mid-tread at axle height. When the patch is hidden behind
    // the front wing the upright diameter and the centre are picked
    // separately. An overhead wheel uses its longitudinal diameter.
    const centres=obs.centres??segments.map(([a,b])=>a.map((v,j)=>(v+b[j])/2));
    assert(centres.length===2&&mean>30,'two legible tyre centres required');
    const [a,b]=centres;
    const dx=k*(b[0]-a[0]),dy=k*(b[1]-a[1]);
    let depth=0,parallax=0;
    if(obs.longitudinal){
        // A rare unblocked three-quarter view can be usable even though
        // its lateral pixel span is foreshortened. In weak perspective,
        // project the observed axle onto the plane normal to the car's
        // longitudinal vector. Recover the missing depth component by
        // enforcing orthogonality. Reject shallow baselines.
        const wb=(row.spec.wheelbase??row.photo.wheelbase)[0];
        const [p,q]=obs.longitudinal;
        const scale=Math.sqrt(k*row.spec.diamF[0]/length(...obs.forwardDiameter));
        const ux=scale*(q[0]-p[0])/wb,uy=scale*(q[1]-p[1])/wb;
        const z2=1-ux*ux-uy*uy;
        assert(!front&&z2>.43&&!plan,'oblique axle too sensitive to yaw');
        depth=(dx*ux+dy*uy)/Math.sqrt(z2);
        parallax=Math.hypot(.135*depth,Math.abs(1-scale/k)*dx,34);
    }
    const estimate=Math.hypot(dx,dy,depth);
    const scatter=(Math.max(...spans)-Math.min(...spans))/mean;
    assert(Number.isFinite(estimate)&&scatter<.15,'check tyre edges');
    // Diameter under load, camber of the tyre, edge location in pixels,
    // non-orthogonal projection and differences in scale across the shot.
    const factor=obs.error||1;
    const error=factor*Math.hypot(estimate*(plan?.029:.036),estimate*scatter*.53,
        3.8*k,2.6*estimate/mean,parallax,plan?34:27);
    assert(factor>=1&&error<295,'axle cannot be resolved from this frame');
    return {estimate,error,source:ref.source};
}

export function axleTracks(row) {
    const result={};
    for(const [key,observations] of Object.entries(row.trackEvidence||{})){
        assert(['trackFront','trackRear'].includes(key)&&observations.length);
        assert(!row.spec[key],'retain the published track');
        const values=observations.map(obs=>trackEstimate(row,key,obs));
        const [primary,...checks]=values;
        let {estimate,error,source}=primary;
        for(const second of checks){
            const delta=second.estimate-estimate;
            assert(Math.abs(delta)<error+second.error,'two axle estimates disagree');
            // Both methods use the compound diameter. Preserve their shared
            // uncertainty instead of treating the shots as independent tests.
            const w=error**2/(error**2+second.error**2);
            estimate+=w*delta;
            error=Math.hypot(Math.min(error,second.error),delta*.5);
        }
        result[key]=[mm(estimate),Math.ceil(error/5)*5,source];
    }
    return result;
}

export function optical(row) {
    // All coordinates measured after an isotropic resize. The axle chord removes
    // image roll. Radii from hub to upper tyre edge avoid the loaded contact patch.
    const {front:F,rear:R}=row.anchors.side;
    const df=row.spec.diamF[0],dr=row.spec.diamR[0];
    const px=length(F,R);
    const slope=(F[1]-R[1])/px;
    const face=Math.sign(F[0]-R[0]);
    const cosine=(F[0]-R[0])/px;
    const along=p=>(p[0]-R[0])*cosine+(p[1]-R[1])*slope;
    const rise=p=>face*((p[0]-R[0])*slope-(p[1]-R[1])*cosine);
    const atF=df/(2*F[2]),atR=dr/(2*R[2]);
    // Reciprocal depth is affine in the projected image. Use the geometric
    // mean of both calibrations at the centre, local scale for nearby points.
    const scale=Math.sqrt(atF*atR);
    const side=row.anchors.side;
    // A long lens can still be aimed obliquely to the car. Where the
    // manufacturer gives track and the far hub is distinguishable, resolve
    // the yaw from its longitudinal displacement before fitting wheelbase.
    // Deliberately opt in. A turned wheel or a short lens defeats this fit.
    const projectedLength=px*scale;
    let implied=projectedLength;
    if(side.useYaw){
        const track=(row.spec.trackFront??row.nominal?.trackFront)?.[0];
        assert(track&&side.farFront,'yaw needs published front track and second hub');
        const sine=(along(side.farFront)-px)*atF/track;
        assert(Math.abs(sine)<.31,'use lower yaw or an independent dimension');
        implied=projectedLength/Math.sqrt(1-sine*sine);
    }
    const t=p=>along(p)/px;
    const delta=atR/atF-1;
    const factor=p=>1/(1+t(p)*delta);
    const axle=p=>t(p)*(1+delta)*factor(p);
    const external=side.skip?.includes('wheelbase');
    const fromPlan=row.anchors.plan?.useWheelbase;
    let measured=fromPlan?overhead(row).wb:implied;
    let spread=0;
    if(side.baselines){
        // Repeat the independent tyre-diameter estimate on several distinct
        // side views of the same chassis. A median reduces sensitivity to
        // the second wheel obscuring the apex of a tyre, camber and shadows.
        const samples=[implied];
        for(const tag of side.baselines){
            const {front:f,rear:r}=row.anchors[tag];
            samples.push(length(f,r)*Math.sqrt(df*dr/(4*f[2]*r[2])));
        }
        samples.sort((a,b)=>a-b);
        const n=samples.length;
        measured=.5*(samples[(n-1)>>1]+samples[n>>1]);
        spread=.5*(samples[n-1]-samples[0]);
    }
    if(side.combinePlan){
        // Central hub measurements from N similar panning photographs do
        // not constitute N independent camera calibrations. First take
        // their median, then combine with the overhead tyre-diameter fit.
        // Use the full disagreement if the plan scale is poorly constrained.
        const plan=overhead(row);
        assert(plan&&side.baselines&&!side.fitLength&&!fromPlan&&!external);
        const delta=Math.abs(plan.wb-measured);
        assert(delta<plan.error+spread+85,'plan and side disagree');
        spread=Math.hypot(spread,delta/2,plan.error/2);
        measured=(measured+plan.wb)/2;
    }
    if(side.fitLength){
        // For a published overall length and two visible outer extremities,
        // the axle-distance ratio is a second scale independent of the tyre.
        // With the rear light hidden, the plate gives the maximum wheelbase
        // compatible with the observed span. Keep that qualification in
        // the estimate and allow for additional unseen lamp projection.
        assert(row.spec.length&&side.nose&&side.plateAft);
        const parallax=side.farFront?axle(side.farFront)-1:0;
        const front=axle(side.nose)-parallax*(side.frontDepth||0);
        const rear=axle(side.plateAft)-parallax*(side.plateDepth||0);
        const fromLength=row.spec.length[0]/(front-rear);
        spread=Math.max(spread,Math.abs(fromLength-measured));
        measured=fromLength;
    }
    const wb=row.spec.wheelbase?.[0]??(external?row.photo?.wheelbase?.[0]:null)??mm(measured);
    const y=p=>wb*axle(p);
    // At a high trackside camera the top of the airbox is inboard of the
    // nearer wheel by half an axle's span. Use the far hub (or the centre
    // inferred from the far tyre's exposed arc) to remove first-order
    // parallax. One quarter of an axle is appropriate to the *near* edge of
    // a narrow 2011-16 rear wing, three quarters to its far edge. Later
    // wings use their own fraction. Retain the oblique points for audit.
    const shift=side.farFront?rise(side.farFront)*atF:
        side.farRear?rise(side.farRear)*atR:0;
    const asSeen=p=>{
        const depth=p===side.roof ? .5 : p===side.wingTop ? side.wingDepth??0 : 0;
        return rise(p)*atR*factor(p)+(dr+(df-dr)*t(p))/2-depth*shift;
    };
    // At Barcelona in 2019 some cars had 140 mm of rear ride height.
    // Measured positions in that attitude cannot be applied as absolute
    // heights to a level mesh. Undo the differential rake about the rear
    // axle, then apply the local level floor offset used by the generator.
    let setup=side.setup;
    // At some of the long-lens Barcelona test views the bright road is
    // visible between the carbon step and its shadow. The lower edge of
    // the step is a useful height datum (2020 §3.7.1). Pick TWO points
    // in the straight portion, well clear of bargeboards and rear diffuser.
    // The aft point must not land on the lamp, a curled-up rim or a tyre.
    // Solve the reference plane in that frame before levelling the body.
    if(setup?.byStep){
        const [lead,aft]=side.stepLine;
        const base=setup.stepHeight;
        const zAt=p=>asSeen(p)-base-shift*(setup.depth||0);
        const run=y(lead)-y(aft);
        assert(run>740&&y(aft)>280&&base===50,'step must lie on the exposed lateral floor');
        const slope=(zAt(aft)-zAt(lead))/run;
        const rake=Math.atan(slope)*180/Math.PI;
        const rearHeight=zAt(aft)+slope*y(aft);
        setup={...setup,rake,rearHeight};
        assert(rake>=0&&rake<3&&rearHeight>=50&&rearHeight<203,
            'check step picks or mark height indeterminate');
    }
    const z=p=>{
        if(!setup)return asSeen(p);
        assert(row.sources[setup.source]&&setup.rearHeight>0&&setup.rake>=0&&setup.rake<4);
        const theta=setup.rake*Math.PI/180;
        return (asSeen(p)-setup.rearHeight)*Math.cos(theta)+y(p)*Math.sin(theta)+setup.floor;
    };
    return {implied,measured,spread,wb,y,z,atR,atF,scale,asSeen,setup};
}

export function projected(row) {
    const {side:a,plan}=row.anchors;
    const {measured,spread,y,z,wb,atF,atR,scale}=optical(row);
    const values={};
    const save=(k,v,m,source=a.source)=>{
        if(!row.spec[k]&&!a.skip?.includes(k)) values[k]=[mm(v),Math.ceil(m/5)*5,source];
    };
    const fraction=Math.max(.016,scale*.0036)+Math.abs(atR-atF)/scale*.31;
    const tolerance=a.error||1;
    const err=(n,floor)=>Math.hypot(floor,Math.abs(n)*fraction,3.8*scale)*tolerance;
    if(plan?.useWheelbase) {
        const o=overhead(row);
        save('wheelbase',o.wb,o.error,plan.source);
    } else save('wheelbase',measured,Math.hypot(err(measured,a.useYaw?58:38),spread));
    // Axle stations were read on the near wheel. A visible centreline tab
    // is halfway between that wheel and its partner. A plate corner sits
    // elsewhere. Use only a measured far hub (or circular shoulder centre)
    // and only for landmarks whose transverse location is identifiable.
    const parallax=(p,fraction)=>{
        if(!fraction)return y(p);
        assert(a.farFront,'depth correction needs the second front wheel');
        return y(p)-fraction*(y(a.farFront)-wb);
    };
    const front=a.nose&&parallax(a.nose,a.frontDepth)-wb;
    const rear=a.tail&&-y(a.tail);
    if(front&&!plan?.frontTip)save('front',front,err(front,26));
    if(rear)save('rear',rear,err(rear,29));
    if(a.plateAft){
        // The rear plate sits inboard of the visible wheel. Its rearmost
        // corner need not coincide with either the flap or the central light.
        // Preserve the projection and allow for parallax on oblique views.
        const fromHub=-parallax(a.plateAft,a.plateDepth);
        const margin=a.plateError??(a.farFront?57:47);
        save('plateAft',fromHub,err(fromHub,margin));
    }
    const oblique=a.farFront||a.farRear;
    const zError=(v,base)=>Math.hypot(err(v,base),a.setup?.error??0);
    if(a.roof)save('height',z(a.roof),zError(z(a.roof),oblique?49:29));
    if(a.wingTop)save('topR',z(a.wingTop),zError(z(a.wingTop),oblique?53:24));
    // The stepped floor often blends into the shadow in a race photograph.
    // A second frame, levelled separately, tests roll, ride height and the
    // choice of tyre radius. Never apply the first shot's rake to the second.
    // Keep a conservative interval including the spread of both estimates.
    if(a.reviewElevation){
        const secondary=row.anchors[a.reviewElevation];
        assert(secondary.front&&secondary.rear&&secondary.setup?.byStep);
        const check=optical({...row,anchors:{side:secondary}});
        for(const [key,mark] of [['height','roof'],['topR','wingTop']]){
            if(!secondary[mark]||!values[key])continue;
            const [primary,error,source]=values[key];
            const estimate=check.z(secondary[mark]);
            const scatter=Math.abs(estimate-primary);
            const uncertainty=Math.hypot(secondary.setup.error,4.5*check.scale,
                estimate*.025,secondary.farFront?51:31)*(secondary.error||1);
            if(scatter>uncertainty+error)continue;
            const centre=(estimate+primary)/2;
            save(key,centre,Math.hypot(Math.max(error,uncertainty),scatter*.5),source);
        }
    }
    // On a separate orthogonal plan pairs are opposite tips. The long
    // axis is not measured from shadows. Axial views can offer another
    // baseline if the plan is too oblique to identify individual corners.
    if(plan){
        const longitudinal=length(plan.front,plan.rear);
        const calibration=(row.spec.wheelbase?.[0]??values.wheelbase?.[0]??wb)/longitudinal;
        if(plan.plateAft){
            const x=plan.plateAft.reduce((a,q,i)=>
                a+(q-plan.rear[i])*(plan.rear[i]-plan.front[i]),0)/longitudinal;
            save('plateAft',x*calibration,Math.hypot(calibration*4.8,46)*(plan.error||1),
                plan.source);
        }
        if(plan.frontTip){
            // Orthogonal projection of the nose onto the plan centreline. A
            // lateral studio camera often sees the shoe but not the centre.
            const u=plan.frontTip.reduce((a,x,i)=>
                a+(x-plan.front[i])*(plan.front[i]-plan.rear[i]),0)/longitudinal;
            const size=u*calibration;
            save('front',size,Math.hypot(size*fraction,calibration*5.2,38)*
                (plan.frontError||plan.error||1),plan.source);
        }
        for(const field of ['width','wingF','wingR','trackFront','trackRear']){
            const pair=plan[field==='width'?'breadth':field];
            if(!pair)continue;
            // Some promotional overhead views have a much larger front
            // tyre than rear. Use local tyre scale for the corresponding
            // span when explicitly requested and admit the uncertainty.
            const tyre=plan.local?.[field];
            const perPixel=tyre?row.spec['diam'+tyre][0]/length(...plan['diameter'+tyre]):calibration;
            const size=length(...pair)*perPixel;
            save(field,size,Math.hypot(size*fraction,perPixel*3.8,tyre?44:25)*(plan.error||1),plan.source);
        }
    }
    // The highest points of an overhead tyre pair and the low central
    // mainplane are at different distances from the lens. With a wide
    // lens this shifts the apparent leading station back by a substantial
    // fraction of the tip length. Cross-check a plan against a panning
    // view of the centre (or a profile against its reverse). Keep the
    // axle baseline fixed. Do not feed a second setup's rake or lateral
    // blade projection into the fit.
    if(a.reviewFront){
        const q=row.anchors[a.reviewFront];
        assert(q.nose&&q.front&&q.rear&&values.front,'need two mainplane tips');
        const [primary,error,source]=values.front;
        const alt=q===a?null:optical({...row,anchors:{side:{...q,skip:['wheelbase']}}});
        const station=alt?.y||y;
        const depth=q.farFront?(station(q.farFront)-wb):0;
        const check=station(q.nose)-wb-depth*(q.frontDepth||0);
        const allowance=Math.hypot(wb*.013,4.4*(alt?.scale||scale),depth*.265,
            Math.abs(check)*(row.photo.wheelbase?.[1]||0)/wb)*(q.error||1);
        const scatter=Math.abs(check-primary);
        assert(scatter<allowance+error,'review the front blade, do not mix the nose and the wing');
        save('front',(primary+check)/2,Math.hypot(Math.max(error,allowance),scatter/2),source);
    }
    for(const [view,key] of [['frontal','wingF'],['trailing','wingR']]){
        const q=row.anchors[view];
        if(!q?.span||values[key])continue;
        // Keep a second long-lens front or rear view independent of the
        // width or track taken from the first photograph. The two can
        // disagree even if the exact same wing is fitted, e.g. due to a
        // steered wheel, radial distortion or a hidden contact patch.
        const axial=(size,error)=>{
            const second=row.anchors[view+'Check'];
            if(second){
                const diameter=row.spec[key==='wingF'?'diamF':'diamR'][0];
                const lengths=second.vertical.map(pair=>length(...pair));
                const alt=diameter*lengths.length/lengths.reduce((x,y)=>x+y);
                const estimate=alt*length(...second.span);
                const spread=(Math.max(...lengths)-Math.min(...lengths))*alt/diameter;
                const margin=Math.hypot(4*alt,estimate*(.045+spread*.5),30)*(second.error||1);
                assert(Math.abs(estimate-size)<margin+error,'separate axial estimates disagree');
                error=Math.hypot(Math.max(error,margin),(estimate-size)/2);
                size=(estimate+size)/2;
            }
            save(key,size,error,q.source);
        };
        if(q.byTrack){
            // Front and rear centre tracks are different. Transfer the scale
            // between the two BEFORE correcting for the wing's overhang.
            // Some 2017-18 comparison tables use rounded centre tracks.
            // Retain them only as optical rulers with their own error term.
            const lookup=k=>(row.spec[k]??row.nominal?.[k])?.[0];
            const f=lookup('trackFront'),r=lookup('trackRear');
            assert(f&&r&&q.near&&q.far,'axle projection requires both published tracks');
            const near=(key==='wingF'?f:r)/length(...q.near);
            const far=(key==='wingF'?r:f)/length(...q.far);
            const k=near+(near-far)*q.ahead/wb;
            assert(k>0&&near<=far*1.07,'check track projection');
            const size=length(...q.span)*k;
            axial(size,Math.hypot(4*k,size*.035,q.trackError??45)*(q.error||1));
            continue;
        }
        if(q.vertical){
            // With a nearly head-on long-lens photo, both outside shoulders
            // can be more reliable than an unknown axle track. These are
            // independent estimates, not dimensions supplied by the team.
            // Allow extra margin for tyre squash, steering and perspective
            // between the wing and the axle nearest to the camera.
            const diameter=row.spec[q.ruler==='front'?'diamF':
                q.ruler==='rear'?'diamR':key==='wingF'?'diamF':'diamR'][0];
            const lengths=q.vertical.map(pair=>length(...pair));
            const scale=diameter*lengths.length/lengths.reduce((x,y)=>x+y);
            let size=length(...q.span)*scale;
            let depth=0;
            if(q.perspective) {
                // Rare axial photos with no independent track published.
                // Use both *outer tyre spans* to estimate how fast the
                // scale changes towards the far axle. The two widths need
                // not match, so propagate the possible disagreement through
                // the entire transfer. A remote wing is deliberately noisy.
                const near=length(...q.near),far=length(...q.far);
                assert(near>=far*.957&&near<1.72*far,'check optical baseline');
                const fraction=q.perspective==='across' ? 1+q.ahead/wb : -q.ahead/wb;
                const change=fraction*(near/far-1);
                depth=size*Math.hypot(.046*fraction,.03*change);
                size*=1+change;
            }
            const scatter=(Math.max(...lengths)-Math.min(...lengths))*scale/diameter;
            axial(size,Math.hypot(4*scale,size*(.045+scatter*.5),depth,30)*(q.error||1));
            continue;
        }
        // The inverse horizontal scale of a centred rectilinear camera is
        // affine along the car. Estimate it at the *attachment plane* instead
        // of using the (visibly smaller) far axle as a ruler. Use this only
        // when all four outer tyre edges and both wing tips can be located.
        const width=(row.spec.width??row.photo.width??values.width)?.[0];
        assert(width,'projected wing needs an independently sourced width');
        const near=length(...q.near),far=length(...q.far);
        const k=width/near+(width/near-width/far)*q.ahead/wb;
        assert(k>0&&near>=far*.957,'check perspective and axle order');
        const size=length(...q.span)*k;
        const delta=Math.abs(near/far-1);
        const err=Math.hypot(4*k,size*(.022+.046*delta),.039*width*delta);
        axial(size,err*(q.error||1));
    }
    // A race photo and a launch overhead sometimes disagree by several
    // percent. Preserve both stations. Use the midpoint only when the two
    // intervals overlap, and widen the bound instead of declaring precision.
    for (const key of ['wingF','wingR']){
        const pair=plan?.['review'+key];
        if(!pair||!values[key])continue;
        const [primary,error,source]=values[key];
        const axis=plan.reviewLocal?.[key];
        const scalePlan=axis?row.spec['diam'+axis][0]/length(...plan['diameter'+axis]):
            wb/length(plan.front,plan.rear);
        const check=length(...pair)*scalePlan;
        const bound=Math.hypot(check*fraction,scalePlan*4.8,43)*(plan.error||1);
        const deviation=Math.abs(check-primary);
        if(deviation>error+bound)continue;
        save(key,(primary+check)/2,Math.hypot(Math.max(error,bound),deviation*.5),source);
    }
    if(row.pairGuide){
        // The poses already depend on the ground and wheel centres. Never
        // feed these data back into diameter, tracks, wheelbase or rake.
        // The release pictures can improve the estimate of upright heights.
        for(const [key,mark] of [['height','camera'],['topR','plate']]){
            const [old,interval]=values[key];
            const [,,rise,gap]=pairStation(row,mark);
            const error=Math.hypot(row.pairGuide.error,gap,Math.abs(old-rise)*.45);
            const w=interval**2/(interval**2+error**2);
            const estimate=old+(rise-old)*w;
            save(key,estimate,Math.hypot(Math.min(error,interval),Math.abs(rise-old)/2),
                row.anchors[row.pairGuide.cameras[0].anchor].source);
        }
    }
    return {...values,...axleTracks(row)};
}

function check(id,row) {
    const refs=data(id).sources;
    if(row.pairGuide)for(const [key,xyz] of Object.entries(row.pairGuide.stationsMm)){
        assert.deepEqual(pairStation(row,key),xyz,id+' stereo landmark '+key);
    }
    if(row.noseGuide){
        const {photos,regulation,article,note}=row.noseGuide;
        assert(/^https:\/\//.test(row.sources[regulation])&&
            ['15.4.3','15.5.6'].includes(article),id+' nose rule');
        assert(note&&photos.length>=2,id+' nose views');
        for(const hash of photos)assert(refs.some(s=>s.sha256?.startsWith(hash)),
            id+' nose picture '+hash);
    }
    for(const a of Object.values(row.anchors)) {
        const ref=refs.find(q=>q.sha256?.startsWith(a.sha256Prefix));
        assert(ref&&ref.url===row.sources[a.source],id+' missing image '+a.sha256Prefix);
        assert(a.width>0,id+' missing frame width');
    }
    for(const [type,values] of [['photo',row.photo],['spec',row.spec],['nominal',row.nominal||{}]]) {
        for(const [key,a] of Object.entries(values)){
            assert(a.length===(type==='photo'?3:2)&&a.every(Number.isFinite),id+' '+key);
            assert(/^https?:\/\//.test(row.sources[a.at(-1)]),id+' '+key+' link');
            if(type==='photo') assert(a[1]>0,id+' '+key+' uncertainty');
        }
    }
    // A secondary publication's estimate must not become a manufacturer's
    // specification. Keep such values and their original uncertainty explicit.
    const calculated=projected(row);
    for(const [key,value] of Object.entries(calculated)) {
        assert.deepEqual(row.photo[key],value,id+' '+key+' no longer reproduces');
    }
    const p=optical(row);
    return [id,Math.round(p.implied),Math.round(overhead(row)?.wb)||'-',...['wheelbase','front','rear','height','topR','wingF','wingR','trackFront','trackRear']
          .map(k=>(row.spec[k]||row.photo[k]||['-'])[0])].join(' ');
}

async function grid(id,view,px,start,end) {
    const {default:sharp}=await import('sharp');
    const target=reference(id,view);
    const dir=path.join(cache,'references/modern/',id);
    const index=json(path.join(dir,'index.json'));
    const i=index.findIndex(x=>x.sha256===target.sha256);
    const original=read(path.join(dir,(i+1)+'.photo'));
    assert.equal(createHash('sha256').update(original).digest('hex'),target.sha256);
    const raw=sharp(original);
    const size=await raw.metadata();
    const h=Math.round(size.height*px/size.width);
    const top=Math.max(0,Math.floor(start||0));
    const floor=end?Math.min(h,Math.round(end)):h;
    const tall=floor-top;
    if(tall<1)throw Error('Empty grid');
    const svg=['<svg xmlns="http://www.w3.org/2000/svg" width="'+px+'" height="'+tall+'">'];
    const line=(x,y,u,v,major)=>svg.push('<path d="M'+x+' '+y+' L'+u+' '+v+
      '" stroke="'+(major?'#3ad9ec':'#fff')+'" stroke-opacity="'+(major?.495:.29)+
      '" stroke-width="'+(major?.83:.51)+'" />');
    const mark=(x,y,t)=>svg.push('<text x="'+x+'" y="'+y+
      '" fill="white" stroke="#131926" stroke-width="2.1" paint-order="stroke" font-size="12" font-family="Arial">'+t+'</text>');
    for(let x=0;x<px;x+=10)line(x,0,x,tall,x%50===0);
    for(let y=Math.ceil(top/10)*10;y<floor;y+=10)line(0,y-top,px,y-top,y%50===0);
    const row=records(id.slice(0,4))[id];
    for(const a of Object.values(row?.anchors||{})){
        if(!target.sha256.startsWith(a.sha256Prefix))continue;
        svg.push('<g transform="translate(0,-'+top+')scale('+px/a.width+')" fill="none" stroke="#ffb528" stroke-width="1">');
        const point=([x,y])=>x+','+y;
        for(const [,p] of Object.entries(a)){
            if(!Array.isArray(p)||typeof p[0]==='string')continue;
            if(Array.isArray(p[0]))svg.push('<polyline points="'+p.map(point).join(' ')+'"/>');
            else {
                svg.push('<circle cx="'+p[0]+'" cy="'+p[1]+'" r="2"/>');
                if(p.length===3)svg.push('<circle cx="'+p[0]+'" cy="'+p[1]+'" r="'+p[2]+'"/>');
            }
        }
        svg.push('</g>');
    }
    for(let x=0;x<px;x+=50){mark(x+1,13,x);mark(x+1,tall-3,x)}
    for(let y=Math.ceil((top+14)/25)*25;y<floor-12;y+=25){
        mark(1,y-top+4,y);
        mark(px-27,y-top+4,y);
    }
    svg.push('</svg>');
    mkdirSync(field,{recursive:true});
    const result=await raw.resize(px,h,{fit:'fill'}).extract({left:0,top,width:px,height:tall})
        .composite([{input:Buffer.from(svg.join(''))}]).png().toFile(path.join(field,'grid-'+id+'.png'));
    console.log(id,target.sha256.slice(0,16),target.url,size.width+'x'+size.height,result.width,h,top);
}

if(fileURLToPath(import.meta.url)===process.argv[1]) {
    const [mode,tags,view='side',width=1050,start,end]=process.argv.slice(2);
    const rows=entries.filter(c=>!tags||tags.split(',').some(t=>t===c.id||c.id.endsWith('-'+t)||+t===c.year));
    if(!rows.length)throw Error('No new chassis selected');
    for(const {id,year} of rows){
        if(mode==='grid')await grid(id,view,+width,+start,+end);
        else if(mode==='audit')console.log(check(id,records(year)[id]));
        else throw Error('Expected grid or audit');
    }
}
