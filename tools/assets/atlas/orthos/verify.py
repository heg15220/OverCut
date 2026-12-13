"""SRS §7.2 RF-3D-03 RNF-05. Offline checkpoint verification, read only."""
import json
from pathlib import Path

from lidar import ROOT, OUTPUT, NODATA, cv2, digest, np

SITES=(1,3,9,16,17,20,23,24,26,28,33,36,38,45,52,60,66,70,72,73,78,94,99,100,106,110,118,122,124,143)


def verify_images():
    base=ROOT/"atlas-ortho"
    registry=json.loads(Path(__file__).with_name("credits.json").read_bytes())
    catalogue=json.loads((ROOT/"atlas-stage"/"data"/"atlasCatalog.json").read_bytes())
    seen=set()
    providers=set()
    for site in catalogue:
        if not site["available"]:
            continue
        key=site["id"]
        metadata=json.loads((base/f"{key}.json").read_bytes())
        assert key not in seen and metadata["id"]==key,key
        seen.add(key)
        providers.add(metadata["source"])
        credit=registry[metadata["source"]]
        assert all(credit.get(k) for k in ("credit","license","url","terms")),key
        left,bottom,right,top=metadata["bbox"]
        assert left<right and bottom<top and metadata["size"]>0,key
        path=base/f"{key}.jpg"
        if metadata.get("sha256"):
            assert digest(path)==metadata["sha256"],key
        image=cv2.imdecode(np.frombuffer(path.read_bytes(),np.uint8),cv2.IMREAD_COLOR)
        assert image is not None and image.shape==(metadata["width"],metadata["width"],3),key
        thumb=cv2.resize(image,(256,256),interpolation=cv2.INTER_AREA)
        assert thumb.std()>4,key
        if key==9:
            gaps=(np.max(abs(thumb.astype(int)-[203,236,232]),axis=2)<2).mean()
            assert gaps<.001,gaps
    print(len(seen),"georeferenced windows,",len(providers),"credited sources")


def layer(site,metadata,suffix,hash_field,dtype):
    path=OUTPUT/f"{site}.{suffix}"
    n=metadata["n"]
    assert path.stat().st_size==n*n*np.dtype(dtype).itemsize,path
    assert digest(path)==metadata[hash_field],path
    return np.memmap(path,dtype=dtype,mode="r",shape=(n,n))


def verify_height(site):
    meta=json.loads((OUTPUT/f"{site}.json").read_bytes())
    ortho=json.loads((ROOT/"atlas-ortho"/f"{site}.json").read_bytes())
    assert all(meta[k]==ortho[k] for k in ("id","x","z","size")),site
    assert meta["spacingM"]==1 and meta["n"]==meta["size"] and meta["nodata"]==NODATA,site
    assert all(meta.get(k) for k in ("source","credit","license","urls")),site
    heights=layer(site,meta,"f32","sha256","<f4")
    ground=layer(site,meta,"ground","groundSha256","<f4")
    assert np.isfinite(heights).all() and np.isfinite(ground).all(),site
    assert np.count_nonzero(ground!=NODATA)==meta["bareCells"]>0,site
    assert np.all((heights>=0)|(heights==NODATA)),site
    if meta.get("groundOnly"):
        assert not meta["hasClasses"] and (heights==NODATA).all(),site
    if meta["hasClasses"]:
        labels=layer(site,meta,"u8","classSha256","u1")
        assert np.bincount(labels.ravel(),minlength=4).tolist()==meta["classCounts"],site
        assert np.all((labels==0)|(heights!=NODATA)),site
    if meta.get("hasFine"):
        detail=layer(site,meta,"fine","fineSha256","u1")
        assert detail.max()<=1 and detail.sum()==meta["fineCells"],site
        assert np.all((detail==0)|(ground!=NODATA)),site
    if meta.get("hasDSM"):
        assert np.isfinite(layer(site,meta,"dsm","dsmSha256","<f4")).all(),site
    return int(bool(meta.get("hasClasses")))


if __name__=="__main__":
    verify_images()
    classified=sum(verify_height(site) for site in SITES)
    print(len(SITES),"terrain products,",classified,"with object heights and classes")
