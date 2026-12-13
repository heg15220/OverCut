"""RF-3D-02/03 §7.2. North-up control plots to spot bad registrations."""
from atlasgeo import STAGE, Venue, np, cv, sys, selection

QA = STAGE / "qa"
QA.mkdir(exist_ok=True)
def panel(site, width, mask=True, pad=1.28):
    track = site.frames[:, :2]
    span = np.ptp(track, axis=0).max() * pad
    corner = (track.min(0) + track.max(0) - span)/2
    bgr = site.raster(width, corner, span)
    scale = width / span
    px = lambda p: np.rint((np.asarray(p) - corner)*scale-0.5).astype("i4")
    if mask:
        overlay = bgr.copy()
        cv.polylines(overlay, [px(track)], False, (0,255,255), 1 if width < 600 else 2, cv.LINE_AA)
        for f in site.context["features"]:
            if f["kind"] == "grandstand":
                cv.polylines(overlay,[px(f["points"])],True,(255,0,255),2,cv.LINE_AA)
        bgr = cv.addWeighted(overlay,0.72,bgr,0.28,0)
        cv.circle(bgr, tuple(px(track[0])), 4,(0,0,255),-1)
        cv.arrowedLine(bgr,tuple(px(track[0])),tuple(px(track[len(track)//48])),(25,240,30),2,cv.LINE_AA,tipLength=0.36)
    title = f"{site.id:03} {site.site['name'].encode('ascii','replace').decode()[:23]} {site.ortho['size']/site.ortho['width']:.1f}m/px"
    cv.rectangle(bgr,(0,0),(width,21),(23,23,23),-1)
    cv.putText(bgr,title,(7,15),cv.FONT_HERSHEY_SIMPLEX,0.42,(230,238,240),1,cv.LINE_AA)
    return bgr

if __name__ == "__main__":
    ids = selection([n for n in sys.argv[1:] if n.isnumeric()])
    if "--single" in sys.argv:
        for i in ids:
            cv.imwrite(str(QA / f"reg{i}.jpg"),panel(Venue(i),1400, "--plain" not in sys.argv),[cv.IMWRITE_JPEG_QUALITY,94])
    else:
        for start in range(0,len(ids),12):
            data = np.zeros((3*382,4*382,3),np.uint8)
            for k, i in enumerate(ids[start:start+12]):
                v = Venue(i)
                row,col = divmod(k,4)
                data[row*382:row*382+380,col*382:col*382+380]=panel(v,380)
            cv.imwrite(str(QA/f"sheet{ids[start]}.jpg"),data,[cv.IMWRITE_JPEG_QUALITY,94])
