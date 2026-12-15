"""Cross-check the loft of each modern nose against the wing's neutral section.

blender --background --factory-startup --python research/modern/nose_check.py -- 2017
Only evaluates the design. No GLB, cache, source file or shared scene is written.
The external loft is a proxy for the crash structure where the skin follows it.
A duct, detachable shroud or wing pylon can hide its true outline.
"""

import sys
from pathlib import Path
import numpy as np

HERE = Path(__file__).resolve().parents[2]
sys.path[:0] = [str(HERE), str(HERE.parent / '.cache/atlas-libs')]
from build import Car
from design import INDEX, research
from frontdatum import CHORD, edge, surface
from shell import nose_shell


def read_shape(d, lod):
    d.lod = lod
    d.guide, d.parts = {}, {}
    nose_shell(d)
    row = np.asarray(d.guide['nose'])
    tip = d.tip[0]
    axis = row[:, 0]
    assert np.min(np.diff(axis)) > 0, d.id + ' folded nose station'

    def slices(y):
        return [np.interp(y, axis, arr) for arr in row[:, 1:].T]

    # Front wing clearance. At each Y station under the nose, include
    # the rising corner of the curved blade at increasing span stations.
    # Do not count the mounting rails as part of the central shell.
    u, h = np.asarray(surface(lod, True)).T
    xs = np.linspace(0, .185, 33)[:, None]
    origin = np.asarray([d.wb + edge(d.year, x) for x in xs[:, 0]])[:, None]
    y = origin - np.linspace(0, CHORD, 121)
    w, b, t, k = slices(y)
    weight = (1 - np.minimum(1, xs/w)**(2/k))**(.5*k)
    belly = (t + b - (t-b)*weight)*.5
    skin = np.interp((origin-y)/CHORD, u, h) + d.floorZ
    gap = (belly-skin)[(xs < w) & (y < tip)]
    minimum = np.min(gap) if len(gap) else np.inf

    def section(y, *, cap=False):
        w, b, t, k = slices(y)
        depth = np.minimum(.1, t-b) if cap else t-b
        # Integrate the superellipse from its crown to the floor of
        # the inspected section. Its exponent varies with the station.
        q = np.linspace(0, 1, 150)[None, :]
        z = np.abs(1 - 2*q*depth[:, None]/(t-b)[:, None])
        breadth = 2*w[:, None]*np.maximum(0, 1-z**(2/k[:, None]))**(k[:, None]*.5)
        area = (.5*(breadth[:, 1:] + breadth[:, :-1])).mean(axis=1)*depth
        return 2*w, b-d.floorZ, area

    # FIA 15.4.3 (2015–17), 15.5.6 (2018–21). The two sections aft of the
    # tip use the upper 100 mm. The linear taper uses the full shape.
    widths, low, areas = section(tip - np.asarray([.05, .15]), cap=True)
    if 'thumbShoulder' in d.form:
        # The extra outboard lift is wholly between the two inspected
        # sections and ends before the pylon. It increases clearance.
        _, lift, edge_y = d.form['thumbShoulder']
        assert 0 < lift and .084 < edge_y <= min(.15, d.form['pylonSetback'])
    along = np.linspace(tip-.15, d.wb+.15, 151)
    taper = section(along)[2] - np.linspace(.02, .06, len(along))
    return np.array([1000*(tip-d.wb), 1000*minimum, 1000*low[0],
                     1000*widths[0], 1e6*areas[0], 1000*widths[1],
                     1e6*areas[1], 1e6*min(taper)])


def main():
    args = sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
    limits = set(arg for arg in args if not arg.startswith('--'))
    errors = 0
    count = 0
    print('Car   XF-tip   gap   D-low   D-width   D-area   E-width   E-area   taper (mm, mm2)')
    for key, row in INDEX.items():
        year = row['year']
        if not 2015 <= year <= 2021 or row['existing']:
            continue
        if limits and key not in limits and str(year) not in limits:
            continue
        d = Car(row, research(row))
        d.fit()
        rows = np.stack([read_shape(d, lod) for lod in range(3)])
        d.finish.mapping_for.cache_clear()
        vals = rows.min(axis=0)
        vals[[3,5]] = rows.max(axis=0)[[3,5]]
        f, gap, low, w, a, wide, big, taper = vals
        minimum = 850 if year <= 2016 else 1050 if year <= 2018 else 1075
        bad = [tag for test, tag in [
            (f < minimum - .01, 'reach'), (gap < 2, 'clearance'),
            (low < 135, 'D-low'), (w > 140.01, 'D-width'), (a <= 9000, 'D-area'),
            (wide > 330.01, 'E-width'), (big <= 20000, 'E-area'),
            (taper < 0, 'taper')] if test]
        count += 1
        errors += bool(bad)
        if bad or '--strict' not in args:
            print(key, *(round(x, 1) if i < 4 else round(x) for i,x in enumerate(vals)), *bad, flush=True)
    print(f'{count} profiles, {errors} to inspect', flush=True)
    if not count or errors and '--strict' in args:
        raise ValueError('Check the selected nose profiles')


if __name__ == '__main__':
    main()
