"""SRS §7.2 RF-3D-02/03. Develop the length of the road into a plan strip.
Upper strip shows the registered imagery. Lower strip shows the signed
crossfall of the ground, with elevated structures picked out in magenta.
"""
from atlasgeo import CACHE, STAGE, Venue, np, cv, sys, selection, load
from scipy.ndimage import gaussian_filter1d
from pathlib import Path

QA=STAGE/"qa"
WIDTH=750
HEIGHT=85
SPAN=24


def ribbon(site,width=WIDTH,height=HEIGHT,span=SPAN):
    n=len(site.frames)-1
    frames=site.frames[:n]
    p=np.linspace(0,n,width,endpoint=False)
    t=(p%1)[:,None]
    f=frames[p.astype(int)]*(1-t)+frames[(p.astype(int)+1)%n]*t
    offset=(np.arange(height)/(height-1)-.5)*span*2
    coords=f[None,:,:2]+f[None,:,3:5]*offset[:,None,None]
    source=cv.imread(str(site.photo))
    uv=np.float32(site.project(coords)*len(source)-.5)
    photo=cv.remap(source,uv,None,cv.INTER_CUBIC)
    cloud=site.lidar
    image=np.zeros_like(photo)
    if cloud.present and cloud.ground is not None:
        grid=np.float32((coords-cloud.origin)/cloud.step-.5)
        ground=cv.remap(cloud.ground,grid,None,cv.INTER_NEAREST,borderValue=-9999)
        h=cv.remap(cloud.height,grid,None,cv.INTER_NEAREST,borderValue=-9999)
        w=np.float32(ground>-9998)
        sigma=max(1,height/(span*2)*1.25)
        sm=lambda z:gaussian_filter1d(z,sigma,axis=0)
        valid=sm(w)
        y=sm(w*ground)/np.maximum(.00001,valid)
        slope=np.gradient(y,offset,axis=0)
        image[:,:,1]=np.uint8(np.clip(slope*220+45,0,240))
        image[:,:,0]=np.uint8(np.clip(slope*520+18,0,230))
        image[:,:,2]=np.uint8(np.clip(40-slope*350,0,235))
        image[valid<.22]=[23,23,23]
        image[h>1.3]=[138,57,195]
    for layer in (photo,image):
        for side in (-1,1):
            k=round((.5+side*site.width/(span*4))*(height-1))
            layer[k,::3]=(0,238,238)
            layer[k,1::3]=(24,24,24)
        layer[height//2,::9]=[0,30,225]
    canvas=np.zeros((height*2+21,width+2,3),"u1")
    canvas[21:height+21,:width]=photo
    canvas[height+21:,:width]=image
    label=f"{site.id:03} {site.site['name'].encode('ascii','replace').decode()[:35]} {site.width}m"
    cv.putText(canvas,label,(5,14),cv.FONT_HERSHEY_SIMPLEX,.46,(230,235,239),1,cv.LINE_AA)
    for k in range(10):
        cv.line(canvas,(int(width*k/10),18),(int(width*k/10),21),(176,205,252))
    return canvas


if __name__=="__main__":
    ids=selection(sys.argv[1:]) if len(sys.argv)>1 else [
        r["id"] for r in load(STAGE/"data/atlasCatalog.json") if r["available"] and r["kind"] in ("oval","trioval")]
    for j in range(0,len(ids),12):
        strip=np.zeros(((HEIGHT*2+21)*6,2*(WIDTH+2),3),"u1")
        for i,k in enumerate(ids[j:j+12]):
            c=ribbon(Venue(k))
            y=(i//2)*len(c)
            x=(i%2)*(WIDTH+2)
            strip[y:y+len(c),x:x+WIDTH+2]=c
        cv.imwrite(str(QA/f"ribbons{j//12+1}.jpg"),strip,[cv.IMWRITE_JPEG_QUALITY,95])
