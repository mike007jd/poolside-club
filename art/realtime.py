"""Bake Sunset Bay, Rain Garden or Azure Baths for the interactive renderer with the same model and lighting as the gallery.
~/.local/bin/h5-blender --input art --output out/sunset -- -b --factory-startup --python-exit-code 1 -P art/realtime.py -- sunset --out out/sunset --spp 216
"""

import json
import math
import struct
import sys
from pathlib import Path

import bpy
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import venues as v

out = v.output_dir
venue = v.args.venues[0]
garden = venue == "rain"
baths = venue == "baths"
end, edge = {"sunset": (12.5, 5.0), "rain": (7.5, 3.0), "baths": (17.5, 9.0)}[venue]
v.init(venue)
{"sunset": v.sunset, "rain": v.rain, "baths": v.baths}[venue]()
s = v.scene

if baths:
    marble, blue, bronze, grey = [
        bpy.data.materials[x] for x in ["Roman travertine", "Mineral blue", "Gold leaf", "Honed warm grey"]
    ]
    # The return wall is centred on a sunburst rose and a reflecting niche.
    v.box(0, -3.3, -0.03, 29, 4.02, 0.24, marble)
    v.box(0, -5.12, 4.09, 30, 0.6, 8.3, marble)
    v.box(0, -4.6, 8.12, 29, 0.56, 0.31, marble)
    v.arch_band(0, -4.68, 8.14, 8.78, 11.6, 0.85, marble)
    v.arch_band(0, -4.21, 8.14, 8.62, 8.94, 0.26, bronze)
    for r in (1.55, 5.22, 7.4):
        v.arch_band(0, -4.45, 8.14, r, r + 0.105, 0.16, v.dark)
    for i in range(1, 20):
        a = math.pi * i / 20
        v.tube([(0, -4.44, 8.14), (8.72 * math.cos(a), -4.44, 8.14 + 8.72 * math.sin(a))], 0.046, v.dark)
    v.box(0, -4.79, 3.95, 18.2, 0.11, 7.82, blue)
    for r, w, mat in [(2.93, 0.34, marble), (2.83, 0.07, bronze), (2.59, 0.042, bronze), (1.12, 0.083, bronze)]:
        v.arch_band(0, -4.57, 3.97, r, r + w, 0.29, mat, 96, end=math.tau)
    for i in range(32):
        a = math.tau * i / 32
        v.tube([(r * math.cos(a), -4.55, 3.97 + r * math.sin(a))
                for r in [1.18, 2.57 if i % 2 else 1.97]], 0.016, bronze)
    for side in (-1, 1):
        for x in (4.36, 5.28, 8.65):
            v.box(side * x, -4.35, 3.91, 0.44, 0.65, 7.74, marble)
        for z in (1.36, 6.48):
            v.box(side * 6.9, -4.67, z, 3.25, 0.2, 0.103, bronze)
        v.lamp("Gate wash", (side * 3.95, -3.67, 0.32), (side * 4.36, -4.55, 4), 265, 0.48, (1, 0.7, 0.44))
    v.lamp("Oculus", (0, -2.6, 0.46), (0, -4.9, 4), 650, 1.85, (0.48, 0.85, 1))
    v.lamp("West bounce", (1, -1, 7.7), (0, -4, 3), 1620, 5.8, (1, 0.8, 0.54))
    v.flush()
    for ob in list(s.objects):
        if ob.type == "CURVE":
            ob.data.bevel_resolution = 1
        if ob.type == "MESH" and ob.users_collection[0].name == "Light & lens":
            bpy.data.objects.remove(ob, do_unlink=True)
elif garden:
    clay, slate, plaster, cedar = [
        bpy.data.materials[x] for x in ["Blue-grey clay", "Wet slate", "Slaked lime", "Smoked elm"]
    ]
    # Return view: a screened tea pavilion with a pair of paper lanterns.
    v.box(0, -1.8, 0.016, 13, 3.62, 0.13, slate)
    v.box(0, -3.5, 1.82, 14, 0.26, 3.94, plaster)
    v.tiled_roof(0, -2.45, 14, True, clay, 3.58)
    v.box(0, -2.44, 3.26, 13, 0.25, 0.33, cedar)
    for side in (-1, 1):
        for x in [1.68, 3.85, 5.82]:
            v.lathe(x * side, -2.25, [(0.08, 0.15), (3.57, 0.144)], cedar)
        for i in range(28):
            v.box(side * (1.93 + i * 0.14), -2.82, 1.71, 0.056, 0.087, 3.34, cedar)
        v.lampion(side * 1.32, -1.95, 2.57)
        v.box(side * 2.11, -1.36, 0.38, 1.34, 0.46, 0.15, cedar)
        v.tree(side * 3.5, -1.38, 0.07, 0.73, lean=side * 0.2)
    v.arch_band(0, -3.24, 1.82, 1.12, 1.21, 0.18, cedar, 84, end=math.tau)
    for j in range(-5, 6):
        h = math.sqrt(1.12**2 - (j * 0.19) ** 2)
        v.box(j * 0.19, -3.23, 1.82, 0.024, 0.054, h * 2, cedar)
    v.lamp("Lantern wash", (0, -1.58, 1.5), (0, -3.5, 1.68), 93, 2.1, (1, 0.58, 0.28))
    v.flush()
    # Far trees and distant hills share one projected background. Near plants
    # are real meshes, visible from both swimming directions.
    for ob in list(s.objects):
        if ob.type == "CURVE" and ob.users_collection[0].name == "Pavilions":
            ob.data.bevel_resolution = 0
            ob.data.use_fill_caps = False
        if (
            ob.type == "MESH"
            and ob.name.startswith(("Wood", "Evergreen"))
            and sum(p[1] for p in ob.bound_box) / 8 > 19.2
        ):
            ob["distant"] = True
else:
    # The home wall is behind the gallery camera. A portal frames the coast on the return.
    v.moon_gate(-3.32, 2.53, 2.19, 11.7, v.limestone, v.timber)
    v.arch_band(0, -3.057, 2.53, 2.18, 2.215, 0.024, v.light, 152, end=math.tau)
    v.box(0, -1.73, 0.03, 12, 3.46, 0.13, v.limestone)
    for side in (-1, 1):
        for j in range(18):
            v.box(side * (3.15 + j * 0.126), -3.095, 2.53, 0.058, 0.11, 4.92, v.timber, 0.004)
        v.box(side * 4.19, -3.01, 4.78, 2.74, 0.069, 0.036, v.light)
        v.box(side * 4.14, -1.86, 0.29, 2.43, 0.67, 0.12, v.timber)
        for x in (-0.91, 0.91):
            v.box(side * 4.14 + x, -1.86, 0.18, 0.08, 0.57, 0.31, v.dark)
    v.flush()
    v.mountains(-139, -2, 10.0, 470.0, v.glow("West coast", (0.29, 0.34, 0.42), 0.62))
    v.mountains(-208, -2, 22.0, 690.0, v.glow("West haze", (0.43, 0.49, 0.59), 0.78))

    # The swimming camera can see past the edges of the still camera's frustum.
    # Sink each headland into the sea along its last few metres.
    for ridge in s.objects:
        if ridge.name.startswith("Ridgeline"):
            span = max(abs(pt.co.x) for pt in ridge.data.vertices)
            for pt in ridge.data.vertices:
                u = max(0, (abs(pt.co.x) / span - 0.78) / 0.22)
                pt.co.z -= u * u * (3 - 2 * u) * max(0, pt.co.z + 1.6)


def horizon():
    # A distant, view-independent radiance probe. No pool or foreground in the panorama.
    cam = s.camera
    cam.location = (-0.85, 1.05, 0.76) if garden else (0, 8, 0.52)
    cam.rotation_euler = (math.pi / 2, 0, 0)
    cam.data.shift_y = 0
    cam.data.type = "PANO"
    cam.data.panorama_type = "EQUIRECTANGULAR"
    cam.data.latitude_min = -0.22
    cam.data.latitude_max = 1.35
    s.render.resolution_x = 4096
    s.render.resolution_y = 1024
    s.render.dither_intensity = 0.16
    s.render.image_settings.color_mode = "RGB"
    s.cycles.samples = 42 if garden else 28
    hidden = []
    for ob in s.objects:
        if ob == cam or ob.get("distant") or ob.users_collection[0].name == "Outside":
            continue

        ob.hide_render = True
        hidden.append(ob)
    ocean = None if garden else v.water(1770, 1770, 0.78, (0, -870, -0.55), True)
    s.render.filepath = str(out / ("grove.png" if garden else "bay.png"))
    bpy.ops.render.render(write_still=True)
    if ocean:
        bpy.data.objects.remove(ocean, do_unlink=True)
    for ob in hidden:
        ob.hide_render = False
    s.cycles.samples = v.args.spp or 64


if not baths:
    horizon()

# Large stationary surfaces receive a Cycles diffuse bake. Chrome, foliage, the
# swimmer and water keep view-dependent lighting in the runtime.
size = 2048
materials = [plaster, cedar, slate, clay, v.timber] if garden else [v.limestone, v.timber, v.enamel]
kinds_baked = [0, 3, 4, 20, 3] if garden else [0, 3, 4]
if baths:
    materials = [marble, grey, v.limestone, blue]
    kinds_baked = [0, 0, 0, 23]
verts, faces, ids, charts = [], [], [], []
strips = {}
for ob in list(s.objects):
    if ob.type != "MESH" or ob.data.materials[0] not in materials or (not baths and ob.name.startswith("Moulding")):
        continue
    if garden and max(ob.dimensions) > 48:
        # Only the terrace visible through the round gate needs texels.
        for pt in ob.data.vertices:
            pt.co.x = max(-8, min(8, pt.co.x))
            pt.co.y = min(30, pt.co.y)
    m = ob.data
    if baths and ob.users_collection[0].name == "Pool":
        continue
    # Unroll each curved band onto a continuous chart. Adjacent voussoirs
    # share texels at their seam, leaving room for the shadows on the flutes.
    arc, sides = (ob.get("arc", 0), ob.get("sides", 0)) if baths else (0, 0)
    start = len(faces)
    for face in m.polygons:
        p = [ob.matrix_world @ m.vertices[i].co for i in face.vertices]
        if len(p) != 4:
            raise ValueError(ob.name)
        w = max((p[1] - p[0]).length, (p[2] - p[3]).length)
        h = max((p[3] - p[0]).length, (p[2] - p[1]).length)
        if min(w, h) < 0.0001:
            continue
        n = len(verts)
        verts.extend(p)
        faces.append((n, n + 1, n + 2, n + 3))
        ids.append(materials.index(m.materials[0]))
        i = face.index
        if arc and i < arc * 4:
            if i < 4:
                strips[start + i] = (arc, 4, 1)
                charts.append((w, h * arc, start + i))
        elif sides:
            if i % sides == 0:
                strips[start + i] = (sides, 1, 0)
                charts.append((w * sides, h, start + i))
        else:
            charts.append((w, h, len(faces) - 1))
    bpy.data.objects.remove(ob, do_unlink=True)
atlas = v.mesh("Baked stone and timber", verts, faces, materials[0])
m = atlas.data
for mat in materials[1:]:
    m.materials.append(mat)
m.polygons.foreach_set("material_index", np.asarray(ids, dtype="i"))
# Flat planar charts. Rotate tall islands onto their side before shelf packing.
charts.sort(key=lambda c: -min(c[0], c[1]))


def pack(density):
    x = y = height = 0
    coord = np.zeros((len(faces), 4, 2), "f")
    for w, h, j in charts:
        rotate = w < h
        sx = math.ceil(max(w, h) * density) + 1
        sy = math.ceil(min(w, h) * density) + 1
        if x + sx + 6 > size:
            y += height
            x = height = 0
        if y + sy + 6 > size:
            return
        a, b = x + 3.5, y + 3.5
        u, t = a + sx - 1, b + sy - 1
        coord[j] = [(a, b), (a, t), (u, t), (u, b)] if rotate else [(a, b), (u, b), (u, t), (a, t)]
        if j in strips:
            count, stride, axis = strips[j]
            corners = coord[j].copy()
            v0 = corners[0]
            for step in range(count):
                t = step / count
                span = corners[3 if axis else 1] - v0
                a0 = v0 + span * t
                across = corners[1 if axis else 3] - v0
                du, dv = (across, span / count) if axis else (span / count, across)
                coord[j + stride * step] = (a0, a0 + du, a0 + du + dv, a0 + dv)
        x += sx + 6
        height = max(height, sy + 6)
    return coord / size


for density in range(42, 3, -1):
    uv = pack(density)
    if uv is not None:
        break
else:
    raise ValueError("Cannot pack lightmap")
print("Density", density, "texels per metre, islands", len(faces), flush=True)
layer = m.uv_layers.new()
layer.data.foreach_set("uv", uv.ravel())
m.update()
image = bpy.data.images.new(venue + " GI", width=size, height=size, alpha=False, float_buffer=True)
for mat in materials:
    tree = mat.node_tree
    target = tree.nodes.new("ShaderNodeTexImage")
    target.image = image
    tree.nodes.active = target
bpy.ops.object.select_all(action="DESELECT")
atlas.select_set(True)
bpy.context.view_layer.objects.active = atlas
s.render.bake.use_clear = True
s.render.bake.margin_type = "EXTEND"
s.render.bake.margin = 3
s.cycles.max_bounces = 5
s.cycles.diffuse_bounces = 3
s.cycles.adaptive_threshold = 0.03
s.render.image_settings.color_mode = "RGB"
print("Baking diffuse", flush=True)
bpy.ops.object.bake(type="DIFFUSE", pass_filter={"DIRECT", "INDIRECT", "COLOR"}, margin=3, margin_type="EXTEND")
# Denoise the indirect component in exposure space. Each pass stays inside
# the three-texel gutter, with small weights across edges cast by the slats.
pixels = np.empty((size, size, 4), "f")
image.pixels.foreach_get(pixels.ravel())
rgb = np.sqrt(np.maximum(0, pixels[:, :, :3]))
luma = rgb.mean(axis=2)
total = rgb.copy()
weight = np.ones_like(luma)
for dx in range(-2, 3):
    for dy in range(-2, 3):
        if dx == dy == 0:
            continue
        distance = 0.19 * (dx * dx + dy * dy)
        dl = (luma - np.roll(luma, (dx, dy), (0, 1))) / (0.041 + 0.22 * luma)
        w = np.exp(-distance - dl * dl * 0.52)
        total += np.roll(rgb, (dx, dy), (0, 1)) * w[:, :, None]
        weight += w
pixels[:, :, :3] = np.square(total / weight[:, :, None])
image.pixels.foreach_set(pixels.ravel())
image.update()
image.save_render(str(out / ("vault.png" if baths else "court.png" if garden else "loggia.png")), scene=s)
print("Saved diffuse", flush=True)


# Pack the fixed scene into a standard GLB with one indexed mesh. The extra
# vertex channel selects shader lobes, not extra draw calls. Foliage grows
# from branch tips on load so we don't ship 22,464 near-identical leaf quads.
P, N, U, K, I, shoots = [], [], [], [], [], []


def point(p):
    return (p.x, p.z, end - p.y)


def normal(n):
    return (n.x, n.z, -n.y)


def vertex(p, n, uv, kind):
    P.append(point(p))
    N.append(normal(n))
    U.append(uv)
    K.append(kind)
    return len(K) - 1


# Share the two vertices on each curved chart boundary. Sharp corners,
# open seams and the fluted contour keep their own normals.
smooth = {}
for j, (count, stride, axis) in strips.items():
    for k in range(count):
        i = j + stride * k
        cur = m.polygons[i].normal
        left = (cur + m.polygons[i-stride].normal).normalized() if k else cur
        right = (cur + m.polygons[i+stride].normal).normalized() if k+1 < count else cur
        smooth[i] = (left, left, right, right) if axis else (left, right, right, left)
cache = {}
for i, face in enumerate(m.polygons):
    quad = []
    for k, vid in enumerate(face.vertices):
        p = m.vertices[vid].co
        chart = (uv[i, k, 0], 1 - uv[i, k, 1])
        n = smooth[i][k] if i in smooth else face.normal
        key = (*p, *chart, *n, ids[i])
        if key not in cache:
            cache[key] = vertex(p, n, chart, kinds_baked[ids[i]])
        quad.append(cache[key])
    I.extend(quad[i] for i in [0, 1, 2, 0, 2, 3])
graph = bpy.context.evaluated_depsgraph_get()
for ob in s.objects:
    if ob == atlas or ob.get("distant") or ob.type not in {"MESH", "CURVE"}:
        continue
    group = ob.users_collection[0].name
    if group in {"Pool", "Water", "Outside", "Drain"} or ob.name.startswith("Evergreen"):
        continue
    mat = ob.data.materials[0]
    name = mat.name.split(".")[0]
    kinds = {
        "Blue-grey clay": 21,
        "Gold leaf": 24,
        "Smoked elm": 9,
        "Rice paper": 22,
        "Bark": 14,
        "Soil": 5,
        "Porcelain": 12,
        "Satin chromium": 7,
        "Brushed bronze": 10,
        "Bronze | blackened": 11,
        "Reveals": 11,
        "Warm strip": 6,
        "Mortar": 11,
        "Quarter saw teak": 9,
    }
    if name not in kinds:
        raise ValueError((name, group))
    # Retain the diffuse shade of the outer grove in the bake. Only props
    # inside the courtyard need real geometry from the waterline.
    if garden and name == "Blue-grey clay" and ob.type == "CURVE":
        points = ob.data.splines[0].points
        if abs(points[0].co.y - points[-1].co.y) < 0.001:
            continue  # Side ridges are behind the solid timber soffit.
    if "shoots" in ob:
        tips = np.array(ob["shoots"]).reshape(-1, 4)
        if garden:
            if tips[0, 3] > 1:
                continue
            # Centre of the first eight-sided trunk ring, see venues.tree.
            x0, y0, _ = np.mean([vtx.co[:] for vtx in ob.data.vertices[:8]], axis=0)
            side = abs(x0) > 4
            dx = math.copysign(0.18, x0) if side else 0
            sx, sy = (0.48, 0.79) if side else (0.60, 0.44)
            for vtx in ob.data.vertices:
                vtx.co.x = x0 + dx + (vtx.co.x - x0) * sx
                vtx.co.y = y0 + (vtx.co.y - y0) * sy
            ob.data.update()
            tips[:, 0] = x0 + dx + (tips[:, 0] - x0) * sx
            tips[:, 1] = y0 + (tips[:, 1] - y0) * sy
            tips[:, 3] *= 0.84
        for x, y, h, r in tips:
            shoots.extend([round(a, 4) for a in (x, h, end - y, r)])
    if ob.type == "CURVE":
        evaluated = ob.evaluated_get(graph)
        data = evaluated.to_mesh()
    else:
        data = ob.data
    # No bevel modifiers on tiny details. Flat faces split only at hard normals.
    data.calc_loop_triangles()
    seen = {}
    for tri in data.loop_triangles:
        poly = data.polygons[tri.polygon_index]
        for vid in tri.vertices:
            vtx = data.vertices[vid]
            n = vtx.normal if poly.use_smooth else poly.normal
            # A thin bead of bronze is round in the gallery, so use a smooth
            # cross-section for its moving highlight instead of baking the bevel.
            if baths and ob.get("arc") and name == "Gold leaf":
                n = vtx.normal
            key = (vid, tuple(n))
            if key not in seen:
                seen[key] = vertex(vtx.co, n, (0, 0), kinds[name])
            I.append(seen[key])
    if ob.type == "CURVE":
        evaluated.to_mesh_clear()

# Pool shell is shaded with animated caustics and analytic, filtered tile joints.
for corners, n in [
    ([(-edge, -1.5, -end), (-edge, -1.5, end), (edge, -1.5, end), (edge, -1.5, -end)], (0, 1, 0)),
    *[
        (
            [(edge * t, -1.5, -end), (edge * t, 0.064, -end), (edge * t, 0.064, end), (edge * t, -1.5, end)],
            (-t, 0, 0),
        )
        for t in [-1, 1]
    ],
    *[
        (
            [(-edge, -1.5, end * t), (-edge, 0.064, end * t), (edge, 0.064, end * t), (edge, -1.5, end * t)],
            (0, 0, -t),
        )
        for t in [-1, 1]
    ],
]:
    a = len(K)
    for p in corners:
        P.append(p)
        N.append(n)
        K.append(1)
        U.append((0, 0))
    order = [0, 1, 2, 0, 2, 3]
    if n[0] < 0 or n[2] > 0:
        order = order[::-1]
    I.extend(a + i for i in order)

blob = bytearray()
views = []
accessors = []


def attribute(values, fmt, component, shape, index=False):
    view = len(views)
    array = np.asarray(values, dtype=fmt)
    views.append(
        {"buffer": 0, "byteOffset": len(blob), "byteLength": array.nbytes, "target": 34963 if index else 34962}
    )
    acc = {"bufferView": view, "componentType": component, "type": shape, "count": len(values)}
    if not view:
        acc.update(min=array.min(axis=0).tolist(), max=array.max(axis=0).tolist())
    accessors.append(acc)
    blob.extend(array.tobytes())
    blob.extend(bytes(-len(blob) % 4))
    return view


attrs = {
    "POSITION": attribute(P, "<f4", 5126, "VEC3"),
    "NORMAL": attribute(N, "<f4", 5126, "VEC3"),
    "TEXCOORD_0": attribute(U, "<f4", 5126, "VEC2"),
    "_SURFACE": attribute(K, "<f4", 5126, "SCALAR"),
}
index = attribute(I, "<u4", 5125, "SCALAR", True)
gltf = {
    "asset": {"version": "2.0", "generator": "Poolside Club / Cycles"},
    "scene": 0,
    "scenes": [{"nodes": [0]}],
    "nodes": [{"mesh": 0, "name": "Azure Baths" if baths else "Rain Garden" if garden else "Sunset Bay"}],
    "buffers": [{"byteLength": len(blob)}],
    "bufferViews": views,
    "accessors": accessors,
    "meshes": [{"primitives": [{"attributes": attrs, "indices": index}], "extras": {"shoots": shoots}}],
}
header = json.dumps(gltf, separators=(",", ":")).encode("utf8")
header += b" " * (-len(header) % 4)
with (out / (venue + ".glb")).open("wb") as out_file:
    out_file.write(struct.pack("<4sIII4s", b"glTF", 2, 28 + len(header) + len(blob), len(header), b"JSON"))
    out_file.write(header)
    out_file.write(struct.pack("<I4s", len(blob), b"BIN\0"))
    out_file.write(blob)
print(venue, len(P), "vertices", len(I) // 3, "triangles", len(shoots) // 4, "shoots")
