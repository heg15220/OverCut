"""RF-3D-01/02/04/05/06, RNF-02/03/04, §7.2. Trace the installed Studio artwork.
Run with Blender in background mode. Does not export meshes or write to the source cache.
"""
import json
import re
import sys
import time
from pathlib import Path
from collections import defaultdict
from contextlib import contextmanager

HERE = Path(__file__).resolve().parent
ASSETS = HERE.parent
CACHE = ASSETS / ".cache/identity"
sys.path[:0] = [str(HERE), str(ASSETS / 'formula'), str(ASSETS / '.cache/atlas-libs')]
sys.dont_write_bytecode = True

import livery
from custom import draw
from build import Car
from design import DATA, INDEX, research, load
from PIL import Image

IDS = list(load(DATA / 'formula-assets.json')['cars'])


def file_record(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, ensure_ascii=False, indent=1) + '\n', encoding='utf8')


def source_context():
    frame = sys._getframe(2)
    result = []
    while frame and len(result) < 6:
        source = frame.f_code.co_filename.replace('\\', '/')
        if '/formula/' not in source:
            break
        result.append(f"{source.split('/formula/')[-1].removesuffix('.py')}:{frame.f_code.co_name}")
        frame = frame.f_back
    return ' '.join(result)


@contextmanager
def observe(words):
    def intercept(self, label, *a, **kw):
        if label:
            words.append((str(label), source_context()))
    word, arc = livery.Brush.word, livery.Brush.arc_letters
    try:
        livery.Brush.word = intercept
        livery.Brush.arc_letters = intercept
        yield
    finally:
        livery.Brush.word = word
        livery.Brush.arc_letters = arc


def collect(identifier, fit=False):
    row = INDEX[identifier]
    d = Car(row, research(row))
    d.guide, d.lod = {}, 0
    if fit or d.year >= 2022:
        d.fit()
    calls = []
    for alt in ([False, True] if "right" in d.art else [False]):
        a = {**d.art, **d.art.get("right", {})} if alt else d.art
        labels = {**d.art.get("labels", {}), **a.get("labels", {})}
        colors = livery.region_colors(d, alt)
        ratios = livery.panel_aspects(d)
        for region, (x, y, x1, y1) in livery.PANELS.items():
            if region == 'mirror':
                if not 1998 <= d.year <= 2009:
                    continue
                from mirrors98 import settings
                if 'print' not in settings(d.id):
                    continue
            left = region.endswith('L')
            k = region[:-1] if left else region
            w, h = x1 - x - 2*livery.GUTTER, y1 - y - 2*livery.GUTTER
            brush = livery.Brush(Image.new('RGB',(w,h),colors[k]),left,ratios.get(k))
            words = []
            with observe(words):
                painted = draw(brush,k,d,colors,labels,alt)
                if k == 'frontFlap':
                    if painted:
                        d.paint_flap = True
                elif not painted:
                    livery.graphic(brush,k,d,a.get('pattern','solid'),colors,labels,alt)
            for label, fn in words:
                calls.append((label,region+('+' if alt else ''),fn))
    return calls


# Review the text in context. E.g. the driver at the cockpit and the IT
# sponsor of a 1994 Simtek can have the same last name as a later driver.
DRIVERS = {
    'Niki Lauda', 'James Hunt', 'Ronnie Peterson', 'Jochen Mass', 'SCHECKTER',
    'Derek Warwick', 'Martin Brundle', 'Ayrton Senna', 'Thierry Boutsen',
    'Adrián Campos', 'STEFAN JOHANSSON', 'JJ LEHTO', 'DAMON HILL',
    'Alesi', 'G FOITEK', 'A L E S I', 'KVYAT', 'Ghinzani', 'Caffi',
    'Stefano', 'BLUNDELL', 'LATIFI', 'HADJAR', 'GASLY', 'BUTTON', 'ALBON',
}
TECHNICAL = {'V10', '15B', 'R.S.', 'A522', 'A524', 'F1', '#JB17', 'HYBRID',
             'GEAR', 'GEARBOX', 'BRAKES', 'HYDRAULIC BRAKES', 'POWERED BY',
             'POWER BY', 'powered', 'Powered By', 'powered by'}


def candidate(label, region, fn):
    p = region.rstrip('+').removesuffix('L')
    if not any(ch.isalpha() for ch in label) or p in ('tyre', 'dash'):
        return False
    if len(label.strip()) < 2 or 'flag_name' in fn or label in DRIVERS:
        return False
    if label in TECHNICAL or re.fullmatch(r'(?:R\.S\.|VJM)\d+',label):
        return False
    if p == 'cockpit' and label == 'MODENA':
        return False
    if p == 'placard' and 'emblem' not in fn:
        # Only the four maker's stamps in instruments98._MARKS belong to
        # the signwriter. TC, gear readouts and chassis codes remain intact.
        return ('instruments98:legends' in fn and
                label in {'momo', 'WILLIAMS F1', 'sparco', 'HONDA'})
    # N. PIQUET, J.J. LEHTO and Ph. Alliot. Do not lose P.R. Reilly etc.
    if p in ('cockpit','cover','fin','nose') and re.match(r'^(?:[A-Z]|J\.J|Ph)\.\s*[A-ZÀ-Ü][A-Za-zÀ-ü]',label):
        return False
    return True


def summarise(data):
    index = defaultdict(lambda:dict(count=0, samples=[]))
    for key, calls in data.items():
        for label, region, fn in calls:
            if not candidate(label, region, fn):
                continue
            obj = index[label]
            obj['count'] += 1
            if len(obj['samples']) < 4:
                obj['samples'].append(key+'/'+region)
    return dict(sorted(index.items(),key=lambda pair:-pair[1]['count']))


def main():
    args = sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
    ids = args or IDS
    start = time.monotonic()
    report, failures = {}, {}
    for i, identifier in enumerate(ids, 1):
        try:
            try:
                calls = collect(identifier)
            except Exception:
                calls = collect(identifier, fit=True)
            report[identifier] = calls
        except Exception as exc:
            import traceback
            traceback.print_exc()
            failures[identifier] = str(exc)
            if len(failures)>4:
                break
        if not i%20 or i == len(ids):
            print(identifier, i, len(report),len(failures),round(time.monotonic()-start,1), flush=True)
            file_record(CACHE / "studio_calls.json",report)
            file_record(CACHE / "words.json",summarise(report))
    if failures:
        raise RuntimeError(failures)


if __name__ == '__main__':
    main()
