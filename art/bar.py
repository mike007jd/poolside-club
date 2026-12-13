"""海风咖啡吧的空杯、调制层与成品，以同一个正交机位拍摄。

h5-blender --input art/bar.py --output out/bar -- -b --factory-startup --python-exit-code 1 -P art/bar.py -- out/bar 768 112
"""
import math
import os
import random
import sys
from math import cos, sin, pi, tau
from pathlib import Path

import bpy
from mathutils import Vector

args = sys.argv[sys.argv.index('--') + 1:]
folder = Path(args[0]).resolve()
folder.mkdir(parents=True, exist_ok=True)
size, samples = map(int, args[1:3])


def rgb(value):
    return tuple(((value >> j & 255) / 255) ** 2.2 for j in (16, 8, 0)) + (1,)


def material(name, color, rough=.32, transmission=0., ior=1.46, coat=.11):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes.get('Principled BSDF')
    b.inputs['Base Color'].default_value = rgb(color)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Transmission Weight'].default_value = transmission
    b.inputs['IOR'].default_value = ior
    b.inputs['Coat Weight'].default_value = coat
    return m


def ombre(name, colors, transmission, swirl=.2):
    m = material(name, colors[0][1], .156, transmission, 1.331, .24)
    n, link = m.node_tree.nodes, m.node_tree.links.new
    xyz = n.new('ShaderNodeTexCoord')
    split = n.new('ShaderNodeSeparateXYZ')
    link(xyz.outputs['Generated'], split.inputs[0])
    noise = n.new('ShaderNodeTexNoise')
    link(xyz.outputs['Generated'], noise.inputs['Vector'])
    noise.inputs['Scale'].default_value = 6.1
    noise.inputs['Detail'].default_value = 5
    noise.inputs['Distortion'].default_value = 1.6
    offset = n.new('ShaderNodeMath')
    offset.operation = 'MULTIPLY_ADD'
    offset.inputs[1].default_value = swirl
    offset.inputs[2].default_value = -.5 * swirl
    link(noise.outputs[0], offset.inputs[0])
    add = n.new('ShaderNodeMath')
    add.operation = 'ADD'
    link(offset.outputs[0], add.inputs[0])
    link(split.outputs['Z'], add.inputs[1])
    ramp = n.new('ShaderNodeValToRGB')
    link(add.outputs[0], ramp.inputs[0])
    ramp.color_ramp.elements.remove(ramp.color_ramp.elements[1])
    for j, (z, c) in enumerate(colors):
        elem = ramp.color_ramp.elements.new(z) if j else ramp.color_ramp.elements[0]
        elem.position, elem.color = z, rgb(c)
    b = n.get('Principled BSDF')
    link(ramp.outputs[0], b.inputs['Base Color'])
    if transmission > .15:
        link(ramp.outputs[0], b.inputs['Emission Color'])
        b.inputs['Emission Strength'].default_value = .17
    return m


def use(ob, mat, smooth=True):
    ob.data.materials.append(mat)
    if smooth:
        for p in ob.data.polygons:
            p.use_smooth = True
    return ob


def surface(name, mat, cols, rows, at, closed=False, smooth=True):
    nx = cols if closed else cols + 1
    vertices, faces = [], []
    for j in range(rows + 1):
        for i in range(nx):
            vertices.append(at(i/cols, j/rows, i, j))
            if j and i < cols:
                lo = (j-1)*nx
                a, b = lo+i, lo+(i+1) % nx
                faces.append((a, b, b+nx, a+nx))
    data = bpy.data.meshes.new(name)
    data.from_pydata(vertices, [], faces)
    data.update()
    ob = bpy.data.objects.new(name, data)
    bpy.context.collection.objects.link(ob)
    return use(ob, mat, smooth)


def lathe(name, mat, profile, sides=112):
    def pos(u, v, i, j):
        r, h = profile[j]
        return (r*cos(tau*u), r*sin(tau*u), h)
    return surface(name, mat, sides, len(profile)-1, pos, True)


def sphere(mat, loc, scale, seg=16):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=seg, ring_count=seg//2, location=loc)
    ob = bpy.context.object
    ob.scale = scale
    return use(ob, mat)


def rod(mat, a, b, radius, sides=14):
    axis = Vector(b)-Vector(a)
    bpy.ops.mesh.primitive_cylinder_add(vertices=sides, radius=radius, depth=axis.length, location=Vector(a)+axis*.5)
    ob = bpy.context.object
    ob.rotation_euler = axis.to_track_quat('Z', 'Y').to_euler()
    return use(ob, mat, False)


def ice_cubes(r, mat, filled):
    for j in range(8):
        a = 2.51*j
        h = (1.72 if filled else .42)+(j//2)*.244
        radius = .28 if j % 2 else .32
        bpy.ops.mesh.primitive_cube_add(size=1, location=(radius*cos(a), radius*sin(a), h+r.uniform(-.11, .11)))
        ob = bpy.context.object
        ob.scale = (r.uniform(.37, .51), r.uniform(.35, .46), r.uniform(.28, .43))
        ob.rotation_euler = (r.uniform(-.55, .48), r.uniform(-.25, .24), a*1.1)
        bevel = ob.modifiers.new('Tumbled edges', 'BEVEL')
        bevel.width, bevel.segments = .155, 5
        use(ob, mat)


def beads(mat, outside=True):
    # One combined mesh for a constellation of droplets or tiny rising bubbles.
    r = random.Random(857 if outside else 2883)
    points = []
    for j in range(230 if outside else 340):
        z = r.uniform(.27, 2.48 if outside else 2.2)
        a = r.uniform(-3.16, .08)
        radius = .61+(z-.13)*.052
        size = (.005+.026*r.random()**3) if outside else (.003+.014*r.random()**2)
        radius += -.001 if outside else -r.uniform(.076, .29)
        points.append((radius*cos(a), radius*sin(a), z, size))
    def pos(u, v, i, j):
        x, y, z, size = points[j//6]
        a, t = tau*u, pi*((j % 6)/5-.5)
        return (x+size*cos(a)*cos(t), y+size*sin(a)*cos(t), z+size*sin(t)*(1.32 if outside else 1))
    ob = surface('Condensation' if outside else 'Fizz', mat, 9, len(points)*6-1, pos, True)
    # Disconnect consecutive beads at the poles.
    import bmesh
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    links = [face for face in bm.faces if min(v.index for v in face.verts)//9 % 6 == 5]
    bmesh.ops.delete(bm, geom=links, context='FACES_ONLY')
    bm.to_mesh(ob.data)
    bm.free()


def stem(base, tip, width, green, vein):
    start, end = Vector(base), Vector(tip)
    d = end-start
    side = d.cross(Vector((.14, -.65, .66))).normalized()
    def leaf(x, v):
        serration = .92+.08*cos(28*pi*v)
        a = (sin(pi*v)**.76)*width*x*serration
        return start+d*v+side*a+Vector((.021*sin(v*6.), .02*abs(x), .176*sin(v*pi)-abs(a)*.31))
    surface('Fresh mint', green, 6, 48, lambda u,v,i,j: leaf(2*u-1, v))
    for j in range(10):
        rod(vein, leaf(0,j/10), leaf(0,(j+1)/10), .005)
    for side_sign in (-1,1):
        for j in range(1,6):
            rod(vein,leaf(0,j*.121),leaf(.82*side_sign,j*.121+.13),.002)


def citrus(orange):
    rind = material('Peel', 0xf5680c if orange else 0x6b9b13, .49)
    pith = material('Pith', 0xffefd3 if orange else 0xeef6c7, .5)
    flesh = [material('Juice', c, .26, .12, 1.34) for c in
             ([0xff8614,0xf47208,0xfa9811] if orange else [0xd6de43,0xc6d32e,0xe2e245])]
    center = Vector((-.56,-.206,2.67))
    normal = Vector((-.29,-1,.34)).normalized()
    ex = normal.cross(Vector((0,0,1))).normalized()
    ey = normal.cross(ex)
    def slice_point(radius, a, h):
        return center+(cos(a)*ex+sin(a)*ey)*radius+normal*h
    rod(rind,center-.055*normal,center+.055*normal,.485,80)
    rod(pith,center-.056*normal,center+.056*normal,.457,80)
    r = random.Random(829)
    for j in range(11):
        def point(u,v,i,k):
            angle = tau*(j+.042+u*.916)/11
            return slice_point(.043+.38*v, angle, .061+r.random()*.012)
        surface('Vesicles', flesh[j % 3], 21, 13, point)
        for _ in range(7):
            angle = tau*(j+r.uniform(.11,.9))/11.
            rod(flesh[r.randrange(3)],slice_point(r.uniform(.08,.22),angle,.073),
                slice_point(r.uniform(.25,.41),angle,.071),.007,5)


def straw(color):
    p, d = Vector((.12,.22,1.93)), Vector((.337,.004,1)).normalized()
    a, b = material('Paper', 0xfff9ed, .58), material('Stripe', color, .42)
    for j in range(12):
        rod(a if j%2 else b,p+.131*j*d,p+.131*(j+1)*d,.05)
    rod(material('Straw opening',0x281a16),p+1.572*d,p+1.575*d,.039)


def stage():
    bpy.ops.wm.read_factory_settings(use_empty=True)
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
    s.cycles.samples, s.cycles.max_bounces, s.cycles.transmission_bounces = samples, 14, 12
    s.cycles.use_denoising = True
    s.render.resolution_x = s.render.resolution_y = size
    s.render.resolution_percentage = 100
    s.render.film_transparent = True
    s.cycles.film_transparent_glass = True
    s.cycles.film_transparent_roughness = .072
    s.render.image_settings.file_format = 'PNG'
    s.render.image_settings.color_mode = 'RGBA'
    s.view_settings.view_transform = 'AgX'
    s.view_settings.look = 'AgX - Medium High Contrast'
    w = bpy.data.worlds.new('Window'); s.world = w; w.use_nodes = True
    env = w.node_tree.nodes.new('ShaderNodeTexEnvironment')
    env.image = bpy.data.images.load(os.path.join(bpy.utils.system_resource('DATAFILES'), 'studiolights', 'world', 'studio.exr'))
    bg = w.node_tree.nodes['Background']
    bg.inputs[1].default_value = .8
    w.node_tree.links.new(env.outputs['Color'], bg.inputs['Color'])
    for name, xyz, energy, scale, color in [
        ('Sun', (-3.7,-4.2,6), 370, 3.7, (1.,.91,.78)),
        ('Sea', (2.2,2.6,3.5), 380, 2.2, (.89,.97,1.)),
        ('Window', (-3.7,2.,3.2), 270, 2.8, (1.,.98,.89)),
        ('Rim', (4.7,-1.1,2.5), 164, 2.3, (.95,.98,1.)),
    ]:
        ob = bpy.data.objects.new(name, bpy.data.lights.new(name, 'AREA'))
        ob.data.energy = energy
        ob.data.color = color
        ob.data.shape = 'RECTANGLE'
        ob.data.size, ob.data.size_y = scale*(.21 if name=='Rim' else .47), scale
        ob.location = xyz
        ob.rotation_euler = (Vector((0,0,1.45))-ob.location).to_track_quat('-Z', 'Y').to_euler()
        s.collection.objects.link(ob)
    cam = bpy.data.objects.new('Hero',bpy.data.cameras.new('Camera'))
    s.collection.objects.link(cam)
    s.camera = cam
    cam.data.type,cam.data.ortho_scale='ORTHO',3.84
    focus=Vector((0,0,1.69))
    cam.location=focus+Vector((0,-7.,1.38))
    cam.rotation_euler=(focus-cam.location).to_track_quat('-Z','Y').to_euler()
    return s


RECIPES = {
    'tide':[(0,0x067bcf),(.26,0x0297ed),(.8,0x28e1ed),(1,0xc2fef6)],
    'sun':[(0,0xb71d04),(.24,0xf04d05),(.76,0xffa616),(1,0xffdd67)],
    'latte':[(0,0xfee4b7),(.41,0xe8c492),(.69,0x87441f),(1,0x48220d)],
    'tea':[(0,0xfceacb),(.43,0xd3d57c),(.76,0x64902d),(1,0x375e12)],
}


def shoot(name):
    s=stage()
    glass = material('Hand-blown crystal', 0xfdffff, .032, 1, 1.495, .38)
    ice = material('Ice',0xf2faff,.143,.93,1.37,.19)
    drops = material('Beads of water',0xe6fcff,.043,1.,1.333,.35)
    profile = [(.001,.035),(.52,.035),(.59,.042),(.608,.069),(.61,.13),(.741,2.625),(.739,2.646),
               (.733,2.658),(.712,2.659),(.704,2.652),(.702,2.633),(.57,.236),(.557,.201),(.508,.18),(.001,.18)]
    lathe('Highball',glass,profile,144)
    beads(drops)
    enamel = material('Club mark',0xfff8df,.37)
    for j in range(3):
        def wave(u,v,i,k):
            phi=.59*(u-.5)
            h=1.26+.078*j+.037*sin(tau*u)+(v-.5)*.028
            rad=.61+.05251*(h-.13)+.003
            return (rad*sin(phi),-rad*cos(phi),h)
        surface('Three waves',enamel,32,1,wave)
    empty = name=='empty'
    key = name.removesuffix('_pour')
    ready = name==key and not empty
    if not empty:
        soft = key in ('latte','tea')
        liquid = ombre('Beverage',RECIPES[key],.09 if soft else .5, .66 if soft else .17)
        fill = 2.346 if ready else 2.582
        r = .57+(fill-.236)*.05506
        lathe('Liquid',liquid,[(.001,.181),(.513,.181),(.562,.209),(.573,.24),
             (r,fill-.031),(r,fill+.012),(r-.058,fill),(.001,fill)])
        if ready and soft:
            foam=material('Milk foam',0xf7dfb5,.388,.02,1.33)
            lathe('Foam',foam,[(.001,fill),(.676,fill),(.679,fill+.097),(.63,fill+.118),(.001,fill+.109)])
            rng=random.Random(318)
            for i in range(157):
                a=tau*rng.random()
                dist=.63*math.sqrt(rng.random())
                rr=.007+.026*rng.random()
                sphere(foam,(dist*cos(a),dist*sin(a),fill+.11),(rr,rr,rr*.77),8)
        if not soft:
            beads(material('Bubbles',0xf7ffff,.082,.85,1.0003),False)
    if ready or empty:
        ice_cubes(random.Random(601),ice,not empty)
    if ready:
        straw({'latte':0x733713,'tea':0x386143,'tide':0x049cb3,'sun':0xf75521}[key])
        if key=='latte':
            cocoa=material('Cocoa',0x763314,.52)
            rng=random.Random(73)
            for _ in range(90):
                a=rng.random()*tau
                r=.41*rng.random()
                sphere(cocoa,(r*cos(a),r*sin(a),2.461),(.018,.018,.011),8)
        else:
            if key!='tea':citrus(key=='sun')
            leaf=material('Basil',0x639825,.37)
            vein=material('Vein',0xa2bf48,.39)
            anchor=(-.154,.105,2.353)
            for tip,width in [((.31,.08,2.87),.186),((-.45,.042,3.07),.16),((-.155,-.395,2.858),.149)]:
                stem(anchor,tip,width,leaf,vein)
    s.render.filepath=str(folder/(name+'.png'))
    bpy.ops.render.render(write_still=True)
    print('SHOT',name,flush=True)


for shot in args[3:] or ['empty',*RECIPES,*(k+'_pour' for k in RECIPES)]:
    shoot(shot)
