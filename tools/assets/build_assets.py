"""Pipeline offline de assets de OverCut Manager (ADR-001, SRS 4.3, fase 2).

Uso (desde la raíz del repo OverCut o desde tools/assets):
  python tools/assets/build_assets.py [cars] [heroes] [circuits] [pitlane] [splines] [manifest] [steering] [cockpit] [helmets] [crowd] [--only <id>] [--jobs 3] [--force] [--renders <carpeta>] [--review <carpeta>] [--keep-circuits] [--keep-cars] [--split-renders <carpeta>] [flaps [--dry] [--renders [carpeta]]]
  python tools/assets/build_assets.py --list-stages [etapas...]   lista las etapas que se ejecutarían, en orden, sin ejecutarlas
  python tools/assets/build_assets.py --help                      este texto

Sin etapas, ejecuta cars, circuits y manifest. Las etapas pedidas se ejecutan siempre en el orden del diccionario
STAGES (abajo), no en el de la línea de órdenes. Cada paso se salta si su salida ya existe y es más nueva que su
entrada (--force lo repite). Necesita: gh (GitHub CLI), Blender 5.2 (BLENDER_BIN), Node con las dependencias de
tools/assets (npm install) y toktx de KTX-Software (KTX_BIN o <caché>/ktx/bin).

Caché (HUD-PIT §8.3): OVERCUT_ASSETS_CACHE apunta la caché (raw, out, ktx/bin, geo, splines, helmets, mpfb...) a la
de otro checkout, p. ej. el principal desde un worktree; OVERCUT_ASSETS_OUT apunta solo la carpeta de salida
procesada (out). Sin ellas, tools/assets/.cache de este checkout. Un worktree las apunta al principal en solo lectura
y escribe sus salidas nuevas en su subcarpeta (flaps/, pitlane/, crew/).

Etapas (orden de ejecución):

  circuits  extrae la spline del asfalto, la alinea (sentido f1db, meta, reflexión), prepara el GLB del
            circuito y lo comprime, saca la calle de boxes, mide la anchura y calcula la trazada (racing_line.mjs);
            deja vistas cenitales de revisión en .cache/preview/.

  pitlane   (HUD-PIT HP-4) calle de boxes revisada a mano de los circuitos con assets.config.json review.pit:
            blender/extract_pitlane.py --review sobre el GLB ya preparado por circuits (que no se rehace), con los
            extremos en el borde de la pista del lado del pit si la revisión lo pide (startAtEdge/endAtEdge), y sus
            marcas (racing_line.mjs) y la vista de revisión <id>.review.png (blender/review_pitlane.py: calle,
            entrada, salida, boxes, marcas y rejilla (s, d) sobre la malla). Escribe solo en <caché>/pitlane/;
            manifest y splines la prefieren a la automática. Solo con la etapa explícita; después, `splines`
            reescribe data/splines.json.

  cars      descarga los GLB de las temporadas configuradas, normaliza y genera LOD con Blender, comprime con
            gltf-transform (Meshopt + KTX2) y renderiza la miniatura del showroom.

  heroes    solo el nivel hero del showroom (texturas de hasta 2048 px sobre la geometría del LOD0), sin Blender;
            la etapa cars ya lo incluye. No se ejecuta si también se pide cars.

  steering  busca el volante de cada coche ya procesado (blender/find_steering.py: por nombre de material u
            objeto y, si no, por geometría) y escribe data/car-steering.json, donde three/assets/assetCar.js pone
            la pantalla del volante (RF-3D-05, CAM-C4 VIEW-15). Solo con esta etapa explícita; --renders <carpeta>
            deja imágenes de revisión por coche (vista del piloto con la pantalla en verde, corte lateral, cámara
            Visor con la pantalla antigua en amarillo). Revisión a mano en assets.config.json steering.review.
            Después separa el volante medido de cada coche en su propio nodo `steering_wheel` (blender/
            split_steering.py: origen en el centro del aro, Z local = la columna hacia el piloto) en todos sus LOD,
            <id>.lod<k>.steer.glb, que la etapa cars comprime en lugar de los LOD sin separar (lo hace esta misma
            etapa al final); con --split-renders <carpeta>, <id>.split.png (el nodo a 0°, +90° y -90° y un corte lateral). Los márgenes del
            corte en assets.config.json steering.split y, por coche, steering.review.<id>.split (RF-3D-05, RF-3D-04).
            El estado de cada coche (split o fallback con su motivo) va a data/car-steering.json `node`.

  flaps     (HUD-PIT HP-3) separa los alerones móviles de cada coche de una temporada con fila en cameras.json
            aeroFlaps (DRS 2011-2025: el flap trasero; aero activa 2026: también las aletas delanteras) en nodos propios
            aero_flap_rear / aero_flap_front_l / _r (blender/split_flaps.py: detección geométrica entre las placas,
            bisagra medida, aceptación automática con los umbrales de assets.config.json flaps.split y por coche
            flaps.review.<id>). Parte del LOD0 con el volante separado si está al día; deja <caché>/flaps/
            <id>.lod<k>.aero.glb y <id>.aero.json, escribe data/car-flaps.json y comprime en public/ los LOD de los
            coches aceptados (solo si caben en 8 MB, RNF-03); la etapa cars los usa después (lod_source: aero > steer >
            plano). Solo con la etapa explícita; --only <regex de id>; --dry solo mide (sin GLB ni renders);
            --renders [carpeta] deja <caché>/flaps/renders/<id>.flaps.png (corte lateral cerrado y abierto, 3/4 trasera
            y, con aero activa, 3/4 delantera) para la revisión humana. No toca manager-assets.json.

  tyres     separa el neumático de cada rueda de cada coche GLB en su malla tyre_fl|fr|rl|rr de goma lisa sin textura y
            mide el perfil de sus flancos (blender/split_tyres.py, geométrico; umbrales en assets.config.json
            tyres.split, revisión en tyres.review.<id>). Parte del LOD0 de lod_source (alerones y volante separados si
            lo están); deja <caché>/tyres/<id>.lod<k>.tyres.glb y <id>.tyres.json, escribe data/car-tyres.json,
            comprime los LOD y el hero en <public>/cars/ (solo si caben en 8 MB, RNF-03; OVERCUT_ASSETS_PUBLIC para
            dejarlos aparte) y pone al día esas entradas de manager-assets.json (bytes, sha256, triángulos, modified,
            hash). Solo con la etapa explícita; --only <regex de id>; --dry solo mide; --renders [carpeta] deja
            <caché>/tyres/renders/<id>.tyres.png. La vista pasa la marca del compuesto por ese perfil (RF-SIM-03).

  frontwing (INCIDENTS INC-5) separa el alerón delantero de cada coche GLB (con el morro bajo que se cambia con él) en
            el nodo front_wing con sus placas laterales front_wing_ep_l/_r (blender/split_frontwing.py, geométrico;
            umbrales en assets.config.json frontwing.split, revisión en frontwing.review.<id>; nunca con licencia ND).
            Parte del LOD0 de lod_source sin esta etapa (neumáticos, alerones y volante separados si lo están); deja
            <caché>/frontwing/<id>.lod<k>.fw.glb y <id>.fw.json, escribe data/car-frontwing.json, comprime los LOD y el
            hero en <public>/cars/ (solo si caben en 8 MB, RNF-03) y pone al día esas entradas de manager-assets.json.
            Solo con la etapa explícita; --only <regex de id>; --dry solo mide. La vista dibuja con él los daños del
            alerón (three/fx/carDamage.js).

  cockpit   mide el borde de la cabina junto a la cabeza del piloto de cada coche procesado (cockpit_rims.mjs,
            sin Blender) y escribe data/car-cockpit.json, de donde three/assets/helmets.js seatFor sienta la cabeza a
            la altura de su época (driver-figure.json seat.headAboveRimM; RF-3D-05, RF-3D-06). Solo con esta etapa
            explícita y después de steering; --only <regex de id>. Revisión a mano en assets.config.json cockpit.review.

  helmets   cascos con librea propia sobre la base de malla CC BY 4.0 modificada (data/helmet-base.json; la prepara
            blender/prepare_helmet_base.py cuando cambian sus entradas): textura por diseño (helmet_livery.py), un
            GLB por diseño, época y LOD (blender/build_helmet.py) en public/manager-assets/helmets/, miniatura por diseño en
            helmets/thumbs/, piloto genérico humano por época (blender/build_driver_human.py con MPFB, que instala
            setup_mpfb.py en .cache/mpfb/) en driver/ y el manifiesto data/manager-helmets.json. Solo con la etapa
            explícita; --only <designId|driverId>[,...]; --only-driver rehace solo el piloto y el manifiesto (sin
            tocar los cascos); --review <carpeta> deja vistas de frente, tres cuartos, lateral y trasera de cada
            diseño y el piloto con casco (con --only-driver, solo el piloto: frente, lado, 3/4, cenital, T-cam,
            cabeza y agarre del volante).

  crew      mecánicos de boxes (HUD-PIT HP-5): figura de pie de MakeHuman (MPFB, la instalación de setup_mpfb.py en la
            caché) con mono propio y el casco de la base de Miopass ya preparada para los cascos (CC-BY 4.0,
            modificada), esqueleto de 15 huesos con reposo identidad, y herramientas (blender/build_crew_figure.py y build_crew_tools.py).
            Salidas de Blender en <caché>/crew/, GLB en public/manager-assets/crew/, data/pit-crew-assets.json y
            las poses medidas en data/balance/pit-crew.json. Solo con la etapa explícita; --force la repite;
            --review <carpeta> deja la figura de frente y de lado.

  crowd     gradas de cada circuito GLB ya preparado por circuits (blender/extract_stands.py: superficies que suben
            hacia fuera desde la pista, escalonadas, bajo techo o con detalle de color que no es hierba) ->
            data/crowd-stands.json, de donde three/crowd pone el público (RF-3D-01, RF-3D-04, RNF-02). Solo con la
            etapa explícita; --only <regex de splineId>; --force la repite. Salidas y cenitales de revisión en
            <caché>/crowd/<id>.stands.{json,png,log}. Circuito nuevo: `python tools/assets/build_assets.py circuits
            crowd --only <id>` (o solo `crowd --only <id>` si circuits ya lo preparó).

  manifest  escribe manager-assets.json (SRS 4.3) con licencia y autor sacados de cada GLB, el fichero
            compacto de splines que lee el motor y copia las splines completas junto a los GLB. Con
            --keep-circuits rehace solo las entradas de los coches y deja los circuitos y las splines del motor
            como estaban (tras `steering`, sin la caché de circuitos). Con --keep-cars, lo contrario: rehace solo los
            circuitos (y data/splines.json) y deja los coches como estaban.

  splines   solo data/splines.json (motor): bucle, calle de boxes y datos de pista (anchura, trazada, curvatura,
            marcas del pit lane; docs/manager/SIM-FISICA.md WP1), sin tocar el manifiesto. No se ejecuta si también
            se pide manifest (que ya lo escribe).

Los binarios generados van a overcut/frontend/public/manager-assets/ (ignorado por git; se sirven con nginx).
El manifiesto y las splines del motor sí se versionan.
"""

import concurrent.futures
import hashlib
import json
import math
import os
import re
import shutil
import struct
import subprocess
import sys
import time
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent.parent
# HUD-PIT §8.3 (HP-0): every stage reads its cache from OVERCUT_ASSETS_CACHE (the main checkout's from a worktree) and
# its processed output from OVERCUT_ASSETS_OUT; both default to this checkout's tools/assets/.cache.
CACHE = Path(os.environ["OVERCUT_ASSETS_CACHE"]).resolve() if os.environ.get("OVERCUT_ASSETS_CACHE") else HERE / ".cache"
RAW = CACHE / "raw"
OUT = Path(os.environ["OVERCUT_ASSETS_OUT"]).resolve() if os.environ.get("OVERCUT_ASSETS_OUT") else CACHE / "out"
# The steering stage only reads the processed cars (OUT/cars, read-only from another checkout) and writes its own
# results under this checkout's .cache/steering.
CARS_IN = OUT / "cars"
STEERING = HERE / ".cache" / "steering"
CONFIG = json.loads((HERE / "assets.config.json").read_text(encoding="utf-8"))
CURATED = ROOT / "overcut/frontend/src/modules/overcutManager/data/seasons/curated/car-assets.json"
# OVERCUT_ASSETS_PUBLIC stages the published GLBs elsewhere (e.g. a worktree that copies them to the main checkout at
# the end, keeping backups); by default the checkout's public/manager-assets.
PUBLIC = Path(os.environ["OVERCUT_ASSETS_PUBLIC"]).resolve() if os.environ.get("OVERCUT_ASSETS_PUBLIC") else ROOT / CONFIG["publicDir"]
BLENDER = os.environ.get("BLENDER_BIN", r"C:\Program Files\Blender Foundation\Blender 5.2\blender.exe")
KTX_BIN = os.environ.get("KTX_BIN", str(CACHE / "ktx" / "bin"))
GEO = CACHE / "geo" / "f1-circuits.geojson"
NPX = "npx.cmd" if os.name == "nt" else "npx"
PIPELINE_VERSION = 1


def log(*parts):
    print(time.strftime("%H:%M:%S"), *parts, flush=True)


def newer(target, *sources):
    target = Path(target)
    return target.exists() and all(target.stat().st_mtime >= Path(s).stat().st_mtime for s in sources if Path(s).exists())


def run(cmd, logfile=None, extra_env=None):
    env = dict(os.environ)
    env.update(extra_env or {})
    env["PATH"] = KTX_BIN + os.pathsep + env.get("PATH", "")
    with open(logfile, "w", encoding="utf-8", errors="replace") if logfile else open(os.devnull, "w") as handle:
        result = subprocess.run(cmd, stdout=handle, stderr=subprocess.STDOUT, env=env, cwd=HERE)
    if result.returncode != 0:
        raise RuntimeError(f"falló ({result.returncode}): {' '.join(map(str, cmd))}" + (f" — ver {logfile}" if logfile else ""))


def blender(script, *args, logfile=None, strict=False, extra_env=None):
    # strict: --python-exit-code 1, para que una excepción del script pare la build (cascos y su base; los coches y
    # circuitos siguen como estaban hasta probarlo con ellos). extra_env: p. ej. BLENDER_USER_RESOURCES de MPFB.
    flags = ["--python-exit-code", "1"] if strict else []
    run([BLENDER, "-b", *flags, "--python", str(HERE / "blender" / script), "--", *map(str, args)], logfile, extra_env)


def download(release, file):
    target = RAW / release / file
    if not target.exists():
        target.parent.mkdir(parents=True, exist_ok=True)
        log("descarga", release, file)
        run(["gh", "release", "download", release, "-R", CONFIG["repo"], "-D", str(target.parent), "-p", file, "--skip-existing"])
    return target


def glb_json(path):
    with open(path, "rb") as handle:
        header = handle.read(20)
        magic, _, _, length, _ = struct.unpack("<IIIII", header)
        if magic != 0x46546C67:
            raise ValueError(f"{path} no es GLB")
        return json.loads(handle.read(length))


def sha256(path):
    digest = hashlib.sha256()
    with open(path, "rb") as handle:
        for block in iter(lambda: handle.read(1 << 20), b""):
            digest.update(block)
    return digest.hexdigest()


def provenance(path):
    """Autor, licencia y fuente: Sketchfab los deja en asset.extras de cada GLB."""
    extras = glb_json(path).get("asset", {}).get("extras", {}) or {}
    license_text = extras.get("license", "")
    spdx = license_text.split(" ")[0] if license_text else None
    author = extras.get("author") or None
    if author and " (http" in author:
        # Sketchfab escribe "Nombre (https://sketchfab.com/usuario)": el enlace ya va en `source`.
        author = author.split(" (http")[0]
    return {
        "author": author,
        "license": spdx,
        "licenseText": license_text or None,
        "source": extras.get("source"),
        "title": extras.get("title"),
    }


def compress(src, dst, texture_size, keep_nodes, extra=(), logfile=None):
    dst.parent.mkdir(parents=True, exist_ok=True)
    cmd = [NPX, "gltf-transform", "optimize", str(src), str(dst), "--compress", "meshopt", "--texture-compress", "ktx2",
           "--texture-size", str(texture_size), "--simplify", "false"]
    if keep_nodes:
        # Las ruedas tienen que seguir siendo nodos con nombre.
        cmd += ["--flatten", "false", "--join", "false", "--instance", "false", "--palette", "false"]
    cmd += list(extra)
    run(cmd, logfile=str(logfile or (str(dst) + ".log")))


# ---------------------------------------------------------------------- hero

# Nivel "hero" (RF-3D-06, RNF-03): la geometría del LOD0 con texturas de hasta 2048 px. Solo lo carga el showroom
# (un coche en primer plano), así que no pesa en la descarga del GP ni en la memoria de vídeo de los 22 coches de
# la carrera, que siguen con LOD0-2 a 1024/512/256. Escalera de tamaños (color base ETC1S, mapas normales /
# rugosidad / oclusión UASTC): el primero que cabe en el presupuesto; si ninguno mejora el LOD0, no hay hero.
HERO_BUDGET = 8 * 1024 * 1024 - 384 * 1024   # 7,6 MiB: margen bajo el contrato de 8 MiB por fichero
# El color base es lo que se nota de cerca (logos, números, patrocinadores); los mapas normales a 1024 ya dan el relieve.
HERO_LADDER = [(2048, 1024), (1536, 1024)]
# Si el LOD0 ya pesa esto, es la geometría la que llena el presupuesto: no cabe un hero con más textura.
HERO_SKIP_LOD0 = 6.8 * 1024 * 1024
UASTC_SLOTS = "{normalTexture,occlusionTexture,metallicRoughnessTexture}"


def _image_dims(raw):
    if raw[:4] == b"\x89PNG":
        return struct.unpack(">II", raw[16:24])
    i = 2
    while i + 9 < len(raw):
        if raw[i] != 0xFF:
            return None
        marker, size = raw[i + 1], struct.unpack(">H", raw[i + 2:i + 4])[0]
        if 0xC0 <= marker <= 0xC3:
            h, w = struct.unpack(">HH", raw[i + 5:i + 9])
            return w, h
        i += 2 + size
    return None


def glb_texture_sizes(path):
    """Lado mayor de las texturas de un GLB sin comprimir, por grupo: {"base": px, "data": px} (PNG/JPEG)."""
    with open(path, "rb") as handle:
        blob = handle.read()
    length = struct.unpack_from("<I", blob, 12)[0]
    doc = json.loads(blob[20:20 + length])
    binary = blob[20 + length + 8:]

    def side(tex_index):
        image = doc["images"][doc["textures"][tex_index]["source"]]
        if "bufferView" not in image:
            return 0
        view = doc["bufferViews"][image["bufferView"]]
        start = view.get("byteOffset", 0)
        found = _image_dims(binary[start:start + view["byteLength"]])
        return max(found) if found else 0

    out = {"base": 0, "data": 0}
    for material in doc.get("materials", []):
        pbr = material.get("pbrMetallicRoughness", {})
        for group, ref in (("base", pbr.get("baseColorTexture")), ("base", material.get("emissiveTexture")),
                           ("data", pbr.get("metallicRoughnessTexture")), ("data", material.get("normalTexture")),
                           ("data", material.get("occlusionTexture"))):
            if ref and "index" in ref:
                out[group] = max(out[group], side(ref["index"]))
    return out


def compress_hero(src, dst, lod0_size):
    """Comprime el hero; devuelve (base, data) en px o None si no cabe o no mejora el LOD0."""
    sizes = glb_texture_sizes(src)
    work = OUT / "cars" / (dst.stem + ".tmp")
    work.mkdir(parents=True, exist_ok=True)
    keep = ["--flatten", "false", "--join", "false", "--instance", "false", "--palette", "false"]
    try:
        for base, data in HERO_LADDER:
            base_px, data_px = min(base, sizes["base"]), min(data, sizes["data"])
            if base_px <= lod0_size and data_px <= lod0_size:
                break  # el original no tiene más detalle que el LOD0
            a, b, c = work / "a.glb", work / "b.glb", work / "c.glb"
            log_path = str(OUT / "cars" / dst.name) + ".log"
            run([NPX, "gltf-transform", "optimize", str(src), str(a), "--compress", "false", "--texture-compress", "false",
                 "--simplify", "false", *keep], logfile=log_path)
            run([NPX, "gltf-transform", "uastc", str(a), str(b), "--slots", UASTC_SLOTS, "--resize", str(data),
                 "--level", "2", "--rdo", "--rdo-lambda", "4", "--zstd", "18"], logfile=log_path + ".uastc")
            run([NPX, "gltf-transform", "etc1s", str(b), str(c), "--resize", str(base), "--quality", "255"],
                logfile=log_path + ".etc1s")
            run([NPX, "gltf-transform", "meshopt", str(c), str(dst)], logfile=log_path + ".meshopt")
            if dst.stat().st_size <= HERO_BUDGET:
                return base_px, data_px
            log("hero grande", dst.name, f"{dst.stat().st_size / 1048576:.2f} MiB con {base}/{data}")
        dst.unlink(missing_ok=True)
        return None
    finally:
        shutil.rmtree(work, ignore_errors=True)


def build_hero(job, force):
    """Hero de un coche ya normalizado (sin Blender). Deja <id>.hero.json con lo que se hizo."""
    work = OUT / "cars"
    src = lod_source(job["id"], 0)
    if not src.exists():
        raise RuntimeError(f"falta {src}: ejecutar antes la etapa cars")
    dst = PUBLIC / "cars" / str(job["season"]) / f"{job['id']}.hero.glb"
    stamp = work / f"{job['id']}.hero.json"
    if not force and newer(stamp, src):
        return job["id"]
    override = CONFIG["cars"].get("overrides", {}).get(job["id"], {})
    lod0_size = override.get("textureSize", CONFIG["cars"]["textureSize"])[0]
    lod0 = PUBLIC / "cars" / str(job["season"]) / f"{job['id']}.lod0.glb"
    if lod0.exists() and lod0.stat().st_size > HERO_SKIP_LOD0:
        dst.unlink(missing_ok=True)
        stamp.write_text(json.dumps({"hero": False, "textureSize": None, "reason": "lod0 heavy"}) + "\n", encoding="utf-8")
        return job["id"]
    log("hero", job["id"])
    dst.parent.mkdir(parents=True, exist_ok=True)
    used = compress_hero(src, dst, lod0_size)
    stamp.write_text(json.dumps({"hero": bool(used), "textureSize": list(used) if used else None}) + "\n", encoding="utf-8")
    return job["id"]


def stage_heroes(only, jobs_n, force):
    jobs = car_jobs(only)
    log(f"heroes: {len(jobs)}")
    failures = []
    with concurrent.futures.ThreadPoolExecutor(max_workers=jobs_n) as pool:
        futures = {pool.submit(build_hero, job, force): job for job in jobs}
        for future in concurrent.futures.as_completed(futures):
            job = futures[future]
            try:
                log("listo hero", future.result())
            except Exception as error:
                failures.append((job["id"], str(error)))
                log("ERROR hero", job["id"], error)
    return failures


def hero_entry(job):
    """{"hero": {...}} si el coche tiene nivel hero (solo showroom); {} si no."""
    hero = PUBLIC / "cars" / str(job["season"]) / f"{job['id']}.hero.glb"
    stamp = OUT / "cars" / f"{job['id']}.hero.json"
    if not hero.exists() or not stamp.exists():
        return {}
    meta = json.loads(stamp.read_text(encoding="utf-8"))
    if not meta.get("hero"):
        return {}
    info = json.loads((OUT / "cars" / f"{job['id']}.json").read_text(encoding="utf-8"))
    return {"hero": {"file": f"cars/{job['season']}/{hero.name}", "bytes": hero.stat().st_size, "sha256": sha256(hero)[:16],
                     "triangles": info["lods"][0]["triangles"], "textureSize": meta["textureSize"]}}


# ---------------------------------------------------------------------- cars

def car_jobs(only):
    curated = json.loads(CURATED.read_text(encoding="utf-8"))
    jobs = []
    for season in CONFIG["cars"]["seasons"]:
        for team_ref, entry in curated.get(str(season), {}).items():
            ident = f"{season}-{team_ref}"
            if only and only not in (ident, team_ref, str(season)):
                continue
            jobs.append({"id": ident, "season": season, "teamRef": team_ref, **entry})
    return jobs


def steer_split(ident):
    """The steering-wheel split of a car (.cache/out/cars/<id>.steer.json, blender/split_steering.py) when it is
    current: status split, the inputs' digest unchanged and every <id>.lod<k>.steer.glb newer than the plain LOD it
    came from. None otherwise (the plain LODs are used and car-steering.json says fallback)."""
    path = OUT / "cars" / f"{ident}.steer.json"
    if not path.exists():
        return None
    row = json.loads(path.read_text(encoding="utf-8"))
    if row.get("status") != "split" or CONFIG["steering"].get("review", {}).get(ident, {}).get("split", {}).get("reject"):
        return None
    if row.get("digest") != _STEER_DIGESTS.get(ident, row.get("digest")):
        return None
    for lod in row["triangles"]:
        split = OUT / "cars" / lod["file"]
        plain = OUT / "cars" / f"{ident}.lod{lod['level']}.glb"
        if not split.exists() or not newer(split, plain):
            return None
    return row


# Digest of each car's split inputs, filled by stage_steering (empty outside it: the stored digest is trusted).
_STEER_DIGESTS = {}


def lod_source(ident, level):
    """The LOD the cars stage compresses (HUD-PIT HP-3, the only package that edits this function):
    <id>.lod<k>.aero.glb (the moving flaps as their own nodes, built on the steering split) when the flaps split is
    current (flap_split), else <id>.lod<k>.steer.glb (the wheel as its own node) when that split is current
    (steer_split), else the plain normalised LOD. On top of all of them, <id>.lod<k>.tyres.glb (the tyres as their
    own plain-rubber meshes, built on the previous chain) when the tyres split is current (tyre_split)."""
    if frontwing_split(ident):
        return FRONTWING / f"{ident}.lod{level}.fw.glb"
    return pre_frontwing_source(ident, level)


def pre_frontwing_source(ident, level):
    """lod_source without the front-wing split (INCIDENTS INC-5): tyres > aero > steer > plain (what
    split_frontwing.py starts from)."""
    if tyre_split(ident):
        return TYRES / f"{ident}.lod{level}.tyres.glb"
    return pre_tyre_source(ident, level)


def pre_tyre_source(ident, level):
    """lod_source without the tyres split: aero > steer > plain (what split_tyres.py starts from)."""
    if flap_split(ident):
        return FLAPS / f"{ident}.lod{level}.aero.glb"
    if steer_split(ident):
        return OUT / "cars" / f"{ident}.lod{level}.steer.glb"
    return OUT / "cars" / f"{ident}.lod{level}.glb"


# ------------------------------------------------------------------ flaps (HUD-PIT HP-3)

# The moving flaps of every GLB car of a season with moving flaps (RF-3D-01, RF-3D-05, RF-3D-06, RF-SIM-08, SRS 6.2;
# blender/split_flaps.py). Which seasons, and whether the front flaps move too, comes from the era rows of
# data/balance/cameras.json aeroFlaps (the same rows the view reads), never from a year written here. Outputs go to
# their own folder of the cache (HUD-PIT §8.3: a worktree points OVERCUT_ASSETS_CACHE at the main checkout's and only
# writes under flaps/).
FLAPS = CACHE / "flaps"
FLAP_SCRIPTS = [HERE / "blender" / "split_flaps.py", HERE / "blender" / "find_steering.py", HERE / "blender" / "common.py"]
CAMERAS = ROOT / "overcut/frontend/src/modules/overcutManager/data/balance/cameras.json"
# Digest of each car's flaps inputs, filled by stage_flaps (empty outside it: the stored digest is trusted).
_FLAP_DIGESTS = {}


def flap_row(season):
    """The era row of cameras.json aeroFlaps for a season, or None (no moving flap that year)."""
    rows = json.loads(CAMERAS.read_text(encoding="utf-8"))["aeroFlaps"]["byEra"]
    return next((r for r in rows if r["from"] <= season <= r["to"]), None)


def flap_input(ident):
    """The LOD0 split_flaps.py starts from: the steering split when it is current, else the plain LOD0."""
    if steer_split(ident):
        return OUT / "cars" / f"{ident}.lod0.steer.glb"
    return OUT / "cars" / f"{ident}.lod0.glb"


def flap_split(ident):
    """The flaps split of a car (<cache>/flaps/<id>.aero.json) when it is current: status split (not a dry run), not
    rejected in review, the inputs' digest unchanged and every <id>.lod<k>.aero.glb newer than the LOD0 it came
    from. None otherwise (lod_source falls back to the steering split or the plain LOD)."""
    path = FLAPS / f"{ident}.aero.json"
    if not path.exists():
        return None
    row = json.loads(path.read_text(encoding="utf-8"))
    if row.get("status") != "split" or row.get("dry") or not row.get("triangles"):
        return None
    if CONFIG.get("flaps", {}).get("review", {}).get(ident, {}).get("reject"):
        return None
    if row.get("digest") != _FLAP_DIGESTS.get(ident, row.get("digest")):
        return None
    source = OUT / "cars" / row.get("input", f"{ident}.lod0.glb")
    for lod in row["triangles"]:
        split = FLAPS / lod["file"]
        if not split.exists() or (source.exists() and not newer(split, source)):
            return None
    return row


def flap_options(ident):
    """Thresholds for one car: assets.config.json flaps.split, with flaps.review.<id> (reject, hinge, axis, volume)
    on top."""
    cfg = CONFIG["flaps"]
    base = {k: v for k, v in cfg["split"].items() if not k.startswith("$") and k not in ("status", "source")}
    own = {k: v for k, v in cfg.get("review", {}).get(ident, {}).items() if k in ("reject", "hinge", "axis", "volume", "frontVolume")}
    return {**base, **own}


def manifest_cars():
    """(season, teamRef) -> the car's entry of the versioned manifest (licence, allowRecolor), read only."""
    data = json.loads((ROOT / CONFIG["manifest"]).read_text(encoding="utf-8"))
    return {(c["season"], c["teamRef"]): c for c in data["cars"]}


def stage_flaps(only=None, renders=None, jobs_n=3, dry=False, force=False):
    """Alerones móviles (HUD-PIT HP-3, §4.2): blender/split_flaps.py sobre el LOD0 (con el volante separado si está al
    día) de cada coche de una temporada con fila en cameras.json aeroFlaps; escribe <caché>/flaps/<id>.lod<k>.aero.glb
    y <id>.aero.json, data/car-flaps.json (write_flaps) y, sin --dry, comprime los LOD separados en public/ (solo los
    que pasan la aceptación y caben en RNF-03). --only <regex de id>; --renders: <caché>/flaps/renders/<id>.flaps.png.
    No toca manager-assets.json (lo regenera `cars manifest --keep-circuits` en la ola 2)."""
    pattern = re.compile(only) if only else None
    entries = manifest_cars()
    todo, rows = [], {}
    FLAPS.mkdir(parents=True, exist_ok=True)
    for job in car_jobs(None):
        ident = job["id"]
        row = flap_row(job["season"])
        if row is None or (pattern and not pattern.search(ident)):
            continue
        info_path = OUT / "cars" / f"{ident}.json"
        source = flap_input(ident)
        if not info_path.exists() or not source.exists():
            continue
        info = json.loads(info_path.read_text(encoding="utf-8"))
        override = CONFIG["cars"].get("overrides", {}).get(ident, {})
        lods = override.get("lods", CONFIG["cars"]["lods"])
        opts = flap_options(ident)
        entry = entries.get((job["season"], job["teamRef"]), {})
        steer = OUT / "cars" / f"{ident}.steer.json"
        steer_digest = json.loads(steer.read_text(encoding="utf-8")).get("digest") if steer.exists() and source.name.endswith(".steer.glb") else None
        front = bool(row.get("front"))
        stat = source.stat()
        _FLAP_DIGESTS[ident] = _digest(*FLAP_SCRIPTS, opts, lods, front, source.name, stat.st_size, int(stat.st_mtime),
                                       steer_digest, entry.get("license"), entry.get("allowRecolor"), dry)
        stamp = FLAPS / f"{ident}.aero.json"
        if not force and stamp.exists() and json.loads(stamp.read_text(encoding="utf-8")).get("digest") == _FLAP_DIGESTS[ident] \
                and (dry or flap_split(ident) or json.loads(stamp.read_text(encoding="utf-8")).get("status") != "split"):
            rows[ident] = json.loads(stamp.read_text(encoding="utf-8"))
            continue
        gap = (row.get("rear") or {}).get("gapMm", 0)
        cams = json.loads(CAMERAS.read_text(encoding="utf-8"))["aeroFlaps"]
        todo.append([source, "--id", ident, "--wheelbase", info["wheelbaseM"], "--lods", ",".join(map(str, lods)), "--out", FLAPS,
                     "--front", "1" if front else "0", "--licence", entry.get("license") or "", "--allow-recolor", "0" if entry.get("allowRecolor") is False else "1",
                     "--gap-mm", gap, "--max-angle", cams.get("maxRearAngleRad", 0.43), "--front-angle", (row.get("front") or {}).get("angleRad", 0),
                     "--opts", json.dumps(opts, separators=(",", ":")), "--digest", _FLAP_DIGESTS[ident]])
    log(f"alerones a separar: {len(todo)} ({len(rows)} al día)")
    failures = []
    if todo:
        batches = [todo[k::jobs_n] for k in range(jobs_n) if todo[k::jobs_n]]
        extra = (["--dry"] if dry else []) + (["--renders", renders] if renders and not dry else [])

        def run_batch(k):
            arg_file = FLAPS / f"flaps.args.{k}.txt"
            arg_file.write_text("\n".join([str(v) for car in batches[k] for v in car] + extra) + "\n", encoding="utf-8")
            blender("split_flaps.py", FLAPS / f"flaps.part.{k}.json", f"@{arg_file}", logfile=FLAPS / f"flaps.blender.{k}.log", strict=True)

        with concurrent.futures.ThreadPoolExecutor(max_workers=len(batches)) as pool:
            for k, future in enumerate([pool.submit(run_batch, k) for k in range(len(batches))]):
                try:
                    future.result()
                except Exception as error:  # noqa: BLE001
                    failures.append((f"flaps {k}", str(error)))
        for car in todo:
            ident = car[2]
            stamp = FLAPS / f"{ident}.aero.json"
            if stamp.exists():
                rows[ident] = json.loads(stamp.read_text(encoding="utf-8"))
    if not dry:
        rows = publish_flaps(rows, jobs_n, failures)
    write_flaps(rows, partial=bool(pattern))
    return failures


def publish_flaps(rows, jobs_n, failures):
    """The accepted cars' LODs (Meshopt + KTX2, like stage_cars) into public/: only when each fits RNF-03 (8 MiB);
    a car whose compressed LOD does not fit stays as it was in public/ and goes to fallback (reason size)."""
    limit = CONFIG["flaps"]["split"].get("maxLodBytes", 8 * 1024 * 1024)

    def one(ident):
        row = rows[ident]
        season = int(ident.split("-")[0])
        override = CONFIG["cars"].get("overrides", {}).get(ident, {})
        sizes = override.get("textureSize", CONFIG["cars"]["textureSize"])
        staged = []
        for lod, size in zip(row["triangles"], sizes):
            src = FLAPS / lod["file"]
            tmp = FLAPS / "public" / str(season) / f"{ident}.lod{lod['level']}.glb"
            if not newer(tmp, src):
                compress(src, tmp, size, keep_nodes=True, logfile=FLAPS / "public" / f"{ident}.lod{lod['level']}.log")
            staged.append(tmp)
        too_big = [p.name for p in staged if p.stat().st_size > limit]
        row["lodBytes"] = [p.stat().st_size for p in staged]
        if too_big:
            return ident, f"{', '.join(too_big)} > {limit} B"
        for p in staged:
            dst = PUBLIC / "cars" / str(season) / p.name
            if not dst.exists() or dst.read_bytes() != p.read_bytes():
                shutil.copy2(p, dst)
        return ident, None

    split = [i for i, r in rows.items() if r.get("status") == "split" and not r.get("dry") and flap_split(i)]
    with concurrent.futures.ThreadPoolExecutor(max_workers=max(1, jobs_n)) as pool:
        for future in concurrent.futures.as_completed([pool.submit(one, i) for i in split]):
            try:
                ident, problem = future.result()
            except Exception as error:  # noqa: BLE001
                failures.append(("flaps publish", str(error)))
                continue
            if problem:
                rows[ident].update({"status": "fallback", "reason": "size", "detail": problem, "modified": False})
                log("alerón sin publicar (RNF-03)", ident, problem)
    return rows


def write_flaps(rows, partial=False):
    """data/car-flaps.json (generated, never edited by hand; HUD-PIT §4.2 step 7): per car status split|fallback with
    its reason, modified, rear {node, axis, sign, chordM, hingeM}, front [{node, axis, sign, chordM, hingeM}] and the
    flap triangles per LOD. With --only, the other cars keep their rows."""
    cfg = CONFIG["flaps"]
    target = ROOT / cfg["data"]
    cars = {}
    if partial and target.exists():
        cars = json.loads(target.read_text(encoding="utf-8")).get("cars", {})
    review = cfg.get("review", {})
    for ident in sorted(rows):
        row = rows[ident]
        note = review.get(ident, {})
        status = row.get("status")
        if note.get("reject"):
            status, row = "fallback", {**row, "reason": "review", "detail": note["reject"]}
        if row.get("dry") and status == "split":
            status = "split" if flap_split(ident) else "pending"
        entry = {"status": status, "reason": row.get("reason") if status != "split" else None, "modified": status == "split"}
        if row.get("detail") and status != "split":
            entry["detail"] = row["detail"]
        rear = row.get("rear") or {}
        if rear.get("chordM") is not None:
            entry["measured"] = {"chordM": rear["chordM"], "hingeM": rear.get("hingeM"), "xInnerM": rear.get("xInnerM"),
                                 "elements": len(rear.get("elements") or [])}
        if status == "split":
            entry["rear"] = {"node": "aero_flap_rear", "axis": note.get("axis", "x"), "sign": 1,
                             "chordM": rear["chordM"], "hingeM": rear["hingeM"]}
            entry["front"] = [{"node": f["node"], "axis": "x", "sign": 1, "chordM": f["chordM"], "hingeM": f["hingeM"]}
                              for f in (row.get("front") or [])]
            entry["triangles"] = [sum(t["flaps"].values()) for t in row.get("triangles", [])]
            if row.get("lodBytes"):
                entry["lodBytes"] = row["lodBytes"]
        cars[ident] = entry
    counted = [c for c in cars.values()]
    data = {
        "$comment": "GENERADO por tools/assets/build_assets.py flaps (blender/split_flaps.py; HUD-PIT HP-3 §4.2): no editar a mano; las correcciones van en tools/assets/assets.config.json flaps.review.<id> (reject, hinge, axis, volume). RF-3D-01, RF-3D-05, RF-3D-06, RF-SIM-08, SRS 6.2. Marco del GLB normalizado (metros, Y arriba, morro a -Z, origen en el eje trasero a nivel del suelo). status split: el GLB lleva el flap trasero como nodo propio aero_flap_rear (origen en la bisagra, el borde de salida en el eje del coche; ejes del GLB: girar sobre su X local con signo +1 levanta el borde de ataque) y, con aero activa, aero_flap_front_l/_r (bisagra en el borde de ataque; signo +1 baja el borde de salida); chordM es la cuerda medida del flap (o de los flaps que se mueven juntos) para three/aeroFlaps.js rearFlapAngle; three/assets/assetCar.js levelFrom rellena asset.flapNodes con estas filas. status fallback: el GLB queda con el alerón fijo, con reason (chord, hinge, triangles, volume, endplate, elements, front-*, licence-ND, review, size, error) y detail; pending: medido en seco, sin LOD separados todavía. modified: el GLB CC-BY se ha modificado (separado en nodos), el showroom lo dice junto al autor y la licencia.",
        "version": 1,
        "thresholds": {k: v for k, v in cfg["split"].items() if not k.startswith("$")},
        "summary": {"cars": len(counted), "split": sum(1 for c in counted if c["status"] == "split"),
                    "fallback": sum(1 for c in counted if c["status"] == "fallback"),
                    "pending": sum(1 for c in counted if c["status"] == "pending")},
        "cars": cars,
    }
    target.write_text(json.dumps(data, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    log(f"alerones: {data['summary']} -> {target.relative_to(ROOT)}")


# ------------------------------------------------------------------ tyres (marca del compuesto)

# The tyres of every GLB car as their own plain-rubber meshes and their sidewall profile (RF-SIM-03, RF-3D-02, RF-3D-05,
# RF-3D-06, RNF-03, RNF-07; blender/split_tyres.py). Outputs in their own folder of the cache (HUD-PIT §8.3); the
# compressed LODs and the hero go to <public>/cars/<season>/ (OVERCUT_ASSETS_PUBLIC to stage them elsewhere).
TYRES = CACHE / "tyres"
TYRE_SCRIPTS = [HERE / "blender" / "split_tyres.py", HERE / "blender" / "find_steering.py", HERE / "blender" / "common.py"]
TYRE_MARKINGS = ROOT / "overcut/frontend/src/modules/overcutManager/data/balance/tyre-markings.json"
# Digest of each car's tyres inputs, filled by stage_tyres (empty outside it: the stored digest is trusted).
_TYRE_DIGESTS = {}


def tyre_split(ident):
    """The tyres split of a car (<cache>/tyres/<id>.tyres.json) when it is current: status split (not a dry run), not
    rejected in review, the inputs' digest unchanged and every <id>.lod<k>.tyres.glb newer than the LOD0 it came from."""
    path = TYRES / f"{ident}.tyres.json"
    if not path.exists():
        return None
    row = json.loads(path.read_text(encoding="utf-8"))
    if row.get("status") != "split" or row.get("dry") or not row.get("triangles"):
        return None
    if CONFIG.get("tyres", {}).get("review", {}).get(ident, {}).get("reject"):
        return None
    if row.get("digest") != _TYRE_DIGESTS.get(ident, row.get("digest")):
        return None
    source = Path(row.get("source", ""))
    for lod in row["triangles"]:
        split = TYRES / lod["file"]
        if not split.exists() or (source.exists() and not newer(split, source)):
            return None
    return row


def tyre_options(ident, season):
    """Thresholds for one car: assets.config.json tyres.split with tyres.review.<id> (reject, wheels) on top, the era's
    rim share and the rubber colour of tyre-markings.json."""
    cfg = CONFIG["tyres"]
    base = {k: v for k, v in cfg["split"].items() if not k.startswith("$") and k not in ("status", "source", "rimShareByEra", "maxLodBytes")}
    own = {k: v for k, v in cfg.get("review", {}).get(ident, {}).items() if k in ("reject", "wheels")}
    rubber = json.loads(TYRE_MARKINGS.read_text(encoding="utf-8"))["rubber"]
    share = next((r["share"] for r in cfg["split"]["rimShareByEra"] if r["from"] <= season <= r["to"]), 0.56)
    return {**base, **own, "rubber": rubber}, share


def stage_tyres(only=None, renders=None, jobs_n=3, dry=False, force=False):
    """Neumáticos (RF-SIM-03, RF-3D-05): blender/split_tyres.py sobre el LOD0 de lod_source (alerones y volante
    separados si lo están) de cada coche del manifiesto con nodos de rueda; deja <caché>/tyres/<id>.lod<k>.tyres.glb y
    <id>.tyres.json, escribe data/car-tyres.json y, sin --dry, comprime los LOD y el hero en public/ (solo si caben en
    RNF-03) y pone al día sus entradas de manager-assets.json (bytes, sha256, triángulos, modified, hash). --only <regex
    de id>; --renders: <caché>/tyres/renders/<id>.tyres.png."""
    pattern = re.compile(only) if only else None
    entries = manifest_cars()
    todo, rows = [], {}
    TYRES.mkdir(parents=True, exist_ok=True)
    for job in car_jobs(None):
        ident = job["id"]
        if pattern and not pattern.search(ident):
            continue
        info_path = OUT / "cars" / f"{ident}.json"
        source = pre_tyre_source(ident, 0)
        if not info_path.exists() or not source.exists():
            continue
        info = json.loads(info_path.read_text(encoding="utf-8"))
        override = CONFIG["cars"].get("overrides", {}).get(ident, {})
        lods = override.get("lods", CONFIG["cars"]["lods"])
        opts, share = tyre_options(ident, job["season"])
        entry = entries.get((job["season"], job["teamRef"]), {})
        radius = ",".join(f"{k}={v}" for k, v in sorted((info.get("wheelRadiusM") or {}).items()))
        stat = source.stat()
        _TYRE_DIGESTS[ident] = _digest(*TYRE_SCRIPTS, opts, share, lods, radius, str(source), stat.st_size, int(stat.st_mtime),
                                       entry.get("license"), entry.get("allowRecolor"), dry)
        stamp = TYRES / f"{ident}.tyres.json"
        if not force and stamp.exists():
            old = json.loads(stamp.read_text(encoding="utf-8"))
            if old.get("digest") == _TYRE_DIGESTS[ident] and (dry or tyre_split(ident) or old.get("status") != "split"):
                rows[ident] = old
                continue
        todo.append([source, "--id", ident, "--lods", ",".join(map(str, lods)), "--out", TYRES, "--radius", radius or "none=0",
                     "--rim-share", share, "--licence", entry.get("license") or "",
                     "--allow-recolor", "0" if entry.get("allowRecolor") is False else "1",
                     "--opts", json.dumps(opts, separators=(",", ":")), "--digest", _TYRE_DIGESTS[ident]])
    log(f"neumáticos a separar: {len(todo)} ({len(rows)} al día)")
    failures = []
    if todo:
        batches = [todo[k::jobs_n] for k in range(jobs_n) if todo[k::jobs_n]]
        extra = (["--dry"] if dry else []) + (["--renders", renders] if renders and not dry else [])

        def run_batch(k):
            arg_file = TYRES / f"tyres.args.{k}.txt"
            arg_file.write_text("\n".join([str(v) for car in batches[k] for v in car] + extra) + "\n", encoding="utf-8")
            blender("split_tyres.py", TYRES / f"tyres.part.{k}.json", f"@{arg_file}", logfile=TYRES / f"tyres.blender.{k}.log", strict=True)

        with concurrent.futures.ThreadPoolExecutor(max_workers=len(batches)) as pool:
            for k, future in enumerate([pool.submit(run_batch, k) for k in range(len(batches))]):
                try:
                    future.result()
                except Exception as error:  # noqa: BLE001
                    failures.append((f"tyres {k}", str(error)))
        for car in todo:
            ident = car[2]
            stamp = TYRES / f"{ident}.tyres.json"
            if stamp.exists():
                row = json.loads(stamp.read_text(encoding="utf-8"))
                row["source"] = str(car[0])
                stamp.write_text(json.dumps(row, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
                rows[ident] = row
    if not dry:
        rows = publish_tyres(rows, jobs_n, failures)
    write_tyres(rows, partial=bool(pattern))
    return failures


def publish_tyres(rows, jobs_n, failures):
    """The split cars' LODs (Meshopt + KTX2, like stage_cars) and hero into public/, only when every LOD fits RNF-03
    (a car that does not stays as it was and goes to fallback, reason size); then their manifest entries."""
    limit = CONFIG["tyres"]["split"].get("maxLodBytes", 8 * 1024 * 1024)
    published = {}

    def one(ident):
        row = rows[ident]
        season = int(ident.split("-")[0])
        override = CONFIG["cars"].get("overrides", {}).get(ident, {})
        sizes = override.get("textureSize", CONFIG["cars"]["textureSize"])
        staged = []
        for lod, size in zip(row["triangles"], sizes):
            src = TYRES / lod["file"]
            tmp = TYRES / "public" / str(season) / f"{ident}.lod{lod['level']}.glb"
            if not newer(tmp, src):
                compress(src, tmp, size, keep_nodes=True, logfile=TYRES / "public" / f"{ident}.lod{lod['level']}.log")
            staged.append(tmp)
        too_big = [p.name for p in staged if p.stat().st_size > limit]
        row["lodBytes"] = [p.stat().st_size for p in staged]
        if too_big:
            return ident, f"{', '.join(too_big)} > {limit} B", None
        hero = TYRES / "public" / str(season) / f"{ident}.hero.glb"
        hero_meta = TYRES / f"{ident}.hero.json"
        if not newer(hero_meta, TYRES / row["triangles"][0]["file"]):
            used = None
            if staged[0].stat().st_size <= HERO_SKIP_LOD0:
                used = compress_hero(TYRES / row["triangles"][0]["file"], hero, sizes[0])
            hero_meta.write_text(json.dumps({"hero": bool(used), "textureSize": list(used) if used else None}) + "\n", encoding="utf-8")
        dest = PUBLIC / "cars" / str(season)
        dest.mkdir(parents=True, exist_ok=True)
        for p in staged:
            if not (dest / p.name).exists() or (dest / p.name).read_bytes() != p.read_bytes():
                shutil.copy2(p, dest / p.name)
        meta = json.loads(hero_meta.read_text(encoding="utf-8"))
        if meta.get("hero") and hero.exists():
            shutil.copy2(hero, dest / hero.name)
        return ident, None, {"lods": staged, "hero": hero if meta.get("hero") and hero.exists() else None, "heroSize": meta.get("textureSize")}

    split = [i for i, r in rows.items() if r.get("status") == "split" and not r.get("dry") and tyre_split(i)]
    with concurrent.futures.ThreadPoolExecutor(max_workers=max(1, jobs_n)) as pool:
        for future in concurrent.futures.as_completed([pool.submit(one, i) for i in split]):
            try:
                ident, problem, files = future.result()
            except Exception as error:  # noqa: BLE001
                failures.append(("tyres publish", str(error)))
                continue
            if problem:
                rows[ident].update({"status": "fallback", "reason": "size", "detail": problem, "modified": False})
                log("neumáticos sin publicar (RNF-03)", ident, problem)
            else:
                published[ident] = files
    if published:
        refresh_manifest_cars(published, rows)
    return rows


def refresh_manifest_cars(published, rows):
    """manager-assets.json: the published cars' LOD (and hero) bytes, sha256 and triangles, `modified` (RF-3D-06) and
    the manifest hash (RNF-04: the browser's Cache Storage is keyed by it, so a new GLB is never read from a stale
    cache). Every other entry stays as it is."""
    path = ROOT / CONFIG["manifest"]
    data = json.loads(path.read_text(encoding="utf-8"))
    for car in data["cars"]:
        ident = f"{car['season']}-{car['teamRef']}"
        files = published.get(ident)
        if not files:
            continue
        tris = {t["level"]: t["total"] for t in rows[ident]["triangles"]}
        car["lods"] = [{"file": f"cars/{car['season']}/{p.name}", "bytes": p.stat().st_size, "sha256": sha256(p)[:16],
                        "triangles": tris.get(k, lod.get("triangles"))} for k, (p, lod) in enumerate(zip(files["lods"], car["lods"]))]
        if files["hero"]:
            car["hero"] = {"file": f"cars/{car['season']}/{files['hero'].name}", "bytes": files["hero"].stat().st_size,
                           "sha256": sha256(files["hero"])[:16], "triangles": tris.get(0), "textureSize": files["heroSize"]}
        else:
            car.pop("hero", None)
        car["modified"] = True
    data["hash"] = hashlib.sha256(json.dumps([data["cars"], data["circuits"]], sort_keys=True).encode()).hexdigest()[:16]
    path.write_text(json.dumps(data, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    log(f"manifiesto: {len(published)} coches con neumáticos separados, hash {data['hash']}")


def write_tyres(rows, partial=False):
    """data/car-tyres.json (generated, never edited by hand): per car status split|fallback|pending with its reason,
    modified and, when split, per wheel node {radiusM, rimM, centreM, profile [[r, minus, plus]...]}. With --only, the
    other cars keep their rows."""
    cfg = CONFIG["tyres"]
    target = ROOT / cfg["data"]
    cars = {}
    if partial and target.exists():
        cars = json.loads(target.read_text(encoding="utf-8")).get("cars", {})
    review = cfg.get("review", {})
    for ident in sorted(rows):
        row = rows[ident]
        note = review.get(ident, {})
        status = row.get("status")
        if note.get("reject"):
            status, row = "fallback", {**row, "reason": "review", "detail": note["reject"]}
        if row.get("dry") and status == "split":
            status = "split" if tyre_split(ident) else "pending"
        entry = {"status": status, "reason": row.get("reason") if status != "split" else None, "modified": status == "split"}
        if row.get("detail") and status != "split":
            entry["detail"] = row["detail"]
        if status in ("split", "pending") and row.get("wheels"):
            entry["wheels"] = {name: {"radiusM": w["radiusM"], "rimM": w["rimM"], "centreM": w["centreM"],
                                      "profile": [[round(v, 3) for v in p] for p in w["profile"]]}
                               for name, w in sorted(row["wheels"].items())}
        if status == "split":
            entry["triangles"] = [t["tyres"] for t in row.get("triangles", [])]
            if row.get("lodBytes"):
                entry["lodBytes"] = row["lodBytes"]
        cars[ident] = entry
    counted = list(cars.values())
    data = {
        "$comment": "GENERADO por tools/assets/build_assets.py tyres (blender/split_tyres.py): no editar a mano; las correcciones van en tools/assets/assets.config.json tyres.review.<id> (reject, wheels.<wheel_xx>.rimShare). RF-SIM-03, RF-3D-02, RF-3D-05, RF-3D-06, RNF-07. status split: el GLB lleva cada neumático como malla propia tyre_fl/fr/rl/rr (hija de su nodo de rueda) de goma lisa sin la marca del modelo, y wheels.<wheel_xx> su medida en el marco del nodo de rueda (metros; origen en el buje, eje en X): radiusM del neumático, rimM de la llanta, centreM del neumático y profile = [radio, flanco en -X, flanco en +X] (desplazamiento axial máximo de la goma desde centreM a ese radio, de rimM a radiusM). three/assets/assetCar.js pasa por ese perfil la marca del compuesto (three/carModel.js, data/balance/tyre-markings.json). status fallback: el GLB queda como estaba, con reason (tread, width, coverage, faces, wheels, licence-ND, review, size, error) y detail, y la vista mide el flanco en el propio GLB; pending: medido en seco, sin LOD separados todavía. modified: el GLB CC-BY se ha modificado, el showroom lo dice junto al autor y la licencia.",
        "version": 1,
        "thresholds": {k: v for k, v in cfg["split"].items() if not k.startswith("$")},
        "summary": {"cars": len(counted), "split": sum(1 for c in counted if c["status"] == "split"),
                    "fallback": sum(1 for c in counted if c["status"] == "fallback"),
                    "pending": sum(1 for c in counted if c["status"] == "pending")},
        "cars": cars,
    }
    # One car per line: diffs stay readable and the file small (it goes into the bundle).
    head = json.dumps({k: v for k, v in data.items() if k != "cars"}, ensure_ascii=False, indent=1)[:-2]
    body = ",\n".join(f'  {json.dumps(k)}: {json.dumps(v, ensure_ascii=False, separators=(",", ":"))}' for k, v in sorted(cars.items()))
    target.write_text(head + ',\n "cars": {\n' + body + "\n }\n}\n", encoding="utf-8")
    log(f"neumáticos: {data['summary']} -> {target.relative_to(ROOT)}")


# ------------------------------------------------------------------ front wing (INCIDENTS INC-5)

# The front wing of every GLB car as its own node `front_wing` with its endplates `front_wing_ep_l/_r` (INCIDENTS §5;
# RF-DEV-08, RF-3D-02, RF-3D-05, RF-3D-06; blender/split_frontwing.py): the view draws the damage (endplate off,
# tilted, lost and the copy that falls as debris). On top of the tyres split; outputs in their own cache folder
# (HUD-PIT §8.3), never for a no-derivatives licence.
FRONTWING = CACHE / "frontwing"
FRONTWING_SCRIPTS = [HERE / "blender" / "split_frontwing.py", HERE / "blender" / "find_steering.py", HERE / "blender" / "common.py"]
_FRONTWING_DIGESTS = {}


def frontwing_split(ident):
    """The front-wing split of a car (<cache>/frontwing/<id>.fw.json) when it is current: status split (not a dry run),
    not rejected in review, the inputs' digest unchanged and every <id>.lod<k>.fw.glb newer than the LOD0 it came from."""
    path = FRONTWING / f"{ident}.fw.json"
    if not path.exists():
        return None
    row = json.loads(path.read_text(encoding="utf-8"))
    if row.get("status") != "split" or row.get("dry") or not row.get("triangles"):
        return None
    if CONFIG.get("frontwing", {}).get("review", {}).get(ident, {}).get("reject"):
        return None
    if row.get("digest") != _FRONTWING_DIGESTS.get(ident, row.get("digest")):
        return None
    source = Path(row.get("source", ""))
    for lod in row["triangles"]:
        split = FRONTWING / lod["file"]
        if not split.exists() or (source.exists() and not newer(split, source)):
            return None
    return row


def frontwing_options(ident):
    """Thresholds for one car: assets.config.json frontwing.split with frontwing.review.<id> on top."""
    cfg = CONFIG["frontwing"]
    base = {k: v for k, v in cfg["split"].items() if not k.startswith("$") and k not in ("status", "source", "maxLodBytes")}
    own = {k: v for k, v in cfg.get("review", {}).get(ident, {}).items() if not k.startswith("$")}
    return {**base, **own}


def stage_frontwing(only=None, jobs_n=3, dry=False, force=False):
    """Alerón delantero (INCIDENTS INC-5): blender/split_frontwing.py sobre el LOD0 de pre_frontwing_source de cada coche
    del manifiesto con nodos de rueda; deja <caché>/frontwing/<id>.lod<k>.fw.glb y <id>.fw.json, escribe
    data/car-frontwing.json y, sin --dry, comprime los LOD y el hero en public/ (solo si caben en RNF-03) y pone al día
    sus entradas de manager-assets.json. --only <regex de id>."""
    pattern = re.compile(only) if only else None
    entries = manifest_cars()
    todo, rows = [], {}
    FRONTWING.mkdir(parents=True, exist_ok=True)
    for job in car_jobs(None):
        ident = job["id"]
        if pattern and not pattern.search(ident):
            continue
        info_path = OUT / "cars" / f"{ident}.json"
        source = pre_frontwing_source(ident, 0)
        if not info_path.exists() or not source.exists():
            continue
        info = json.loads(info_path.read_text(encoding="utf-8"))
        override = CONFIG["cars"].get("overrides", {}).get(ident, {})
        lods = override.get("lods", CONFIG["cars"]["lods"])
        opts = frontwing_options(ident)
        entry = entries.get((job["season"], job["teamRef"]), {})
        radii = info.get("wheelRadiusM") or {}
        radius = max([radii.get("wheel_fl") or 0, radii.get("wheel_fr") or 0]) or 0.33
        stat = source.stat()
        _FRONTWING_DIGESTS[ident] = _digest(*FRONTWING_SCRIPTS, opts, lods, radius, str(source), stat.st_size, int(stat.st_mtime),
                                            entry.get("license"), entry.get("allowRecolor"), dry)
        stamp = FRONTWING / f"{ident}.fw.json"
        if not force and stamp.exists():
            old = json.loads(stamp.read_text(encoding="utf-8"))
            if old.get("digest") == _FRONTWING_DIGESTS[ident] and (dry or frontwing_split(ident) or old.get("status") != "split"):
                rows[ident] = old
                continue
        todo.append([source, "--id", ident, "--lods", ",".join(map(str, lods)), "--out", FRONTWING, "--radius", radius,
                     "--licence", entry.get("license") or "", "--allow-recolor", "0" if entry.get("allowRecolor") is False else "1",
                     "--opts", json.dumps(opts, separators=(",", ":")), "--digest", _FRONTWING_DIGESTS[ident]])
    log(f"alerones delanteros a separar: {len(todo)} ({len(rows)} al día)")
    failures = []
    if todo:
        batches = [todo[k::jobs_n] for k in range(jobs_n) if todo[k::jobs_n]]
        extra = ["--dry"] if dry else []

        def run_batch(k):
            arg_file = FRONTWING / f"fw.args.{k}.txt"
            arg_file.write_text("\n".join([str(v) for car in batches[k] for v in car] + extra) + "\n", encoding="utf-8")
            blender("split_frontwing.py", FRONTWING / f"fw.part.{k}.json", f"@{arg_file}", logfile=FRONTWING / f"fw.blender.{k}.log", strict=True)

        with concurrent.futures.ThreadPoolExecutor(max_workers=len(batches)) as pool:
            for k, future in enumerate([pool.submit(run_batch, k) for k in range(len(batches))]):
                try:
                    future.result()
                except Exception as error:  # noqa: BLE001
                    failures.append((f"frontwing {k}", str(error)))
        for car in todo:
            ident = car[2]
            stamp = FRONTWING / f"{ident}.fw.json"
            if stamp.exists():
                row = json.loads(stamp.read_text(encoding="utf-8"))
                row["source"] = str(car[0])
                stamp.write_text(json.dumps(row, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
                rows[ident] = row
    if not dry:
        rows = publish_frontwing(rows, jobs_n, failures)
    write_frontwing(rows, partial=bool(pattern))
    return failures


def publish_frontwing(rows, jobs_n, failures):
    """The split cars' LODs (Meshopt + KTX2, like stage_cars) and hero into public/, only when every LOD fits RNF-03
    (a car that does not stays as it was and goes to fallback, reason size); then their manifest entries."""
    limit = CONFIG["frontwing"]["split"].get("maxLodBytes", 8 * 1024 * 1024)
    published = {}

    def one(ident):
        row = rows[ident]
        season = int(ident.split("-")[0])
        override = CONFIG["cars"].get("overrides", {}).get(ident, {})
        sizes = override.get("textureSize", CONFIG["cars"]["textureSize"])
        staged = []
        for lod, size in zip(row["triangles"], sizes):
            src = FRONTWING / lod["file"]
            tmp = FRONTWING / "public" / str(season) / f"{ident}.lod{lod['level']}.glb"
            if not newer(tmp, src):
                compress(src, tmp, size, keep_nodes=True, logfile=FRONTWING / "public" / f"{ident}.lod{lod['level']}.log")
            staged.append(tmp)
        too_big = [p.name for p in staged if p.stat().st_size > limit]
        row["lodBytes"] = [p.stat().st_size for p in staged]
        if too_big:
            return ident, f"{', '.join(too_big)} > {limit} B", None
        hero = FRONTWING / "public" / str(season) / f"{ident}.hero.glb"
        hero_meta = FRONTWING / f"{ident}.hero.json"
        if not newer(hero_meta, FRONTWING / row["triangles"][0]["file"]):
            used = None
            if staged[0].stat().st_size <= HERO_SKIP_LOD0:
                used = compress_hero(FRONTWING / row["triangles"][0]["file"], hero, sizes[0])
            hero_meta.write_text(json.dumps({"hero": bool(used), "textureSize": list(used) if used else None}) + "\n", encoding="utf-8")
        dest = PUBLIC / "cars" / str(season)
        dest.mkdir(parents=True, exist_ok=True)
        for p in staged:
            if not (dest / p.name).exists() or (dest / p.name).read_bytes() != p.read_bytes():
                shutil.copy2(p, dest / p.name)
        meta = json.loads(hero_meta.read_text(encoding="utf-8"))
        if meta.get("hero") and hero.exists():
            shutil.copy2(hero, dest / hero.name)
        return ident, None, {"lods": staged, "hero": hero if meta.get("hero") and hero.exists() else None, "heroSize": meta.get("textureSize")}

    split = [i for i, r in rows.items() if r.get("status") == "split" and not r.get("dry") and frontwing_split(i)]
    with concurrent.futures.ThreadPoolExecutor(max_workers=max(1, jobs_n)) as pool:
        for future in concurrent.futures.as_completed([pool.submit(one, i) for i in split]):
            try:
                ident, problem, files = future.result()
            except Exception as error:  # noqa: BLE001
                failures.append(("frontwing publish", str(error)))
                continue
            if problem:
                rows[ident].update({"status": "fallback", "reason": "size", "detail": problem, "modified": False})
                log("alerón delantero sin publicar (RNF-03)", ident, problem)
            else:
                published[ident] = files
    if published:
        refresh_manifest_cars(published, rows)
    return rows


def write_frontwing(rows, partial=False):
    """data/car-frontwing.json (generated, never edited by hand): per car status split|fallback|pending with its reason,
    modified and, when split, the nodes and the wing's measures. With --only, the other cars keep their rows."""
    cfg = CONFIG["frontwing"]
    target = ROOT / cfg["data"]
    cars = {}
    if partial and target.exists():
        cars = json.loads(target.read_text(encoding="utf-8")).get("cars", {})
    review = cfg.get("review", {})
    for ident in sorted(rows):
        row = rows[ident]
        note = review.get(ident, {})
        status = row.get("status")
        if note.get("reject"):
            status, row = "fallback", {**row, "reason": "review", "detail": note["reject"]}
        if row.get("dry") and status == "split":
            status = "split" if frontwing_split(ident) else "pending"
        entry = {"status": status, "reason": row.get("reason") if status != "split" else None, "modified": status == "split"}
        if row.get("detail") and status != "split":
            entry["detail"] = row["detail"]
        wing = row.get("wing") or {}
        if status in ("split", "pending") and wing:
            entry["wing"] = {k: wing[k] for k in ("spanM", "depthM", "topM", "pivotM") if k in wing}
            entry["endplates"] = wing.get("endplates", [])
        if status == "split":
            entry["nodes"] = row.get("nodes") or {"wing": "front_wing", "endplates": []}
            entry["triangles"] = [t["wing"] for t in row.get("triangles", [])]
            if row.get("lodBytes"):
                entry["lodBytes"] = row["lodBytes"]
        cars[ident] = entry
    counted = list(cars.values())
    data = {
        "$comment": "GENERADO por tools/assets/build_assets.py frontwing (blender/split_frontwing.py): no editar a mano; las correcciones van en tools/assets/assets.config.json frontwing.review.<id>. INCIDENTS INC-5 §5, RF-DEV-08, RF-3D-02, RF-3D-05, RF-3D-06, RNF-07. status split: el GLB lleva el alerón delantero (con el morro bajo que se cambia con él) como nodo `front_wing` (origen en el centro de su borde trasero, donde se une al morro) y sus placas laterales como hijos front_wing_ep_l/_r (nodes.endplates); three/fx/carDamage.js los esconde, ladea o suelta según el daño del motor. status fallback: el GLB queda como estaba (reason: triangles, span, depth, wheels, licence-ND, review, size, error); pending: medido en seco. modified: el GLB CC-BY se ha modificado y el showroom lo dice.",
        "version": 1,
        "thresholds": {k: v for k, v in cfg["split"].items() if not k.startswith("$")},
        "summary": {"cars": len(counted), "split": sum(1 for c in counted if c["status"] == "split"),
                    "fallback": sum(1 for c in counted if c["status"] == "fallback"),
                    "pending": sum(1 for c in counted if c["status"] == "pending")},
        "cars": cars,
    }
    head = json.dumps({k: v for k, v in data.items() if k != "cars"}, ensure_ascii=False, indent=1)[:-2]
    body = ",\n".join(f'  {json.dumps(k)}: {json.dumps(v, ensure_ascii=False, separators=(",", ":"))}' for k, v in sorted(cars.items()))
    target.write_text(head + ',\n "cars": {\n' + body + "\n }\n}\n", encoding="utf-8")
    log(f"alerones delanteros: {data['summary']} -> {target.relative_to(ROOT)}")


import threading

_split_locks = {}
_split_guard = threading.Lock()


def split_source(job, pack):
    """Coche de un pack de varios (2010, 2013, 2014): blender/split_pack.py lo separa una vez por pack."""
    season = job["season"]
    out = CACHE / "split" / str(season)
    prefix = f"{season}-pack"
    with _split_guard:
        lock = _split_locks.setdefault(str(pack), threading.Lock())
    with lock:
        if not newer(out / f"{prefix}.split.json", pack):
            expect = sum(1 for e in json.loads(CURATED.read_text(encoding="utf-8")).get(str(season), {}).values() if e.get("split"))
            log("separa pack", pack.name, f"({expect} coches)")
            out.mkdir(parents=True, exist_ok=True)
            # split.args: opciones extra de split_pack.py para ese pack (p. ej. --min-aspect en los coches de los 80).
            blender("split_pack.py", pack, out, prefix, "--expect", expect, *job["split"].get("args", []), logfile=CACHE / f"split-{season}.log")
    return out / f"{prefix}-{job['split']['index']}.glb"


def build_car(job, force):
    source = download(job["release"], job["file"])
    if job.get("split"):
        source = split_source(job, source)
    work = OUT / "cars"
    work.mkdir(parents=True, exist_ok=True)
    info_path = work / f"{job['id']}.json"
    # cars.overrides.<id>: LOD y texturas propios para coches muy pesados (RNF-03: <= 8 MB por LOD).
    override = CONFIG["cars"].get("overrides", {}).get(job["id"], {})
    if force or not newer(info_path, source):
        log("normaliza", job["id"])
        length = CONFIG["cars"]["lengthBySeason"].get(str(job["season"]))
        lods = override.get("lods", CONFIG["cars"]["lods"])
        extra = ["--force-length"] if override.get("forceLength") else []
        # noseFlip: modelo que la regla del alerón deja con el morro a +Z (revisado a ojo en las imágenes).
        extra += ["--flip-nose"] if override.get("noseFlip") else []
        blender("normalize_car.py", source, work, job["id"], "--length", length, "--lods", ",".join(map(str, lods)), *extra,
                logfile=work / f"{job['id']}.blender.log")
    info = json.loads(info_path.read_text(encoding="utf-8"))
    dest = PUBLIC / "cars" / str(job["season"])
    for lod, size in zip(info["lods"], override.get("textureSize", CONFIG["cars"]["textureSize"])):
        # The steering wheel as its own node when the steering stage split it (RF-3D-05).
        src = lod_source(job["id"], lod["level"])
        dst = dest / lod["file"]
        if force or not newer(dst, src):
            log("comprime", lod["file"])
            compress(src, dst, size, keep_nodes=True)
    thumb = PUBLIC / "thumbs" / f"{job['id']}.png"
    if force or not newer(thumb, work / info["lods"][0]["file"]):
        thumb.parent.mkdir(parents=True, exist_ok=True)
        blender("thumbnails.py", work / info["lods"][0]["file"], thumb, "--size", "640x360", logfile=work / f"{job['id']}.thumb.log")
    build_hero(job, force)
    return job["id"]


def stage_cars(only, jobs_n, force):
    jobs = car_jobs(only)
    log(f"coches: {len(jobs)}")
    failures = []
    with concurrent.futures.ThreadPoolExecutor(max_workers=jobs_n) as pool:
        futures = {pool.submit(build_car, job, force): job for job in jobs}
        for future in concurrent.futures.as_completed(futures):
            job = futures[future]
            try:
                log("listo", future.result())
            except Exception as error:  # se informa y se sigue con el resto
                failures.append((job["id"], str(error)))
                log("ERROR", job["id"], error)
    return failures


# ------------------------------------------------------------------ circuits

def scaled_source(item, source, force):
    """GLB fuera de escala (assets.config.json `scale`, RF-3D-05, RNF-03): una copia escalada a metros reales en
    <out>/circuits/<id>.scaled-<k>.glb, que hace de origen para la spline, la anchura y el GLB del juego."""
    sid = item["splineId"]
    scale = float(item["scale"])
    target = OUT / "circuits" / f"{sid}.scaled-{scale:g}.glb"
    target.parent.mkdir(parents=True, exist_ok=True)
    if force or not newer(target, source):
        log("escala", sid, scale)
        for old in (OUT / "circuits").glob(f"{sid}.scaled-*.glb"):
            old.unlink()
        blender("prepare_circuit.py", source, target, "--scale", scale, logfile=OUT / "circuits" / f"{sid}.scaled.log")
    return target


def build_circuit(item, force):
    sid = item["splineId"]
    source = download(item["release"], item["file"])
    if item.get("scale"):
        source = scaled_source(item, source, force)
    work = CACHE / "splines"
    work.mkdir(parents=True, exist_ok=True)
    raw = work / f"{sid}.raw.json"
    # Guía manual de la vuelta (review.guide: puntos de control [x, z] glTF en el sentido de carrera, en línea o en
    # tools/assets/guides/<id>.json), para mallas
    # donde la extracción automática no saca el ciclo del GP (README, «Guía manual»).
    guide_points = (item.get("review") or {}).get("guide")
    if isinstance(guide_points, str):
        # Ruta (relativa a tools/assets) de un fichero versionado con {"points": [[x, z], ...]}.
        guide_points = json.loads((HERE / guide_points).read_text(encoding="utf-8"))["points"]
    guide_file = work / f"{sid}.guide.json"
    if guide_points:
        text = json.dumps({"points": guide_points}) + "\n"
        if not guide_file.exists() or guide_file.read_text(encoding="utf-8") != text:
            guide_file.write_text(text, encoding="utf-8")
    if force or not newer(raw, source, *([guide_file] if guide_points else [])):
        log("spline", sid)
        geo = ["--geo", GEO, "--geo-id", item["geoId"]] if item.get("geoId") and GEO.exists() else []
        method = ["--method", item["method"]] if item.get("method") else []
        method += ["--group", item["group"]] if item.get("group") else []
        method += ["--guide", guide_file] if guide_points else []
        method += ["--guide-reach", item["guideReachM"]] if item.get("guideReachM") else []
        method += ["--no-snap"] if (item.get("review") or {}).get("guideNoSnap") else []
        blender("extract_spline.py", source, raw, "--km", item["km"], *geo, *method, logfile=work / f"{sid}.log")
    review = item.get("review", {})
    aligned = work / f"{sid}.json"
    cmd = ["node", str(HERE / "align_spline.mjs"), str(raw), str(aligned), item["layoutRef"], str(item["validFrom"]), item["direction"]]
    if item.get("geoId") and GEO.exists():
        cmd += ["--geo", str(GEO), "--geo-id", item["geoId"]]
    if "mirror" in review:
        cmd += ["--force-mirror", "true" if review["mirror"] else "false"]
    if review.get("startNear"):
        cmd += ["--start-near", ",".join(str(v) for v in review["startNear"])]
    if review.get("startShiftM"):
        cmd += ["--start-shift", str(review["startShiftM"])]
    if review.get("startReviewed"):
        cmd += ["--start-reviewed"]
    run(cmd, logfile=work / f"{sid}.align.log")
    data = json.loads(aligned.read_text(encoding="utf-8"))
    preview = CACHE / "preview" / f"{sid}.png"
    preview.parent.mkdir(parents=True, exist_ok=True)
    prepared = OUT / "circuits" / f"{sid}.glb"
    prepared.parent.mkdir(parents=True, exist_ok=True)
    mirror_flag = ["--mirror"] if data.get("mirroredFromSource") else []
    stamp = OUT / "circuits" / f"{sid}.mirror-{bool(mirror_flag)}"
    if force or not newer(prepared, source) or not stamp.exists():
        log("prepara", sid, "(reflejado)" if mirror_flag else "")
        for old in (OUT / "circuits").glob(f"{sid}.mirror-*"):
            old.unlink()
        blender("prepare_circuit.py", source, prepared, *mirror_flag, logfile=OUT / "circuits" / f"{sid}.blender.log")
        stamp.write_text("")
    dst = PUBLIC / "circuits" / f"{sid}.glb"
    if force or not newer(dst, prepared):
        log("comprime", sid)
        compress(prepared, dst, 2048, keep_nodes=False)
    if sid == "istanbul-1":
        # RF-3D-03. Rejoin the main deck before measuring widths and pits.
        run(["node", str(HERE / "istanbul_main.mjs"), str(aligned), str(dst)],
            logfile=work / f"{sid}.main.log")
    elif review.get("surveyGrid"):
        run(["node", str(HERE / "survey_grid.mjs"), sid, str(aligned), str(dst)],
            logfile=work / f"{sid}.main.log")
    blender("preview_spline.py", prepared, aligned, preview, "--size", "1200", logfile=work / f"{sid}.preview.log")
    # Calle de boxes real, sacada de la malla (garajes y carril paralelo a la recta de meta).
    pitlane = work / f"{sid}.pitlane.json"
    if force or not newer(pitlane, prepared, aligned):
        log("boxes", sid)
        blender("extract_pitlane.py", prepared, aligned, pitlane, "--preview", CACHE / "preview" / f"{sid}.pit.png",
                logfile=work / f"{sid}.pitlane.log")
    # Datos de pista (docs/manager/SIM-FISICA.md §3.1 y §3.8, WP1): anchura medida en la malla, trazada de
    # curvatura mínima, curvatura y marcas del pit lane; vistas de revisión en .cache/preview/<id>.track*.png.
    widths = work / f"{sid}.widths.json"
    background = work / f"{sid}.bg.png"
    if force or not newer(widths, prepared, aligned) or not background.exists():
        log("anchura", sid)
        painted = painted_names(sid, item)
        blender("extract_spline.py", prepared, widths, "--widths", aligned,
                *(["--group", item["group"]] if item.get("group") else []),
                *(["--painted", ",".join(painted)] if painted else []),
                "--preview-bg", background, logfile=work / f"{sid}.widths.log")
    if review.get("surveyGrid") or sid == "istanbul-1":
        survey_widths(aligned, widths)
    log("trazada", sid)
    run(["node", str(HERE / "racing_line.mjs"), sid, "--spline", str(aligned), "--widths", str(widths),
         "--pit", str(pitlane), "--out", str(work / f"{sid}.track.json"), "--preview", str(CACHE / "preview")],
        logfile=work / f"{sid}.track.log")
    return sid


def survey_widths(aligned, widths):
    """Recompute deviation after re-routing a deck. Exclude merged asphalt and unmeasured edges."""
    from statistics import median
    data = json.loads(aligned.read_text(encoding="utf-8"))
    edges = json.loads(widths.read_text(encoding="utf-8"))
    pairs = list(zip(edges["left"], edges["right"]))
    assert len(pairs) == len(data["points"])
    width = [a + b if a and b else None for a, b in pairs]
    n = len(width)
    def window(values, i, r):
        return [v for k in range(i-r, i+r+1) if (v := values[k % n]) is not None]
    limit = median(v for v in width if v) * 1.6
    delta = [None] * n
    for i, (a, b) in enumerate(pairs):
        if width[i] and width[i] <= limit:
            local = median(window(width, i, 50))
            if .8 * local <= width[i] <= 1.2 * local:
                delta[i] = abs(a-b)/2
    valid = sorted(median(w) for i, v in enumerate(delta) if v is not None and len(w := window(delta, i, 2)) >= 3)
    data["deviation"].update(maxM=round(valid[-1], 3), p95M=round(valid[int(.95*len(valid))], 3),
                             meanM=round(sum(valid)/len(valid), 3), measuredShare=round(len(valid)/n, 3),
                             rawMaxM=round(max(v for v in delta if v is not None), 3),
                             method="Mediana de cinco muestras de la diferencia absoluta de semianchos Blender. Se excluyen ensanchamientos y huecos.")
    aligned.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")


def painted_names(sid, item):
    """Mallas (o materiales) de las líneas pintadas de los bordes, las mismas que eligió extract_spline.py:
    de la spline bruta si las guarda, o de su registro (las anteriores a paintedObjects). Si el registro es de
    otra ejecución, se aplica la misma regla de forma a sus líneas «esqueleto L m, ancho W m»."""
    work = CACHE / "splines"
    raw = json.loads((work / f"{sid}.raw.json").read_text(encoding="utf-8"))
    if raw.get("paintedObjects") is not None:
        return raw["paintedObjects"]
    logfile = work / f"{sid}.log"
    if not logfile.exists():
        return []
    text = logfile.read_text(encoding="utf-8", errors="replace")
    import ast
    import re
    found = re.findall(r"líneas pintadas (\[.*?\]): ambos bordes", text)
    if found:
        return ast.literal_eval(found[-1])
    target = float(item["km"]) * 1000.0
    return [name for name, length, width in re.findall(r"\]\s{3}(\S.*?): esqueleto (\d+) m, ancho ([\d.]+) m", text)
            if 0.4 <= float(width) <= 2.5 and float(length) >= 1.3 * target]


def stage_circuits(only, force):
    failures = []
    for item in CONFIG["circuits"]:
        if only and only != item["splineId"]:
            continue
        try:
            log("listo", build_circuit(item, force))
        except Exception as error:
            failures.append((item["splineId"], str(error)))
            log("ERROR", item["splineId"], error)
    return failures


# ------------------------------------------------------------------ pitlane (HUD-PIT HP-4)

# HUD-PIT §8.3 regla 2: HP-4 escribe solo en su subcarpeta de la caché (la principal desde un worktree).
PITLANE = CACHE / "pitlane"


def pit_review(item):
    """La revisión a mano de la calle de boxes de un circuito (assets.config.json review.pit), o None."""
    return (item.get("review") or {}).get("pit")


def build_pitlane(item, force):
    """Calle de boxes revisada (HUD-PIT HP-4 §5.2 capa 1): extract_pitlane.py --review sobre el GLB de circuito ya
    preparado por la etapa circuits (no la rehace) y sus marcas (racing_line.mjs pitMarks), en .cache/pitlane/."""
    sid = item["splineId"]
    prepared = OUT / "circuits" / f"{sid}.glb"
    aligned = CACHE / "splines" / f"{sid}.json"
    track = CACHE / "splines" / f"{sid}.track.json"
    widths = CACHE / "splines" / f"{sid}.widths.json"
    for needed in (prepared, aligned, track, widths):
        if not needed.exists():
            raise RuntimeError(f"falta {needed}: hay que pasar antes la etapa circuits")
    PITLANE.mkdir(parents=True, exist_ok=True)
    review_path = PITLANE / f"{sid}.review.json"
    text = json.dumps(pit_review(item), ensure_ascii=False, indent=1) + "\n"
    if not review_path.exists() or review_path.read_text(encoding="utf-8") != text:
        review_path.write_text(text, encoding="utf-8")
    lane = PITLANE / f"{sid}.pitlane.json"
    if force or not newer(lane, prepared, aligned, track, review_path, HERE / "blender" / "extract_pitlane.py"):
        log("boxes (revisión)", sid)
        blender("extract_pitlane.py", prepared, aligned, lane, "--review", review_path, "--track", track,
                "--preview", PITLANE / f"{sid}.pit.png", logfile=PITLANE / f"{sid}.pitlane.log", strict=True)
    # Marcas del pit lane de la calle revisada (entryLine, limitFrom, limitTo, exitBlend): de racing_line.mjs, del
    # que solo se usa el bloque `pit` (la anchura y la trazada del motor siguen saliendo de la etapa circuits).
    marks = PITLANE / f"{sid}.track.json"
    if force or not newer(marks, lane, aligned, widths, HERE / "racing_line.mjs"):
        run(["node", str(HERE / "racing_line.mjs"), sid, "--spline", str(aligned), "--widths", str(widths),
             "--pit", str(lane), "--out", str(marks), "--preview", str(PITLANE)], logfile=PITLANE / f"{sid}.track.log")
    # Vista cenital de revisión (criterio 7.2 con la revisión manual de la enmienda de CLAUDE.md): toda la calle, la
    # entrada, los boxes y la salida, con la rejilla (s, d) con la que se leen los puntos de control.
    review_png = PITLANE / f"{sid}.review.png"
    if force or not newer(review_png, lane, marks, HERE / "blender" / "review_pitlane.py"):
        blender("review_pitlane.py", prepared, aligned, track, lane, review_png, "--marks", marks,
                logfile=PITLANE / f"{sid}.review.log")
    return sid


def stage_pitlane(only, force):
    failures = []
    for item in CONFIG["circuits"]:
        if (only and only != item["splineId"]) or not pit_review(item):
            continue
        try:
            log("listo", build_pitlane(item, force))
        except Exception as error:
            failures.append((item["splineId"], str(error)))
            log("ERROR", item["splineId"], error)
    return failures


def reviewed_pit(item):
    """(calle, marcas) revisadas de .cache/pitlane/ si el circuito tiene review.pit y ya pasó la etapa pitlane."""
    sid = item["splineId"]
    lane, marks = PITLANE / f"{sid}.pitlane.json", PITLANE / f"{sid}.track.json"
    if pit_review(item) and lane.exists():
        return lane, (marks if marks.exists() else None)
    return None, None


# ------------------------------------------------------------------ manifest

def compact_spline(data, step=6.0):
    """Lo que necesita el motor: el bucle en el plano (x, z) cada `step` m, en decímetros enteros."""
    pts = data["points"]
    stride = max(1, int(round(step / data.get("stepM", 2.0))))
    flat = []
    for x, _, z in pts[::stride]:
        flat += [int(round(x * 10)), int(round(z * 10))]
    return flat


def chassis_names():
    """Nombre del chasis por temporada y equipo, de los packs de temporada (fuente: f1db)."""
    names = {}
    seasons = ROOT / "overcut/frontend/src/modules/overcutManager/data/seasons"
    for season in CONFIG["cars"]["seasons"]:
        pack = seasons / f"{season}.json"
        if pack.exists():
            for team in json.loads(pack.read_text(encoding="utf-8"))["teams"]:
                names[(season, team["id"])] = " / ".join(c["name"] for c in team.get("chassis", [])) or None
    return names


def copy_transcoder():
    """KTX2Loader necesita el transcodificador Basis servido junto a los assets."""
    source = ROOT / "overcut/frontend/node_modules/three/examples/jsm/libs/basis"
    target = PUBLIC / "basis"
    target.mkdir(parents=True, exist_ok=True)
    for name in ("basis_transcoder.js", "basis_transcoder.wasm"):
        if (source / name).exists():
            shutil.copy2(source / name, target / name)


def load_provenance():
    """riskRipped verificado por asset (tools/assets/provenance.json, SRS 3.3 y 7.3). Sin fichero: null."""
    path = HERE / "provenance.json"
    cars, circuits = {}, {}
    if path.exists():
        for row in json.loads(path.read_text(encoding="utf-8")).get("assets", []):
            info = {"riskRipped": row.get("riskRipped"), "provenanceConfidence": row.get("confidence"),
                    "provenanceEvidence": (row.get("evidence") or [])[:3]}
            if row.get("kind") == "car" and row.get("season") is not None:
                cars[(int(row["season"]), row.get("teamRef"))] = info
            elif row.get("kind") == "circuit":
                circuits[row.get("splineId") or row.get("release")] = info
    return cars, circuits


def compact_pit(pitlane_path, step=6.0):
    """Calle de boxes para el motor (engine/trackGeometry.js buildCircuitFromPath path.pit), o None."""
    if not pitlane_path.exists():
        return None
    pit = json.loads(pitlane_path.read_text(encoding="utf-8"))
    if not pit.get("found") or pit.get("lineShare") is None:
        return None
    pts = pit["points"]
    stride = max(1, int(round(step / pit.get("stepM", 2.0))))
    picked = pts[::stride]
    if picked[-1] is not pts[-1]:
        picked.append(pts[-1])
    flat = []
    for x, _, z in picked:
        flat += [int(round(x * 10)), int(round(z * 10))]
    return {
        "points": flat, "entryShare": pit["entry"]["share"], "exitShare": pit["exit"]["share"],
        "lineShare": pit["lineShare"], "boxFrom": pit["box"]["fromShare"], "boxTo": pit["box"]["toShare"],
        "side": pit["side"], "confidence": pit["quality"]["confidence"], "source": pit.get("generator"),
        # HUD-PIT HP-4 (§5.2 capa 1, enmienda §9.5): calle revisada cuyos extremos están en el borde de la pista del
        # lado del pit, no en el eje (engine/trackGeometry.js meshPitLane no los lleva al eje). Solo en las revisadas.
        **({"review": True, "startAtEdge": bool(pit.get("startAtEdge")), "endAtEdge": bool(pit.get("endAtEdge")),
            "entryEdgeM": pit.get("entryEdgeM"), "exitEdgeM": pit.get("exitEdgeM")} if pit.get("review") else {}),
    }


def engine_spline(item, data):
    """Entrada de splines.json para el motor (RF-3D-03): bucle, calle de boxes y datos de pista (WP1)."""
    sid = item["splineId"]
    entry = {
        "circuitRef": item["circuitId"], "layoutRef": item["layoutRef"], "layoutId": item["layoutId"],
        "validFrom": item["validFrom"], "validTo": item["validTo"], "km": item["km"],
        "direction": item["direction"], "lengthM": data["lengthM"], "stepM": 6,
        "startConfidence": (data.get("start") or {}).get("confidence"),
        "points": compact_spline(data),
    }
    # HUD-PIT HP-4: la calle revisada a mano (etapa pitlane, .cache/pitlane/) manda sobre la automática.
    reviewed_lane, reviewed_marks = reviewed_pit(item)
    pit = compact_pit(reviewed_lane or CACHE / "splines" / f"{sid}.pitlane.json")
    # review.pitProcedural: la calle automática es falsa (un vial, no los boxes) y no hay revisión review.pit: el motor
    # usa la calle procedural (engine/trackGeometry.js) hasta que se revise a mano.
    if (item.get("review") or {}).get("pitProcedural") and not reviewed_lane:
        pit = None
    # Datos de pista de racing_line.mjs (docs/manager/SIM-FISICA.md §3.1 y §3.8): campos nuevos; los de antes no
    # cambian (engine/trackGeometry.js, venue.circuitFor y three/racingLine.js no leen los nuevos).
    track_path = CACHE / "splines" / f"{sid}.track.json"
    if sid == "istanbul-1" and reviewed_marks:
        track_path = reviewed_marks
    if track_path.exists():
        track = json.loads(track_path.read_text(encoding="utf-8"))
        if track["count"] * 2 != len(entry["points"]):
            raise RuntimeError(f"{sid}: {sid}.track.json tiene {track['count']} puntos y la spline {len(entry['points']) // 2}")
        entry.update({"trackMarginM": track["trackMarginM"], "wl": track["wl"], "wr": track["wr"],
                      "line": track["line"], "kappa": track["kappa"]})
        # Tramos enderezados a mano (assets.config.json review.track.straighten): sus puntos mandan.
        if track.get("points"):
            if len(track["points"]) != len(entry["points"]):
                raise RuntimeError(f"{sid}: los puntos enderezados de {sid}.track.json no son de esta spline")
            entry["points"] = track["points"]
        marks = track.get("pit")
        if reviewed_lane:
            marks = json.loads(reviewed_marks.read_text(encoding="utf-8")).get("pit") if reviewed_marks else None
        if pit and marks:
            pit.update({k: marks[k] for k in ("entryLine", "limitFrom", "limitTo", "exitBlend", "marksSource")})
            # review.pit.limitLeadM (HUD-PIT HP-4/HP-5, 07/12/2026): la línea del limitador a estos metros de calle
            # antes del primer box. racing_line.mjs la lleva hasta donde la calle deja de ir paralela a los garajes,
            # y en una carretera de acceso larga y paralela (Albert Park: desde la T16) eso la adelantaría cientos de
            # metros y pondría al coche a 60 km/h en toda la carretera.
            lead = ((item.get("review") or {}).get("pit") or {}).get("limitLeadM")
            if reviewed_lane and isinstance(lead, (int, float)) and marks.get("lengthM"):
                pit["limitFrom"] = round(max(pit.get("entryLine") or 0, pit["boxFrom"] - lead / marks["lengthM"]), 4)
    if pit:
        entry["pit"] = pit
    # Parrilla pintada en la malla (RF-SIM-10, RF-3D-03): medida con extract_grid.py y revisada a ojo en
    # assets.config.json review.grid (metros de la spline desde la meta, + = derecha del sentido de carrera).
    grid = item.get("review", {}).get("grid") or {}
    # use: false = medida guardada pero fuera del asfalto que conoce el motor (wl/wr): no se usa todavía.
    if grid.get("use", True) and all(isinstance(grid.get(k), (int, float)) for k in ("poleM", "slotPitchM", "poleColumnM", "otherColumnM")):
        entry["grid"] = {k: grid[k] for k in ("poleM", "slotPitchM", "poleColumnM", "otherColumnM", "startLineM")
                         if isinstance(grid.get(k), (int, float))}
        # fit: true = las casillas caen fuera de wl/wr; el motor desplaza las dos columnas a lo ancho para que quepan
        # (engine/trackData.js fitColumns) y conserva pole, paso y línea de salida.
        if grid.get("fit") is True:
            entry["grid"]["fit"] = True
        grid_room(entry, CONFIG["trackData"])
    return entry


def grid_room(entry, td):
    """Ensancha wl/wr (dm) en el tramo de la parrilla pintada para que cada columna quepa en el sitio del motor
    (start-procedure.md §2; assets.config.json trackData.gridRoom). Nunca estrecha; la trazada no cambia."""
    grid, cfg = entry.get("grid"), td.get("gridRoom")
    if not grid or not cfg or not entry.get("wl") or not entry.get("wr"):
        return entry
    n = len(entry["wl"])
    step = entry["lengthM"] / n
    margin = entry.get("trackMarginM", td["carHalfWidthM"] + td["clearanceM"])
    cols = (grid["poleColumnM"], grid["otherColumnM"])
    slack = cfg.get("shiftSlackM", 0.0)
    need_r = max(0.0, max(cols)) + margin + slack
    need_l = max(0.0, -min(cols)) + margin + slack
    front = max(grid["poleM"], grid.get("startLineM", grid["poleM"])) + cfg["aheadM"]
    back = grid["poleM"] - (cfg["slots"] - 1) * grid["slotPitchM"] - cfg["behindM"]
    taper = cfg["taperM"]
    for k in range(int(math.floor((back - taper) / step)), int(math.ceil((front + taper) / step)) + 1):
        m = k * step
        share = 1.0 if back <= m <= front else max(0.0, 1.0 - min(abs(m - back), abs(m - front)) / taper)
        if share <= 0:
            continue
        i = k % n
        for side, need in (("wr", need_r), ("wl", need_l)):
            have = entry[side][i] / 10.0
            want = have + (max(have, need) - have) * share
            entry[side][i] = max(entry[side][i], int(math.ceil(want * 10 - 1e-9)))
    return entry


def stage_gridroom():
    """Solo la parrilla de data/splines.json (start-procedure.md §2): vuelve a copiar review.grid y ensancha el tramo
    de la parrilla (grid_room) sobre las splines versionadas, sin rehacer la anchura de racing_line.mjs."""
    path = ROOT / CONFIG["engineSplines"]
    data = json.loads(path.read_text(encoding="utf-8"))
    changed = []
    for item in CONFIG["circuits"]:
        sid = item["splineId"]
        entry = data["splines"].get(sid)
        if not entry:
            continue
        grid = (item.get("review") or {}).get("grid") or {}
        before = (list(entry.get("wl") or []), list(entry.get("wr") or []), entry.get("grid"))
        entry.pop("grid", None)
        if grid.get("use", True) and all(isinstance(grid.get(k), (int, float)) for k in ("poleM", "slotPitchM", "poleColumnM", "otherColumnM")):
            entry["grid"] = {k: grid[k] for k in ("poleM", "slotPitchM", "poleColumnM", "otherColumnM", "startLineM")
                             if isinstance(grid.get(k), (int, float))}
            if grid.get("fit") is True:
                entry["grid"]["fit"] = True
            grid_room(entry, CONFIG["trackData"])
        if (entry.get("wl"), entry.get("wr"), entry.get("grid")) != before:
            changed.append(sid)
    path.write_text(json.dumps(data, separators=(",", ":")) + "\n", encoding="utf-8")
    log(f"parrilla de splines.json: {len(changed)} cambiadas ({', '.join(changed)})")


def write_engine_splines(engine):
    td = CONFIG["trackData"]
    defaults = {
        "$comment": "Circuitos sin malla (trazado procedural de engine/layouts.js): engine/trackData.js usa esta anchura y resuelve la trazada con el mismo código (engine/racingLineSolver.js). Sale de tools/assets/assets.config.json trackData.",
        "halfWidthM": td["procedural"]["halfWidthM"], "halfWidthSource": td["procedural"]["source"],
        "marginM": round(td["carHalfWidthM"] + td["clearanceM"], 2), "curvatureSpan": td["curvatureSpan"],
        "solver": td["solver"],
    }
    splines = {
        "$comment": "GENERADO por tools/assets/build_assets.py desde las splines calibradas (RF-3D-03). Puntos (x, z) glTF en decímetros, cada 6 m, empezando en la meta y en el sentido de carrera. Por punto (docs/manager/SIM-FISICA.md §3.1, tools/assets/racing_line.mjs): wl/wr media anchura a izquierda/derecha del sentido de carrera (dm), line trazada de curvatura mínima como desplazamiento lateral (dm, + = derecha, el sentido de three/racingLine.js), kappa curvatura de la trazada (1e-4/m, + = hacia la derecha). pit.entryLine/limitFrom/limitTo/exitBlend: fracciones de la calle de boxes, como boxFrom/boxTo.",
        "defaults": defaults,
        "splines": engine,
    }
    (ROOT / CONFIG["engineSplines"]).write_text(json.dumps(splines, separators=(",", ":")) + "\n", encoding="utf-8")
    log(f"splines del motor: {len(engine)}")


def stage_splines():
    """Solo data/splines.json (motor), sin tocar el manifiesto: mismas reglas de aprobación que stage_manifest."""
    engine = {}
    for item in CONFIG["circuits"]:
        sid = item["splineId"]
        aligned = CACHE / "splines" / f"{sid}.json"
        if not aligned.exists() or not (PUBLIC / "circuits" / f"{sid}.glb").exists():
            continue
        data = json.loads(aligned.read_text(encoding="utf-8"))
        usable = (data["deviation"]["maxM"] <= 2.0 and data["deviation"]["measuredShare"] >= 0.6) or item.get("review", {}).get("approved")
        if usable:
            engine[sid] = engine_spline(item, data)
    write_engine_splines(engine)


FRONTEND_DATA = ROOT / "overcut/frontend/src/modules/overcutManager/data"


def visor_rig():
    """The Visor onboard of data/balance/cameras.json as find_steering.py --visor wants it."""
    cameras = json.loads((FRONTEND_DATA / "balance" / "cameras.json").read_text(encoding="utf-8"))
    visor = next(o for o in cameras["onboard"] if o["id"] == "visor")
    hfov = visor["hfovDeg"] if isinstance(visor["hfovDeg"], (int, float)) else visor["hfovDeg"][-1]["deg"]
    return ",".join(str(v) for v in (visor["mount"]["ahead"], visor["mount"]["up"], visor["aim"]["ahead"], visor["aim"]["up"], hfov))


def eye_rig():
    """The driver's eye from the measured wheel (data/balance/cameras.json driverEye.fromWheel) as
    find_steering.py --eye wants it: metres behind, metres above the wheel's centre."""
    cameras = json.loads((FRONTEND_DATA / "balance" / "cameras.json").read_text(encoding="utf-8"))
    eye = cameras["driverEye"]["fromWheel"]
    return f"{eye['behindM']},{eye['aboveM']}"


def screen_rig(season):
    """The screen's size on the wheel in `season` (three/wheelDisplay.js wheelLayoutFor: the era's row size, else
    wheelDisplay.size) and wheelDisplay.onRim, so find_steering.py places it as the game does."""
    display = json.loads((FRONTEND_DATA / "balance" / "cameras.json").read_text(encoding="utf-8"))["wheelDisplay"]
    row = next((r for r in display.get("byEra", []) if r["from"] <= season <= r["to"]), None)
    size = (row or {}).get("size") or display["size"]
    return size, f"{display['onRim']['liftM']},{display['onRim']['widthShare']}"


def stage_steering(only, renders=None, jobs_n=3, split_renders=None):
    """Volante de cada coche procesado (RF-3D-05, CAM-C4 VIEW-15): blender/find_steering.py sobre los LOD0 de
    .cache/out/cars y, con --renders, imágenes de revisión (vista del piloto, corte lateral, cámara Visor).
    Deja .cache/steering/steering.raw.json. Después separa el volante en su nodo `steering_wheel`
    (blender/split_steering.py, en paralelo con la medida), escribe data/car-steering.json (write_steering) y
    comprime los LOD separados (stage_cars: solo lo que cambia)."""
    heads = json.loads(subprocess.check_output(["node", str(HERE / "car_heads.mjs")], cwd=HERE, text=True))
    args = []
    split_cars = []
    for job in ([] if keep_cars else car_jobs(only)):
        info_path = CARS_IN / f"{job['id']}.json"
        lod0 = CARS_IN / f"{job['id']}.lod0.glb"
        if not info_path.exists() or not lod0.exists():
            continue
        info = json.loads(info_path.read_text(encoding="utf-8"))
        head = heads[str(job["season"])]
        size, on_rim = screen_rig(job["season"])
        args += [lod0, "--wheelbase", f"{job['id']}={info['wheelbaseM']}", "--head", f"{job['id']}={head[0]},{head[1]}",
                 "--plate", f"{job['id']}={size[0]},{size[1]}", "--on-rim", on_rim]
        split_cars.append((job, info, head))
    if not args:
        return []
    STEERING.mkdir(parents=True, exist_ok=True)
    raw_path = STEERING / "steering.raw.json"
    part = STEERING / "steering.part.json"
    extra = ["--renders", renders] if renders else []
    # The arguments go in a file: 157 cars with their wheelbase, head and screen pass Windows' 32k command line.
    arg_file = STEERING / "steering.args.txt"
    arg_file.write_text("\n".join(map(str, [*args, "--visor", visor_rig(), "--eye", eye_rig(), *extra])) + "\n", encoding="utf-8")
    with concurrent.futures.ThreadPoolExecutor(max_workers=1) as pool:
        measuring = pool.submit(blender, "find_steering.py", part, f"@{arg_file}", logfile=STEERING / "steering.blender.log")
        failures = stage_split(split_cars, split_renders, jobs_n)
        measuring.result()
    raw = json.loads(raw_path.read_text(encoding="utf-8")) if raw_path.exists() and only else {}
    raw.update(json.loads(part.read_text(encoding="utf-8")))
    raw_path.write_text(json.dumps(raw, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    part.unlink()
    write_steering(raw)
    # The split LODs replace the plain ones in public/ (Meshopt + KTX2 as always, and the hero on the split LOD0).
    failures += stage_cars(only, jobs_n, False)
    return failures


SPLIT_SCRIPTS = [HERE / "blender" / "split_steering.py", HERE / "blender" / "find_steering.py", HERE / "blender" / "common.py"]


def split_options(ident):
    """Margins of the cut for one car: assets.config.json steering.split, with steering.review.<id>.split on top."""
    base = {k: v for k, v in CONFIG["steering"]["split"].items() if not k.startswith("$")}
    # Per car: the same margins, or wheelMaterials (a regex of the model's wheel materials, where the measurement
    # found something else; the node then has its own frame, measuredApart).
    own = {k: v for k, v in CONFIG["steering"].get("review", {}).get(ident, {}).get("split", {}).items()
           if k in base or k == "wheelMaterials"}
    return {**base, **own}


def stage_split(cars, renders, jobs_n):
    """blender/split_steering.py over every measured car whose split is not current, in jobs_n Blender processes."""
    todo = []
    for job, info, head in cars:
        ident = job["id"]
        override = CONFIG["cars"].get("overrides", {}).get(ident, {})
        lods = override.get("lods", CONFIG["cars"]["lods"])
        opts = split_options(ident)
        _STEER_DIGESTS[ident] = _digest(*SPLIT_SCRIPTS, opts, lods, info["wheelbaseM"], head)
        if CONFIG["steering"].get("review", {}).get(ident, {}).get("split", {}).get("reject"):
            continue
        stamp = OUT / "cars" / f"{ident}.steer.json"
        if stamp.exists() and newer(stamp, OUT / "cars" / f"{ident}.lod0.glb") and \
                json.loads(stamp.read_text(encoding="utf-8")).get("digest") == _STEER_DIGESTS[ident]:
            # Already split with these inputs (--split-renders only draws the cars split in this run: rerunning
            # every split would make every LOD recompress).
            continue
        todo.append([OUT / "cars" / f"{ident}.lod0.glb", "--id", ident, "--wheelbase", info["wheelbaseM"],
                     "--head", f"{head[0]},{head[1]}", "--lods", ",".join(map(str, lods)), "--out", OUT / "cars",
                     "--opts", json.dumps(opts, separators=(",", ":")), "--digest", _STEER_DIGESTS[ident]])
    log(f"volantes a separar: {len(todo)}")
    if not todo:
        return []
    batches = [todo[k::jobs_n] for k in range(jobs_n) if todo[k::jobs_n]]
    extra = ["--renders", renders] if renders else []

    def run_batch(k):
        arg_file = STEERING / f"split.args.{k}.txt"
        flat = [str(v) for car in batches[k] for v in car] + extra
        arg_file.write_text("\n".join(flat) + "\n", encoding="utf-8")
        blender("split_steering.py", STEERING / f"split.part.{k}.json", f"@{arg_file}", logfile=STEERING / f"split.blender.{k}.log")

    failures = []
    with concurrent.futures.ThreadPoolExecutor(max_workers=len(batches)) as pool:
        for k, future in enumerate([pool.submit(run_batch, k) for k in range(len(batches))]):
            try:
                future.result()
            except Exception as error:  # noqa: BLE001
                failures.append((f"split {k}", str(error)))
    return failures


def steering_confidence(row):
    """high: found by name with a whole rim and the screen spot on its surface; medium: by geometry; low: a
    partial rim, only the model's screen (method lcd, no rim) or no surface under the screen spot."""
    if row["method"] == "lcd" or not row["screen"]["onSurface"] or row["rimM"][0] < 0.2:
        return "low"
    return "medium" if row["method"] == "geometry" else "high"


def write_steering(raw):
    """data/car-steering.json: the wheel of every GLB car in the GLB frame (versioned; the manifest and its hash
    stay as they are, so no client re-downloads a GLB for it). assets.config.json steering.review can drop a
    measurement (reject: reason) or note a visual check."""
    cfg = CONFIG["steering"]
    review = cfg.get("review", {})
    cars = {}
    for ident in sorted(raw):
        row = raw[ident]
        note = review.get(ident, {})
        if row.get("method") == "none" or note.get("reject"):
            cars[ident] = {"status": "fallback", "reason": note.get("reject") or row.get("reason") or "sin medida",
                           "node": {"status": "fallback", "reason": "none: sin volante medido; aro procedural en la pose supuesta (cameras.json wheelDisplay.assetOffset)"}}
            continue
        entry = {
            "status": "measured", "method": row["method"], "confidence": note.get("confidence") or steering_confidence(row),
            "centre": row["centre"], "normal": row["normal"], "up": row["up"],
            "screen": row["screen"]["centre"],
        }
        # Method lcd: only the model's screen was found, never reported as the rim (lcdM carries its size).
        if row.get("rimM"):
            entry["rimM"] = row["rimM"]
        if row.get("lcd"):
            entry["lcdM"] = row["lcd"]["sizeM"]
        # A cockpit shorter than driverEye.fromWheel.behindM: the eye find_steering.py moved towards the wheel.
        if row.get("eyeBehindM") is not None:
            entry["eyeBehindM"] = row["eyeBehindM"]
        if note.get("note"):
            entry["note"] = note["note"]
        entry["node"] = steering_node(ident, row, note)
        cars[ident] = entry
    data = {
        "$comment": "GENERADO por tools/assets/build_assets.py steering (blender/find_steering.py): no editar a mano; las correcciones van en tools/assets/assets.config.json steering.review. RF-3D-05, CAM-C4 VIEW-15. Marco del GLB normalizado (metros, Y arriba, morro a -Z, origen en el eje trasero a nivel del suelo, como metrics.wheelHubs de manager-assets.json). centre: centro del aro; normal: hacia el piloto; up: arriba en el plano del volante; rimM: [ancho, alto] del aro (no está con method lcd: solo se encontró la pantalla del modelo, lcdM, no el aro); screen: punto de la superficie del volante, arriba en el centro (o la pantalla del propio modelo, lcdM), donde three/assets/assetCar.js pone la pantalla. status fallback: sin medida (reason); assetCar.js usa entonces cameras.json wheelDisplay.assetOffset. node: el volante como nodo propio en todos los LOD del GLB (blender/split_steering.py): status split con name (steering_wheel), pivot (su origen: centre desplazado de lado pivotShiftM metros, al medio del aro), axis (= normal: su Z local, la columna hacia el piloto; un ángulo positivo sobre ella gira el volante en sentido antihorario visto por el piloto, curva a la izquierda), up (su Y local), extentM (lo que mide el nodo en su marco: side, up, normal) y triangles (del nodo por LOD); o status fallback con reason (none: sin volante medido; lcd: solo la pantalla del modelo; review: descartado a mano; pending: sin LOD separados): el visor pone entonces su propio aro procedural en la pose medida o supuesta.",
        "version": 2,
        "reviewedOn": cfg.get("reviewedOn"),
        "reviewNote": cfg.get("reviewNote"),
        "cars": cars,
    }
    target = ROOT / cfg["data"]
    target.write_text(json.dumps(data, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    measured = sum(1 for c in cars.values() if c["status"] == "measured")
    split = sum(1 for c in cars.values() if c["node"]["status"] == "split")
    log(f"volantes: {measured} medidos, {len(cars) - measured} sin medida, {split} separados en su nodo -> {target.relative_to(ROOT)}")


def steering_node(ident, row, note):
    """car-steering.json `node` of a measured car: the split steering_wheel node (blender/split_steering.py) or a
    fallback with its reason (the runtime puts its own procedural rim at the measured pose)."""
    split = steer_split(ident)
    if note.get("split", {}).get("reject"):
        return {"status": "fallback", "reason": "review: " + note["split"]["reject"]}
    if row.get("method") == "lcd" and not (split and split.get("measuredApart")):
        return {"status": "fallback", "reason": "lcd: solo se encontró la pantalla del modelo, sin aro que separar; aro procedural en la pose medida"}
    if not split:
        return {"status": "fallback", "reason": "pending: sin LOD separados al día (ejecutar build_assets.py steering)"}
    node = {
        "name": split["node"], "status": "split",
        "pivot": split["pivot"], "pivotShiftM": split["pivotShiftM"], "axis": split["axis"], "up": split["up"],
        "rimM": split["rimM"], "extentM": split["extentM"],
        "triangles": [t["wheel"] for t in split["triangles"]],
    }
    if split.get("measuredApart"):
        # steering.review.<id>.split.wheelMaterials: the node's frame is its own, not the measured centre/normal/up.
        node["measuredApart"] = True
    return node


def stage_cockpit(only):
    """Borde de la cabina junto a la cabeza de cada coche GLB (cockpit_rims.mjs): escribe data/car-cockpit.json."""
    cmd = ["node", str(HERE / "cockpit_rims.mjs")] + (["--only", only] if only else [])
    result = subprocess.run(cmd, cwd=HERE)
    return [] if result.returncode == 0 else [("cockpit", f"cockpit_rims.mjs salió con {result.returncode}")]


def stage_manifest(only=None, keep_circuits=False, keep_cars=False):
    """manager-assets.json. With --only (a car id, team or season) only those cars' entries are rebuilt from this
    checkout's .cache/out and public dir; every other car, the circuits and the engine splines stay as they are
    (a single re-normalised car, e.g. cars.overrides noseFlip, without the 6 GB of every processed GLB).
    With --keep-cars only the circuits (and data/splines.json) are rebuilt and the cars stay as they are."""
    copy_transcoder()
    car_risk, circuit_risk = load_provenance()
    chassis = chassis_names()
    curated = json.loads(CURATED.read_text(encoding="utf-8"))
    cars, circuits, engine = [], [], {}
    for job in ([] if keep_cars else car_jobs(only)):
        info_path = OUT / "cars" / f"{job['id']}.json"
        lods = [PUBLIC / "cars" / str(job["season"]) / f"{job['id']}.lod{k}.glb" for k in range(len(CONFIG["cars"]["lods"]))]
        if not info_path.exists() or not all(p.exists() for p in lods):
            continue
        info = json.loads(info_path.read_text(encoding="utf-8"))
        # The split LODs (steering_wheel node) have their own triangle counts (re-decimated like normalize_car.py).
        split = steer_split(job["id"])
        if split:
            info["lods"] = [{**lod, "triangles": t["total"]} for lod, t in zip(info["lods"], split["triangles"])]
        # HUD-PIT HP-3: the flaps' LODs (aero_flap_* nodes) have their own counts too, and the GLB is modified.
        flaps = flap_split(job["id"])
        if flaps:
            info["lods"] = [{**lod, "triangles": t["total"]} for lod, t in zip(info["lods"], flaps["triangles"])]
        # The tyres as their own plain-rubber meshes (stage tyres): own counts, and the GLB is modified.
        tyres = tyre_split(job["id"])
        if tyres:
            info["lods"] = [{**lod, "triangles": t["total"]} for lod, t in zip(info["lods"], tyres["triangles"])]
        prov = provenance(RAW / job["release"] / job["file"])
        allow = prov["license"] in ("CC-BY-4.0", "CC-BY-SA-4.0", "CC0-1.0", "CC-BY-3.0")
        entry = curated[str(job["season"])][job["teamRef"]]
        cars.append({
            "season": job["season"], "teamRef": job["teamRef"], "chassis": chassis.get((job["season"], job["teamRef"])),
            "release": job["release"], "sourceFile": job["file"], "status": entry.get("status", "ok"), "note": entry.get("note"),
            "scale": 1.0, "forwardAxis": "-Z", "origin": "rear-axle-ground",
            # Ruedas soldadas a la suspensión en el modelo: sin nodos de giro (metrics.wheels = "static").
            "wheelNodes": [] if info.get("wheels") == "static" else ["wheel_fl", "wheel_fr", "wheel_rl", "wheel_rr"],
            "lods": [{"file": f"cars/{job['season']}/{p.name}", "bytes": p.stat().st_size, "sha256": sha256(p)[:16],
                      "triangles": lod["triangles"]} for p, lod in zip(lods, info["lods"])],
            **hero_entry(job),
            "thumb": f"thumbs/{job['id']}.png" if (PUBLIC / "thumbs" / f"{job['id']}.png").exists() else None,
            "metrics": {k: info[k] for k in ("lengthM", "widthM", "heightM", "wheelbaseM", "trackFrontM", "trackRearM", "wheelRadiusM", "wheelHubs", "noseZ", "tailZ", "scaleApplied", "wheels") if k in info},
            **prov, "allowRecolor": allow and "ND" not in (prov["license"] or ""),
            # HUD-PIT HP-3 (RF-3D-06): separated into flap nodes, a modification of the CC-BY model.
            **({"modified": True} if flaps or tyres else {}),
            # Sin verificación en provenance.json queda null y las builds públicas lo excluyen.
            "riskRipped": None,
            **car_risk.get((job["season"], job["teamRef"]), {}),
        })
    if only or keep_circuits:
        previous = json.loads((ROOT / CONFIG["manifest"]).read_text(encoding="utf-8"))
        rebuilt = {(c["season"], c["teamRef"]) for c in cars}
        cars += [c for c in previous["cars"] if (c["season"], c["teamRef"]) not in rebuilt]
        circuits = previous["circuits"]
    if keep_cars and not (only or keep_circuits):
        cars = json.loads((ROOT / CONFIG["manifest"]).read_text(encoding="utf-8"))["cars"]
    for item in ([] if (only or keep_circuits) else CONFIG["circuits"]):
        sid = item["splineId"]
        aligned = CACHE / "splines" / f"{sid}.json"
        glb = PUBLIC / "circuits" / f"{sid}.glb"
        if not aligned.exists() or not glb.exists():
            continue
        data = json.loads(aligned.read_text(encoding="utf-8"))
        usable = (data["deviation"]["maxM"] <= 2.0 and data["deviation"]["measuredShare"] >= 0.6) or item.get("review", {}).get("approved")
        if not usable:
            log("spline sin aprobar (fuera del manifiesto y del motor):", sid)
            continue
        prov = provenance(RAW / item["release"] / item["file"])
        public_spline = PUBLIC / "splines" / f"{sid}.json"
        public_spline.parent.mkdir(parents=True, exist_ok=True)
        slim = {k: data[k] for k in ("points", "widths", "stepM", "lengthM", "direction", "frame")}
        public_spline.write_text(json.dumps(slim, separators=(",", ":")) + "\n", encoding="utf-8")
        circuits.append({
            "circuitRef": item["circuitId"], "layoutId": item["layoutId"], "layoutRef": item["layoutRef"],
            "validFrom": item["validFrom"], "validTo": item["validTo"],
            "release": item["release"], "sourceFile": item["file"], "file": f"circuits/{sid}.glb",
            "bytes": glb.stat().st_size, "sha256": sha256(glb)[:16],
            "splineId": sid, "spline": f"splines/{sid}.json",
            "lengthM": data["lengthM"], "realKm": item["km"], "lengthError": data["lengthError"],
            "deviation": data["deviation"], "mirroredFromSource": data.get("mirroredFromSource", False),
            # Criterio 7.2: desviación <= 2 m medida en la mayor parte de la vuelta. Si no se puede medir (escapatorias
            # de asfalto), solo una revisión manual (assets.config.json review.approved) la deja entrar en el motor.
            "meetsCriterion": data["deviation"]["maxM"] <= 2.0 and data["deviation"]["measuredShare"] >= 0.6,
            "reviewApproved": bool(item.get("review", {}).get("approved")),
            "edgeReference": data.get("edgeReference"), "geoFit": data.get("geoFit"),
            "start": data.get("start"), "geoCheck": data.get("geoCheck"),
            **prov, "allowRecolor": False,
            "riskRipped": None,
            **(circuit_risk.get(sid) or circuit_risk.get(item["release"]) or {}),
        })
        engine[sid] = engine_spline(item, data)
    digest = hashlib.sha256(json.dumps([cars, circuits], sort_keys=True).encode()).hexdigest()[:16]
    manifest = {
        "$comment": "GENERADO por tools/assets/build_assets.py: no editar a mano (SRS 4.3, RF-3D-01). Las rutas son relativas a /manager-assets/.",
        "version": PIPELINE_VERSION, "hash": digest, "baseUrl": "/manager-assets/",
        "cars": sorted(cars, key=lambda c: (c["season"], c["teamRef"])),
        "circuits": sorted(circuits, key=lambda c: (c["circuitRef"], c["validFrom"])),
    }
    (ROOT / CONFIG["manifest"]).write_text(json.dumps(manifest, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    if not (only or keep_circuits):
        write_engine_splines(engine)
    log(f"manifiesto: {len(cars)} coches, {len(circuits)} circuitos, hash {digest}")


# ---------------------------------------------------------------------- helmets

# Cascos (RF-3D-02, RF-3D-05, RF-3D-06, RNF-03, RNF-04, RNF-07, SRS §6, SRS §3.3/§7.3). Librea propia sobre una
# base de malla CC BY 4.0 modificada: helmet_livery.py pinta la textura de cada diseño (data/helmets/designs-*.json),
# blender/prepare_helmet_base.py deja la base de cada época y LOD (data/helmet-base.json, helmet-shells.json
# shells[].base) y blender/build_helmet.py la viste con cada diseño en las épocas que toca; blender/build_driver_human.py
# hace el piloto genérico de cada época. De terceros solo la forma de la base, con su atribución en el manifiesto
# (`base`), y el cuerpo del piloto de MakeHuman (CC0, `driverBase`); ni imágenes, ni texturas, ni logos.
HELMETS = CONFIG["helmets"]
HELMET_CACHE = CACHE / "helmets"
HELMET_SCRIPTS = [HERE / "helmet_livery.py", HERE / "blender" / "build_helmet.py"]
# Base de malla (data/helmet-base.json, modelo CC BY 4.0 modificado): blender/prepare_helmet_base.py deja una
# <época>.<lod>.blend por época y LOD en HELMET_BASE_DIR. Se rehace cuando cambia cualquiera de sus entradas.
HELMET_BASE_DIR = CACHE / "helmet-base"
HELMET_BASE_SCRIPTS = [HERE / "blender" / "prepare_helmet_base.py", HERE / "blender" / "helmet_geometry.py",
                       HERE / "blender" / "common.py"]
# Piloto: humano de MakeHuman generado con MPFB (instalado solo en el pipeline por setup_mpfb.py; su código GPL no sale
# de aquí; al GLB solo llegan la malla base, los targets y los pesos, CC0).
DRIVER_SCRIPTS = [HERE / "blender" / "helmet_geometry.py", HERE / "blender" / "common.py", HERE / "blender" / "build_driver_human.py",
                  HERE / "setup_mpfb.py"]


def _digest(*parts):
    h = hashlib.sha256()
    for part in parts:
        if isinstance(part, Path):
            h.update(part.read_bytes())
        else:
            h.update(json.dumps(part, sort_keys=True, ensure_ascii=False).encode("utf-8"))
    return h.hexdigest()[:16]


def helmet_designs():
    """Diseños de los data/helmets/designs-<desde>-<hasta>.json (la muestra es un fixture de tests y no entra)."""
    folder = ROOT / HELMETS["designsDir"]
    files = sorted(p for p in folder.glob("designs-*.json") if re.fullmatch(r"designs-\d{4}-\d{4}\.json", p.name))
    seen_drivers, out = set(), []
    for path in files:
        data = json.loads(path.read_text(encoding="utf-8"))
        for driver in data["drivers"]:
            if driver["driverId"] in seen_drivers:
                continue
            seen_drivers.add(driver["driverId"])
            for design in driver["designs"]:
                out.append({"driver": driver, "design": design, "file": path.name})
    return out


def helmet_variants(design, shells):
    """Carcasas (épocas) que toca el diseño: un GLB por (diseño, época) para no sacar nada de su era (SRS §6)."""
    out = []
    for shell in shells:
        lo, hi = max(design["from"], shell["from"]), min(design["to"], shell["to"])
        if lo <= hi:
            out.append({"shell": shell["id"], "from": lo, "to": hi})
    return out


def _render_livery(args):
    design, target = args
    sys.path.insert(0, str(HERE))
    import helmet_livery
    livery = helmet_livery.load_livery()
    helmet_livery.render(design, livery, livery["texture"]["size"]).save(target, optimize=True)
    return design["id"]


def ensure_helmet_base(shells_data, force=False):
    """Bases por época y LOD al día (RF-3D-05, RF-3D-06, SRS §3.3/§7.3); devuelve su clave para las de los diseños.

    La clave cubre helmet-base.json (con el sha256 del modelo de origen), helmet-shells.json, helmet-livery.json
    (colores de trim, interior y franja de relleno) y los scripts. Sin el modelo de origen la build se para con un
    mensaje claro: el GLB no va en git (tools/assets/.cache/sources/, ver docs/manager/helmets/SOURCES.md).
    """
    base_cfg = json.loads((ROOT / HELMETS["base"]).read_text(encoding="utf-8"))
    livery = json.loads((ROOT / HELMETS["livery"]).read_text(encoding="utf-8"))
    key = _digest(base_cfg, shells_data, livery, *HELMET_BASE_SCRIPTS)
    blends = [HELMET_BASE_DIR / f"{s['id']}.{lod['name']}.blend" for s in shells_data["shells"] for lod in shells_data["geometry"]["lods"]]
    key_file = HELMET_BASE_DIR / "base-key.txt"
    current = key_file.read_text(encoding="utf-8").strip() if key_file.exists() else None
    if not force and current == key and all(b.exists() for b in blends):
        return key
    src = base_cfg["source"]
    path = ROOT / src["cachePath"]
    if not path.exists():
        raise SystemExit(f"cascos: falta el modelo de origen de la base {path} ({src['title']}, {src['author']}, "
                         f"{src['license']}, {src['url']}). Copiar ahí el GLB descargado (sha256 {src['sha256']}); "
                         "ver docs/manager/helmets/SOURCES.md.")
    digest = sha256(path)
    if digest != src["sha256"]:
        raise SystemExit(f"cascos: {path} no es el modelo de origen esperado (sha256 {digest}, se esperaba {src['sha256']}).")
    HELMET_BASE_DIR.mkdir(parents=True, exist_ok=True)
    log("cascos: preparando la base de malla por época y LOD (prepare_helmet_base.py)")
    if key_file.exists():
        key_file.unlink()
    blender("prepare_helmet_base.py", "--out", HELMET_BASE_DIR, logfile=str(HELMET_BASE_DIR / "prepare.log"), strict=True)
    missing = [b.name for b in blends if not b.exists()]
    if missing:
        raise SystemExit(f"cascos: prepare_helmet_base.py no dejó {missing} (ver {HELMET_BASE_DIR / 'prepare.log'})")
    key_file.write_text(key, encoding="utf-8")
    return key


def stage_helmets(only, jobs_n, force, review=None, only_driver=False):
    shells_data = json.loads((ROOT / HELMETS["shells"]).read_text(encoding="utf-8"))
    if only_driver:
        # --only-driver: solo el piloto genérico y el manifiesto; los cascos ya hechos se quedan como están.
        if review:
            review = str(Path(review).resolve())
            Path(review).mkdir(parents=True, exist_ok=True)
        state_path = HELMET_CACHE / "state.json"
        state = json.loads(state_path.read_text(encoding="utf-8")) if state_path.exists() else {}
        failures = build_driver_bodies(shells_data, state, state_path, True, review, sample_helmets(shells_data))
        return failures + write_helmet_manifest(helmet_designs(), shells_data, state)
    base_key = ensure_helmet_base(shells_data, force)
    livery = json.loads((ROOT / HELMETS["livery"]).read_text(encoding="utf-8"))
    shells = shells_data["shells"]
    spec_by_id = {s["id"]: s for s in shells}
    lods = shells_data["geometry"]["lods"]
    out_dir = PUBLIC / "helmets"
    thumbs = out_dir / "thumbs"
    raw = HELMET_CACHE / "raw"
    textures = HELMET_CACHE / "livery"
    for folder in (out_dir, thumbs, raw, textures, HELMET_CACHE / "logs"):
        folder.mkdir(parents=True, exist_ok=True)
    if review:
        # Absoluta: Blender corre con otra carpeta de trabajo y una ruta relativa iría a parar a C:\.
        review = str(Path(review).resolve())
        Path(review).mkdir(parents=True, exist_ok=True)
    state_path = HELMET_CACHE / "state.json"
    state = json.loads(state_path.read_text(encoding="utf-8")) if state_path.exists() and not force else {}
    entries = helmet_designs()
    if only:
        wanted = set(only.split(","))
        entries = [e for e in entries if e["design"]["id"] in wanted or e["driver"]["driverId"] in wanted]
    scripts_key = _digest(*HELMET_SCRIPTS, base_key)
    livery_key = _digest(livery, shells_data["geometry"]["apertureNominal"], HERE / "helmet_livery.py")
    failures = []

    # 1. Texturas de librea (deterministas; se rehacen si cambia el diseño, el JSON de librea o el script).
    todo = []
    for e in entries:
        d = e["design"]
        key = _digest(d, livery_key)
        e["texture"] = textures / f"{d['id']}.{key}.png"
        if not e["texture"].exists():
            todo.append((d, str(e["texture"])))
    if todo:
        log(f"cascos: {len(todo)} texturas de librea")
        with concurrent.futures.ProcessPoolExecutor(max_workers=max(1, jobs_n)) as pool:
            for _ in pool.map(_render_livery, todo):
                pass

    # 2. GLB sin comprimir por (diseño, época, LOD) con Blender, en lotes paralelos.
    items = []
    for e in entries:
        d = e["design"]
        e["variants"] = helmet_variants(d, shells)
        if not e["variants"]:
            failures.append((d["id"], "ningún año del diseño cae en una carcasa"))
            continue
        for k, var in enumerate(e["variants"]):
            spec = spec_by_id[var["shell"]]
            key = _digest(d.get("finish"), d.get("visorTint"), d.get("visorStrip"), spec, shells_data["geometry"], livery["finishes"],
                          livery["visorTints"], livery["parts"], e["texture"].name, HELMETS["thumbSize"], scripts_key)
            var["key"] = key
            var["raw"] = {lod["name"]: raw / f"{d['id']}.{var['shell']}.{lod['name']}.glb" for lod in lods}
            var["out"] = {lod["name"]: out_dir / f"{d['id']}.{var['shell']}.{lod['name']}.glb" for lod in lods}
            last = k == len(e["variants"]) - 1
            thumb = thumbs / f"{d['id']}.png" if last else None
            fresh = state.get(f"{d['id']}|{var['shell']}") == key and all(p.exists() for p in var["out"].values()) and (not thumb or thumb.exists())
            if fresh and not review:
                continue
            # Franja de la visera: la del diseño; en las épocas con Zylon obligatorio, la del diseño o una negra.
            strip = d.get("visorStrip") or (livery["parts"]["zylonDefault"] if spec["visor"]["zylonStrip"] else None)
            items.append({"designId": d["id"], "shell": var["shell"], "texture": str(e["texture"]), "finish": d.get("finish", "gloss"),
                          "visorTint": d.get("visorTint", "clear"), "visorStripColour": strip,
                          "out": {n: str(p) for n, p in var["raw"].items()}, "thumb": str(thumb) if thumb else None,
                          "review": str(Path(review) / f"{d['id']}.{var['shell']}") if review else None, "_var": var})
    if items:
        n_batches = max(1, min(jobs_n, len(items)))
        log(f"cascos: {len(items)} variantes con Blender en {n_batches} lotes")
        batches = [items[i::n_batches] for i in range(n_batches)]
        reports = []

        def run_batch(index_batch):
            index, batch = index_batch
            job = HELMET_CACHE / f"job-{index}.json"
            rep = HELMET_CACHE / f"report-{index}.json"
            job.write_text(json.dumps({"shells": str(ROOT / HELMETS["shells"]), "livery": str(ROOT / HELMETS["livery"]),
                                       "geometry": "base", "base": {"config": str(ROOT / HELMETS["base"]), "dir": str(HELMET_BASE_DIR)},
                                       "thumbSize": HELMETS["thumbSize"], "report": str(rep),
                                       "items": [{k: v for k, v in it.items() if k != "_var"} for it in batch]}, indent=1), encoding="utf-8")
            blender("build_helmet.py", job, logfile=str(HELMET_CACHE / f"job-{index}.log"), strict=True)
            return json.loads(rep.read_text(encoding="utf-8"))

        with concurrent.futures.ThreadPoolExecutor(max_workers=n_batches) as pool:
            for result in pool.map(run_batch, enumerate(batches)):
                reports += result
        tris = {(r["designId"], r["shell"]): r["triangles"] for r in reports}
        # 3. Meshopt + KTX2 con gltf-transform (la textura de lod1 baja a 512).
        size_of = {lod["name"]: lod["textureSize"] for lod in lods}

        def squeeze(it):
            var = it["_var"]
            for name, src in var["raw"].items():
                # El registro va a la caché: lo que hay en public/ lo copia la build de CRA.
                compress(src, var["out"][name], size_of[name], keep_nodes=True,
                         logfile=HELMET_CACHE / "logs" / (var["out"][name].name + ".log"))
            return it

        with concurrent.futures.ThreadPoolExecutor(max_workers=max(1, jobs_n)) as pool:
            for it in pool.map(squeeze, items):
                state[f"{it['designId']}|{it['shell']}"] = it["_var"]["key"]
                state[f"tris|{it['designId']}|{it['shell']}"] = tris.get((it["designId"], it["shell"]), {})
        state_path.write_text(json.dumps(state, indent=1, sort_keys=True), encoding="utf-8")

    # 4. Piloto genérico por época (con casco de muestra en la vista de revisión).
    sample = {}
    if review:
        for e in entries:
            for var in e.get("variants", []):
                if "raw" in var and var["raw"]["lod0"].exists():
                    sample[var["shell"]] = str(var["raw"]["lod0"])   # sin KTX2: Blender no lo importa
    failures += build_driver_bodies(shells_data, state, state_path, force, review, sample)

    failures += write_helmet_manifest(helmet_designs(), shells_data, state)
    return failures


def sample_helmets(shells_data):
    """Un casco sin comprimir por época para las vistas de revisión del piloto (de .cache/helmets/raw)."""
    sample = {}
    raw = HELMET_CACHE / "raw"
    for shell in shells_data["shells"]:
        found = sorted(raw.glob(f"*.{shell['id']}.lod0.glb")) if raw.exists() else []
        if found:
            sample[shell["id"]] = str(found[0])
    return sample


def build_driver_bodies(shells_data, state, state_path, force, review, sample):
    """Piloto genérico humano por época (blender/build_driver_human.py con MPFB; RF-3D-02, RF-3D-04, RF-3D-05, RNF-02,
    RNF-03, RNF-07, SRS §3.3/§6/§7.3). Se rehace si cambia helmet-shells.json (driver, shells, geometry), un script o
    la versión de MPFB; comprueba el presupuesto de bytes por LOD (driver.budgetBytes)."""
    sys.path.insert(0, str(HERE))
    import setup_mpfb
    driver = shells_data["driver"]
    driver_dir = PUBLIC / "driver"
    driver_raw = HELMET_CACHE / "driver-raw"
    driver_report = HELMET_CACHE / "driver-report.json"
    driver_key = _digest(driver, shells_data["shells"], shells_data["geometry"], *DRIVER_SCRIPTS)
    complete = driver_report.exists() and all((driver_dir / f"driver-{era['shell']}.{lod['name']}.glb").exists()
                                              for era in driver["eras"] for lod in driver["lods"])
    failures = []
    if force or review or state.get("driver") != driver_key or not complete:
        log("cascos: piloto genérico (MPFB)")
        mpfb_env = setup_mpfb.ensure()
        args = [ROOT / HELMETS["shells"], driver_raw, driver_report]
        if review:
            helmet_map = HELMET_CACHE / "review-helmets.json"
            helmet_map.write_text(json.dumps(sample), encoding="utf-8")
            args += ["--thumbs", review, "--helmets", helmet_map]
        blender("build_driver_human.py", *args, logfile=str(HELMET_CACHE / "driver.log"), strict=True,
                extra_env={"BLENDER_USER_RESOURCES": mpfb_env["BLENDER_USER_RESOURCES"]})
        (HELMET_CACHE / "logs").mkdir(parents=True, exist_ok=True)
        for era in driver["eras"]:
            for lod in driver["lods"]:
                name = f"driver-{era['shell']}.{lod['name']}.glb"
                # Sin prune: los vacíos head_socket, shoulder_l/r, grip_l/r y wheel_ref tienen que llegar al juego.
                compress(driver_raw / name, driver_dir / name, lod["textureSize"], keep_nodes=True, extra=["--prune", "false"],
                         logfile=HELMET_CACHE / "logs" / (name + ".log"))
        state["driver"] = driver_key
        state_path.write_text(json.dumps(state, indent=1, sort_keys=True), encoding="utf-8")
    for era in driver["eras"]:
        for lod in driver["lods"]:
            path = driver_dir / f"driver-{era['shell']}.{lod['name']}.glb"
            budget = driver["budgetBytes"][lod["name"]]
            if path.exists() and path.stat().st_size > budget:
                failures.append((path.name, f"{path.stat().st_size} bytes > {budget} (RNF-03)"))
    return failures


def write_helmet_manifest(entries, shells_data, state):
    """data/manager-helmets.json (RF-3D-06): listas que lee three/assets/helmetPick.js.

    shells: época de carcasa con sus rasgos (hans, zylon, spoiler...). bodies: piloto genérico por época con su
    head_socket. designs: un registro por diseño (fuentes, confianza, miniatura). helmets: un GLB por (diseño,
    época) con sus LOD de más pesado a más ligero.
    """
    failures = []
    out_dir = PUBLIC / "helmets"
    driver_dir = PUBLIC / "driver"
    lods = [lod["name"] for lod in shells_data["geometry"]["lods"]]
    texture_size = {lod["name"]: lod["textureSize"] for lod in shells_data["geometry"]["lods"]}
    driver_report = {r["shell"]: r for r in json.loads((HELMET_CACHE / "driver-report.json").read_text(encoding="utf-8"))}
    # Base del piloto (MakeHuman hm08, CC0, generada con MPFB solo en el pipeline): procedencia en el manifiesto y en
    # los créditos (RF-3D-06, SRS §3.3/§7.3).
    gen = shells_data["driver"]["generator"]
    driver_base = {"id": "makehuman-hm08", "title": "MakeHuman base mesh hm08, targets y rig game_engine (vía MPFB " + gen["version"] + ")",
                   "author": gen["author"], "authorUrl": gen["authorUrl"], "licence": gen["assetsLicence"],
                   "licenceUrl": "https://creativecommons.org/publicdomain/zero/1.0/", "sourceUrl": gen["sourceUrl"],
                   "generator": {"name": gen["name"], "version": gen["version"], "licence": gen["codeLicence"], "url": gen["pageUrl"],
                                 "sha256": gen["sha256"], "shipped": False},
                   "assetsUsed": gen["assetsUsed"], "modified": True,
                   "modifications": "Cuerpo generado con macros propias, sentado en la postura de cada época, mono, guantes, botas y verdugo propios sobre la piel, cráneo bajo el casco quitado y esqueleto reducido a los brazos.",
                   "attribution": "Cuerpo del piloto basado en MakeHuman (malla base hm08, CC0, MakeHuman Community), generado con MPFB " + gen["version"] + " (GPL-3.0-or-later, solo en el pipeline).",
                   "riskRipped": False}
    if driver_base["licence"] != "CC0-1.0":
        raise SystemExit(f"piloto: la base debe ser CC0 (SRS §3.3/§7.3), no {driver_base['licence']}")
    shells, bodies = [], []
    for spec in shells_data["shells"]:
        shells.append({
            "id": spec["id"], "from": spec["from"], "to": spec["to"], "label": spec["label"],
            "features": {"hans": bool(spec.get("hansPosts")), "zylon": spec["visor"]["zylonStrip"], "spoiler": bool(spec.get("spoiler")),
                         "chinSpoiler": bool(spec.get("chinSpoiler")), "topVent": bool(spec.get("topVent")),
                         "apertureTopDeg": spec["aperture"]["topDeg"], "apertureBottomDeg": spec["aperture"]["bottomDeg"]},
            "sources": spec["sources"], "confidence": spec["confidence"],
        })
        rep = driver_report[spec["id"]]
        files = []
        for name in sorted(rep["lods"]):
            info = rep["lods"][name]
            path = driver_dir / info["file"]
            files.append({"level": name, "file": f"driver/{info['file']}", "bytes": path.stat().st_size, "sha256": sha256(path), "triangles": info["triangles"]})
        # Contrato del cuerpo para el runtime (driver-figure.json glbFrame): nodos, huesos de los brazos con piel, agarres
        # y el aro que supone la postura de reposo (marco glTF: metros, Y arriba, -Z adelante, origen en el punto H).
        bodies.append({"id": f"driver-{spec['id']}", "shell": spec["id"], "from": spec["from"], "to": spec["to"], "lods": files,
                       "headSocketNode": "head_socket", "headSocketM": rep["headSocket"], "headSocketRotation": [0, 0, 0, 1],
                       "wheelCentreM": rep["wheelCentre"], "wheelNormal": rep["wheelNormal"], "wheelUp": rep["wheelUp"],
                       "rim": rep["rim"], "wheelNode": "wheel_ref", "gripNodes": {"l": "grip_l", "r": "grip_r"},
                       "gripsM": rep["grips"], "shoulderNodes": ["shoulder_l", "shoulder_r"], "shouldersM": rep["shoulders"],
                       "skeleton": rep["skeleton"], "materials": rep["materials"], "massKg": rep["massKg"], "heightM": rep["heightM"],
                       "license": driver_base["licence"], "base": driver_base["id"], "riskRipped": False})
    # Base de malla de todos los cascos (CC BY 4.0, modificada): la atribución llega al juego y al showroom
    # (RF-3D-06, SRS §3.3/§7.3). Cada GLB de casco es obra derivada: lleva la licencia de la base.
    src = json.loads((ROOT / HELMETS["base"]).read_text(encoding="utf-8"))["source"]
    base = {"id": src["id"], "title": src["title"], "author": src["author"], "authorUrl": src["authorUrl"],
            "licence": src["license"], "licenceUrl": src["licenseUrl"], "sourceUrl": src["url"], "modified": src["modified"],
            "modifications": src["modifications"], "attribution": src["attribution"], "riskRipped": src["riskRipped"]}
    designs, helmets = [], []
    budget = HELMETS["budgetBytes"]
    for e in entries:
        d = e["design"]
        built = []
        for var in helmet_variants(d, shells_data["shells"]):
            files = []
            for name in lods:
                path = out_dir / f"{d['id']}.{var['shell']}.{name}.glb"
                if not path.exists():
                    break
                size = path.stat().st_size
                if size > budget:
                    failures.append((f"{d['id']}.{var['shell']}.{name}", f"{size} bytes > {budget} (RNF-03)"))
                files.append({"level": name, "file": f"helmets/{path.name}", "bytes": size, "sha256": sha256(path),
                              "triangles": state.get(f"tris|{d['id']}|{var['shell']}", {}).get(name, 0), "textureSize": texture_size[name]})
            if len(files) == len(lods):
                built.append({"designId": d["id"], "driverId": e["driver"]["driverId"], "shell": var["shell"], "from": var["from"], "to": var["to"],
                              "lods": files, "license": base["licence"], "base": base["id"], "riskRipped": base["riskRipped"]})
        if not built:
            continue
        helmets += built
        thumb = out_dir / "thumbs" / f"{d['id']}.png"
        entry = {"designId": d["id"], "driverId": e["driver"]["driverId"], "name": e["driver"]["name"], "from": d["from"], "to": d["to"]}
        for key in ("fromRace", "race"):
            if d.get(key):
                entry[key] = d[key]
        entry.update({"confidence": d["confidence"], "fallback": d["fallback"], "sources": d["sources"], "designFile": e["file"],
                      "thumb": {"file": f"helmets/thumbs/{thumb.name}", "bytes": thumb.stat().st_size} if thumb.exists() else None,
                      "shells": [h["shell"] for h in built]})
        designs.append(entry)
    manifest = {
        "$comment": "Generado por tools/assets/build_assets.py helmets (no editar a mano). Cascos por diseño y época sobre la base de malla `base` (CC BY 4.0, modificada: solo su forma; librea, texturas y render propios), y piloto genérico por época (RF-3D-02, RF-3D-05, RF-3D-06, RNF-03, RNF-04, SRS §6). Rutas relativas a baseUrl; marco glTF (Y arriba, -Z adelante); el origen del casco va en el nodo head_socket del cuerpo (headSocketM). Lo lee three/assets/helmetPick.js. Esquema: engine/packs/schema/manager-helmets.schema.json.",
        "version": 1,
        "pipelineVersion": PIPELINE_VERSION,
        "baseUrl": "/manager-assets/",
        "license": {"author": "OverCut (librea, texturas y render propios, tools/assets)", "license": "own", "riskRipped": False,
                    "note": "Librea propia: hechos de cada diseño (colores y disposición) con su fuente, dibujados por nuestro render; ninguna imagen ni logo de terceros. La malla de los cascos deriva de `base` (ver su licencia y atribución); los cuerpos del piloto derivan de `driverBase` (MakeHuman, CC0)."},
        "base": base,
        "driverBase": driver_base,
        "budgetBytes": budget,
        "shells": shells,
        "bodies": bodies,
        "designs": sorted(designs, key=lambda x: x["designId"]),
        "helmets": sorted(helmets, key=lambda x: (x["designId"], x["from"])),
    }
    manifest["hash"] = hashlib.sha256(json.dumps(manifest, sort_keys=True).encode("utf-8")).hexdigest()[:16]
    (ROOT / HELMETS["manifest"]).write_text(json.dumps(manifest, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    log(f"manifiesto de cascos: {len(designs)} diseños, {len(helmets)} GLB de casco, hash {manifest['hash']}")
    return failures


def _stage_circuits(o):
    return stage_circuits(o["only"], o["force"])


def _stage_pitlane(o):
    return stage_pitlane(o["only"], o["force"])


def _stage_cars(o):
    return stage_cars(o["only"], o["jobs"], o["force"])


def _stage_heroes(o):
    return stage_heroes(o["only"], o["jobs"], o["force"])


def _stage_steering(o):
    return stage_steering(o["only"], o["renders"], o["jobs"], o["split_renders"])


def _stage_flaps(o):
    # --renders without a folder (or with one): the flaps' review renders, by default <cache>/flaps/renders.
    folder = o["renders"] if o["renders"] and not o["renders"].startswith("--") and o["renders"] not in STAGES else None
    renders = (str(Path(folder).resolve()) if folder else str(FLAPS / "renders")) if o["flap_renders"] else None
    return stage_flaps(o["only"], renders, o["jobs"], o["dry"], o["force"])


def _stage_tyres(o):
    # --renders without a folder (or with one): the tyres' review renders, by default <cache>/tyres/renders.
    folder = o["renders"] if o["renders"] and not o["renders"].startswith("--") and o["renders"] not in STAGES else None
    renders = (str(Path(folder).resolve()) if folder else str(TYRES / "renders")) if o["flap_renders"] else None
    return stage_tyres(o["only"], renders, o["jobs"], o["dry"], o["force"])


def _stage_frontwing(o):
    return stage_frontwing(o["only"], o["jobs"], o["dry"], o["force"])


def _stage_cockpit(o):
    return stage_cockpit(o["only"])


def _stage_helmets(o):
    return stage_helmets(o["only"], o["jobs"], o["force"], o["review"], only_driver=o["only_driver"])


# ---------------------------------------------------------------------- crew (HUD-PIT HP-5)

# Mecánicos de boxes (HUD-PIT §6.2; RF-SIM-12, RF-STF-07, RF-3D-02, RF-3D-06, RNF-03, RNF-04, RNF-07, ADR-001): figura
# MakeHuman (CC0, MPFB solo aquí) con mono propio y el casco de la base de Miopass (CC-BY 4.0, modificada) y las
# herramientas, con blender/build_crew_figure.py y build_crew_tools.py. Salidas de Blender en <caché>/crew/ (con OVERCUT_ASSETS_CACHE, la del
# checkout principal: un worktree no escribe en las carpetas de otros), GLB comprimidos en public/manager-assets/crew/,
# manifiesto data/pit-crew-assets.json y poses medidas en data/balance/pit-crew.json `poses`.
CREW = CONFIG.get("crew", {})
CREW_CACHE = CACHE / "crew"
CREW_FIGURE_SCRIPTS = [HERE / "blender" / name for name in ("build_crew_figure.py", "crew_garment.py", "build_driver_human.py", "common.py")]
CREW_TOOLS_SCRIPTS = [HERE / "blender" / "build_crew_tools.py", HERE / "blender" / "common.py"]
PIT_CREW_JSON = ROOT / "overcut/frontend/src/modules/overcutManager/data/balance/pit-crew.json"
CREW_MANIFEST = ROOT / "overcut/frontend/src/modules/overcutManager/data/pit-crew-assets.json"


def crew_mpfb_env():
    """BLENDER_USER_RESOURCES con MPFB: la instalación de setup_mpfb.py en la caché (la del principal desde un worktree,
    que no se reinstala); solo si falta se instala en la de este checkout."""
    user = CACHE / "mpfb" / "blender-user"
    if (user / "extensions" / "user_default" / "mpfb").exists():
        return {"BLENDER_USER_RESOURCES": str(user)}
    sys.path.insert(0, str(HERE))
    import setup_mpfb
    return {"BLENDER_USER_RESOURCES": setup_mpfb.ensure()["BLENDER_USER_RESOURCES"]}


def stage_crew(force=False, review=None):
    sys.path.insert(0, str(HERE))
    import pit_crew_poses
    shells_path = ROOT / HELMETS["shells"]
    shells_data = json.loads(shells_path.read_text(encoding="utf-8"))
    helmet = CREW["helmet"]
    base_blend = HELMET_BASE_DIR / f"{helmet['baseShell']}.{helmet['baseLod']}.blend"
    if not base_blend.exists():
        return [("crew", f"falta la base del casco {base_blend}: `build_assets.py helmets` la prepara (prepare_helmet_base.py)")]
    raw = CREW_CACHE / "raw"
    state_path = CREW_CACHE / "state.json"
    for folder in (raw, CREW_CACHE / "logs"):
        folder.mkdir(parents=True, exist_ok=True)
    base_key_file = HELMET_BASE_DIR / "base-key.txt"
    cloth_key = _digest(CREW["figure"]["garmentPose"], CREW["figure"]["suit"], shells_data["driver"], CREW_FIGURE_SCRIPTS[1], CREW_FIGURE_SCRIPTS[2])
    keys = {
        "figure": _digest(CREW["figure"], helmet, shells_data["driver"], pit_crew_poses.BONES + pit_crew_poses.EXTRA_BONES,
                          base_key_file.read_text(encoding="utf-8").strip() if base_key_file.exists() else None, *CREW_FIGURE_SCRIPTS),
        "tools": _digest(*CREW_TOOLS_SCRIPTS),
    }
    state = json.loads(state_path.read_text(encoding="utf-8")) if state_path.exists() else {}
    reports = {name: CREW_CACHE / f"{name}-report.json" for name in keys}
    job = CREW_CACHE / "job.json"
    # La tela simulada se guarda por su receta: cambiar un color o un nivel de detalle no la repite.
    job.write_text(json.dumps({"shells": str(shells_path), "config": str(HERE / "assets.config.json"), "helmetBase": str(base_blend), "out": str(raw),
                               "figureReport": str(reports["figure"]), "toolsReport": str(reports["tools"]), "drapeCache": str(CREW_CACHE / f"drape-{cloth_key[:16]}.npz"),
                               "review": str(Path(review).resolve()) if review else None}, indent=1), encoding="utf-8")

    def model(name, script, env=None):
        if force or (review and name == "figure") or state.get(name) != keys[name] or not reports[name].exists():
            log(f"crew: {name} con Blender ({script})")
            blender(script, job, logfile=str(CREW_CACHE / f"{name}.log"), strict=True, extra_env=env)
            state[name] = keys[name]

    with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
        for done in [pool.submit(model, "figure", "build_crew_figure.py", crew_mpfb_env()), pool.submit(model, "tools", "build_crew_tools.py")]:
            done.result()
    state_path.write_text(json.dumps({name: state[name] for name in keys}, indent=1), encoding="utf-8")
    report = {**json.loads(reports["figure"].read_text(encoding="utf-8")), "tools": json.loads(reports["tools"].read_text(encoding="utf-8"))}
    out_dir = PUBLIC / "crew"
    out_dir.mkdir(parents=True, exist_ok=True)
    failures = []
    sizes = {info["file"]: CREW["figure"]["textureSize"][name] for name, info in report["lods"].items()}
    budgets = {info["file"]: CREW["figure"]["budgetBytes"][name] for name, info in report["lods"].items()}

    def squeeze(file):
        dst = out_dir / file
        # Sin prune ni join: los huesos, las cabezas y los nodos que mueve la vista tienen que llegar al juego.
        compress(raw / file, dst, sizes.get(file, 256), keep_nodes=True, extra=["--prune", "false"], logfile=CREW_CACHE / "logs" / (file + ".log"))
        return dst

    files = list(sizes) + [info["file"] for info in report["tools"].values()]
    with concurrent.futures.ThreadPoolExecutor(max_workers=6) as pool:
        by_name = {p.name: p for p in pool.map(squeeze, files)}
    for old in out_dir.glob("crew-*.glb"):
        if old.name not in by_name:
            old.unlink()   # piezas de versiones anteriores de esta misma etapa
    for file, path in by_name.items():
        limit = budgets.get(file, CREW["tools"]["budgetBytes"])
        if path.stat().st_size > limit:
            failures.append((file, f"{path.stat().st_size} bytes > {limit} (RNF-03)"))
    failures += write_crew_manifest(report, by_name, shells_data)
    gen = shells_data["driver"]["generator"]
    pit_crew_poses.write_poses(PIT_CREW_JSON, CREW["poses"], report["joints"], CREW["figure"]["contact"],
                               {"joints": "measured", "status": "pending", "figure": "crew-figure.lod0.glb",
                                "note": f"Articulaciones medidas en la figura (build_crew_figure.py, MPFB {gen['version']}); poses de diseño propio en assets.config.json crew.poses."})
    log(f"crew: {len(by_name)} GLB en {out_dir}, manifiesto {CREW_MANIFEST.name} y poses en {PIT_CREW_JSON.name}")
    return failures


def write_crew_manifest(report, by_name, shells_data):
    """data/pit-crew-assets.json (RF-3D-06, RNF-04): por pieza {id, file, lod[], sha256, license, author, source,
    modified}; la figura con el origen de cada parte. El hash cambia con cualquier GLB (los clientes vuelven a bajar)."""
    base = json.loads((ROOT / HELMETS["base"]).read_text(encoding="utf-8"))["source"]
    gen = shells_data["driver"]["generator"]
    if base["license"] != "CC-BY-4.0":
        return [("crew", f"casco: la base debe ser CC-BY-4.0 (SRS §3.3/§7.3), no {base['license']}")]

    def lod_entry(name, file, tris):
        path = by_name[file]
        return {"name": name, "file": file, "bytes": path.stat().st_size, "sha256": sha256(path), "triangles": tris}

    lods = [lod_entry(name, info["file"], info["triangles"]) for name, info in sorted(report["lods"].items())]
    attribution = (f"Mecánico de OverCut: cuerpo basado en MakeHuman (malla base hm08, CC0, MakeHuman Community; generado con MPFB "
                   f"{gen['version']}, GPL-3.0-or-later, solo en el pipeline); casco basado en \"{base['title']}\" de {base['author']} "
                   f"({base['url']}), CC-BY 4.0, modificado; mono, guantes y herramientas propios.")
    figure = {
        "id": "figure", "file": lods[0]["file"], "lod": lods, "sha256": lods[0]["sha256"], "license": "CC-BY-4.0",
        "author": f"OverCut; {base['author']} (casco); MakeHuman Community (cuerpo)", "source": "tools/assets/blender/build_crew_figure.py",
        "modified": True, "attribution": attribution, "riskRipped": False,
        "bones": report["bones"], "joints": report["joints"], "hands": report["hands"],
        "parts": sorted(next(iter(report["lods"].values()))["parts"]),
        "components": [
            {"part": "body", "title": "MakeHuman base mesh hm08 (vía MPFB " + gen["version"] + ")", "license": "CC0-1.0",
             "licenseUrl": "https://creativecommons.org/publicdomain/zero/1.0/", "author": gen["author"], "authorUrl": gen["authorUrl"],
             "source": gen["sourceUrl"], "modified": True, "modifications": "Ropa propia encima, mallas de guantes y botas a partir de manos y pies, cabeza en nodo aparte y esqueleto reducido a 23 huesos."},
            {"part": "helmet", "title": base["title"], "license": "CC-BY-4.0", "licenseUrl": base["licenseUrl"], "author": base["author"],
             "authorUrl": base["authorUrl"], "source": base["url"], "modified": True,
             "modifications": "La base ya preparada para los cascos de los pilotos (solo la forma, sin ninguna textura del original), reducida y teñida con el color del equipo.",
             "attribution": f"\"{base['title']}\" de {base['author']} ({base['url']}), CC-BY 4.0, modificado."},
            {"part": "suit", "title": "Mono con tela simulada, guantes, botas, gorra y orejeras de OverCut", "license": "LicenseRef-OverCut", "author": "OverCut",
             "source": "tools/assets/blender/build_crew_figure.py", "modified": False},
        ],
    }
    tools = []
    for tool_id, info in report["tools"].items():
        entry = lod_entry("lod0", info["file"], info["triangles"])
        piece = {"id": tool_id, "file": info["file"], "lod": [entry], "sha256": entry["sha256"], "license": "LicenseRef-OverCut",
                 "author": "OverCut", "source": "tools/assets/blender/build_crew_tools.py", "modified": False, "riskRipped": False}
        if tool_id == "wheel":
            piece["nominalRadiusM"] = CREW["tools"]["wheelNominalRadiusM"]
        tools.append(piece)
    digest = hashlib.sha256("".join([figure["sha256"]] + [lod["sha256"] for lod in lods] + [t["sha256"] for t in tools]).encode()).hexdigest()[:16]
    manifest = {
        "$comment": "Generado por tools/assets/build_assets.py crew (HUD-PIT HP-5): no se edita a mano. Figura del mecánico (cuerpo MakeHuman CC0, casco de la base de Miopass CC-BY 4.0 modificada, mono propio) y herramientas propias; los GLB en public/manager-assets/crew/ (no versionados). Esquema: engine/packs/schema/pit-crew-assets.schema.json.",
        "version": 1, "generatedBy": "tools/assets/build_assets.py crew", "status": "pending", "hash": digest, "baseUrl": "/manager-assets/crew/",
        "figure": figure, "tools": tools,
    }
    CREW_MANIFEST.write_text(json.dumps(manifest, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    return []


def _stage_crew(o):
    return stage_crew(o["force"], o["review"])


# ------------------------------------------------------------------ crowd (público en las gradas)

# Salidas de Blender en su subcarpeta de la caché (la principal desde un worktree, HUD-PIT §8.3 regla 2).
CROWD = CACHE / "crowd"
CROWD_DATA = ROOT / "overcut/frontend/src/modules/overcutManager/data/crowd-stands.json"
CROWD_SLICE_M = 8.0   # m entre cortes en el fichero del visor (el extractor mide cada 4 m)


def compact_stands(sid, data):
    """Entrada de data/crowd-stands.json de un circuito: gradas con cortes cada CROWD_SLICE_M m en decímetros enteros
    ([fx, fy, fz, bx, by, bz] glTF: frente = primera fila, fondo = última) y el perfil de alturas en decímetros."""
    stands = []
    for st in data.get("stands", []):
        sl = st["slices"]
        stride = max(1, int(round(CROWD_SLICE_M / max(1.0, (sl[1][0] - sl[0][0]) if len(sl) > 1 else CROWD_SLICE_M))))
        picked = sl[::stride]
        if picked[-1] is not sl[-1]:
            picked.append(sl[-1])
        flat = []
        for row in picked:
            flat += [int(round(v * 10)) for v in row[1:7]]
        stands.append({"id": st["id"], "side": st["side"], "fromM": st["fromM"], "toM": st["toM"],
                       "profileStepM": st["profileStepM"], "profile": [int(round(v * 10)) for v in st["profile"]],
                       "slices": flat, "seats": st["seats"]})
    return {"status": "detected" if stands else "none", "source": "extract_stands.py v%s" % data.get("version"),
            "seats": sum(s["seats"] for s in stands), "stands": stands}


def stage_crowd(only=None, force=False):
    """Gradas de cada circuito GLB preparado (blender/extract_stands.py) -> data/crowd-stands.json (RF-3D-01,
    RF-3D-04). Recorre los circuitos de assets.config.json que ya pasaron por la etapa circuits (GLB preparado,
    spline alineada y anchos en la caché) y deja un cenital de revisión por circuito en <caché>/crowd/<id>.stands.png.
    Un circuito sin gradas detectables queda con status "none": el visor pone gradas procedurales en su recta y sus
    curvas lentas (three/crowd/proceduralStands.js)."""
    CROWD.mkdir(parents=True, exist_ok=True)
    failures = []
    entries = {}
    if CROWD_DATA.exists():
        entries = json.loads(CROWD_DATA.read_text(encoding="utf-8")).get("circuits", {})
    script = HERE / "blender" / "extract_stands.py"
    for item in CONFIG["circuits"]:
        sid = item["splineId"]
        if only and not re.fullmatch(only, sid):
            continue
        prepared = OUT / "circuits" / f"{sid}.glb"
        spline = CACHE / "splines" / f"{sid}.json"
        widths = CACHE / "splines" / f"{sid}.widths.json"
        if not (prepared.exists() and spline.exists() and widths.exists()):
            log("gradas: sin GLB preparado o spline (etapa circuits)", sid)
            continue
        target = CROWD / f"{sid}.stands.json"
        try:
            if force or not newer(target, prepared, spline, widths, script):
                log("gradas", sid)
                blender("extract_stands.py", prepared, spline, widths, target, "--preview", CROWD / f"{sid}.stands.png",
                        logfile=CROWD / f"{sid}.stands.log", strict=True)
            entries[sid] = compact_stands(sid, json.loads(target.read_text(encoding="utf-8")))
            log("gradas listo", sid, entries[sid]["status"], len(entries[sid]["stands"]), "gradas", entries[sid]["seats"], "asientos")
        except Exception as error:
            failures.append((sid, str(error)))
            log("ERROR", sid, error)
    out = {
        "$comment": "GENERADO por tools/assets/build_assets.py crowd (blender/extract_stands.py) desde los GLB de circuito preparados: gradas detectadas por geometría (superficies que suben hacia fuera, escalonadas, bajo techo o con detalle de color que no es hierba). Por grada: side del sentido de carrera, fromM/toM metros de spline, slices = cortes cada 8 m [fx, fy, fz, bx, by, bz] en decímetros glTF (frente = primera fila, fondo = última), profile = altura de cada muestra de fondo (profileStepM m) sobre el frente, en decímetros. status none: sin gradas detectables; el visor usa gradas procedurales (three/crowd/proceduralStands.js). Revisión: <caché>/crowd/<splineId>.stands.png.",
        "schemaVersion": 1,
        "circuits": dict(sorted(entries.items())),
    }
    CROWD_DATA.write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    log(f"gradas: {sum(1 for e in entries.values() if e['status'] == 'detected')}/{len(entries)} circuitos con gradas")
    return failures


def _stage_crowd(o):
    return stage_crowd(o["only"], o["force"])


# ------------------------------------------------------------------ safety car (coche de seguridad)

SAFETY = CONFIG["safetyCar"]
SAFETY_CACHE = OUT / "safety-car"
SAFETY_MANIFEST = ROOT / "overcut/frontend/src/modules/overcutManager/data/safety-car.json"


def stage_safety_car(force=False):
    """El coche de seguridad (RF-3D-02, RF-3D-04, RF-3D-05, RNF-03, SRS §7.3): mapa de texeles de la pintura
    (blender/safety_car_texels.py), librea de OverCut en 3D (safety_car_livery.py), modelo limpio y normalizado con
    sus LOD (blender/prepare_safety_car.py), compresión, miniatura y data/safety-car.json. El original
    (assets.config.json safetyCar.source) está en la caché, no en el repo: sin él no se hace nada."""
    source = CACHE / SAFETY["source"]
    if not source.exists():
        return [("safety-car", f"falta el modelo original {source} (CC BY 4.0, ver safetyCar.credit)")]
    font = CACHE / SAFETY["font"]
    if not font.exists():
        return [("safety-car", f"falta la tipografía {font} (Archivo, OFL: github.com/google/fonts ofl/archivo)")]
    SAFETY_CACHE.mkdir(parents=True, exist_ok=True)
    size = SAFETY["livery"]["textureSize"]
    texels = SAFETY_CACHE / f"texels-{size}.npz"
    livery = SAFETY_CACHE / "carpaint-overcut.png"
    texels_script = HERE / "blender" / "safety_car_texels.py"
    livery_script = HERE / "safety_car_livery.py"
    prepare_script = HERE / "blender" / "prepare_safety_car.py"
    if force or not newer(texels, source, texels_script):
        log("coche de seguridad: texeles")
        blender("safety_car_texels.py", source, texels, "--size", size, logfile=SAFETY_CACHE / "texels.log", strict=True)
    if force or not newer(livery, texels, livery_script, HERE / "assets.config.json", ROOT / SAFETY["logo"], font):
        log("coche de seguridad: librea")
        run([sys.executable, str(livery_script), str(texels), str(livery), "--preview", str(SAFETY_CACHE / "carpaint-overcut.preview.png")],
            logfile=SAFETY_CACHE / "livery.log", extra_env={"OVERCUT_ASSETS_CACHE": str(CACHE)})
    info_path = SAFETY_CACHE / "safety-car.json"
    if force or not newer(info_path, livery, source, prepare_script, HERE / "assets.config.json"):
        log("coche de seguridad: modelo y LOD")
        blender("prepare_safety_car.py", source, livery, SAFETY_CACHE, "--lods", ",".join(map(str, SAFETY["lods"])),
                logfile=SAFETY_CACHE / "prepare.log", strict=True)
    info = json.loads(info_path.read_text(encoding="utf-8"))
    dest = PUBLIC / "safety-car"
    lods = []
    for lod, tex in zip(info["lods"], SAFETY["textureSize"]):
        src = SAFETY_CACHE / lod["file"]
        dst = dest / lod["file"]
        if force or not newer(dst, src):
            log("comprime", lod["file"])
            compress(src, dst, tex, keep_nodes=True)
        if dst.stat().st_size > 8 * 1024 * 1024:
            return [("safety-car", f"{dst.name} pesa {dst.stat().st_size} B: más de 8 MB (RNF-03)")]
        lods.append({"file": f"{lod['file']}", "bytes": dst.stat().st_size, "sha256": sha256(dst)[:16], "triangles": lod["triangles"]})
    thumb = PUBLIC / "thumbs" / "safety-car.png"
    if force or not newer(thumb, SAFETY_CACHE / info["lods"][0]["file"]):
        thumb.parent.mkdir(parents=True, exist_ok=True)
        blender("thumbnails.py", SAFETY_CACHE / info["lods"][0]["file"], thumb, "--size", "640x360", logfile=SAFETY_CACHE / "thumb.log")
    credit = SAFETY["credit"]
    manifest = {
        "$comment": "GENERADO por tools/assets/build_assets.py safetycar: no se edita a mano. El coche de seguridad que dibuja la vista (three/assets/safetyCarAsset.js) en lugar del procedural cuando el GLB está y la build lo permite (riskRipped: fuera de las públicas). Convenio de los coches: metros, Y arriba, morro a -Z, origen en el eje trasero a ras de suelo; ruedas wheel_fl/fr/rl/rr; barra de luces en los materiales sc_light_l y sc_light_r.",
        "version": 1, "generatedBy": "tools/assets/build_assets.py safetycar", "baseUrl": "/manager-assets/safety-car/",
        "hash": hashlib.sha256("".join(l["sha256"] for l in lods).encode()).hexdigest()[:16],
        "id": "safety-car", "title": credit["title"], "author": credit["author"], "license": credit["license"], "source": credit["source"],
        "modified": True, "modifications": credit["changes"], "riskRipped": SAFETY["riskRipped"], "riskNote": SAFETY["riskNote"],
        "attribution": f"\"{credit['title']}\" de {credit['author']} ({credit['source']}), {credit['license']}, modificado: {credit['changes']}.",
        "forwardAxis": "-Z", "origin": "rear-axle-ground", "wheelNodes": ["wheel_fl", "wheel_fr", "wheel_rl", "wheel_rr"],
        "lightMaterials": info["lights"], "lods": lods, "thumb": "thumbs/safety-car.png",
        "metrics": {k: info[k] for k in ("lengthM", "widthM", "heightM", "wheelbaseM")},
        "wheels": {k: {"centre": v["centre"], "radius": v["radius"]} for k, v in info["wheels"].items()},
    }
    SAFETY_MANIFEST.write_text(json.dumps(manifest, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    log("coche de seguridad listo:", ", ".join(f"{l['file']} {l['bytes'] // 1024} KB" for l in lods))
    return []


def _stage_safety_car(o):
    return stage_safety_car(o["force"])


def _stage_manifest(o):
    stage_manifest(o["only"], keep_circuits=o["keep_circuits"], keep_cars=o["keep_cars"])
    return []


def _stage_splines(o):
    stage_splines()
    return []


def _stage_gridroom(o):
    stage_gridroom()
    return []


# HUD-PIT HP-0 (§7 pre-commit 1): the stages by name, in execution order (a dict keeps its order). Each takes the
# options dict and returns its failures [(id, error)]. One line per package's hole, on separate lines, so the
# packages of wave 1 never edit the same line: each adds its entry on its own comment line and its function.
STAGES = {
    "circuits": _stage_circuits,
    # HP-4: pitlane
    "pitlane": _stage_pitlane,
    "cars": _stage_cars,
    "heroes": _stage_heroes,
    "steering": _stage_steering,
    # HP-3: flaps
    "flaps": _stage_flaps,
    # tyres: neumáticos separados y perfil del flanco (marca del compuesto)
    "tyres": _stage_tyres,
    # INCIDENTS INC-5: the front wing as its own node, on top of the tyres split.
    "frontwing": _stage_frontwing,
    "cockpit": _stage_cockpit,
    "helmets": _stage_helmets,
    # HP-5: crew
    "crew": _stage_crew,
    # crowds: público en las gradas
    "crowd": _stage_crowd,
    # coche de seguridad con la librea de OverCut
    "safetycar": _stage_safety_car,
    "manifest": _stage_manifest,
    "splines": _stage_splines,
    # start-procedure.md §2: solo la parrilla y su anchura sobre data/splines.json
    "gridroom": _stage_gridroom,
}

# Run when nothing is asked; and a stage skipped when another asked with it already does its work.
DEFAULT_STAGES = ("cars", "circuits", "manifest")
SKIP_WHEN = {"heroes": "cars", "splines": "manifest"}


def stages_to_run(args):
    """The stages `args` asks for, in STAGES order (DEFAULT_STAGES with none; SKIP_WHEN applied)."""
    asked = [a for a in args if a in STAGES] or list(DEFAULT_STAGES)
    return [name for name in STAGES if name in asked and SKIP_WHEN.get(name) not in asked]


def main():
    args = sys.argv[1:]
    if "--help" in args or "-h" in args:
        print(__doc__)
        return
    stages = stages_to_run(args)
    if "--list-stages" in args:
        print(" ".join(stages))
        return
    options = {
        "review": args[args.index("--review") + 1] if "--review" in args else None,
        "only": args[args.index("--only") + 1] if "--only" in args else None,
        "renders": args[args.index("--renders") + 1] if "--renders" in args and args.index("--renders") + 1 < len(args) else None,
        "jobs": int(args[args.index("--jobs") + 1]) if "--jobs" in args else 3,
        "force": "--force" in args,
        # Absolute: Blender runs from tools/assets, the path is the caller's.
        "split_renders": str(Path(args[args.index("--split-renders") + 1]).resolve()) if "--split-renders" in args else None,
        "keep_circuits": "--keep-circuits" in args,
        "keep_cars": "--keep-cars" in args,
        "only_driver": "--only-driver" in args,
        # HUD-PIT HP-3: split_flaps.py measures only (no GLB, no renders), and draws the review renders.
        "dry": "--dry" in args,
        "flap_renders": "--renders" in args,
    }
    failures = []
    for name in stages:
        failures += STAGES[name](options) or []
    if failures:
        log("FALLOS:")
        for ident, error in failures:
            log("  ", ident, error)
        sys.exit(1)


if __name__ == "__main__":
    main()
