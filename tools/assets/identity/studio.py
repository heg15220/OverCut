"""RF-3D-01/02/04/05/06, RNF-02/03/04, §7.2. Studio decal pass.

blender --background --factory-startup --disable-autoexec --python-exit-code 2 \
  --python tools/assets/identity/studio.py -- 1999-bar-01 2026-williams-fw48
Use --all [--shard 0/4] for a full catalogue pass, or --baseline to just
compare the unedited paint code with the archived textures. No mesh export.
"""
import argparse
import hashlib
import json
import sys
import time
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
from studio_inventory import CACHE, IDS, INDEX, Car, research, livery, file_record
from PIL import Image, ImageChops

BASE = CACHE.parent / "formula/build"
OUT = CACHE / "studio"
LAYERS = {"coachwork.png": (4096,4096), "finish.png": (1024,1024)}


def digest(path):
    with path.open('rb') as f:
        return hashlib.file_digest(f, 'sha256').hexdigest()


def render(d, alternate):
    # Execute the same artwork recipes twice without changing the source cache.
    layers = {}

    def capture(image, path, *args, **kw):
        name = path.name
        assert image.mode == 'RGB' and image.size == LAYERS[name], name
        layers[name] = image

    with patch.object(Image.Image, 'save', capture):
        livery.atlas(d, Path('.'), alternate)
    assert set(layers) == set(LAYERS)
    return layers


def delta(first, second):
    # A change in *any* of R/G/B counts, including single-code differences.
    r,g,b = ImageChops.difference(first, second).split()
    return ImageChops.lighter(r, ImageChops.lighter(g,b)).point([0]+[255]*255)


def changed(mask):
    return mask.histogram()[255]


def chart_box(name):
    return tuple(n*livery.SCALE for n in livery.PANELS[name])


def compare(source, pristine, artwork, output):
    before_sha = digest(source)
    with Image.open(source) as archived:
        assert archived.mode == pristine.mode and archived.size == pristine.size
        drift = delta(archived, pristine)
        report = {"originalSHA256": before_sha, "baselineDelta": changed(drift)}
        if artwork is None:
            if source.name == 'coachwork.png' and report['baselineDelta']:
                conflict = {p: changed(drift.crop(chart_box(p))) for p in livery.PANELS}
                print("Drift", source.parents[1].name, drift.getbbox(),
                      {k:v for k,v in conflict.items() if v}, flush=True)
            return report
        mask = delta(pristine, artwork)
        if report['baselineDelta']:
            # Historical cache revisions may vary outside the printed areas.
            # Do not silently use today's paint over a different base.
            overlap = changed(ImageChops.multiply(drift, mask))
            if overlap:
                raise ValueError(f"{source}: {overlap} changed pixels have a conflicting base")
            artwork = Image.composite(artwork, archived, mask)
            report["preservedBaselinePixels"] = report["baselineDelta"]
        if source.name == 'coachwork.png':
            panels = {p: changed(mask.crop(chart_box(p))) for p in livery.PANELS}
            for p in ('tyre', 'dash'):
                if panels[p]:
                    raise ValueError(f"{source}: technical chart {p} altered")
            if changed(mask) != sum(panels.values()):
                raise ValueError(f"{source}: paint palette or UV layout altered")
            if not any(panels.values()):
                raise ValueError(f"{source}: empty decal pass")
            report["panels"] = {p:v for p,v in panels.items() if v}
        report["changedPixels"] = changed(mask)
        output.parent.mkdir(parents=True, exist_ok=True)
        artwork.save(output, compress_level=2)
        report["sha256"] = digest(output)
    return report


def process(identifier, dest, baseline):
    row = INDEX[identifier]
    d = Car(row, research(row))
    d.fit()
    sides = ['','right'] if 'right' in d.art else ['']
    report = {"id": identifier, "layers": {}}
    for side in sides:
        history = list(d.drawn_panels), getattr(d,'paint_flap',False)
        originals = render(d, bool(side))
        replacement = {}
        if not baseline:
            from studio_words import repaint
            d.drawn_panels[:], d.paint_flap = history
            # Discard the full side projection reused by four UV charts.
            # Otherwise a second pass could silently re-use original sponsors.
            d.__dict__.pop('_flank_art',None)
            with repaint(d, report):
                replacement = render(d, bool(side))
        for name in LAYERS:
            layer = Path(side) / name
            report["layers"][layer.as_posix()] = compare(
                BASE / identifier / "textures" / layer, originals.pop(name),
                replacement.pop(name, None), dest / layer)
    return report


def paint(identifier, baseline=False, previous_guides=False):
    from studio_revision import previous, STUDIO2_GUIDES, REVISION
    if identifier not in IDS:
        raise ValueError(f"Unknown Studio asset {identifier}")
    previous.switch(previous_guides or identifier in STUDIO2_GUIDES)
    OUT.mkdir(parents=True,exist_ok=True)
    with TemporaryDirectory(prefix=identifier+'-', dir=OUT) as work:
        dest = Path(work)
        report = process(identifier, dest, baseline)
        if previous.active:
            report['projectionGuides'] = REVISION
        if not baseline:
            file_record(dest / "identity.json", report)
            for layer in [*report["layers"], "identity.json"]:
                target = OUT / identifier / layer
                target.parent.mkdir(parents=True,exist_ok=True)
                (dest / layer).replace(target)
        return report


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("ids", nargs="*")
    parser.add_argument("--all", action="store_true")
    parser.add_argument("--years", metavar="FIRST:LAST", help="inclusive year range")
    parser.add_argument("--shard", default="0/1", help="zero-based index/count")
    parser.add_argument("--baseline", action="store_true")
    parser.add_argument("--studio2", action="store_true")
    args = parser.parse_args(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else [])
    if sum(map(bool,(args.ids,args.all,args.years))) != 1:
        parser.error('Choose --all, --years, or one or more Studio IDs')
    first, stride = map(int,args.shard.split('/'))
    if not 0 <= first < stride:
        parser.error('Expected 0 <= index < count')
    ids = args.ids or IDS
    if args.years:
        lower,upper = map(int,args.years.split(':'))
        ids = [key for key in ids if lower <= int(key[:4]) <= upper]
        if not ids:
            parser.error('No Studio IDs in range')
    ids = ids[first::stride]
    start = time.monotonic()
    for i, identifier in enumerate(ids, 1):
        info = paint(identifier, args.baseline, args.studio2)
        print(f"{i}/{len(ids)} {identifier} {time.monotonic()-start:.1f}s", {
            k:[v['baselineDelta'], v.get('changedPixels')] for k,v in info['layers'].items()
        }, flush=True)


if __name__ == '__main__':
    main()
