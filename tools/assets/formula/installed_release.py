"""Private distribution of the car files installed in OverCut Manager.

RF-3D-01/02/04/05/06 and RNF-02/03/04, SRS §§7.2–7.3, ADR-001.
The Web ZIPs come directly from the game. Older, unchanged editions keep
their own Blender sources. This operation creates a snapshot, not an audit
or a certification of the generator against all previous seasons.
"""
import argparse
from concurrent.futures import ThreadPoolExecutor
import json
from pathlib import Path
import zipfile

from bundles import DEST, KINDS, RANGES, WORK, filename, folder_for, selected
from checkpoint import members
from publish import ASSETS, DATA, EDITIONS, INDEX, atomic
from series import STUDIO, load, sha


ARCHIVE = 'OverCut-Manager-Originales-1976-2026.zip'
SAFETY = 'OverCut-Manager-Safety-Car.zip'
INDICES = ('formula-assets.json', 'manager-assets.json', 'safety-car.json')


def legacy():
    # Keep historical alternatives present on disk, even the 2023 Alfa
    # Romeo that is not selected by the current season pack. No logs.
    for year in sorted((ASSETS/'cars').iterdir()):
        if year.is_dir() and year.name.isdecimal():
            for path in sorted(year.rglob('*.glb')):
                yield path, path.relative_to(ASSETS).as_posix()
    for path in sorted((ASSETS/'thumbs').glob('[0-9][0-9][0-9][0-9]-*.png')):
        yield path, path.relative_to(ASSETS).as_posix()


def safety():
    for path in sorted((ASSETS/'safety-car').rglob('*.glb')):
        yield path, path.relative_to(ASSETS).as_posix()
    yield ASSETS/'thumbs/safety-car.png', 'thumbs/safety-car.png'


def scenes(kind, start, end):
    keys = selected(start, end)
    if kind == 'Web':
        for key in keys:
            if not INDEX[key]['entered']:
                continue
            for edition in EDITIONS:
                photo = edition == 'thumb'
                name = key + ('.png' if photo else f'.{edition}.glb')
                dest = Path('thumbs' if photo else 'cars')/'formula'/key[:4]/name
                yield ASSETS/dest, dest.as_posix()
    else:
        yield from members(kind, keys)
        if kind == 'GLB':
            for key in keys:
                if not INDEX[key]['entered']:
                    for path in sorted((WORK/key/'web').glob(key+'.*')):
                        if path.suffix in ('.glb', '.png'):
                            yield path, folder_for(key)+'Web/'+path.name


def archive(job):
    name, files, raw = job
    out = DEST/name
    tmp = out.with_suffix('.partial')
    mode = zipfile.ZIP_DEFLATED if raw else zipfile.ZIP_STORED
    entries = []
    with zipfile.ZipFile(tmp, 'w', compression=mode, compresslevel=2 if raw else None,
                         allowZip64=False) as package:
        for src, target in files:
            package.write(src, target)
            entries.append(target)
    if not entries or tmp.stat().st_size >= 2_000_000_000:
        raise ValueError(f'Cannot publish {name} as one release asset')
    tmp.replace(out)
    print(name, out.stat().st_size, len(entries), 'files,',
          sum(e.endswith('.glb') for e in entries), 'GLBs', flush=True)


def metadata():
    copies = []
    for name in INDICES:
        path = DEST/name
        atomic(path, DATA/name)
        copies.append(path)
    packages = [DEST/ARCHIVE, DEST/SAFETY]
    packages += [DEST/filename(kind, *period) for kind in KINDS for period in RANGES]
    inventory = {}
    for path in packages:
        with zipfile.ZipFile(path) as package:
            contents = package.namelist()
        inventory[path.name] = {'bytes': path.stat().st_size,
                                'glb': sum(p.endswith('.glb') for p in contents),
                                'blend': sum(p.endswith('.blend') for p in contents),
                                'png': sum(p.endswith('.png') for p in contents)}
    doc = load(DEST/'formula-assets.json')
    index = DEST/'distribucion.json'
    atomic(index, content=(json.dumps({'edition': STUDIO, 'manifest': doc['hash'],
        'packages': inventory}, indent=2)+'\n').encode())
    targets = sorted(packages + copies + [index])
    sums = ''.join(sha(item)+'  '+item.name+'\n' for item in targets)
    atomic(DEST/'SHA256SUMS.txt', content=sums.encode())
    print(len(targets)+1, 'release assets, manifest', doc['hash'],
          sum(p.stat().st_size for p in targets), 'bytes', flush=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('groups', nargs='+', choices=['originals', 'safety', 'metadata', 'all',
                                                       *(str(a) for a, _ in RANGES)])
    args = parser.parse_args()
    DEST.mkdir(parents=True, exist_ok=True)
    sections = set(args.groups)
    jobs = []
    if 'originals' in sections or 'all' in sections:
        jobs.append((ARCHIVE, legacy(), False))
    if 'safety' in sections or 'all' in sections:
        jobs.append((SAFETY, safety(), False))
    for start, end in RANGES:
        if str(start) in sections or 'all' in sections:
            for kind in KINDS:
                jobs.append((filename(kind, start, end), scenes(kind, start, end), kind == 'GLB'))
    with ThreadPoolExecutor(max_workers=3) as pool:
        list(pool.map(archive, jobs))
    if 'metadata' in sections or 'all' in sections:
        metadata()


if __name__ == '__main__':
    main()
