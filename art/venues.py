"""Poolside Club | architectural stills, in metres. Blender 5.3 / Cycles.
~/.local/bin/h5-blender --input art --output out/stills -- -b --factory-startup \
    --python-exit-code 1 -P art/venues.py -- sunset rain baths station aurora --save
Add --portrait to render the same models from the mobile cameras instead.
The first view is from within the pool, looking along +Y. The finished water line is Z=0.
CC0 diffuse maps: Rob Tuytel, polyhaven.com/a/marble_01
and Jenelle van Heerden, polyhaven.com/a/teak_veneer.
"""

import argparse
import os
import random
import sys
from math import cos, exp, pi, radians, sin, sqrt, tau
from pathlib import Path

import bpy
import numpy as np
from mathutils import Vector

samples = {"sunset": 72, "rain": 54, "baths": 88, "station": 64, "aurora": 72}
parser = argparse.ArgumentParser()
parser.add_argument("venues", nargs="+", choices=samples)
parser.add_argument("--portrait", action="store_true")
parser.add_argument("--width", type=int)
parser.add_argument("--spp", type=int)
parser.add_argument("--save", action="store_true")
parser.add_argument("--out", default="out/stills")
args = parser.parse_args(sys.argv[sys.argv.index("--") + 1 :])
output_dir = Path(args.out).resolve()
output_dir.mkdir(parents=True, exist_ok=True)
art = Path(__file__).resolve().parent
rng = random.Random(5)
rand = rng.uniform


def init(name):
    global scene, groups, blocks
    bpy.ops.wm.read_factory_settings(use_empty=True)
    rng.seed(49)
    groups, blocks = {}, {}
    scene = bpy.context.scene
    scene.name = name
    scene.render.engine = "CYCLES"
    scene.unit_settings.system = "METRIC"
    backend = os.getenv("H5_BLENDER_DEVICE")
    if backend and backend != "CPU":
        prefs = bpy.context.preferences.addons["cycles"].preferences
        prefs.compute_device_type = backend
        prefs.get_devices()
        for dev in prefs.devices:
            dev.use = dev.type == backend
        if not any(d.use for d in prefs.devices):
            raise RuntimeError("Cycles cannot find " + backend)
        scene.cycles.device = "GPU"
    scene.cycles.samples = args.spp or (60 if args.portrait else samples[name])
    scene.cycles.use_denoising = True
    scene.cycles.max_bounces = 9
    scene.cycles.transmission_bounces = 6
    scene.cycles.diffuse_bounces = 3
    scene.cycles.glossy_bounces = 4
    scene.cycles.sample_clamp_indirect = 7
    scene.cycles.caustics_reflective = False
    scene.cycles.caustics_refractive = False
    scene.cycles.adaptive_threshold = 0.016
    scene.render.image_settings.file_format = "PNG"
    scene.render.resolution_percentage = 100
    scene.render.resolution_x = args.width or (1080 if args.portrait else 1920)
    scene.render.resolution_y = round(scene.render.resolution_x * (1.96 if args.portrait else 0.625))
    scene.view_settings.view_transform = "AgX"
    scene.view_settings.look = "AgX - Medium High Contrast"
    scene.world = bpy.data.worlds.new("Air")
    scene.world.use_nodes = True
    global steel, dark, grout, limestone, timber, brass, enamel, ceramic, light, black
    steel = material("Satin chromium", (0.62, 0.66, 0.7), 0.19, 1)
    dark = material("Bronze | blackened", (0.042, 0.04, 0.032), 0.28, 0.74)
    black = material("Reveals", (0.018, 0.021, 0.022), 0.59)
    brass = material("Brushed bronze", (0.51, 0.276, 0.084), 0.28, 0.88)
    limestone = stone("Honed limestone", (0.63, 0.565, 0.45))
    timber = stone("Quarter saw teak", (0.48, 0.25, 0.105), wood=True)
    enamel = material("Porcelain", (0.86, 0.87, 0.82), 0.22)
    grout = material("Mortar", (0.24, 0.245, 0.236), 0.69)
    ceramic = tiles()
    light = glow("Warm strip", (1, 0.62, 0.30), 5)


def link(obj, group):
    if group not in groups:
        groups[group] = bpy.data.collections.new(group)
        scene.collection.children.link(groups[group])
    groups[group].objects.link(obj)
    return obj


def mesh(name, verts, faces, mat, group="Architecture", smooth=False, bevel=0):
    data = bpy.data.meshes.new(name)
    data.from_pydata(verts, [], faces)
    data.update()
    data.materials.append(mat)
    if smooth:
        data.polygons.foreach_set("use_smooth", np.ones(len(faces), dtype=bool))
    obj = link(bpy.data.objects.new(name, data), group)
    if bevel:
        mod = obj.modifiers.new("Rounded arrises", "BEVEL")
        mod.width = bevel
        mod.segments = 3
        mod.limit_method = "ANGLE"
        mod.harden_normals = True
    return obj


def box(x, y, z, w, d, h, m, bev=0.009, grp="Architecture", yaw=0):
    # Batch identical finishes so individual railing slats don't become thousands of objects.
    v, f = blocks.setdefault((grp, m, min(bev, w * 0.24, d * 0.24, h * 0.24)), ([], []))
    n = len(v)
    c, s = cos(yaw), sin(yaw)
    for zz in (-h / 2, h / 2):
        for xx, yy in ((-w / 2, -d / 2), (w / 2, -d / 2), (w / 2, d / 2), (-w / 2, d / 2)):
            v.append((x + c * xx - s * yy, y + s * xx + c * yy, z + zz))
    for face in ((3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)):
        f.append(tuple(n + i for i in face))


def flush():
    for (group, mat, bev), (v, f) in blocks.items():
        mesh(mat.name, v, f, mat, group, bevel=bev)
    blocks.clear()


def tube(path, r, m, grp="Fixtures", round_path=False):
    data = bpy.data.curves.new(m.name, "CURVE")
    data.dimensions = "3D"
    data.bevel_depth = r
    data.bevel_resolution = 3
    data.use_fill_caps = True
    spline = data.splines.new("POLY")
    spline.points.add(len(path) - 1)
    for p, co in zip(spline.points, path):
        p.co = (*co, 1)
    spline.use_cyclic_u = round_path
    data.materials.append(m)
    return link(bpy.data.objects.new(m.name, data), grp)


def lathe(x, y, profile, m, grp="Fixtures", segments=48, flutes=0):
    v, f = [], []
    for j, (z, r) in enumerate(profile):
        for i in range(segments):
            a = tau * i / segments
            radius = r * (1 + 0.018 * cos(flutes * a)) if flutes else r
            v.append((x + radius * cos(a), y + radius * sin(a), z))
            k = i + segments * (j - 1)
            q = k + 1 if i + 1 < segments else k - segments + 1
            if j:
                f.append((k, q, q + segments, k + segments))
    shaft = mesh(m.name, v, f, m, grp, True)
    shaft["sides"] = segments
    return shaft


def camera(eye, aim, lens=25, shift=0):
    if args.portrait:
        # Reframe in the same pool with a shorter lens, keeping the horizon clear of the controls.
        eye, aim, lens, shift = {
            "sunset": ((-2.35, 1.10, 1.08), (-2.18, 19, 0.48), 16.4, -0.044),
            "rain": ((-0.46, 1.37, 0.73), (0.04, 17, 0.92), 19.0, -0.046),
            "baths": ((-2.87, 0.62, 1.17), (-0.1, 31, 3.52), 15.5, -0.009),
            "station": ((-0.71, 1.29, 0.71), (-0.04, 33, 4.96), 19.3, -0.027),
            "aurora": ((15.16, -2.2, 1.78), (9.03, 18, 1.72), 18.4, -0.048),
        }[scene.name]
    data = bpy.data.cameras.new("Lens")
    data.lens = lens
    data.clip_start = 0.035
    data.clip_end = 2500
    data.shift_y = shift
    obj = link(bpy.data.objects.new("Pool camera", data), "Light & lens")
    obj.location = eye
    obj.rotation_euler = (Vector(aim) - Vector(eye)).to_track_quat("-Z", "Y").to_euler()
    scene.camera = obj
    return obj


def lamp(name, pos, target, power, size, tint, kind="AREA", height=0):
    data = bpy.data.lights.new(name, kind)
    data.energy = power
    data.color = tint
    if kind == "SUN":
        data.angle = radians(size)
    elif kind == "AREA":
        data.shape = "RECTANGLE" if height else "DISK"
        data.size = size
        if height:
            data.size_y = height
    elif kind == "POINT":
        data.shadow_soft_size = size
    obj = link(bpy.data.objects.new(name, data), "Light & lens")
    obj.location = pos
    obj.rotation_euler = (Vector(target) - Vector(pos)).to_track_quat("-Z", "Y").to_euler()
    return obj


def sky(elevation, azimuth, exposure, strength=0.22, haze=1.4):
    world = scene.world.node_tree
    bg = world.nodes.get("Background")
    s = world.nodes.new("ShaderNodeTexSky")
    s.sky_type = "MULTIPLE_SCATTERING"
    s.sun_elevation = radians(elevation)
    s.sun_rotation = radians(azimuth)
    s.sun_size = radians(0.71)
    if hasattr(s, "aerosol_density"):
        s.aerosol_density = haze
    world.links.new(s.outputs[0], bg.inputs["Color"])
    bg.inputs[1].default_value = strength
    scene.view_settings.exposure = exposure


def ambient(col, strength, exposure=0):
    bg = scene.world.node_tree.nodes.get("Background")
    bg.inputs[0].default_value = (*col, 1)
    bg.inputs[1].default_value = strength
    scene.view_settings.exposure = exposure


def node(tree, kind, **values):
    n = tree.nodes.new("ShaderNode" + kind)
    for key, value in values.items():
        socket = n.inputs[key]
        if isinstance(value, bpy.types.NodeSocket):
            tree.links.new(value, socket)
        else:
            socket.default_value = value
    return n


def multiply(col, k):
    return tuple(a * k for a in col)


def ramp(tree, signal, points):
    n = node(tree, "ValToRGB", Fac=signal)
    r = n.color_ramp
    r.elements.remove(r.elements[1])
    for i, (p, c) in enumerate(points):
        e = r.elements.new(p) if i else r.elements[0]
        e.position = p
        e.color = (*c, 1)
    return n.outputs[0]


def mix(t, a, b, factor, mode="MIX"):
    n = node(t, "MixRGB")
    n.blend_type = mode
    for socket, value in zip(n.inputs, [factor, a, b]):
        if isinstance(value, bpy.types.NodeSocket):
            t.links.new(value, socket)
        else:
            socket.default_value = value
    return n.outputs[0]


def material(name, color, rough=0.48, metal=0):
    m = bpy.data.materials.new(name)
    m.diffuse_color = (*color, 1)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*color, 1)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    return m


def glow(name, color, power):
    m = material(name, color)
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Emission Color"].default_value = (*color, 1)
    b.inputs["Emission Strength"].default_value = power
    return m


def stone(name, color, wood=False, marble=False, rough=0.47):
    m = material(name, color, rough)
    t = m.node_tree
    b = t.nodes["Principled BSDF"]
    xyz = node(t, "NewGeometry").outputs["Position"]
    detail = node(t, "TexNoise", Vector=xyz, Scale=112, Detail=3.4, Roughness=0.58).outputs[0]
    n = node(t, "TexNoise", Vector=xyz, Scale=1.27, Detail=6, Roughness=0.72).outputs[0]
    surface = ramp(t, n, [(0.18, multiply(color, 0.53)), (0.82, multiply(color, 1.18))])
    if wood or marble:
        tex = node(t, "TexImage")
        source = "teak_veneer" if wood else "marble_01"
        tex.image = bpy.data.images.load(str(art / "finishes" / (source + "_Diffuse.jpg")), check_existing=True)
        tex.projection = "BOX"
        tex.projection_blend = 0.1
        uv = node(t, "VectorMath")
        uv.operation = "MULTIPLY"
        uv.inputs[1].default_value = (0.41, 0.38, 0.39) if marble else (0.79, 0.38, 0.67)
        t.links.new(xyz, uv.inputs[0])
        t.links.new(uv.outputs[0], tex.inputs[0])
        surface = mix(t, surface, tex.outputs[0], 0.7 if wood else 0.43, "MULTIPLY")
        detail = mix(t, detail, tex.outputs[0], 0.55)
    t.links.new(surface, b.inputs["Base Color"])
    bumpy = node(t, "Bump", Height=detail, Strength=0.32, Distance=0.0025)
    t.links.new(bumpy.outputs[0], b.inputs["Normal"])
    return m


def tiles():
    m = material("Glazed mosaic", (0.23, 0.5, 0.53), 0.27)
    t = m.node_tree
    b = t.nodes["Principled BSDF"]
    geo = node(t, "NewGeometry")
    xyz = geo.outputs["Position"]
    tile = node(
        t,
        "TexBrick",
        Vector=xyz,
        Scale=1.0,
        **{
            "Brick Width": 0.101,
            "Row Height": 0.101,
            "Mortar Size": 0.0016,
            "Mortar Smooth": 0.2,
            "Color1": (0.48, 0.71, 0.72, 1),
            "Color2": (0.32, 0.55, 0.59, 1),
            "Mortar": (0.158, 0.235, 0.25, 1),
        },
    )
    tile.offset = 0.0
    # Approximate the focused band of light refracted onto the submerged tiles.
    flow = node(t, "TexNoise", Vector=xyz, Scale=1.1, Detail=2.4).outputs["Color"]
    cells = node(t, "TexVoronoi", Vector=mix(t, xyz, flow, 0.65, "ADD"), Scale=1.6)
    cells.feature = "DISTANCE_TO_EDGE"
    focus = ramp(
        t, cells.outputs[0], [(0, (1.8, 2.1, 2.1)), (0.038, (0.82, 0.89, 0.9)), (0.26, (0.65, 0.74, 0.78))]
    )
    t.links.new(mix(t, tile.outputs[0], focus, 0.68, "MULTIPLY"), b.inputs["Base Color"])
    t.links.new(
        node(t, "Bump", Height=tile.outputs[1], Strength=0.26, Distance=0.0012).outputs[0], b.inputs["Normal"]
    )
    # Scattered blue pool light returns to the glazed surface.
    t.links.new(mix(t, tile.outputs[0], focus, 1.0, "MULTIPLY"), b.inputs["Emission Color"])
    b.inputs["Emission Strength"].default_value = 0.44
    return m


def water(width, length, strength=1, centre=(0, 0, 0), sea=False, pool_color=(0.16, 0.7, 0.79)):
    """Closed dielectric surface. Spatial frequencies in metres, independent of pool scale."""
    m = material("Open sea" if sea else "Water | 1.333", (0.96, 0.99, 1), 0.025)
    t = m.node_tree
    b = t.nodes["Principled BSDF"]
    b.inputs["Transmission Weight"].default_value = 1
    b.inputs["IOR"].default_value = 1.333
    out = t.nodes["Material Output"]
    rays = node(t, "LightPath")
    switch = node(t, "MixShader", Fac=rays.outputs["Is Shadow Ray"])
    t.links.new(b.outputs[0], switch.inputs[1])
    t.links.new(node(t, "BsdfTransparent", Color=(0.72, 0.91, 0.94, 1)).outputs[0], switch.inputs[2])
    t.links.new(switch.outputs[0], out.inputs[0])
    absorption = node(t, "VolumeAbsorption", Color=(*pool_color, 1), Density=0.45 if not sea else 0.7)
    t.links.new(absorption.outputs[0], out.inputs["Volume"])
    xyz = node(t, "NewGeometry").outputs["Position"]
    detail = node(t, "TexNoise", Vector=xyz, Scale=12 if not sea else 1.25, Detail=2.0, Roughness=0.39).outputs[0]
    bump = node(t, "Bump", Height=detail, Strength=0.17, Distance=0.008 * strength if not sea else 0.06)
    t.links.new(bump.outputs[0], b.inputs["Normal"])
    nx = round(min(width * 31, 760)) if not sea else 330
    ny = round(min(length * 31, 1010)) if not sea else 310
    if scene.name == "rain":
        nx, ny = 616, 1432
    u, v = np.meshgrid(np.linspace(-width / 2, width / 2, nx), np.linspace(0, length, ny))
    h = np.zeros_like(u)
    for i in range(19):
        a = rand(-pi, pi)
        wavelength = 0.17 * (1.16**i) * (6 if sea else 1)
        phase = rand(0, tau)
        h += 0.0041 * wavelength**0.83 * np.sin(tau * (cos(a) * u + sin(a) * v) / wavelength + phase)
    h *= strength
    if scene.name == "rain":
        for i in range(680):
            x = rand(-2.98, 2.98)
            y = rand(1, 14.9)
            s = np.s_[
                max(0, int((y - 0.28) / length * ny)) : int((y + 0.28) / length * ny),
                max(0, int((x + width / 2 - 0.28) / width * nx)) : int((x + width / 2 + 0.28) / width * nx),
            ]
            r = np.sqrt((u[s] - x) ** 2 + (v[s] - y) ** 2)
            dist = r - rand(0.045, 0.158)
            h[s] += 0.00138 * np.cos(dist * 116) * np.exp(-np.square(dist * 24))
    surface = np.stack((u + centre[0], v + centre[1], h + centre[2]), axis=2).reshape(-1, 3)
    boundary = [
        *range(nx),
        *range(2 * nx - 1, nx * ny, nx),
        *range(nx * ny - 2, nx * (ny - 1) - 1, -1),
        *range(nx * (ny - 2), 0, -nx),
    ]
    bottom = surface[boundary].copy()
    bottom[:, 2] = centre[2] - (2 if not sea else 12)
    k = nx * ny
    n = len(boundary)
    vert = np.concatenate([surface, bottom])
    base = np.arange(k - nx).reshape((ny - 1, nx))[:, :-1].ravel()
    faces = np.stack([base, base + 1, base + 1 + nx, base + nx], axis=1).tolist()
    for i, j in enumerate(boundary):
        nxt = (i + 1) % n
        faces.append([j, k + i, k + nxt, boundary[nxt]])
    faces.append(list(range(k + n - 1, k - 1, -1)))
    mobj = mesh("Air / water interface", vert.tolist(), faces, m, "Water", True)
    return mobj


def ladder(x, y, side):
    for dy in (-0.28, 0.28):
        path = [(x + 0.48 * side, y + dy, 0.092), (x + 0.48 * side, y + dy, 0.46)]
        for i in range(29):
            a = pi * i / 28
            path.append((x + side * (0.14 + 0.34 * cos(a)), y + dy, 0.46 + 0.34 * sin(a)))
        path.append((x - 0.2 * side, y + dy, -1.17))
        tube(path, 0.024, steel)
        lathe(x + 0.48 * side, y + dy, [(0.096, 0.074), (0.109, 0.074), (0.146, 0.042), (0.147, 0.024)], steel)
    for i in range(4):
        box(x - 0.2 * side, y, -0.15 - 0.27 * i, 0.12, 0.56, 0.037, steel, 0.004, "Fixtures")


def basin(w, l, strength=1, lanes=3, deck=None, lanemark=True):
    deck = deck or limestone
    edge = w / 2
    box(0, l / 2, -1.55, w + 0.2, l + 0.2, 0.1, ceramic, 0, "Pool")
    line = material("Inlaid lane lines", (0.018, 0.052, 0.08), 0.23)
    for s in [-1, 1]:
        box((edge + 0.1) * s, l / 2, -0.72, 0.2, l + 0.08, 1.56, ceramic, 0.006, "Pool")
        box(0, l / 2 + (l / 2 + 0.1) * s, -0.72, w, 0.2, 1.56, ceramic, 0.004, "Pool")
        box((edge + 3.3) * s, l / 2, -0.01, 5.4, l + 5, 0.21, deck, 0.004, "Deck")
        box((edge + 0.368) * s, l / 2, 0.01, 0.47, l + 0.04, 0.12, black, 0, "Deck")
        box((edge + 0.364) * s, l / 2, 0.075, 0.49, l + 0.04, 0.021, steel, 0.002, "Deck")
        for y in np.arange(0.03, l, 0.048):
            box((edge + 0.364) * s, float(y), 0.09, 0.416, 0.023, 0.008, dark, 0, "Drain")
        for y in np.arange(0.25, l, 0.5):
            box(s * (edge + 0.075), float(y), 0.062, 0.24, 0.496, 0.08, deck, 0.005, "Coping")
        for y in np.arange(0.5, l + 0.5, 1.0):
            box(s * (edge + 0.744), float(y), 0.095, 0.029, 0.992, 0.004, brass, 0.001, "Deck")
    box(0, -0.65, -0.021, w + 1.22, 1.3, 0.24, deck, 0.005, "Deck")
    box(0, l + 0.12, 0.054, w + 0.38, 0.235, 0.092, deck, 0.006, "Deck")
    if lanemark:
        for i in range(lanes):
            x = (i - (lanes - 1) / 2) * w / (lanes + 0.55)
            box(x, l / 2, -1.497, 0.22, l - 3.7, 0.008, line, 0.001, "Pool")
            for y in [1.85, l - 1.85]:
                box(x, y, -1.496, 1.06, 0.225, 0.009, line, 0.001, "Pool")
    water(w + 0.044, l + 0.044, strength, centre=(0, -0.022, 0))


def mountains(y, level, h, span, m, group="Outside"):
    verts, faces = [], []
    phase = rng.random() * 18
    for i in range(361):
        t = i / 360 - 0.5
        height = (
            0.43
            + 0.19 * sin(phase + t * 23)
            + 0.15 * sin(0.4 * phase + t * 43)
            + 0.04 * sin(135 * t + phase)
            + 0.025 * sin(t * 267)
            + 0.018 * rand(-1, 1)
        )
        for j in range(4):
            verts.append(
                (t * span, y - (3 - j) * h * 0.5 + rand(-0.02, 0.02) * h, level - 0.5 + h * height * (j / 3) ** 0.8)
            )
        if i:
            for j in range(3):
                k = 4 * i + j
                faces.append((k - 4, k, k + 1, k - 3))
    return mesh("Ridgeline", verts, faces, m, group)


def sunset():
    sky(4.3, 17, -1.07, 0.21, 1.7)
    basin(10, 25, 0.56)
    ceramic.node_tree.nodes["Principled BSDF"].inputs["Emission Strength"].default_value = 0.82
    ladder(-5, 7.1, -1)
    ladder(5, 18, 1)
    water(900, 550, 0.68, (0, 26, -0.55), True)
    for i in range(3):
        m = glow("Haze", (0.31 + i * 0.20, 0.38 + i * 0.174, 0.51 + i * 0.165), 0.51 + i * 0.32)
        mountains(150 + 130 * i, -1.6, 6 + 8 * i, 400 + 325 * i, m)
    # Breathing room between each bearing wall. Roof edge doubles as sunshade.
    for s in [-1, 1]:
        last = 21 if s < 0 else 13
        box(s * 8.18, (last - 4) / 2, 4.6, 6.9, last + 4, 0.52, limestone, 0.025)
        box(s * 8.22, (last - 4) / 2, 4.336, 6.24, last + 3.8, 0.075, timber)
        box(s * 5.2, (last - 4) / 2, 4.28, 0.04, last + 3.8, 0.058, light, 0.003)
        for k in range(37):
            box(s * (5.32 + k * 0.16), (last - 4) / 2, 4.26, 0.043, last + 3.8, 0.104, timber, 0.005)
        for i in range(-3, last, 4):
            box(s * 6.25, i + 0.96, 2.12, 0.43, 1.5, 4.48, limestone, 0.012)
            box(s * 6.25, i + 0.96, 0.178, 0.46, 1.525, 0.164, brass, 0.003)
            box(s * 10.42, i + 0.96, 2.12, 0.26, 1.4, 4.5, timber)
            for k in range(10):
                box(s * 10.42, i + 2 + k * 0.2, 2.15, 0.15, 0.054, 4.32, timber, 0.003)
            if i >= 5:
                box(s * 7.55, i + 1.52, 0.326, 1.86, 0.59, 0.091, timber)
                for dx in (-0.72, 0.72):
                    box(s * 7.55 + dx, i + 1.52, 0.195, 0.052, 0.51, 0.22, dark)
        for y in np.arange(1, 25, 1.25):
            box(s * 8.5, float(y), 0.095, 5.8, 0.009, 0.003, grout, 0, "Joints")
    box(9.17, 19.2, 0.09, 3.65, 11.6, 0.015, limestone)
    planter(7.8, 16.83, 1.22)
    planter(-7.4, 22.5, 0.89)
    for i in range(3):
        chaise(6.48 + 1.38 * i, 21.6)
    for y in np.arange(13.5, 25, 2):
        box(10.65, float(y), 0.616, 0.028, 0.055, 1.02, steel, 0.004)
    tube([(10.65, 13.5, 1.13), (10.65, 25, 1.13)], 0.024, steel)
    camera((-2.18, 1.0, 1.16), (-0.55, 23, 1.08), 22.7, -0.035)


def tree(x, y, z, size=1, leafcolor=(0.107, 0.214, 0.057), lean=0.3):
    """Wind shaped coastal pine, with 3-D shoots. Shared branch and leaf buffers."""
    bark = stone("Bark", (0.10, 0.063, 0.038))
    greens = [material("Needles", multiply(leafcolor, k), 0.62) for k in (0.56, 1.0, 1.7)]
    foliage = [([], []) for _ in greens]
    branch_v, branch_f = [], []
    shoots = []

    def branch(p, q, ra, rb):
        vec = (q - p).normalized()
        u = vec.orthogonal().normalized()
        v = vec.cross(u).normalized()
        count = 8
        ix = len(branch_v)
        for pos, r in [(p, ra), (q, rb)]:
            for k in range(count):
                a = tau * k / count
                branch_v.append(tuple(pos + r * (cos(a) * u + sin(a) * v)))
        for k in range(count):
            i, j = ix + k, ix + (k + 1) % count
            branch_f.append((i, j, j + count, i + count))

    root = Vector((x, y, z))
    a = root + Vector((lean * 0.7, 0.06, 1.25)) * size
    b = root + Vector((lean * 0.9, -0.1, 1.93)) * size
    branch(root, a, 0.135 * size, 0.083 * size)
    branch(a, b, 0.083 * size, 0.069 * size)
    for j in range(13):
        base = a.lerp(b, min(j / 9, 1))
        angle = j * 2.4
        r = (1.65 - j * 0.108) * rand(0.66, 1.2)
        direction = Vector((r * cos(angle), r * sin(angle), 0.55 + j * 0.092))
        top = base + direction * size
        mid = base.lerp(top, 0.58) + Vector((0.13, -0.16, -0.19)) * size
        branch(base, mid, 0.053 * size, 0.029 * size)
        branch(mid, top, 0.029 * size, 0.015 * size)
        for k in range(9):
            a0 = k * 2.4 + angle
            pos = top + Vector((cos(a0) * 0.61, sin(a0) * 0.57, rand(-0.12, 0.3))) * size
            branch(top, pos, 0.014 * size, 0.004 * size)
            shoots.append([*pos, size])
            for i in range(96):
                ang = rand(0, tau)
                t = sqrt(rng.random())
                p = (
                    pos
                    + Vector((0.46 * cos(ang) * t, 0.41 * sin(ang) * t, 0.14 * rand(-1, 1) * (1 - t * t) ** 0.5))
                    * size
                )
                ang += rand(-1.3, 1.3)
                h = Vector((0.134 * cos(ang), 0.134 * sin(ang), rand(-0.045, 0.118))) * size
                w = Vector((-0.023 * sin(ang), 0.023 * cos(ang), rand(-0.032, 0.032))) * size
                vv, ff = foliage[rng.randrange(3)]
                n = len(vv)
                vv.extend([p, p + h * 0.57 + w, p + h, p + h * 0.57 - w])
                ff.append((n, n + 1, n + 2, n + 3))
    tree_mesh = mesh("Wood", branch_v, branch_f, bark, "Garden", True)
    tree_mesh["shoots"] = [a for shoot in shoots for a in shoot]
    for i, (v, f) in enumerate(foliage):
        mesh("Evergreen", v, f, greens[i], "Garden")


def planter(x, y, size=1):
    earth = material("Soil", (0.027, 0.02, 0.014))
    box(x, y, 0.28, 2.35, 2.35, 0.52, limestone, 0.02, "Garden")
    box(x, y, 0.548, 2.11, 2.11, 0.025, earth, 0.006, "Garden")
    tree(x, y, 0.55, size, lean=-0.7)


def chaise(x, y):
    box(x, y, 0.283, 0.84, 2.06, 0.076, timber, 0.017, "Deck")
    box(x, y - 0.25, 0.378, 0.8, 1.52, 0.117, enamel, 0.027, "Deck")
    for s in [-1, 1]:
        box(x + s * 0.32, y, 0.187, 0.042, 1.84, 0.169, dark, 0.005, "Deck")
        tube([(x + s * 0.408, y + 0.48, 0.34), (x + s * 0.408, y + 1.05, 0.76)], 0.017, steel)
    for i in range(15):
        box(x, y + 0.526 + i * 0.035, 0.397 + i * 0.026, 0.8, 0.042, 0.114, enamel, 0.006, "Deck")
    tube([(x - 0.29, y + 0.31, 0.517), (x + 0.29, y + 0.31, 0.517)], 0.079, enamel)


def arch_band(x, y, z, ri, ro, dy, m, segments=72, start=0, end=pi, grp="Vaults", bev=0.01):
    v, f = [], []
    for i in range(segments + 1):
        a = start + (end - start) * i / segments
        for r, d in ((ri, -dy / 2), (ro, -dy / 2), (ro, dy / 2), (ri, dy / 2)):
            v.append((x + r * cos(a), y + d, z + r * sin(a)))
        if i:
            for j in range(4):
                p, q = (i - 1) * 4 + j, (i - 1) * 4 + (j + 1) % 4
                f.append((p, q, q + 4, p + 4))
    if end - start < tau - 0.0001:
        f.extend([(0, 3, 2, 1), tuple(range(len(v) - 4, len(v)))])
    band = mesh("Moulding", v, f, m, grp, bevel=bev)
    band["arc"] = segments
    return band


def moon_gate(y, z, r, half, wall, trim):
    for s in (-1, 1):
        box(s * (half + r) / 2, y, z, half - r, 0.38, z * 2, wall, 0.008, "Courtyard")
    for i in range(2):
        v, f = [], []
        for j in range(101):
            a = pi * j / 100
            x = -r * cos(a)
            side = 1 if i else -1
            dz = r * sin(a) * side
            for yy, h in [(-0.19, dz), (-0.19, side * z), (0.19, side * z), (0.19, dz)]:
                v.append((x, y + yy, z + h))
            if j:
                for k in range(4):
                    p, q = 4 * (j - 1) + k, 4 * (j - 1) + (k + 1) % 4
                    f.append((p, q, q + 4, p + 4))
        # The upper spandrel runs in the opposite vertical direction. Keep
        # both outer faces pointing out of the wall for diffuse light baking.
        mesh("Moon opening", v, [face[::-1] for face in f] if i else f, wall, "Courtyard")
    arch_band(0, y, z, r - 0.035, r + 0.091, 0.48, trim, 128, end=tau)
    arch_band(0, y - 0.24, z, r + 0.064, r + 0.088, 0.054, brass, 128, end=tau, bev=0.002)


def tiled_roof(x, y, length, across, m, z):
    # Section through a sweeping Jiangnan eave. Repeated clay ridge tiles cast real shadows.
    v, f = [], []
    for i in range(19):
        t = (i - 9) / 9
        h = z + 0.94 * (1 - abs(t)) ** 1.7 + 0.075 * abs(t) ** 8
        for j in (-1, 1):
            v.append((x + j * length / 2, y + t * 1.67, h) if across else (x + t * 1.67, y + j * length / 2, h))
        if i:
            f.append((2 * i - 2, 2 * i - 1, 2 * i + 1, 2 * i))
    mesh("Eave", v, f, m, "Pavilions")
    for i in np.arange(-length / 2, length / 2, 0.18):
        path = []
        for j in range(19):
            t = (j - 9) / 9
            h = z + 0.94 * (1 - abs(t)) ** 1.7 + 0.075 * abs(t) ** 8
            path.append((x + i, y + t * 1.67, h) if across else (x + t * 1.67, y + i, h))
        tube(path, 0.047, m, "Pavilions")
    if across:
        box(x, y, z + 0.97, length + 0.2, 0.21, 0.19, m, 0.03, "Pavilions")
        box(x, y - 1.61, z - 0.035, length, 0.18, 0.145, m, 0.008, "Pavilions")
    else:
        box(x, y, z + 0.97, 0.21, length + 0.2, 0.19, m, 0.03, "Pavilions")
        box(x, y, z - 0.14, 3.22, length, 0.314, timber, 0.008, "Pavilions")


def lampion(x, y, z):
    silk = glow("Rice paper", (1, 0.59, 0.25), 2.42)
    tube([(x, y, z + 0.28), (x, y, z + 0.97)], 0.014, dark)
    lathe(x, y, [(z - 0.26, 0.132), (z - 0.21, 0.167), (z + 0.21, 0.167), (z + 0.27, 0.132)], silk, segments=20)
    for dz in (-0.29, 0.24):
        box(x, y, z + dz, 0.32, 0.32, 0.059, timber, 0.006, "Lanterns")
    for dx in (-0.136, 0.136):
        for dy in (-0.136, 0.136):
            box(x + dx, y + dy, z, 0.019, 0.019, 0.543, dark, 0.004, "Lanterns")
    lamp("Lantern", (x, y, z - 0.37), (x, y, 0.1), 24, 0.32, (1, 0.53, 0.206))


def rain():
    ambient((0.62, 0.76, 0.89), 0.86, -0.16)
    lamp("Silk light", (-8, 11, 12), (1, 10, 0), 1870, 8, (0.83, 0.96, 1))
    lamp("Opening", (4, 24, 11), (0, 21, 1), 4800, 8, (1, 0.94, 0.76))
    charcoal = stone("Blue-grey clay", (0.08, 0.097, 0.101), rough=0.28)
    stonework = stone("Wet slate", (0.156, 0.185, 0.177), rough=0.19)
    plaster = stone("Slaked lime", (0.76, 0.735, 0.648))
    cedar = stone("Smoked elm", (0.218, 0.108, 0.055), True, rough=0.31)
    basin(6, 15, 0.18, deck=stonework, lanemark=False)
    ceramic.node_tree.nodes["Principled BSDF"].inputs["Emission Strength"].default_value = 0.112
    lamp("Cloud fill", (0, 7, 4), (1.1, 16.1, 2), 445, 5, (0.91, 1, 0.94))
    lamp("Reflected light", (-2.3, 6, 2), (-5.4, 6, 1.4), 68, 3, (1, 0.79, 0.55))
    moon_gate(17.2, 2.05, 1.73, 8.3, plaster, charcoal)
    box(0, 16.6, -0.1, 14, 3.2, 0.35, stonework, 0.013)
    box(0, 19.28, 0.084, 3.42, 7, 0.16, stonework, 0.013)
    for dy in [15.48, 15.8, 16.12]:
        box(0, dy, 0.095 + 0.084 * (dy - 15.48) / 0.32, 3.34, 0.34, 0.12, stonework, 0.01)
    for s in [-1, 1]:
        box(s * 4.76, 16.95, 0.317, 5.88, 0.18, 0.52, charcoal)
        tiled_roof(s * 4.66, 7.73, 19.4, False, charcoal, 3.35)
        for j in range(7):
            y = j * 2.86
            lathe(s * 3.85, y, [(0.08, 0.223), (0.26, 0.223), (0.32, 0.175), (0.35, 0.175)], stonework)
            lathe(s * 3.85, y, [(0.34, 0.146), (3.39, 0.137)], cedar)
            box(s * 3.85, y, 2.91, 0.33, 0.74, 0.128, cedar)
            box(s * 3.85, y, 3.034, 0.45, 1.29, 0.153, cedar)
            if j in (2, 4):
                lampion(s * 3.69, y + 0.53, 2.39)
            if j in (1, 2, 4):
                for k in range(22):
                    box(s * 5.76, y + k * 0.13, 1.63, 0.073, 0.037, 3.26, cedar, 0.003)
            box(s * 5.92, y + 0.59, 0.426, 0.35, 2.96, 0.72, stonework)
        box(s * 3.85, 7.73, 3.08, 0.23, 19.4, 0.22, cedar, 0.006)
        box(s * 6.86, 9, 1.54, 0.21, 27, 3.28, plaster, 0.01)
        for y in (3.7, 9.8, 14.72):
            tree(s * 7.4, y, 0.27, rand(1.83, 2.05), lean=-s * 0.85)
        for y in (1, 6.2, 11.8, 13.72):
            box(s * 4.34, y, 0.254, 1.43, 1.51, 0.33, charcoal)
            tree(s * 4.46, y, 0.416, 0.46, lean=-s * 0.65)
        tree(s * 2.64, 16.04, 0.08, 0.73, lean=s * 1.32)
    box(0, 17.24, 4.108, 16.57, 0.87, 0.19, charcoal, 0.008)
    tiled_roof(0, 17.27, 16.5, True, charcoal, 4.26)
    box(0, 27, -0.34, 74, 23, 0.64, stonework)
    for i in range(11):
        tree(rand(-10, 11), rand(21, 33), 0, rand(0.78, 2.41), lean=rand(-1.5, 1.5))
    for j in range(3):
        m = glow("Garden mist", (0.244 + j * 0.07, 0.366 + j * 0.08, 0.38 + j * 0.12), 0.7 + j * 0.07)
        mountains(46 + j * 14, -0.1, 10 + j * 6, 155, m)
    for s in (-1, 1):
        lathe(s * 2.64, 16.04, [(0.08, 0.52), (0.58, 0.66), (0.58, 0.60), (0.45, 0.56)], charcoal, "Garden")
    mist = glow("Wet drizzle", (0.36, 0.46, 0.48), 0.65)
    vs, fs = [], []
    for i in range(1900):
        x, y, z = rand(-3.42, 3.42), rand(2, 16), rand(0, 4.2)
        h = rand(0.025, 0.116)
        k = len(vs)
        vs.extend([(x, y, z), (x + 0.0017, y, z), (x - 0.064 * h, y, z + h)])
        fs.append((k, k + 1, k + 2))
    mesh("Passing rain", vs, fs, mist, "Water")
    ladder(-3, 10.74, -1)
    camera((-0.85, 1.05, 0.76), (0.17, 16.97, 0.72), 24, 0.022)


def baths():
    sky(12, 80, -1.61, 0.15, 1.3)
    marble = stone("Roman travertine", (0.72, 0.585, 0.408), marble=True, rough=0.33)
    teal = stone("Mineral blue", (0.058, 0.155, 0.25), rough=0.54)
    bronze = material("Gold leaf", (0.69, 0.345, 0.078), 0.32, 0.75)
    enamelled = stone("Honed warm grey", (0.48, 0.355, 0.215), marble=True)
    basin(18, 35, 0.53, 4, deck=marble, lanemark=False)
    ladder(-9, 10.6, -1)
    ladder(9, 23, 1)
    # A barrel vault with recessed ceramic panels carried by pairs of fluted shafts.
    depth = 7
    arch_band(0, 17.25, 8.22, 10.76, 11.06, 46, teal, 128, bev=0)
    for i in range(7):
        y = -4 + depth * i
        arch_band(0, y, 8.22, 10.15, 10.8, 0.89, marble, 104, bev=0.028)
        for off in [-1, 1]:
            arch_band(0, y + off * 0.456, 8.22, 10.24, 10.56, 0.065, bronze)
            arch_band(0, y + off * 0.531, 8.22, 10.32, 10.66, 0.083, limestone)
            arch_band(0, y + off * 0.638, 8.22, 10.45, 10.68, 0.088, marble)
        for s in [-1, 1]:
            x = s * 10.63
            box(x, y, 0.39, 1.76, 1.76, 0.65, marble, 0.026)
            box(x, y, 0.79, 1.6, 1.6, 0.16, enamelled, 0.024)
            lathe(x, y, [(0.8, 0.01), (0.811, 0.816), (1, 0.84), (1.1, 0.77), (1.12, 0.678), (1.3, 0.597)], marble)
            lathe(x, y, [(1.23, 0.626), (1.4, 0.619), (5.1, 0.57), (6.99, 0.546)], marble, segments=128, flutes=32)
            for z in [1.26, 6.83, 7.4]:
                lathe(x, y, [(z, 0.52), (z, 0.674), (z + 0.087, 0.67), (z + 0.093, 0.52)], bronze)
            lathe(
                x, y, [(6.91, 0.54), (7.04, 0.58), (7.31, 0.72), (7.37, 0.79), (7.53, 0.795), (7.67, 0.9)], marble
            )
            for k, (width, h) in enumerate([(1.82, 0.16), (1.96, 0.14), (2.14, 0.22)]):
                box(x, y, 7.69 + k * 0.166, width, width, h, marble, 0.035)
            if i < 6:
                for k in [0, 1]:
                    box(s * (13.45 - k * 0.46), y, 4, 1.06, 1.7, 8.1, marble, 0.03)
                # Narrow dark bronze mullions in the clerestory.
                for j in range(1, 6):
                    box(s * 13.69, y + j * 1.15, 4.1, 0.128, 0.099, 8.2, dark, 0.012)
                for h in (1.45, 5.92):
                    box(s * 13.69, y + 3.5, h, 0.128, 7, 0.086, dark)
    for i in range(26):
        a = (i + 0.5) * pi / 26
        x, z = 10.723 * cos(a), 8.22 + 10.723 * sin(a)
        tube([(x, -4, z), (x, 38, z)], 0.040, bronze, "Vaults")
    for j in range(21):
        arch_band(0, -3 + 2 * j, 8.22, 10.681, 10.762, 0.071, bronze, 96, bev=0)
    for s in (-1, 1):
        for z, dx, w, h, mat in [
            (1, 0, 0.8, 2, marble),
            (2.13, -0.12, 1, 0.18, limestone),
            (7.64, -1.88, 4.31, 0.38, marble),
            (7.91, -1.91, 4.4, 0.16, bronze),
            (8.25, -1.76, 4.32, 0.45, limestone),
        ]:
            box(s * (13.99 + dx), 16, z, w, 46, h, mat, 0.013)
        box(s * 8.79, 17.5, -1.463, 0.09, 35, 0.009, brass, 0.002, "Pool")
        box(s * 8.56, 17.5, -1.463, 0.28, 35, 0.009, teal, 0.002, "Pool")
    box(0, 40, 0, 31, 10, 0.19, marble)
    box(0, 39, 4.05, 32, 1.2, 8.1, marble)
    box(0, 38.21, 7.94, 32, 0.72, 0.44, marble)
    arch_band(0, 38.1, 8.14, 8.78, 11.6, 0.96, marble)
    arch_band(0, 37.56, 8.14, 8.61, 8.96, 0.35, bronze)
    for i in range(-7, 8):
        a = i * pi / 16
        tube([(0, 38, 8.14), (8.75 * sin(a), 38, 8.14 + 8.75 * cos(a))], 0.053, dark)
    for r in [3.2, 6.14, 8.2]:
        arch_band(0, 38, 8.14, r, r + 0.12, 0.14, dark)
    for i in (-1, 0, 1):
        x = i * 6.08
        # A single face up to the crown prevents coplanar seams in the glazed alcove.
        profile = [(x + 2.026 * cos(pi * n / 48), 4.16 + 2.026 * sin(pi * n / 48)) for n in range(49)]
        pts, faces = [], []
        for j, (u, h) in enumerate(profile):
            pts.extend(((u, 37.96, 0), (u, 37.96, h)))
            n = j * 2
            if j:
                faces.append((n, n - 2, n - 1, n + 1))
        mesh("Glazed alcove", pts, faces, teal)
        for a in [-1, 1]:
            lathe(x + a * 2.25, 37.93, [(0, 0.341), (4.21, 0.32)], marble)
        arch_band(x, 37.93, 4.16, 2.02, 2.54, 0.57, marble)
        box(x, 37.94, 1.6, 0.12, 0.18, 3.2, bronze)
    lamp("Sun through window", (28, 4, 6.1), (0, 0, 0), 17, 0.74, (1, 0.742, 0.43), "SUN")
    for pass_y in (6.5, 19.7, 34.5):
        lamp("East court", (14.3, pass_y, 5.71), (-6, pass_y - 6, 1.6), 8600, 3.8, (1, 0.69, 0.365), height=3.22)
    for s in [-1, 1]:
        for i in range(6):
            y = 3 + 7 * i
            lamp("Column wash", (s * 9.47, y, 0.42), (s * 10.65, y, 6), 95, 0.35, (1, 0.594, 0.279))
    for x in (-6.08, 0, 6.08):
        lamp("Niche wash", (x, 37.4, 0.19), (x, 38.2, 4), 160, 0.65, (0.57, 0.84, 1))
    for j in range(28):
        a = j * pi / 28
        tube(
            [
                (8.45 * cos(a), 37.38, 8.14 + 8.45 * sin(a)),
                (8.45 * cos(a + 0.1), 37.38, 8.14 + 8.45 * sin(a + 0.1)),
            ],
            0.029,
            bronze,
        )
    volume = bpy.data.materials.new("High windows | haze")
    volume.use_nodes = True
    t = volume.node_tree
    t.nodes.remove(t.nodes["Principled BSDF"])
    scatter = node(t, "VolumeScatter", Color=(0.82, 0.85, 0.93, 1), Density=0.0032, Anisotropy=0.41)
    t.links.new(scatter.outputs[0], t.nodes["Material Output"].inputs["Volume"])
    box(0, 18, 10, 29, 53, 20.06, volume, 0, "Light & lens")
    ceramic.node_tree.nodes["Principled BSDF"].inputs["Emission Strength"].default_value = 0.72
    lamp("Sky well", (0, 31, 12), (0, 17, 1), 5300, 8, (0.73, 0.86, 1))
    lamp("Pale bounce", (-1, 5, 10), (4, 15, 0), 2400, 10, (1, 0.80, 0.54))
    lamp("End light", (1, 36, 8), (0, 34, 2), 1260, 6, (1, 0.74, 0.47))
    camera((-3.54, 1.4, 1.06), (-0.24, 32, 3.1), 18.2, 0.064)


def ray(origin, size, angle):
    """The mantle uses a lenticular section and tapers towards the wing tips."""
    top = material("Ray | dorsal", (0.012, 0.03, 0.041), 0.43)
    belly = material("Ray | belly", (0.243, 0.315, 0.332), 0.51)

    def coord(x, y, z):
        # The front edge is towards the camera.
        return (
            origin[0] + size * (cos(angle) * x - sin(angle) * y),
            origin[1] + size * (cos(angle) * y + sin(angle) * x),
            origin[2] + size * (z - 0.22 * y + 0.085 * x),
        )

    for sign in (-1, 1):
        v, f = [], []
        for i in range(101):
            x = (i - 50) / 50
            a = abs(x)
            front = -0.45 + 0.66 * a**1.45 - 0.095 * exp(-(((a - 0.153) / 0.04) ** 2))
            back = 0.21 + 0.225 * (1 - a) + 0.13 * exp(-((a / 0.135) ** 2))
            for j in range(15):
                t = j / 14
                y = front + (back - front) * t
                z = (
                    sign * (0.018 + 0.097 * exp(-((x / 0.31) ** 2))) * sin(t * pi) * (1 - a) ** 0.45
                    + 0.22 * a**3
                    - 0.091 * sin(a * pi)
                )
                v.append(coord(x, y, z))
                if i * j:
                    k = i * 15 + j
                    face = (k - 16, k - 1, k, k - 15)
                    f.append(face if sign > 0 else face[::-1])
        mesh("Manta", v, f, top if sign > 0 else belly, "Marine life", True)
    tube(
        [coord(-0.19 * (i / 20) ** 2, 0.44 + i * 0.052, 0.035 * sin(i / 6)) for i in range(21)],
        0.009 * size,
        top,
        "Marine life",
    )
    for s in [-1, 1]:
        tube(
            [coord(s * 0.15, -0.44, 0), coord(s * 0.145, -0.527, -0.013), coord(s * 0.113, -0.554, -0.038)],
            0.028 * size,
            top,
            "Marine life",
        )
        for i in range(5):
            y = -0.296 + 0.04 * i
            tube(
                [coord(s * x, y + 0.083 * (x - 0.1), -0.1 * sin((y + 0.45) * pi)) for x in (0.05, 0.088, 0.134)],
                0.005 * size,
                top,
                "Marine life",
            )


def school(x, y, z, number):
    silvery = material("Shiners", (0.052, 0.121, 0.167), 0.29, 0.24)
    v, f = [], []
    for i in range(number):
        t = rand(-1, 1)
        center = Vector(
            (x + t * 6 + rand(-0.5, 0.5), y + rand(-3, 3), z + 0.74 * sin(t * 3.8) + rng.gauss(0, 0.55))
        )
        r = rand(0.12, 0.27)
        j = len(v)
        for a, b, c in [
            (1, 0, 0),
            (0.11, 0.03, 0.21),
            (-0.71, 0, 0),
            (0.11, 0.03, -0.21),
            (-1, 0.06, 0.195),
            (-1, 0.03, -0.195),
            (0.1, 0.24, 0),
        ]:
            v.append(center + Vector((a, b, c + 0.09 * a)) * r)
        f.extend(
            [
                (j, j + 1, j + 2, j + 3),
                (j + 2, j + 4, j + 5),
                (j, j + 6, j + 1),
                (j + 2, j + 1, j + 6),
                (j, j + 3, j + 6),
            ]
        )
    mesh("School", v, f, silvery, "Marine life")


def station():
    ambient((0.016, 0.12, 0.265), 0.42, -0.34)
    hull = stone("Powder coated titanium", (0.182, 0.248, 0.29), rough=0.253)
    nickel = material("Deep graphite", (0.034, 0.07, 0.098), 0.26, 0.56)
    navy = material("Inky slate", (0.022, 0.04, 0.065), 0.27, 0.2)
    white = glow("Surface beacons", (0.58, 0.91, 1), 5.4)
    ice = glow("Hydro indicators", (0.036, 0.62, 1), 2.4)
    amber = glow("Amber", (0.93, 0.345, 0.05), 3.1)
    basin(12, 50, 0.48, 2, deck=hull)
    ceramic.node_tree.nodes["Principled BSDF"].inputs["Emission Strength"].default_value = 0.17
    ladder(-6, 9, -1)
    ladder(6, 39, 1)
    # Structure becomes denser away from the observation skylight.
    ribs = [-4, 1.25, 7.2, 13.55, 25.7, 31.7, 37.7, 43.7, 49.7, 51.9]
    for i, y in enumerate(ribs):
        arch_band(0, y, 0.02, 8.12, 8.58, 0.55, nickel, 104, bev=0.033)
        arch_band(0, y - 0.31, 0.02, 8.25, 8.46, 0.26, hull, 104, bev=0.024)
        for a in (0.155, 0.874, pi - 0.561, pi - 1.28):
            arch_band(0, y - 0.12, 0.02, 8.088, 8.14, 0.079, white, 22, a, a + 0.376, bev=0.006)
        for s in (-1, 1):
            box(8.016 * s, y, 0.82, 0.548, 1.13, 1.58, hull, 0.088)
            box(8.016 * s, y, 1.45, 0.556, 1.14, 0.108, nickel, 0.004)
            box(8.016 * s, y - 0.575, 1.44, 0.345, 0.018, 0.024, amber)
    for s in [-1, 1]:
        box(8.2 * s, 25, 0.43, 0.81, 52, 0.61, navy, 0.052)
        box(8.2 * s, 25, 0.775, 0.76, 52, 0.13, hull, 0.021)
        box(7.765 * s, 25, 0.645, 0.02, 52, 0.052, ice, 0.01)
        box(s * 6.82, 25, 0.132, 0.025, 49.8, 0.013, white, 0.002)
        for i in range(50):
            box(s * 7.26, i + 0.5, 0.107, 1.06, 0.012, 0.006, nickel, 0)
            if i % 5 == 0:
                box(s * 7.17, i + 0.14, 0.112, 0.42, 0.046, 0.01, amber)
    # Extremely clear laminated arc, thin reflection layer.
    glass = material("Observation glass", (0.072, 0.243, 0.32), 0.13, 0.3)
    t = glass.node_tree
    b = t.nodes["Principled BSDF"]
    out = t.nodes["Material Output"]
    bs = node(t, "MixShader", Fac=0.094)
    t.links.new(node(t, "BsdfTransparent").outputs[0], bs.inputs[1])
    t.links.new(b.outputs[0], bs.inputs[2])
    t.links.new(bs.outputs[0], out.inputs[0])
    arch_band(0, 24, 0.02, 8.60, 8.618, 60, glass, 160, bev=0)
    # Exterior water surface, backlit from above.
    ceiling = material("Marine light", (0.11, 0.37, 0.56))
    t = ceiling.node_tree
    xyz = node(t, "NewGeometry").outputs["Position"]
    n = node(t, "TexNoise", Vector=xyz, Scale=0.42, Detail=5.2, Roughness=0.65)
    radiance = ramp(
        t,
        n.outputs[0],
        [(0.2, (0.008, 0.037, 0.112)), (0.5, (0.033, 0.419, 0.637)), (0.69, (0.34, 0.866, 1)), (0.76, (0.8, 1, 1))],
    )
    distance = node(t, "VectorMath")
    distance.operation = "DISTANCE"
    t.links.new(xyz, distance.inputs[0])
    distance.inputs[1].default_value = (3.3, 21.4, 18)
    fall = node(t, "Math")
    fall.operation = "MULTIPLY"
    fall.inputs[1].default_value = 0.023
    t.links.new(distance.outputs["Value"], fall.inputs[0])
    edge = ramp(t, fall.outputs[0], [(0.0, (0.02, 0.02, 0.02)), (0.39, (0.65, 0.65, 0.65)), (0.9, (1, 1, 1))])
    color = mix(t, radiance, (0.004, 0.047, 0.104, 1), edge)
    t.links.new(node(t, "Emission", Color=color, Strength=1.53).outputs[0], t.nodes["Material Output"].inputs[0])
    box(0, 18, 17.9, 696, 675, 0.1, ceiling, 0, "Marine life")
    for s in [-1, 1]:
        for j in range(3):
            m = glow("Ocean dust", (0.008, 0.019 + 0.012 * j, 0.037 + 0.024 * j), 0.58)
            wall = mountains(16 + 6 * j, -1, 6 + 1.5 * j, 143, m, "Marine life")
            wall.rotation_euler.z = s * pi / 2
            wall.location.y = 20
    ray((-0.94, 21.62, 9.76), 3.39, 0.56)
    school(5.43, 20.8, 7.42, 146)
    school(-11.13, 18.4, 4.08, 80)
    lamp("Fissure", (-2, 20, 14), (1, 20, 0.1), 5720, 6, (0.52, 0.88, 1))
    for y in [4, 13, 29, 41, 50]:
        lamp("Vault fill", (0, y, 7.42), (0, y, 0), 395, 4, (0.23, 0.56, 0.91))
    arch_band(0, 52.45, 0, 0.008, 8.67, 0.247, navy, 112, bev=0)
    for i in range(11):
        arch_band(0, 52.26, 0, 4.4 + 0.21 * i, 4.46 + 0.21 * i, 0.2, nickel, 96, bev=0.016)
    for s in [-1, 1]:
        for y in range(2, 50, 4):
            box(7.61 * s, y, 0.53, 0.085, 0.066, 1.03, nickel)
        tube([(7.61 * s, 0, 1.06), (7.61 * s, 50, 1.06)], 0.035, steel)
    film = bpy.data.materials.new("Suspended dust")
    film.use_nodes = True
    t = film.node_tree
    t.nodes.remove(t.nodes["Principled BSDF"])
    c = node(t, "VolumeScatter", Color=(0.21, 0.57, 0.93, 1), Density=0.007, Anisotropy=0.27)
    t.links.new(c.outputs[0], t.nodes["Material Output"].inputs["Volume"])
    box(0, 27, 8.75, 72, 89, 17.14, film, 0, "Marine life")
    box(0, 51, 0.04, 16, 2, 0.08, hull)
    arch_band(0, 52.1, 0.02, 6.9, 7.018, 0.15, white, 96)
    for s in [-1, 1]:
        box(1.64 * s, 52.16, 2.14, 3.21, 0.72, 4.29, nickel, 0.12)
        box(3.35 * s, 51.78, 2.08, 0.076, 0.086, 4, ice)
    camera((-0.82, 1.6, 0.88), (-0.08, 45, 4.8), 21.4, 0.046)


def polar_sky(x):
    """Radiance on a distant cylinder. Angular folds also appear in the reflections."""
    nx, ny = 1080, 224
    angle, z = np.meshgrid(np.linspace(-1.96, 1.56, nx), np.linspace(-0.12, 1.26, ny))
    radius = 510
    blue = np.array([0.008, 0.014, 0.066])
    horizon = np.array([0.23, 0.25, 0.45])
    rgb = blue + (horizon - blue) * np.exp(-4.7 * np.maximum(z, 0))[..., None]
    for phase, offset, amp, colour in [
        (0.5, 0.28, 1.0, [0.078, 0.92, 0.535]),
        (1.22, 0.356, 0.6, [0.076, 0.68, 0.66]),
        (1.68, 0.5, 0.36, [0.155, 0.25, 0.67]),
    ]:
        t = angle + 0.19 * z + phase
        level = offset + 0.115 * np.sin(t * 4.8) + 0.042 * np.sin(t * 9.4) + 0.018 * np.sin(t * 15.2)
        d = z - level
        beams = (
            1 + 0.14 * np.sin(52 * t) + 0.072 * np.sin(271 * t) + 0.11 * np.sin(117 * t) + 0.052 * np.sin(603 * t)
        )
        wave = np.exp(-np.maximum(d, 0) * 9.0 - np.maximum(-d, 0) * 57.0)
        strength = amp * (0.51 + 0.29 * np.sin(7 * t + 1) + 0.18 * np.cos(19 * t + 3)) * beams * wave * 0.72
        rgb += strength[..., None] * np.array(colour)
    mat = material("Polar night", (0.02, 0.08, 0.12))
    tree = mat.node_tree
    attr = node(tree, "Attribute")
    attr.attribute_name = "Sky"
    emit = node(tree, "Emission", Color=attr.outputs["Color"])
    tree.links.new(emit.outputs[0], tree.nodes["Material Output"].inputs[0])
    verts = np.stack((x + radius * np.sin(angle), radius * np.cos(angle), radius * z), axis=-1)
    ids = np.arange(nx * (ny - 1)).reshape((ny - 1, nx))[:, :-1].ravel()
    faces = np.stack((ids, ids + 1, ids + nx + 1, ids + nx), axis=-1)
    sky = mesh("North sky", verts.reshape(-1, 3).tolist(), faces.tolist(), mat, "Horizon")
    sky.visible_shadow = False
    colors = sky.data.color_attributes.new(name="Sky", type="FLOAT_COLOR", domain="POINT")
    rgba = np.ones((ny, nx, 4), dtype=np.float32)
    rgba[:, :, :3] = rgb
    colors.data.foreach_set("color", rgba.ravel())
    verts, faces = [], []
    for i in range(1170):
        a = rand(-1.45, 0.92)
        h = rand(0.1, 0.95)
        sz = rand(0.00025, 0.00067)
        k = len(verts)
        for da, dh in [(0, -sz), (sz, 0), (0, sz), (-sz, 0)]:
            verts.append((x + 490 * sin(a + da), 490 * cos(a + da), 490 * (h + dh)))
        faces.append((k, k + 1, k + 2, k + 3))
    mesh("Starlight", verts, faces, glow("Frost", (0.72, 0.87, 1), 1.2), "Horizon")


def fir(x, y, z, h, needles, snow):
    # Separate hanging branches and deposits of snow break up each silhouette.
    tube([(x, y, z), (x, y, z + h * 0.93)], 0.006 * h, dark, "Grove")
    tube([(x, y, z + h * 0.91), (x, y, z + h * 0.995)], 0.002 * h, needles, "Grove")
    verts, faces = [], []
    for j in range(34):
        frac = (j + rand(0, 0.75)) / 35
        for i in range(8):
            angle = rand(-0.45, 0.45) + tau * (i / 8 + j * 0.15)
            r = h * rand(0.11, 0.204) * (1 - frac) ** 0.78
            base = z + h * (0.13 + 0.88 * frac)
            for k in range(6):
                a = angle + rand(-0.42, 0.42)
                length = r * rand(0.52, 1.0)
                u, v = cos(a) * length, sin(a) * length
                tip = base - r * rand(0.04, 0.41)
                idx = len(verts)
                verts.extend(
                    [
                        (x, y, base + 0.22 * r),
                        (x + 0.63 * u - 0.18 * v, y + 0.63 * v + 0.18 * u, tip),
                        (x + u, y + v, tip + 0.05 * r),
                        (x + 0.65 * u + 0.18 * v, y + 0.65 * v - 0.18 * u, tip),
                        (x + 0.6 * u, y + 0.6 * v, tip + 0.28 * r),
                    ]
                )
                faces.extend(
                    [
                        (idx, idx + 1, idx + 4),
                        (idx + 4, idx + 1, idx + 2),
                        (idx, idx + 4, idx + 3),
                        (idx + 3, idx + 4, idx + 2),
                    ]
                )
    tree = mesh("Spruce", verts, faces, needles, "Grove")
    tree.data.materials.append(snow)
    for i in range(0, len(faces), 4):
        if rng.random() < 0.25:
            for k in range(i, i + 4):
                tree.data.polygons[k].material_index = 1


def crag(x, y, z, r, h, rock, snow):
    verts, faces = [], []
    n = 31
    samples = [rand(0.67, 1.08) for _ in range(n)]
    for j, (level, span) in enumerate(
        [(-1, 0.08), (-0.47, 0.78), (-0.16, 0.96), (0.06, 1), (0.17, 0.89), (0.23, 0.56), (0.29, 0.04)]
    ):
        for i, v in enumerate(samples):
            a = tau * i / n
            w = (v + rand(-0.08, 0.08)) * span * r
            verts.append((x + w * cos(a), y + w * sin(a), z + (level + rand(-0.08, 0.07)) * h))
            if j:
                k = (j - 1) * n + i
                k1 = (j - 1) * n + (i + 1) % n
                faces.extend([(k, k1, k1 + n), (k1 + n, k + n, k)])
    faces.append(tuple(range(6 * n, 7 * n)))
    island = mesh("Glacial outcrop", verts, faces, rock, "Grove")
    island.data.materials.append(snow)
    for p in island.data.polygons:
        if p.normal.z > 0.61:
            p.material_index = 1


def aurora():
    ambient((0.33, 0.5, 0.96), 0.21)
    radius = 100 / tau
    inner, outer = radius - 4, radius + 4
    slate = stone("Moonstone", (0.114, 0.146, 0.18), rough=0.24)
    granite = stone("Feldspar", (0.32, 0.384, 0.49), marble=True)
    snow = material("Powder snow", (0.87, 0.92, 0.98), 0.74)
    pine = material("Pine", (0.024, 0.069, 0.053), 0.75)
    frost = glow("Luminous enamel", (0.82, 0.92, 1), 1.85)
    ceramic.node_tree.nodes["Principled BSDF"].inputs["Emission Strength"].default_value = 0.047
    box(0, 0, -1.62, 41, 41, 0.22, ceramic)
    water(130, 130, 0.67, (0, -38, 0), pool_color=(0.045, 0.43, 0.53))
    lathe(
        0,
        0,
        [(-2, inner), (0.08, inner), (0.115, inner - 0.04), (0.13, inner - 0.92), (0.17, 0.001)],
        slate,
        "Basin",
        320,
    )
    lathe(
        0,
        0,
        [
            (-2, outer + 0.52),
            (0.03, outer + 0.52),
            (0.05, outer + 0.49),
            (0.05, outer + 0.04),
            (0.028, outer),
            (-2, outer),
        ],
        granite,
        "Basin",
        320,
    )
    for r, z in ((inner, 0.074), (outer, 0.018)):
        tube([(r * cos(a), r * sin(a), z) for a in np.arange(360) * tau / 360], 0.015, frost, "Basin", True)
    for i in range(50):
        a = tau * i / 50
        for r in (inner, outer):
            p = r - 1.0 if r == inner else r + 1.0
            mat = frost if i % 5 == 0 else brass
            tube([(p * cos(a), p * sin(a), -1.499), (r * cos(a), r * sin(a), -1.499)], 0.017, mat, "Basin")
    # The finish arch spans the whole width, normal to the tangent at the water gate.
    theta = 0.89
    for ri, ro, depth, m, offset in [
        (4.0, 4.21, 0.4, brass, 0),
        (4.025, 4.067, 0.02, light, -0.208),
        (4.08, 4.18, 0.019, slate, -0.204),
        (3.986, 4.0, 0.21, frost, 0.0),
    ]:
        arch = arch_band(0, offset, 0, ri, ro, depth, m, 160, grp="Basin", bev=0.006)
        arch.location = (radius * cos(theta), radius * sin(theta), 0)
        arch.rotation_euler.z = theta
    for i in range(23):
        a = rand(-0.03, 2.65)
        r = rand(7, 10)
        crag(r * cos(a), r * sin(a), 0.11, rand(0.4, 1.74), rand(0.82, 2.17), granite, snow)
    for i in range(16):
        a = rand(0.05, 1.73)
        r = rand(5, 9.2)
        fir(r * cos(a), r * sin(a), 0.15, rand(1.7, 5.4), pine, snow)
    for x, y, z, r in [(14.6, 25, 5.87, 2.48), (-14, 22, 5.02, 1.65), (6, -24, 4, 2.3), (-23, -5, 3, 1.95)]:
        crag(x, y, z, r, 1.2 * r, granite, snow)
        for i in range(4):
            fir(x + rand(-0.5, 0.5) * r, y + rand(-0.42, 0.4) * r, z + 0.13 * r, rand(0.64, 1.67) * r, pine, snow)
    # A small spillway on the visible ledge of the nearest floating island.
    spray = material("Runoff", (0.47, 0.69, 0.78), 0.37)
    b = spray.node_tree.nodes["Principled BSDF"]
    b.inputs["Transmission Weight"].default_value = 0.42
    b.inputs["IOR"].default_value = 1.333
    b.inputs["Alpha"].default_value = 0.28
    b.inputs["Emission Color"].default_value = (0.47, 0.74, 0.9, 1)
    b.inputs["Emission Strength"].default_value = 0.11
    for i in range(114):
        x, y = rand(13.94, 14.57), rand(22.51, 22.91)
        height = rand(5.91, 6.14)
        path = [(x, 23.74, height)]
        for k in range(14):
            q = k / 13
            path.append((x + q**2 * rand(-0.11, 0.15), y - 0.65 * q, height * (1 - q * q)))
        tube(path, rand(0.003, 0.014), spray, "Grove")
    for i in range(5):
        r = 0.31 + 0.215 * i
        tube(
            [(14.28 + r * cos(a), 22.04 + 0.71 * r * sin(a), 0.006) for a in np.arange(70) * tau / 70],
            0.014 - i * 0.001,
            spray,
            "Grove",
            True,
        )
    polar_sky(radius)
    for i in range(3):
        massif(i)
    lamp("Moonlight", (33, 9, 24), (0, 0, 0), 1.36, 4, (0.56, 0.72, 1), "SUN")
    lamp("Reflection", (6, 20, 17), (8, 20, 0), 540, 17, (0.28, 0.97, 0.82))
    camera((radius, 0, 1.3), (radius - 11.75, 21, 2.22), 21.7, 0.017)


def massif(layer):
    """Build the lake shore in metric space, with finer broken ridges nearer the summit."""
    nx, ny = 670, 108
    x, y = np.meshgrid(np.linspace(-163, 163, nx), np.linspace(-28, 14, ny))
    r = np.random.default_rng(316 + layer)
    height = (6.1 + layer * 6.65) * (
        1 + 0.325 * np.sin(x * 0.128 + 2 * layer) + 0.16 * np.sin(x * 0.22) + 0.1 * np.cos(x * 0.5 + layer)
    )
    center = 2 * np.sin(x * 0.16) + 4 * np.cos(x * 0.079 + layer)
    h = height * (1.0 - np.abs(y - center) * 0.041)
    for step in (12, 6, 3, 1.5, 0.75, 0.38):
        u = (x + 0.45 * y) / step
        v = y / step
        iu, iv = np.floor(u).astype(int), np.floor(v).astype(int)
        a, b = u - iu, v - iv
        field = r.random((2 * int(40 / step) + 3, 2 * int(201 / step) + 3)) - 0.5
        part = (1 - b) * ((1 - a) * field[iv, iu] + a * field[iv, iu + 1]) + b * (
            (1 - a) * field[iv + 1, iu] + a * field[iv + 1, iu + 1]
        )
        h += (0.17 - np.abs(part)) * step**0.74 * (0.8 + 0.4 * layer)
    h -= 3.2
    xyz = np.stack((x, 63 + layer * 46 + y, h), axis=-1)
    ids = np.arange(nx * (ny - 1)).reshape(ny - 1, nx)[:, :-1].ravel()
    faces = np.stack([ids, ids + 1, ids + nx + 1, ids + nx], axis=-1)
    cliff = glow("Distant granite", (0.076, 0.129, 0.211), 0.038 + 0.33 * layer)
    ridge = mesh("Tarn", xyz.reshape(-1, 3).tolist(), faces.tolist(), cliff, "Horizon", True)
    ridge.rotation_euler.z = 0.48
    ridge.data.materials.append(glow("Distant snow", (0.47, 0.53, 0.66), 0.046 * layer))
    for p in ridge.data.polygons:
        if p.center.z > 7.7 - 3.1 * layer and p.normal.z > 0.5 + 0.08 * (1 - layer):
            p.material_index = 1


def render(name):
    init(name)
    builders = {
        "sunset": sunset,
        "rain": rain,
        "baths": baths,
        "station": station,
        "aurora": aurora,
    }
    builders[name]()
    flush()
    if args.portrait:
        name += "-portrait"
    if args.save:
        bpy.ops.file.pack_all()
        bpy.ops.wm.save_as_mainfile(filepath=str(output_dir / (name + ".blend")), compress=True)
    scene.render.filepath = str(output_dir / (name + ".png"))
    bpy.ops.render.render(write_still=True)


if __name__ == "__main__":
    for name in args.venues:
        render(name)
