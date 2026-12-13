"""SRS §7.2 RF-3D-02/03 RNF-02/03/05. Offline support for untagged gables.

Both slopes must be observable in the height-above-ground raster. The
rectangle, ridge position and rise limit match architecture.pitched().
"""
from atlasgeo import np, shp


def _profile(along, across, height, half, length):
    # Signed cross-section in [-1,1]. Use robust samples near the ridge and
    # BOTH eaves before fitting; one tilted plane must not count as a gable.
    span = 1 - np.abs(across)
    crest = span >= .73
    if crest.sum() < 5:
        return None
    top = np.median(height[crest])
    tip = np.median(span[crest])
    slopes = []
    sides = (across < -1e-6, across > 1e-6)
    for side in sides:
        edge = side & (span <= .36)
        if edge.sum() < 4 or side.sum() < 11:
            return None
        slopes.append((top-np.median(height[edge]))/(tip-np.median(span[edge])))
    rise = sum(slopes)/2
    if min(slopes) < .44 or min(slopes) < .51*rise or not .55 <= rise <= 8:
        return None
    eave = np.median(height-rise*span)
    # Trim chimneys, occasional mixed edge pixels, and sparse scanner noise.
    # A majority must still support the same roof, including both ends.
    for factor in (1.45, 1.):
        limit = factor*np.clip(.18*rise+.1,.28,.59)
        accepted = np.abs(height-(eave+rise*span)) <= limit
        if accepted.sum() < max(24,.72*len(height)):
            return None
        x,y = span[accepted],height[accepted]
        dx = x-x.mean()
        variation = dx@dx
        if variation < .03*len(x):
            return None
        rise = (dx@y)/variation
        eave = y.mean()-rise*x.mean()
    if not (1.65 <= eave <= 65 and .65 <= rise <= 7 and .085 <= rise/half <= 1.4):
        return None
    # A hip drops at the ends. Inspect these before rejecting outliers so a
    # short triangular end cannot just disappear from an otherwise good fit.
    for sign in (-1,1):
        end = (span > .63) & (sign*along > max(.66,1-half/length))
        if end.sum() < 2 or abs(np.median(height[end]-eave-rise*span[end])) > .23*rise:
            return None
    # Steps and vents can yield a good overall correlation while the lower
    # and upper sections are themselves level. A barrel curves continuously.
    gradients = []
    for zone in (x < .49,x > .54):
        short = x[zone]
        delta = short-short.mean()
        if delta@delta < .012:
            return None
        gradients.append((delta@y[zone])/(delta@delta))
    if min(gradients) < rise*.32 or abs(gradients[0]-gradients[1]) > rise*.91:
        return None
    for side in sides:
        mask = accepted & side
        if mask.sum() < .61*side.sum():
            return None
        # Each face needs samples near the eave, halfway up, and near the
        # ridge. Also test each face's slope independently after trimming.
        section = span[mask]
        if (np.count_nonzero(section < .36) < 3 or
            np.count_nonzero((section >= .36) & (section <= .67)) < 3 or
            np.count_nonzero(section > .67) < 3):
            return None
        delta = section-section.mean()
        slope = (delta@height[mask])/(delta@delta)
        if not .58*rise <= slope <= 1.42*rise:
            return None
        for sign in (-1,1):
            end = side & (along*sign > .44)
            if (accepted & end).sum() < max(3,.55*end.sum()):
                return None
    # The residual must be small in metres AND materially better than any
    # flat or sloping single roof fitted to these same points.
    residual = y-eave-rise*x
    sse = residual@residual
    if sse > len(x)*min(.32,.16*rise)**2:
        return None
    plane = np.column_stack((np.ones(len(x)),along[accepted],across[accepted]))
    errors = y-plane@np.linalg.lstsq(plane,y,rcond=None)[0]
    if sse >= .48*(errors@errors):
        return None
    return round(float(eave),2), round(float(rise),2)


def fit(site, polygon):
    """Return local eave height and ridge rise in metres, or None without evidence."""
    cloud = site.lidar
    if (not cloud.present or cloud.historic or cloud.indoor or getattr(site,"epoch",False)
            or cloud.info.get("groundOnly") or cloud.info.get("eraMismatch")
            or cloud.step > 1.25 or not cloud.info.get("hasClasses")):
        return None
    source = cloud.info.get("source","").lower()
    if not (cloud.info.get("pointCount") or "lidar" in source or "laserscanning" in source):
        return None
    if polygon.is_empty or polygon.geom_type != "Polygon" or polygon.interiors:
        return None
    area = polygon.area
    if area < 36 or area > 5500:
        return None
    rect = np.asarray(polygon.minimum_rotated_rectangle.exterior.coords)
    edges = np.diff(rect,axis=0)
    widths = np.linalg.norm(edges,axis=1)
    length, width = widths.max(), widths.min()
    step = cloud.step
    if width < max(4.5, 5.7*step) or width > 50 or length > 165 or area < length*width*.78:
        return None
    axis = edges[widths.argmax()]/length
    centre = rect[:4].mean(0)
    # Keep the true half-cell offset of the flight. Its window can differ
    # from the scene crop. Avoid sampling the rest of the site's raster.
    corners = (np.array(polygon.bounds).reshape(2,2)-cloud.origin)/step
    (x,z),(right,bottom) = np.clip(np.ceil(corners-.5).astype(int),0,cloud.n)
    if right <= x or bottom <= z:
        return None
    values = cloud.height[z:bottom,x:right]
    classes = cloud.cls[z:bottom,x:right]
    # USGS class 0 here means an unlabelled non-ground return. Some flights
    # have no building labels. Always reject ground (1) and vegetation (2).
    rows,cols = np.nonzero(((classes==0)|(classes==3))&(values>=1.45)&(values<75))
    minimum = max(28,.44*area/step**2)
    if len(rows) < minimum:
        return None
    east = cloud.origin[0]+(x+cols+.5)*step
    south = cloud.origin[1]+(z+rows+.5)*step
    dx,dz = east-centre[0], south-centre[1]
    across = (dz*axis[0]-dx*axis[1])*2/width
    along = (dx*axis[0]+dz*axis[1])*2/length
    inside = ((np.abs(across) < 1-.7*step/width) &
              (np.abs(along) < 1-.7*step/length) &
              shp.contains_xy(polygon,east,south))
    if inside.sum() < minimum:
        return None
    return _profile(along[inside], across[inside], values[rows[inside],cols[inside]], width/2, length)
