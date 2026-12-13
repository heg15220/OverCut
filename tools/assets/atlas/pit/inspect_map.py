"""RF-3D-03/04 RNF-05/07 §7.2. Orthophoto control sheet along the start straight.

The local +u axis follows the track. +v is the driver's right. The red
cross is the start, blue the route of the lap, yellow the selected pit.
"""
from pathlib import Path
import argparse
import sys
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from atlasgeo import STAGE, Venue, np, load, cv


def basis(site):
    f = site.frames[0]
    return np.array([[f[4], -f[3]], f[3:5]])


def sheet(i, width, height, pitch, centre, raw, lane, grid):
    s = Venue(i, False)
    f = s.frames[0]
    rot = basis(s)
    source = cv.imread(str(s.photo), cv.IMREAD_COLOR)
    half = np.array([width, height])*.5
    def to_screen(xz):
        pts = (np.asarray(xz)-f[:2])@rot.T
        return np.rint((pts-centre)/pitch+half).astype("i4")
    y, x = np.indices((height,width), dtype="f4")
    uv = s.project((np.stack((x,y),axis=2)-half)*pitch@rot+f[:2]+centre@rot)
    image = cv.remap(source, (uv*len(source)-.5).astype("f4"), None, cv.INTER_CUBIC)
    if grid:
        for j in range(2):
            for m in range(-1300,1300,grid):
                at = int((m-centre[j])/pitch+half[j])
                if 0<=at<2*half[j]:
                    a, b = ([at, 0], [at, height-1]) if j==0 else ([0, at],[width-1, at])
                    cv.line(image,a,b,(108,102,100),1)
                    cv.putText(image, str(m),(at, height-6) if j==0 else (1,at),0,.38,(249,249,249),1,cv.LINE_AA)
    cv.polylines(image,[to_screen(s.frames[:,:2])],False,(235,165,34),1,cv.LINE_AA)
    if str(i) in raw:
        cv.polylines(image,[to_screen(raw[str(i)]["points"])],False,(8,220,254),1,cv.LINE_AA)
    if str(i) in lane:
        cv.polylines(image,[to_screen(lane[str(i)]["points"])],False,(75,246,80),1,cv.LINE_AA)
    cv.drawMarker(image,to_screen(f[:2]),(14,32,255),cv.MARKER_CROSS,12)
    cv.rectangle(image,(0,0),(54,22),(19,20,22),-1)
    cv.putText(image,str(i),(3,17),0,.59,(255,255,255),1,cv.LINE_AA)
    return image


if __name__ == "__main__":
    cli = argparse.ArgumentParser()
    cli.add_argument("ids",nargs="+",type=int)
    cli.add_argument("--size",nargs=2,type=int,default=[536,190])
    cli.add_argument("--pitch",type=float,default=1.6)
    cli.add_argument("--centre",nargs=2,type=float,default=[0,0])
    cli.add_argument("--grid",type=int,default=0)
    cli.add_argument("--cols",type=int,default=3)
    cli.add_argument("--lane",action="store_true")
    cli.add_argument("--bare",action="store_true")
    args = cli.parse_args()
    path = STAGE/"qa"
    raw = {} if args.bare else load(path/"pit-ways.json")
    lane = load(path/"pit-lanes.json") if args.lane else {}
    cols = min(len(args.ids), args.cols)
    shots = [sheet(i,*args.size,args.pitch,np.array(args.centre),raw,lane,args.grid) for i in args.ids]
    while len(shots)%cols:
        shots.append(np.zeros_like(shots[0]))
    out = np.vstack([np.hstack(shots[i:i+cols]) for i in range(0,len(shots),cols)])
    cv.imwrite(str(path/f"pits-{args.ids[0]}.jpg"),out,[cv.IMWRITE_JPEG_QUALITY,94])
