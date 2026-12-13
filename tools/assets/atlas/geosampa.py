"""SRS §7.2 RF-3D-02/03 RNF-05/07. Mapa 3D Digital da Cidade, São Paulo."""
from ept import block, process, Ept, ThreadPoolExecutor, cKDTree
from atlasgeo import CACHE, Venue, np, sys, json
from pyproj import Transformer


class SaoPaulo(Ept):
    host="ept-m3dc-pmsp.s3.sa-east-1.amazonaws.com"

    def __init__(self,site,item):
        self.site=site
        self.key="GeoSampa M3DC 2017"
        self.desc=json.loads(self.tile("ept.json"))
        if int(self.desc["srs"]["horizontal"])!=31983 or self.desc["dataType"]!="laszip":
            raise ValueError("Unexpected projection")
        self.convert=Transformer.from_crs(31983,4326,always_xy=True).transform
        self.base=np.array(self.desc["bounds"][:3])
        self.width=self.desc["bounds"][3]-self.base[0]
        self.step=float(self.desc["span"])
        self.track=cKDTree(np.asarray(site.site["points"])[::4,[0,2]])
        self.lower=site.site["heightBase"]+site.grid.min()-95
        self.upper=site.site["heightBase"]+site.grid.max()+310
        self.meta=dict(source="Prefeitura Municipal de São Paulo (PMSP) LiDAR Point Cloud",
            project=self.key,date=2017,epsg=31983,credit="Prefeitura Municipal de São Paulo (PMSP) LiDAR Point Cloud",
            license="GPL v3.0 (AWS register)",urls=["https://registry.opendata.aws/pmsp-lidar/","https://"+self.host+"/ept.json"])

    def tile(self,path):
        return block(path,self.host,CACHE/"atlas-pmsp")

    def overlaps(self,key):
        depth,i,j,k=map(int,key.split("-"))
        d=self.width/(2**depth)
        x,y,h=self.base+d*(np.array((i,j,k))+.5)
        if h-d*.5>self.upper or h+d*.5<self.lower:
            return False
        p=self.site.local(self.convert(x,y))
        gap=self.track.query(p)[0]-d*.72
        return gap<=275 and (gap<130 or d/self.step>=.35)


if __name__=="__main__":
    with ThreadPoolExecutor(max_workers=5) as pool:
        process(Venue(95,with_returns=False),{"year":2017},pool,"--plan" in sys.argv,SaoPaulo)
