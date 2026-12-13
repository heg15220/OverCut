"""SRS §7.2 RF-3D-02 RNF-05/07. CanElevation, Montréal 2023 and 2024.
Reproject the measured RGB fields of the coloured point cloud. Preserve
optical coverage in the St Lawrence and around bridges with Sentinel-2.
"""
from regional_lidar import canada, US, stream, ThreadPoolExecutor, Transformer, sha256, laspy, shutil
from atlasgeo import CACHE, Venue, np, cv, sys, json, save, load

def run():
    site=Venue(98,with_returns=False)
    _,tiles,meta=canada(site,full_window=True)
    backup=CACHE/"atlas-canada"
    backup.mkdir(exist_ok=True)
    original=backup/"98-sentinel.jpg"
    reference=original.with_suffix(".json")
    if not original.exists():
        if "Sentinel" not in site.ortho["source"]:
            raise ValueError("Keep the original Sentinel layer before reprojection")
        shutil.copyfile(site.photo,original)
        save(reference,site.ortho)
    old=load(reference)
    west,south,east,north=old["bbox"]
    n=4096
    channels=np.zeros((n*n,3),"f4")
    count=np.zeros(n*n,"f4")
    inputs=[]
    with ThreadPoolExecutor(max_workers=2) as pool:
        for t,path in zip(tiles,pool.map(stream,tiles)):
            with laspy.open(path,laz_backend=laspy.LazBackend.Lazrs) as f:
                crs=f.header.parse_crs().to_2d()
                if not crs.is_projected:
                    raise ValueError("Unsupported CRS")
                convert=Transformer.from_crs(crs,3857,always_xy=True).transform
                used=0
                for c in f.chunk_iterator(500000):
                    x,y=convert(np.asarray(c.x),np.asarray(c.y))
                    i=np.floor((x-west)*n/(east-west)).astype("i4")
                    j=np.floor((north-y)*n/(north-south)).astype("i4")
                    rgb=np.column_stack([c.blue,c.green,c.red]).astype("f4")/257.
                    ok=(i>=0)&(j>=0)&(i<n)&(j<n)&(c.withheld==0)&(c.return_number==1)&(rgb.sum(axis=1)>4)
                    idx=j[ok]*n+i[ok]
                    if not len(idx):
                        continue
                    np.add.at(count,idx,1)
                    np.add.at(channels,idx,rgb[ok])
                    used+=len(idx)
                print("RGB",path.name,used,flush=True)
                inputs.append(dict(url=t["url"],sha256=sha256(path),used=used))
    count=count.reshape(n,n)
    channels=channels.reshape(n,n,3)
    known=count>0
    if known.mean()<.35:
        raise ValueError(f"Insufficient RGB area: {known.mean()}")
    rgb=channels/np.maximum(count[:,:,None],1)
    # A missing pixel is filled only inside a 2.5 m neighbourhood. No
    # synthesis of colour beyond that distance, e.g. over open water.
    for size in (3,7):
        den=cv.blur(known.astype("f4"),(size,size))
        values=cv.blur(rgb,(size,size))/np.maximum(den[:,:,None],.0001)
        fill=(~known)&(den>.22)
        rgb[fill]=values[fill]
        known|=fill
    filled=known.mean()
    background=cv.resize(cv.imread(str(original)),(n,n),interpolation=cv.INTER_CUBIC)
    alpha=cv.GaussianBlur(known.astype("f4"),(11,11),1.8)*known
    rgb=rgb*alpha[:,:,None]+background*(1-alpha[:,:,None])
    result=np.clip(rgb,0,255).astype("u1")
    info={**old,"source":"CanElevation LiDAR RGB 2023–2024, Sentinel-2 inset",
        "url":meta["urls"][1],"license":meta["license"],"credit":meta["credit"],"width":n,
        "inputs":inputs,"complement":old["url"],"measuredFraction":round(float((count>0).mean()),5),
        "reconstructedFraction":round(float(filled),5),"acquisition":"2023–2024"}
    save(backup/"98-color.json",info)
    if not cv.imwrite(str(backup/"98-color.jpg"),result,[cv.IMWRITE_JPEG_QUALITY,96]):
        raise IOError("Image export")
    print("COVERAGE",info["measuredFraction"],info["reconstructedFraction"])
    if "--apply" in sys.argv:
        save(site.photo.with_suffix(".json"),info)
        shutil.copyfile(backup/"98-color.jpg",site.photo)

if __name__=="__main__":
    run()
