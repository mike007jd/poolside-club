"""腕饰资产：Tripo 原件（gear-tripo/raw/<id>.glb，单网格、内嵌 4096 底色贴图、去光）减面、缩贴图、分材质，
再渲染商店物品图。参数都在 art/gear.json（tris 目标三角数、texture 贴图边长、classes 分材质的颜色规则）。

用 h5-blender 在 gmk 上跑（输入输出都要是工作目录下的相对路径，工作目录里放 raw/、gear.py、gear.json）：
  BLENDER_HOST=gmk h5-blender --input raw/<id>.glb --input gear.py --input gear.json --output out/<id>.glb --output out/<id>.png \
    -- -b --factory-startup -P gear.py -- prep <id> ...
  ... -- -b --factory-startup -P gear.py -- shot <id> ...   （出 out/<id>-shot.png，512 透明底）

prep 产物：out/<id>.glb 只有几何（位置、法线、贴图坐标，坐标系与原件相同：环的轴是 glTF z，装饰面朝 +x），
out/<id>.png 是 RGBA：RGB 底色，A 是材质类别（255 - 80×类别号，类别号即 classes 的下标，0 是默认类）。
out/<id>-class.png 是类别的检查图。之后本机 cwebp -exact 转成 art/gear/<id>.webp（A 无损），见 art/gear.cjs 开头。
分类按 sRGB 的色相（度）、饱和度、明度：后面的规则覆盖前面的，没写的维度不限。"""
import bpy, sys, os, json, math
import numpy as np

args = sys.argv[sys.argv.index('--') + 1:]
mode, ids = args[0], args[1:]
CONF = json.load(open('gear.json'))
os.makedirs('out', exist_ok=True)


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def load(name):
    reset()
    bpy.ops.import_scene.gltf(filepath=f'raw/{name}.glb', merge_vertices=True)
    ob = next(o for o in bpy.context.scene.objects if o.type == 'MESH')
    for o in bpy.context.scene.objects:
        o.select_set(o is ob)
    bpy.context.view_layer.objects.active = ob
    return ob


def tris(ob):
    return sum(len(p.vertices) - 2 for p in ob.data.polygons)


def texture(ob):
    m = ob.data.materials[0]
    return next(n.image for n in m.node_tree.nodes if n.type == 'TEX_IMAGE' and n.image)


def hsv(rgb):
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    mx, mn = rgb.max(-1), rgb.min(-1)
    d = mx - mn
    h = np.zeros_like(mx)
    safe = np.where(d > 1e-6, d, 1)
    h = np.where(mx == r, ((g - b) / safe) % 6, h)
    h = np.where(mx == g, (b - r) / safe + 2, h)
    h = np.where(mx == b, (r - g) / safe + 4, h)
    h = np.where(d > 1e-6, h * 60, 0)
    s = np.where(mx > 1e-6, d / np.where(mx > 1e-6, mx, 1), 0)
    return h, s, mx


def classify(rgb, classes):
    h, s, v = hsv(rgb)
    cls = np.zeros(h.shape, np.int32)
    for i, c in enumerate(classes):
        if i == 0:
            continue
        hit = np.ones(h.shape, bool)
        if 'hue' in c:
            lo, hi = c['hue']
            hit &= (h >= lo) & (h <= hi) if lo <= hi else (h >= lo) | (h <= hi)
        for key, arr in (('sat', s), ('val', v)):
            if key in c:
                hit &= (arr >= c[key][0]) & (arr <= c[key][1])
        cls[hit] = i
    return cls


def pixels(img, size):
    work = img.copy()
    if work.size[0] != size:
        work.scale(size, size)
    a = np.empty(size * size * 4, np.float32)
    work.pixels.foreach_get(a)
    bpy.data.images.remove(work)
    return a.reshape(size, size, 4)[..., :3]


def save(name, rgba):
    size = rgba.shape[0]
    img = bpy.data.images.new(name, size, size, alpha=True)
    img.pixels.foreach_set(rgba.astype(np.float32).ravel())
    img.filepath_raw = os.path.abspath(f'out/{name}.png')
    img.file_format = 'PNG'
    img.save()
    bpy.data.images.remove(img)


PALETTE = np.array([[.2, .2, .2], [1, .8, .1], [.1, .5, 1], [1, .2, .6]], np.float32)


def prep(name):
    c = CONF[name]
    ob = load(name)
    before = tris(ob)
    mod = ob.modifiers.new('d', 'DECIMATE')
    mod.decimate_type = 'COLLAPSE'
    mod.ratio = min(1, c['tris'] / before)
    mod.use_collapse_triangulate = True
    bpy.ops.object.modifier_apply(modifier='d')
    tri = ob.modifiers.new('t', 'TRIANGULATE')
    bpy.ops.object.modifier_apply(modifier='t')
    # 导入后是平直着色，导出时每个面各自一套顶点。按角度平滑：表壳、链节的棱留硬边，其余共用顶点。
    bpy.ops.object.shade_smooth_by_angle(angle=math.radians(c.get('crease', 48)))
    after = tris(ob)
    rgb = pixels(texture(ob), c['texture'])
    cls = classify(rgb, c['classes'])
    alpha = (255 - 80 * cls) / 255
    save(name, np.dstack([rgb, alpha]))
    view = PALETTE[cls] * .55 + rgb * .45
    save(name + '-class', np.dstack([view, np.ones(cls.shape)]))
    ob.data.materials.clear()
    bpy.ops.export_scene.gltf(filepath=os.path.abspath(f'out/{name}.glb'), export_format='GLB', use_selection=True,
                              export_yup=True, export_apply=True, export_materials='NONE', export_normals=True,
                              export_texcoords=True, export_attributes=False, export_extras=False)
    counts = np.bincount(cls.ravel(), minlength=len(c['classes'])) / cls.size
    print('GEAR', json.dumps({'id': name, 'before': before, 'after': after, 'verts': len(ob.data.vertices),
                              'classes': {k['name']: round(float(f), 3) for k, f in zip(c['classes'], counts)}}), flush=True)


# 商店物品图：原件高模加全尺寸贴图，Principled 按类别给金属度、粗糙度、清漆和自发光，棚拍环境光，透明底。
# 手环轴竖直、装饰面朝镜头、镜头略俯（和现有 band-*.webp 一样的三分之四俯视）；手表表盘正对镜头、表带往后绕。
def shot(name):
    c = CONF[name]
    ob = load(name)
    img = texture(ob)
    size = 2048
    rgb = pixels(img, size)
    cls = classify(rgb, c['classes'])
    alloy = c['alloy']
    def plane(values, tag):
        arr = np.asarray(values, np.float32)[cls]
        im = bpy.data.images.new(f'{name}-{tag}', size, size, alpha=False, float_buffer=True)
        im.colorspace_settings.name = 'Non-Color'
        im.pixels.foreach_set(np.dstack([arr, arr, arr, np.ones(cls.shape)]).astype(np.float32).ravel())
        im.pack()
        return im
    tint = np.asarray([a['tint'] for a in alloy], np.float32)[cls]
    base = bpy.data.images.new(f'{name}-base', size, size, alpha=False)
    base.pixels.foreach_set(np.dstack([np.clip(rgb * tint, 0, 1), np.ones(cls.shape)]).astype(np.float32).ravel())
    base.pack()
    # 棚拍环境大半是暗的，镜面金属照出来发黑：金属略带漫反射、略毛一点，读得出金色和银色。
    look = [dict(a, metal=a['metal'] * .8, rough=max(a['rough'], .34) if a['metal'] else a['rough']) for a in alloy]
    maps = {k: plane([a[k] for a in look], k) for k in ('metal', 'rough', 'coat', 'glow')}
    mat = bpy.data.materials.new('gear')
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
    def node(im):
        t = nt.nodes.new('ShaderNodeTexImage')
        t.image = im
        return t
    bt = node(base)
    nt.links.new(bt.outputs['Color'], bsdf.inputs['Base Color'])
    nt.links.new(node(maps['metal']).outputs['Color'], bsdf.inputs['Metallic'])
    rough = nt.nodes.new('ShaderNodeMath'); rough.operation = 'MULTIPLY'; rough.inputs[1].default_value = 1.0
    nt.links.new(node(maps['rough']).outputs['Color'], rough.inputs[0])
    nt.links.new(rough.outputs[0], bsdf.inputs['Roughness'])
    nt.links.new(node(maps['coat']).outputs['Color'], bsdf.inputs['Coat Weight'])
    bsdf.inputs['Coat Roughness'].default_value = .04
    nt.links.new(bt.outputs['Color'], bsdf.inputs['Emission Color'])
    glow = nt.nodes.new('ShaderNodeMath'); glow.operation = 'MULTIPLY'; glow.inputs[1].default_value = 2.0
    nt.links.new(node(maps['glow']).outputs['Color'], glow.inputs[0])
    nt.links.new(glow.outputs[0], bsdf.inputs['Emission Strength'])
    ob.data.materials.clear()
    ob.data.materials.append(mat)
    for p in ob.data.polygons:
        p.use_smooth = True

    studio(name, ob, c)


def crafted(name):
    """Render the same geometry and material table that ship in the game."""
    c = CONF[name]
    ob = load(name)
    ob.data.materials.clear()
    for entry in c['palette']:
        paint = c['alloy'][entry['kind']]
        rgb = tuple((k / 255) ** 2.2 for k in bytes.fromhex(entry['color'])) + (1.,)
        mat = bpy.data.materials.new(entry['color'])
        mat.use_nodes = True
        node = next(n for n in mat.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
        args = node.inputs
        args['Base Color'].default_value = rgb
        args['Metallic'].default_value = paint['metal'] * .85
        args['Roughness'].default_value = max(paint['rough'], .29) if paint['metal'] else paint['rough']
        args['Coat Weight'].default_value = paint['coat']
        args['Coat Roughness'].default_value = .075
        args['Emission Color'].default_value = rgb
        args['Emission Strength'].default_value = paint['glow']
        ob.data.materials.append(mat)
    uv = ob.data.uv_layers.active.data
    for face in ob.data.polygons:
        u, v = uv[face.loop_start].uv
        face.material_index = int(4 * u) + 4 * int(4 * (1 - v))
        face.use_smooth = True
    studio(name, ob, c)


def studio(name, ob, c):
    s = bpy.context.scene
    s.render.engine = 'CYCLES'
    device = os.environ.get('H5_BLENDER_DEVICE', 'CPU')
    if device in ('HIP', 'OPTIX', 'CUDA', 'METAL'):
        prefs = bpy.context.preferences.addons['cycles'].preferences
        prefs.compute_device_type = device
        prefs.get_devices()
        for d in prefs.devices:
            d.use = d.type == device
        s.cycles.device = 'GPU'
    s.cycles.samples = 128 if mode == 'crafted' else 256
    s.cycles.use_denoising = True
    s.render.resolution_x = s.render.resolution_y = 1024
    s.render.film_transparent = True
    s.view_settings.view_transform = 'AgX'
    s.view_settings.look = 'AgX - Medium High Contrast'
    w = bpy.data.worlds.new('w'); s.world = w; w.use_nodes = True
    env = w.node_tree.nodes.new('ShaderNodeTexEnvironment')
    env.image = bpy.data.images.load(os.path.join(bpy.utils.system_resource('DATAFILES'), 'studiolights', 'world', 'studio.exr'))
    bg = w.node_tree.nodes['Background']
    bg.inputs[1].default_value = 1.8
    w.node_tree.links.new(env.outputs['Color'], bg.inputs['Color'])
    # 主光：左上方的柔光箱，金属上留一道亮边。
    key = bpy.data.objects.new('key', bpy.data.lights.new('key', 'AREA'))
    key.data.energy = 90; key.data.size = 1.2
    key.location = (-1.6, -1.4, 2.2)
    key.rotation_euler = (key.location * -1).to_track_quat('-Z', 'Y').to_euler()
    s.collection.objects.link(key)

    # 姿态：Blender 里环的轴是 y，装饰面朝 +x。
    watch = c['slot'] == 'watch'
    ob.rotation_mode = 'XYZ'
    if watch:
        # 表盘朝 -y（镜头），轴左右走向（x）。
        ob.rotation_euler = (0, 0, -math.pi / 2)
    else:
        # 轴竖直（z），装饰面朝镜头（-y）。
        ob.rotation_euler = (math.pi / 2, 0, -math.pi / 2)
    bpy.context.view_layer.update()
    from mathutils import Vector
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
    s.collection.objects.link(cam)
    s.camera = cam
    cam.data.type = 'ORTHO'
    el = math.radians(14 if watch else 30)
    az = math.radians(-18 if watch else -8)
    cam.location = Vector((6 * math.cos(el) * math.sin(az), -6 * math.cos(el) * math.cos(az), 6 * math.sin(el)))
    cam.rotation_euler = (-cam.location).to_track_quat('-Z', 'Y').to_euler()
    bpy.context.view_layer.update()
    # 取景：按镜头平面上的投影包围盒居中，主体占画面 86%。
    rot = cam.matrix_world.to_3x3()
    right, up = rot.col[0], rot.col[1]
    pts = [ob.matrix_world @ v.co for v in ob.data.vertices]
    xs = [p.dot(right) for p in pts]; ys = [p.dot(up) for p in pts]
    cx, cy = (max(xs) + min(xs)) / 2, (max(ys) + min(ys)) / 2
    cam.data.ortho_scale = max(max(xs) - min(xs), max(ys) - min(ys)) / .86
    cam.location += right * (cx - cam.location.dot(right)) + up * (cy - cam.location.dot(up))
    s.render.filepath = os.path.abspath(f'out/{name}-shot.png')
    bpy.ops.render.render(write_still=True)
    print('SHOT', name, flush=True)


for n in ids:
    {'prep': prep, 'shot': shot, 'crafted': crafted}[mode](n)
