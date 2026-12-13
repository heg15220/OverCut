"""SRS §7.2 RF-3D-02/03 RNF-05/07. Cross sections from measured bare ground.

Estimate centre height, pitch and signed banking in the local road frame.
Use independent ground cells on *both* sides, downweight outliers, and
publish support and residuals. Missing returns are never filled with zero.
"""
from atlasgeo import CACHE, Venue, np, sys, json, math, selection, save
from pathlib import Path
import hashlib

OUTPUT=CACHE/"atlas-sections"
OUTPUT.mkdir(exist_ok=True)


def fit(frames,ground,origin,step,width,kind):
    """IRLS on short swaths in metric space. Each valid pixel votes once."""
    half=width*(.32 if kind=="street" else .36)
    along=5.5 if kind in ("oval","trioval") else 4.5
    radius=math.ceil(math.hypot(half,along)/step)
    cells=np.arange(-radius,radius+1)
    nearby=np.array(np.meshgrid(cells,cells)).reshape(2,-1).T
    centres=frames[:,:2,None].transpose(0,2,1)
    indices=np.floor((centres-origin)/step).astype("i4")+nearby[None,:,:]
    offset=(indices+.5)*step+origin-centres
    normal=frames[:,None,3:5]
    lateral=(offset*normal).sum(axis=2)
    distance=(offset*normal[:,:,[1,0]]*[1,-1]).sum(axis=2)
    x,z=indices[:,:,0],indices[:,:,1]
    obs=ground[np.clip(z,0,len(ground)-1),np.clip(x,0,len(ground)-1)].astype("f8")
    use=(np.abs(lateral)<=half)&(np.abs(distance)<=along)
    good=use&(obs>-9998)&(x>=0)&(z>=0)&(x<len(ground))&(z<len(ground))&np.isfinite(obs)
    # Centre and scale the regressors for stable systems. A quadratic term
    # follows banking around tight bends, without treating roll as pitch.
    obs=np.where(good,obs,0)
    d=distance/along
    l=lateral/half
    a=np.stack([np.ones_like(d),l,d,d*d,l*d],axis=-1)
    support=good.sum(axis=1)
    w=good.astype("f8")
    for it in range(4):
        weighted=a*w[:,:,None]
        rhs=(weighted*obs[:,:,None]).sum(axis=1)
        gram=weighted.transpose(0,2,1)@a
        coef=np.linalg.solve(gram+np.eye(5)*1e-7,rhs[:,:,None])[:,:,0]
        residual=np.abs((a*coef[:,None,:]).sum(axis=2)-obs)
        w=good/np.maximum(1,residual/(.16 if it==0 else .075))**2
    keep=good&(residual<.19)
    count=keep.sum(axis=1)
    rms=np.sqrt(((residual**2)*keep).sum(axis=1)/np.maximum(1,count))
    slope=coef[:,1]/half
    limit=.8 if kind in ("oval","trioval") else .09 if kind=="street" else .39 if kind=="banked" else .24
    valid=((count>=14)&(support>=.37*use.sum(axis=1))&(count>=.76*support)&
           ((keep&(l<-.35)).sum(axis=1)>=3)&((keep&(l>.35)).sum(axis=1)>=3)&
           ((keep&(d<-.25)).sum(axis=1)>=3)&((keep&(d>.25)).sum(axis=1)>=3)&
           (rms<.112)&(np.abs(slope)<limit)&(np.abs(coef[:,2]/along)<.29)&
           (np.abs(coef[:,4]/half)<.095)&(np.abs(coef[:,3])<.43))
    return np.column_stack((coef[:,0],np.rad2deg(np.arctan(slope)),rms,count,valid))


def checksum(path):
    with path.open("rb") as f:
        return hashlib.file_digest(f,"sha256").hexdigest()


def extract(site):
    returns=site.lidar
    path=OUTPUT/f"{site.id}.json"
    # The stadium/indoor events are temporary floors. Do not copy their
    # structural roofs or football fields. Exclude anachronistic flights.
    if (not returns.present or returns.ground is None or returns.historic or
        site.id in (43,74,116,147) or returns.info.get("eraMismatch")):
        return
    frames=site.frames[:len(site.site["points"])]
    block=max(32,int(360*min(1,returns.step**2)))
    n=math.ceil(len(frames)/block)
    kind="banked" if site.id==28 else site.site["kind"]
    ground=returns.ground
    fine=returns.path.with_suffix(".fine")
    if returns.info.get("sourceSpacingM",returns.step)>site.width/4:
        # A finer output grid does not add transverse observations. GSI
        # mosaics carry an explicit mask of native 1 m coverage.
        native=returns.read(".fine","u1") if fine.is_file() else np.zeros_like(ground,dtype="u1")
        ground=np.where(native==1,ground,np.float32(-9999))
    results=[fit(f,ground,returns.origin,returns.step,site.width,kind)
             for f in np.array_split(frames,n)]
    y,bank,residual,count,ok=np.vstack(results).T
    ok=ok.astype(bool)
    y+=returns.info.get("heightBase",site.site["heightBase"])-site.site["heightBase"]
    # Preserve the measured registration in the proof. A change to XZ
    # controls must invalidate the entire fit before the next build.
    rows=[]
    for i,f in enumerate(frames):
        p=[round(float(f[0]),2),round(float(f[1]),2)]
        if ok[i]:
            p.extend([round(float(y[i]),3),round(float(bank[i]),3),round(float(residual[i]),3),int(count[i])])
        rows.append(p)
    raw=returns.path.with_suffix(".ground")
    result=dict(id=site.id,source=returns.info["source"],width=site.width,
                heightBase=site.site["heightBase"],gridM=round(returns.step,4),groundSha=checksum(raw),
                cloudSha=checksum(raw.with_suffix(".json")),fineSha=checksum(fine) if fine.is_file() else None,
                valid=int(ok.sum()),n=len(ok),
                medianResidualM=round(float(np.median(residual[ok])),4) if ok.any() else None,rows=rows)
    save(path,result)
    bmax=np.max(np.abs(bank[ok])) if ok.any() else 0
    print("FIT",site.id,round(ok.mean(),3),result["medianResidualM"],round(float(bmax),2),flush=True)


if __name__=="__main__":
    for i in selection(sys.argv[1:]):
        if (CACHE/"atlas-lidar"/f"{i}.ground").exists():
            extract(Venue(i))
