"""Reproduce the RA107 coastline data from a local Natural Earth Land download.

Source https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_110m_land.geojson
Public domain https://www.naturalearthdata.com/about/terms-of-use/

Run with the downloaded GeoJSON file as the sole argument. The resulting
file contains quantised geographic coordinates, not photographed or scanned
livery artwork. No network request occurs during a Blender build.
"""

import hashlib
import json
from pathlib import Path
import sys


def convert(source):
    raw=Path(source).read_bytes()
    signature=hashlib.sha256(raw).hexdigest()
    if signature!='9e0729ee253ca7d7a5c4ae9395fb1902264c5377c52e224d13dd85010e2835d9':
        raise ValueError('The Natural Earth version changed. Check the contours before refreshing.')
    data=json.loads(raw)
    polygons=[]
    for feature in data['features']:
        geometry=feature['geometry']
        if geometry['type']!='Polygon':
            raise ValueError(geometry['type'])
        paths=[]
        for ring in geometry['coordinates']:
            pairs=[[round(lon*100),round(lat*100)] for lon,lat in ring]
            paths.append(pairs)
        polygons.append(json.dumps(paths,separators=(',',':')))
    out=Path(__file__).with_name('land-110m.json')
    out.write_text('[\n'+',\n'.join(polygons)+'\n]\n',encoding='utf-8',newline='\n')


if __name__=='__main__':
    convert(sys.argv[1])
