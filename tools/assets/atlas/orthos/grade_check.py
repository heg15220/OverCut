"""SRS §7.2 RF-3D-03. Report sampled gradients and disagreement with the prior DEM.

A diagnostic only. This never updates the track or its elevation profile.
"""
import json
import sys
from terrain import STAGE, OUTPUT, NODATA, np, cv2


def check(site):
    metadata=json.loads((OUTPUT/f"{site}.json").read_bytes())
    n=metadata["n"]
    ground=np.fromfile(OUTPUT/f"{site}.ground","<f4").reshape(n,n)
    layout=json.loads((STAGE/"data"/"atlas"/f"{site}.json").read_bytes())
    points=np.array(layout["points"])
    xy=points[:,[0,2]]
    centre=xy-[metadata["x"]+.5,metadata["z"]+.5]
    tangent=np.roll(xy,-1,axis=0)-np.roll(xy,1,axis=0)
    normal=tangent[:,::-1]*[1,-1]/np.maximum(np.linalg.norm(tangent,axis=1)[:,None],1e-8)
    cross=centre[:,None,:]+np.arange(-4,5)[None,:,None]*normal[:,None,:]
    u,v=cross[:,:,0].astype("f4"),cross[:,:,1].astype("f4")
    sampled=cv2.remap(ground,u,v,cv2.INTER_LINEAR,borderMode=cv2.BORDER_CONSTANT,borderValue=NODATA)
    support=cv2.remap((ground!=NODATA).astype("f4"),u,v,cv2.INTER_LINEAR,
                      borderMode=cv2.BORDER_CONSTANT,borderValue=0)
    sampled[support<.999]=np.nan
    mid=np.full(len(xy),np.nan)
    valid=np.any(np.isfinite(sampled),axis=1)
    if not valid.any():
        raise ValueError(f"No DTM samples on route {site}")
    mid[valid]=np.nanmedian(sampled[valid],axis=1)
    orig=points[:,1]+layout["heightBase"]-metadata["heightBase"]
    delta=mid-orig
    distance=np.linalg.norm(np.roll(xy,-1,axis=0)-xy,axis=1)
    step=np.median(distance)
    def gradients(elev):
        k=max(1,round(10/step))
        span=sum(np.roll(distance,i) for i in range(-k+1,k+1))
        slopes=100*(np.roll(elev,-k)-np.roll(elev,k))/np.maximum(span,.01)
        return np.nanpercentile(abs(slopes),[50,95,99,100]).round(2).tolist(),int(np.nanargmax(abs(slopes)))
    print(site,"base, m",layout["heightBase"],"n",len(xy),"pitch, m",round(step,2),
          "centre support",round(float(np.isfinite(mid).mean()),5),
          "measured – prior, m",np.nanpercentile(delta,[5,50,95]).round(3),
          "abs 20 m grades P50/95/99/max, %",gradients(orig),gradients(mid),flush=True)


if __name__=="__main__":
    for number in map(int,sys.argv[1:]):
        check(number)
