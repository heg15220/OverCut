"""Reproduce photographic viewing angles with the local Blender scenes.

RF-3D-01/02/04/05, SRS §7.2. The camera fit uses matching wheel centres
and tyre silhouettes. These are inspection views, not orthographic gauges.
Keep the same camera in both editions without scaling either car. A given
view can use a very long lens. No reference image is needed to render it.
"""
import argparse
from dataclasses import dataclass
from pathlib import Path
import sys


@dataclass(frozen=True)
class Pose:
    chassis: str
    eye: list
    axes: list
    focal_ratio: float
    shift: list
    aspect_y: float


POSES = {
    # User's 1600 × 1200 no-bridge reference. Fit the wheel centres,
    # crown of each tyre, rear uprights and nose, including camera roll.
    'mp422': Pose('2007-mclaren-mp4-22', [15.654554, 62.54397, 10.366211],
                  [[-0.95933065, -0.1384426, 0.24600478],
                   [0.26331176, -0.12476392, 0.95660905],
                   [-0.10174292, 0.98248034, 0.15614342]],
                  21.68340439, [0.01846777, -0.02238607], .75),
    # Head-on studio image of the W12 (merc3, 3000 x 1500). Fit to the
    # neutral lip, front tyres, rear wing span and camera mast. Leave the
    # nose tip and moving profile of the outboard flaps out of the fit.
    'w12nose': Pose('2021-mercedes-f1-w12', [0., 7.632165, 1.075605],
                    [[-1., 0., 0.],
                     [0., -0.1636487, 0.9865187],
                     [0., 0.9865187, 0.1636487]],
                    1.048194, [0., 0.002592], 0.5),
    'f2004m': Pose('2005-ferrari-f2004m', [19.188283559, 35.908442381, 1.579447508],
                  [[-0.873053495, 0.023099993, 0.487076981],
                   [0.4856377, -0.048886427, 0.872792153],
                   [0.043972946, 0.998537184, 0.031462238]],
                  10.664548256, [0.03324165, 0.128403444], 0.56263048),
    'rb5': Pose('2009-red-bull-rb5', [-20.256669734, 28.696355715, 11.183925832],
                  [[-0.801370754, 0.178875248, -0.570796426],
                   [-0.598146124, -0.247786357, 0.762117534],
                   [-0.005111604, 0.952158373, 0.305562276]],
                  7.200395148, [-0.02376447, 0.069894935], 0.613895216),
    'w12f': Pose('2021-mercedes-f1-w12', [-5.615571694, 7.659351829, 1.939760816],
                  [[-0.719557423, 0.134947196, -0.68119481],
                   [-0.694432895, -0.139456016, 0.705914283],
                   [0.000264439, 0.980989946, 0.194058383]],
                  1.196638292, [-0.063513382, 0.001534479], 0.5),
    'w12r': Pose('2021-mercedes-f1-w12', [-4.180341902, -2.090686959, 1.944755622],
                  [[0.675006333, 0.228290887, -0.701605104],
                   [-0.736413838, 0.149949114, -0.65970442],
                   [-0.045399444, 0.961976369, 0.26933317]],
                  0.952161186, [0.074269187, -0.011803182], 0.5),
}


def device(scene, use_gpu):
    import bpy
    scene.cycles.device = 'CPU'
    scene.cycles.denoiser = 'OPENIMAGEDENOISE'
    scene.cycles.denoising_use_gpu = False
    if not use_gpu:
        return
    prefs = bpy.context.preferences.addons['cycles'].preferences
    try:
        prefs.compute_device_type = 'OPTIX'
        prefs.refresh_devices()
    except (RuntimeError, TypeError):
        return
    if any(d.type == 'OPTIX' for d in prefs.devices):
        for d in prefs.devices:
            d.use = d.type == 'OPTIX'
        scene.cycles.device = 'GPU'
        scene.cycles.denoiser = 'OPTIX'
        scene.cycles.denoising_use_gpu = True


def render(pose, name, folder, args):
    import bpy
    from mathutils import Matrix

    source = folder / (pose.chassis + '.blend')
    bpy.ops.wm.open_mainfile(filepath=str(source), load_ui=False, use_scripts=False)
    scene = bpy.context.scene
    device(scene, not args.cpu)
    camera = scene.camera
    camera.rotation_euler = Matrix(pose.axes).to_euler()
    camera.location = pose.eye
    camera.data.type = 'PERSP'
    camera.data.lens = camera.data.sensor_width * pose.focal_ratio
    camera.data.shift_x, camera.data.shift_y = pose.shift
    camera.data.clip_end = 220.
    scene.render.resolution_x = args.width
    scene.render.resolution_y = round(args.width * pose.aspect_y)
    scene.render.resolution_percentage = 100
    scene.cycles.samples = args.samples
    scene.render.image_settings.file_format = 'PNG'
    scene.render.filepath = str(folder / ('match-' + name + '.png'))
    bpy.ops.render.render(write_still=True)


def main(argv):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--width', type=int, default=1800)
    parser.add_argument('--samples', type=int, default=23)
    parser.add_argument('--cpu', action='store_true')
    parser.add_argument('--view', action='append', choices=POSES)
    parser.add_argument('--stage', action='append', choices=('dev','check','build'))
    args = parser.parse_args(argv)
    if args.width < 64 or args.samples < 1:
        parser.error('Invalid width or sampling')
    root = Path(__file__).resolve().parents[1] / '.cache/formula'
    for name in args.view or POSES:
        pose = POSES[name]
        for stage in args.stage or ('check', 'build'):
            folder = root / stage / pose.chassis
            if stage == 'check' and not (folder / (pose.chassis + '.blend')).is_file():
                continue
            render(pose, name, folder, args)


if __name__ == '__main__':
    main(sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else [])
