"""腕饰资产：Tripo 原件（gear-tripo/raw/<id>.glb，单网格、内嵌 4096 底色贴图、去光）与原创几何母版
拓扑优化、缩贴图、分材质，再渲染商店物品图。参数都在 art/gear.json（tris 目标三角数、texture 贴图边长、classes 分材质规则）。

用 h5-blender 在 gmk 上跑（输入输出都要是工作目录下的相对路径，工作目录里放 raw/、gear.py、gear.json）：
  BLENDER_HOST=gmk h5-blender --input raw/<id>.glb --input gear.py --input gear.json --output out/<id>.glb --output out/<id>.png \
    -- -b --factory-startup -P gear.py -- prep <id> ...
  ... -- -b --factory-startup -P gear.py -- optimize <id> ... （直接优化 raw/<id>.glb 几何拓扑，保留 wrapVertices 分区与材质表 UV）
  ... -- -b --factory-startup -P gear.py -- shot <id> ...     （出 out/<id>-shot.png，透明底）

拓扑优化管线（prep 与 optimize 共用）：
- Tripo 纹理件：焊接重合顶点并清理非流形/重复面（0 non-manifold）→ UV/非仿射边界定界共面溶解（Planar Dissolve）+
  共面角度美化（beautify_fill）→ 曲率/材质边界/表圈细节/表带纹理/腕部内圈加权 QEM Collapse → 轻度共面收尾 →
  分材质折痕平滑（胶带/皮带保平滑、金属表壳保硬棱）+ 按面积加权法线（保证零翻转法线）→ 贪心条带序重排（优化 pack.cjs 差分压缩）。
- 原创参数化网格件（atelier）：严格按 fit.wrapVertices 拆分表带/表壳独立优化 → 还原每个参数化 (R×C) 曲面片 →
  按几何曲率做 Catmull-Rom 结构化重采样（平坦共线行直接塌缩如 deep_weave 9×5→9×2、圆环表带保 48 均分经线不退化贴合、
  表壳/表圈/表盘 32 段、微刻度/指针/液晶块 100% 保留）→ 保持扫描线顶点与索引局部性，确保 pack.cjs 体积显著下降且 0 非流形/0 翻转。
- 写出零节点变换、单网格单原语、Uint16 索引的精简 GLB，保证 wrapVertices 顶点顺序（表带在前、表壳在后）精确不乱序。"""
import bpy
import bmesh
import sys
import os
import json
import math
import struct
from collections import deque
import numpy as np

args = sys.argv[sys.argv.index('--') + 1:]
mode, ids = args[0], args[1:]
CONF = json.load(open('gear.json'))
os.makedirs('out', exist_ok=True)


# ---------- Direct GLB 2.0 I/O ----------

_COMP = {5126: np.float32, 5125: np.uint32, 5123: np.uint16}
_COUNT = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3}


def read_glb(path):
    with open(path, 'rb') as f:
        data = f.read()
    jlen = struct.unpack_from('<I', data, 12)[0]
    doc = json.loads(data[20:20 + jlen].decode('utf-8'))
    boff = 28 + jlen

    def acc(i):
        a = doc['accessors'][i]
        bv = doc['bufferViews'][a['bufferView']]
        dt, n = _COMP[a['componentType']], _COUNT[a['type']]
        off = boff + bv.get('byteOffset', 0) + a.get('byteOffset', 0)
        arr = np.frombuffer(data, dtype=dt, count=a['count'] * n, offset=off).copy()
        return arr.reshape(a['count'], n) if n > 1 else arr

    p = doc['meshes'][0]['primitives'][0]
    return (
        acc(p['attributes']['POSITION']).astype(np.float32),
        acc(p['attributes']['NORMAL']).astype(np.float32),
        acc(p['attributes']['TEXCOORD_0']).astype(np.float32),
        acc(p['indices']).astype(np.uint32).reshape(-1, 3),
    )


def write_glb(path, pos, nrm, uv, idx):
    pos = np.ascontiguousarray(pos, dtype=np.float32)
    nrm = np.ascontiguousarray(nrm, dtype=np.float32)
    uv = np.ascontiguousarray(uv, dtype=np.float32)
    idx_flat = idx.reshape(-1)
    idx_arr, idx_comp = (
        (np.ascontiguousarray(idx_flat, dtype=np.uint16), 5123)
        if len(pos) <= 65535 else
        (np.ascontiguousarray(idx_flat, dtype=np.uint32), 5125)
    )
    parts, bvs, accs, offset = [], [], [], 0
    for arr, typ, comp, target, is_pos in (
        (pos, 'VEC3', 5126, 34962, True),
        (nrm, 'VEC3', 5126, 34962, False),
        (uv, 'VEC2', 5126, 34962, False),
        (idx_arr, 'SCALAR', idx_comp, 34963, False),
    ):
        raw = arr.tobytes()
        bvs.append({'buffer': 0, 'byteOffset': offset, 'byteLength': len(raw), 'target': target})
        a = {'bufferView': len(bvs) - 1, 'componentType': comp, 'count': len(arr), 'type': typ}
        if is_pos and len(arr):
            a['min'] = [float(x) for x in arr.min(axis=0)]
            a['max'] = [float(x) for x in arr.max(axis=0)]
        accs.append(a)
        pad = (-len(raw)) % 4
        parts.append(raw + b'\x00' * pad)
        offset += len(raw) + pad
    doc = {
        'asset': {'version': '2.0', 'generator': 'Poolside Club Gear Optimizer'},
        'scene': 0, 'scenes': [{'nodes': [0]}], 'nodes': [{'mesh': 0}],
        'meshes': [{'primitives': [{'attributes': {'POSITION': 0, 'NORMAL': 1, 'TEXCOORD_0': 2}, 'indices': 3}]}],
        'buffers': [{'byteLength': offset}], 'bufferViews': bvs, 'accessors': accs,
    }
    jb = json.dumps(doc, separators=(',', ':')).encode('utf-8')
    jc = jb + b' ' * ((-len(jb)) % 4)
    bc = b''.join(parts)
    with open(path, 'wb') as f:
        f.write(struct.pack('<4sIII4s', b'glTF', 2, 28 + len(jc) + len(bc), len(jc), b'JSON')
                + jc + struct.pack('<I4s', len(bc), b'BIN\x00') + bc)


def split_by_wrap(pos, nrm, uv, idx, wrap_v):
    m0, m1 = np.all(idx < wrap_v, axis=1), np.all(idx >= wrap_v, axis=1)
    assert int(np.sum(m0) + np.sum(m1)) == len(idx), 'Triangles cross wrapVertices boundary'

    def compact(mask):
        t = idx[mask]
        used, inv = np.unique(t, return_inverse=True)
        return pos[used], nrm[used], uv[used], inv.reshape(-1, 3).astype(np.uint32)

    return compact(m0), compact(m1)


def _snap_normals(nrm):
    n = nrm.copy()
    n[np.abs(n) < 2e-4] = 0.0
    return np.divide(n, np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-8)).astype(np.float32)


# ---------- Structured Parametric Grid Optimizer (Atelier GLBs) ----------

def _interp_axis(arr, new_n, periodic=False, cubic=True):
    n = arr.shape[0]
    if new_n == n:
        return arr.copy()
    if periodic:
        ts = np.arange(new_n, dtype=np.float64) * (n / float(new_n))
        i1 = np.floor(ts).astype(np.int64) % n
        f = (ts - np.floor(ts))[:, None, None] if arr.ndim == 3 else (ts - np.floor(ts))[:, None]
        if not cubic or n < 4:
            return (1.0 - f) * arr[i1] + f * arr[(i1 + 1) % n]
        p0, p1, p2, p3 = arr[(i1 - 1) % n], arr[i1], arr[(i1 + 1) % n], arr[(i1 + 2) % n]
        f2, f3 = f * f, f * f * f
        return 0.5 * ((2 * p1) + (-p0 + p2) * f + (2 * p0 - 5 * p1 + 4 * p2 - p3) * f2 + (-p0 + 3 * p1 - 3 * p2 + p3) * f3)
    ts = np.linspace(0.0, n - 1.0, new_n, dtype=np.float64)
    i1 = np.minimum(np.floor(ts).astype(np.int64), n - 2)
    f = (ts - i1)[:, None, None] if arr.ndim == 3 else (ts - i1)[:, None]
    if not cubic or n < 4:
        return (1.0 - f) * arr[i1] + f * arr[i1 + 1]
    p0, p1, p2, p3 = arr[np.maximum(i1 - 1, 0)], arr[i1], arr[np.minimum(i1 + 1, n - 1)], arr[np.minimum(i1 + 2, n - 1)]
    f2, f3 = f * f, f * f * f
    return 0.5 * ((2 * p1) + (-p0 + p2) * f + (2 * p0 - 5 * p1 + 4 * p2 - p3) * f2 + (-p0 + 3 * p1 - 3 * p2 + p3) * f3)


def _detect_grid(pos, nrm, uv, ts, vmin, vmax):
    nv = vmax - vmin + 1
    if nv < 4:
        return None
    strides = {}
    for a, b, c in ts:
        a, b, c = int(a), int(b), int(c)
        if b == a + 1 and c > b:
            strides[c - a] = strides.get(c - a, 0) + 1
        elif c > a and b > a and (b - a) > 1 and (c - a) == (b - a) - 1:
            strides[b - a] = strides.get(b - a, 0) + 1
        elif b < a and c > a and (a - b) == (c - a) - 1:
            strides[c - a] = strides.get(c - a, 0) + 1
    if not strides:
        return None
    cols = max(strides, key=strides.get)
    if cols < 2 or nv % cols != 0 or nv // cols < 2:
        return None
    rows = nv // cols
    wrap = any(((int(a) - vmin) % cols == cols - 1 and (int(b) - vmin) % cols == 0) for a, b, c in ts)
    return (rows, cols, wrap,
            pos[vmin:vmax + 1].reshape(rows, cols, 3).astype(np.float64),
            nrm[vmin:vmax + 1].reshape(rows, cols, 3).astype(np.float64),
            uv[vmin:vmax + 1].reshape(rows, cols, 2).astype(np.float64))


def _emit_grid(p_g, n_g, u_g, wrap):
    R, C = p_g.shape[0], p_g.shape[1]
    pos = p_g.reshape(-1, 3).astype(np.float32)
    nrm = _snap_normals(n_g.reshape(-1, 3).astype(np.float32))
    uv = u_g.reshape(-1, 2).astype(np.float32)
    tris = []
    for j in range(R - 1):
        r0, r1 = j * C, (j + 1) * C
        for i in range(C if wrap else C - 1):
            inext = (i + 1) % C
            a, b, d, e = r0 + i, r0 + inext, r1 + i, r1 + inext
            for t0, t1, t2 in ((a, b, d), (b, e, d)):
                if np.linalg.norm(np.cross(pos[t1] - pos[t0], pos[t2] - pos[t0])) > 1e-11:
                    tris.append((t0, t1, t2))
    if not tris:
        return np.zeros((0, 3), np.float32), np.zeros((0, 3), np.float32), np.zeros((0, 2), np.float32), np.zeros((0, 3), np.uint32)
    idx = np.array(tris, dtype=np.uint32)
    used, inv = np.unique(idx, return_inverse=True)
    if len(used) < len(pos):
        pos, nrm, uv = pos[used], nrm[used], uv[used]
        idx = inv.reshape(-1, 3).astype(np.uint32)
    return pos, nrm, uv, idx


def _choose_grid_dims(p_g, u_g, part_diag):
    R, C = p_g.shape[0], p_g.shape[1]
    if R <= 2 and C <= 2:
        return R, C
    new_R, new_C = R, C
    if R >= 3:
        t_r = np.linspace(0.0, 1.0, R)[:, None, None]
        if float(np.linalg.norm(p_g - ((1.0 - t_r) * p_g[0:1] + t_r * p_g[-1:]), axis=-1).max()) < part_diag * 5e-4:
            new_R = 2
    if float(np.abs(u_g - u_g[0, 0]).max()) > 1e-4:
        return new_R, new_C

    rows_closed = bool(R >= 4 and float(np.linalg.norm(p_g[0] - p_g[-1], axis=-1).max()) < part_diag * 2e-4)
    is_pearl = bool(R >= 5 and float(np.linalg.norm(p_g[0] - p_g[0, 0], axis=-1).max()) < part_diag * 5e-4
                    and float(np.linalg.norm(p_g[-1] - p_g[-1, 0], axis=-1).max()) < part_diag * 5e-4)
    if is_pearl:
        if C >= 32 and R >= 16:
            return 11, 18
        if C >= 40 and R >= 10:
            return 9, 24
        if C >= 16 and R >= 9:
            return 7, 12
        if C >= 12 and R >= 8:
            return 6, 8
        if C >= 10 and R >= 6:
            return 5, 8
        if C >= 8 and R >= 6:
            return 5, 6
        if C >= 7 and R >= 5:
            return 4, 5
        return new_R, new_C

    abins = np.zeros(24, dtype=bool)
    for a in np.arctan2(p_g[:, :, 1].ravel(), p_g[:, :, 0].ravel()):
        abins[int(((a / (2 * math.pi)) % 1.0) * 24) % 24] = True
    is_ring = int(np.sum(abins)) >= 20
    r_min = float(np.hypot(p_g[:, :, 0], p_g[:, :, 1]).min())

    if is_ring:
        if R == 2:
            return 2, 48 if C >= 54 else C
        if rows_closed:
            if C >= 250:
                return min(R, 5), 128
            if C >= 160:
                return 6, 88
            if C >= 130:
                return max(5, R - 1), (96 if R >= 7 else 72)
            if C >= 100:
                return 6, 56
            if C >= 84:
                return 5, 48
            if C >= 68:
                return 6, 40
            if C >= 52:
                return (6 if R >= 8 else max(5, R - 1)), (44 if (r_min < part_diag * 0.45 and C == 56) else 36)
            return new_R, new_C

    if R == 2:
        return 2, (32 if C >= 44 else 16 if C >= 22 else 14 if C >= 18 else 12 if C >= 14 else C)
    if rows_closed:
        if C >= 56 and R >= 9:
            return 7, 36
        if C >= 56:
            return 5, 32
        if C >= 10 and R >= 7:
            return 5, 8
        return new_R, new_C
    if C >= 50 and R >= 7:
        return 6, 37
    if C == 6 and R >= 9:
        return 7, 5
    if C >= 8 and R >= 6:
        return 5, 5
    if C >= 5 and R >= 4:
        return 3, 4
    return new_R, new_C


def optimize_atelier_part(pos, nrm, uv, idx):
    part_diag = float(np.linalg.norm(pos.max(axis=0) - pos.min(axis=0))) or 1.0
    parent = list(range(len(pos)))

    def find(x):
        while parent[x] != x:
            parent[x] = parent[parent[x]]
            x = parent[x]
        return x

    for a, b, c in idx:
        ra, rb, rc = find(int(a)), find(int(b)), find(int(c))
        if ra != rb:
            parent[rb] = ra
        if ra != rc:
            parent[rc] = ra

    groups, order = {}, []
    for ti, (a, _, _) in enumerate(idx):
        r = find(int(a))
        if r not in groups:
            groups[r] = []
            order.append(r)
        groups[r].append(ti)

    out_p, out_n, out_u, out_i, v_off = [], [], [], [], 0
    for r in order:
        ts = idx[groups[r]]
        ginfo = _detect_grid(pos, nrm, uv, ts, int(ts.min()), int(ts.max()))
        if ginfo is None:
            used, inv = np.unique(ts, return_inverse=True)
            gp, gn, gu, gi = pos[used].astype(np.float32), _snap_normals(nrm[used].astype(np.float32)), uv[used].astype(np.float32), inv.reshape(-1, 3).astype(np.uint32)
        else:
            R, C, wrap, p_g, n_g, u_g = ginfo
            new_R, new_C = _choose_grid_dims(p_g, u_g, part_diag)
            if new_R == R and new_C == C:
                used, inv = np.unique(ts, return_inverse=True)
                gp, gn, gu, gi = pos[used].astype(np.float32), _snap_normals(nrm[used].astype(np.float32)), uv[used].astype(np.float32), inv.reshape(-1, 3).astype(np.uint32)
            else:
                rows_closed = bool(R >= 4 and float(np.linalg.norm(p_g[0] - p_g[-1], axis=-1).max()) < part_diag * 2e-4)
                is_tex = bool(float(np.abs(u_g - u_g[0, 0]).max()) > 1e-4)
                p1 = np.transpose(_interp_axis(np.transpose(p_g, (1, 0, 2)), new_C, periodic=wrap, cubic=True), (1, 0, 2))
                n1 = np.transpose(_interp_axis(np.transpose(n_g, (1, 0, 2)), new_C, periodic=wrap, cubic=True), (1, 0, 2))
                u1 = (np.transpose(_interp_axis(np.transpose(u_g, (1, 0, 2)), new_C, periodic=wrap, cubic=False), (1, 0, 2))
                      if is_tex else np.broadcast_to(u_g[0:1, 0:1], (R, new_C, 2)).copy())
                if rows_closed and new_R != R:
                    p2o = _interp_axis(p1[:-1], new_R - 1, periodic=True, cubic=True)
                    n2o = _interp_axis(n1[:-1], new_R - 1, periodic=True, cubic=True)
                    p2, n2 = np.concatenate([p2o, p2o[0:1]], axis=0), np.concatenate([n2o, n2o[0:1]], axis=0)
                    u2 = np.broadcast_to(u1[0:1, 0:1], (new_R, new_C, 2)).copy() if not is_tex else _interp_axis(u1, new_R, periodic=False, cubic=False)
                else:
                    p2 = _interp_axis(p1, new_R, periodic=False, cubic=(new_R > 2))
                    n2 = _interp_axis(n1, new_R, periodic=False, cubic=(new_R > 2))
                    u2 = _interp_axis(u1, new_R, periodic=False, cubic=False) if is_tex else np.broadcast_to(u1[0:1, 0:1], (new_R, new_C, 2)).copy()
                gp, gn, gu, gi = _emit_grid(p2, n2, u2, wrap)
        if len(gi):
            out_p.append(gp); out_n.append(gn); out_u.append(gu); out_i.append(gi + v_off)
            v_off += len(gp)
    return np.vstack(out_p), np.vstack(out_n), np.vstack(out_u), np.vstack(out_i)


# ---------- Tripo Textured Mesh Optimizer ----------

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


def _clean_non_manifold_bm(bm):
    seen, dups = {}, []
    for f in bm.faces:
        k = frozenset(v.index for v in f.verts)
        if k in seen:
            dups.append(f)
        else:
            seen[k] = f
    if dups:
        bmesh.ops.delete(bm, geom=dups, context='FACES')
    for _ in range(32):
        nm_edges = [e for e in bm.edges if len(e.link_faces) > 2]
        if not nm_edges:
            break
        to_del = set()
        for e in nm_edges:
            fs = [f for f in e.link_faces if f not in to_del]
            if len(fs) <= 2:
                continue
            fs.sort(key=lambda f: (-sum(1 for fe in f.edges if len(fe.link_faces) == 1),
                                   -sum(1 for fe in f.edges if len(fe.link_faces) > 2), f.calc_area()), reverse=True)
            to_del.update(fs[2:])
        if not to_del:
            break
        bmesh.ops.delete(bm, geom=list(to_del), context='FACES')
        le = [e for e in bm.edges if not e.link_faces]
        if le:
            bmesh.ops.delete(bm, geom=le, context='EDGES')
        lv = [v for v in bm.verts if not v.link_faces]
        if lv:
            bmesh.ops.delete(bm, geom=lv, context='VERTS')


def _reorder_strip(pos, nrm, uv, idx):
    n_t = len(idx)
    if n_t <= 2:
        return pos, _snap_normals(nrm), uv, idx
    edge_tris, vert_tris = {}, [[] for _ in range(len(pos))]
    for t in range(n_t):
        a, b, c = int(idx[t, 0]), int(idx[t, 1]), int(idx[t, 2])
        vert_tris[a].append(t); vert_tris[b].append(t); vert_tris[c].append(t)
        for u, v in ((a, b), (b, c), (c, a)):
            edge_tris.setdefault((u, v) if u < v else (v, u), []).append(t)
    cents = (pos[idx[:, 0]] + pos[idx[:, 1]] + pos[idx[:, 2]]) / 3.0
    uv_keys = np.round((uv[idx[:, 0]] + uv[idx[:, 1]] + uv[idx[:, 2]]) / 3.0 * 16.0).astype(np.int32)
    az = np.arctan2(cents[:, 1], cents[:, 0])
    seeds = sorted(range(n_t), key=lambda t: (int(uv_keys[t, 0]), int(uv_keys[t, 1]), round(float(az[t]), 2), round(float(cents[t, 2]), 3)))
    vis, order, sp = [False] * n_t, [], 0
    while len(order) < n_t:
        while sp < n_t and vis[seeds[sp]]:
            sp += 1
        if sp >= n_t:
            break
        q = deque([seeds[sp]])
        vis[seeds[sp]] = True
        while q:
            t = q.popleft()
            order.append(t)
            a, b, c = int(idx[t, 0]), int(idx[t, 1]), int(idx[t, 2])
            nbrs = [nt for u, v in ((a, b), (b, c), (c, a)) for nt in edge_tris[(u, v) if u < v else (v, u)] if not vis[nt]]
            if not nbrs:
                nbrs = [nt for u in (a, b, c) for nt in vert_tris[u] if not vis[nt]]
            first = True
            for nt in nbrs:
                if not vis[nt]:
                    vis[nt] = True
                    if first:
                        q.appendleft(nt); first = False
                    else:
                        q.append(nt)
    remap = np.full(len(pos), -1, dtype=np.int32)
    new_v, new_idx = [], np.empty_like(idx)
    for ot, t in enumerate(order):
        for k in range(3):
            vi = int(idx[t, k])
            nv = int(remap[vi])
            if nv == -1:
                nv = len(new_v); remap[vi] = nv; new_v.append(vi)
            new_idx[ot, k] = nv
    oa = np.array(new_v, dtype=np.int32)
    return pos[oa], _snap_normals(nrm[oa]), uv[oa], new_idx


def _mark_tripo_seams(ob, affine_tol=0.30):
    me = ob.data
    bm = bmesh.new(); bm.from_mesh(me)
    uv_l = bm.loops.layers.uv.active

    def jac_of(f):
        ls = f.loops
        if len(ls) < 3:
            return None
        p0, p1, p2 = ls[0].vert.co, ls[1].vert.co, ls[2].vert.co
        uv0, uv1, uv2 = ls[0][uv_l].uv, ls[1][uv_l].uv, ls[2][uv_l].uv
        e1, e2 = p1 - p0, p2 - p0
        n = e1.cross(e2)
        if n.length < 1e-12:
            return None
        n.normalize(); t1 = e1.normalized(); t2 = n.cross(t1)
        x1, y1, x2, y2 = e1.dot(t1), e1.dot(t2), e2.dot(t1), e2.dot(t2)
        det = x1 * y2 - x2 * y1
        if abs(det) < 1e-12:
            return None
        du1, dv1, du2, dv2 = uv1.x - uv0.x, uv1.y - uv0.y, uv2.x - uv0.x, uv2.y - uv0.y
        return (((y2 * du1 - y1 * du2) * t1 + (-x2 * du1 + x1 * du2) * t2) / det,
                ((y2 * dv1 - y1 * dv2) * t1 + (-x2 * dv1 + x1 * dv2) * t2) / det)

    jac = {f.index: jac_of(f) for f in bm.faces}
    for e in bm.edges:
        e.seam = False
        if len(e.link_faces) != 2:
            e.seam = True; continue
        f0, f1 = e.link_faces[0], e.link_faces[1]
        v0, v1 = e.verts[0], e.verts[1]
        u00 = next(l[uv_l].uv for l in f0.loops if l.vert == v0)
        u01 = next(l[uv_l].uv for l in f1.loops if l.vert == v0)
        u10 = next(l[uv_l].uv for l in f0.loops if l.vert == v1)
        u11 = next(l[uv_l].uv for l in f1.loops if l.vert == v1)
        if (u00 - u01).length > 1e-4 or (u10 - u11).length > 1e-4:
            e.seam = True; continue
        j0, j1 = jac.get(f0.index), jac.get(f1.index)
        if j0 and j1:
            denom = max(j0[0].length, j0[1].length, j1[0].length, j1[1].length, 1e-6)
            if max((j0[0] - j1[0]).length, (j0[1] - j1[1]).length) / denom > affine_tol:
                e.seam = True
    bm.to_mesh(me); bm.free()


def _planar_tripo(ob, angle_deg):
    if angle_deg <= 0.0:
        return
    me = ob.data
    bm = bmesh.new(); bm.from_mesh(me)
    bmesh.ops.dissolve_limit(bm, angle_limit=math.radians(angle_deg), use_dissolve_boundaries=False,
                             verts=bm.verts[:], edges=bm.edges[:], delimit={'UV', 'SEAM', 'SHARP'})
    ngons = [f for f in bm.faces if len(f.verts) > 3]
    if ngons:
        bmesh.ops.triangulate(bm, faces=ngons, quad_method='BEAUTY', ngon_method='BEAUTY')
    cop_e = [e for e in bm.edges if len(e.link_faces) == 2 and not e.seam and e.calc_face_angle(0.0) < math.radians(1.5)]
    if cop_e:
        bmesh.ops.beautify_fill(bm, faces=bm.faces[:], edges=cop_e, use_restrict_tag=False, method='ANGLE')
    _clean_non_manifold_bm(bm)
    bm.to_mesh(me); bm.free()


def optimize_tripo_mesh(name, pos, uv, idx, target_tris, cls_map=None, is_watch=False,
                        planar_deg=2.5, post_deg=1.5, crease_deg=52.0, strap_crease_deg=None,
                        vg_factor=0.55, protect_ribs=False):
    reset()
    diag = float(np.linalg.norm(pos.max(axis=0) - pos.min(axis=0))) or 1.0
    me = bpy.data.meshes.new(name)
    ob = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(ob)
    bpy.context.view_layer.objects.active = ob
    ob.select_set(True)

    bm = bmesh.new()
    uv_l = bm.loops.layers.uv.new('UVMap')
    verts = [bm.verts.new((float(p[0]), float(p[1]), float(p[2]))) for p in pos]
    bm.verts.ensure_lookup_table()
    for t in idx:
        i0, i1, i2 = int(t[0]), int(t[1]), int(t[2])
        if i0 == i1 or i1 == i2 or i2 == i0:
            continue
        try:
            f = bm.faces.new((verts[i0], verts[i1], verts[i2]))
        except ValueError:
            continue
        f.loops[0][uv_l].uv = (float(uv[i0, 0]), 1.0 - float(uv[i0, 1]))
        f.loops[1][uv_l].uv = (float(uv[i1, 0]), 1.0 - float(uv[i1, 1]))
        f.loops[2][uv_l].uv = (float(uv[i2, 0]), 1.0 - float(uv[i2, 1]))
    bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=diag * 5e-5)
    bad = [f for f in bm.faces if f.calc_area() < (diag * 1e-7) ** 2]
    if bad:
        bmesh.ops.delete(bm, geom=bad, context='FACES')
    lv = [v for v in bm.verts if not v.link_faces]
    if lv:
        bmesh.ops.delete(bm, geom=lv, context='VERTS')
    _clean_non_manifold_bm(bm)
    bm.to_mesh(me); bm.free()

    _mark_tripo_seams(ob, 0.30)
    _planar_tripo(ob, planar_deg)

    cur_t = tris(ob)
    if cur_t > target_tris:
        bm = bmesh.new(); bm.from_mesh(ob.data); bm.verts.ensure_lookup_table()
        uv_l = bm.loops.layers.uv.active
        mat_bnd = [False] * len(bm.verts)
        vert_cls0 = [False] * len(bm.verts)
        if cls_map is not None:
            h, w = cls_map.shape
            for f in bm.faces:
                cs = set()
                for l in f.loops:
                    cid = int(cls_map[int(np.clip(round(l[uv_l].uv.y * (h - 1)), 0, h - 1)),
                                      int(np.clip(round(l[uv_l].uv.x * (w - 1)), 0, w - 1))])
                    cs.add(cid)
                    if cid == 0:
                        vert_cls0[l.vert.index] = True
                if len(cs) > 1:
                    for l in f.loops:
                        mat_bnd[l.vert.index] = True
        BINS = 60
        bmin = [1e9] * BINS
        rs = [math.hypot(v.co.x, v.co.y) for v in bm.verts]
        angs = [math.atan2(v.co.y, v.co.x) for v in bm.verts]
        for i, r in enumerate(rs):
            b = int(((angs[i] / (2 * math.pi)) % 1.0) * BINS) % BINS
            if r < bmin[b]:
                bmin[b] = r
        rtol = max((max(rs) - min(rs)) * 0.045, 1e-5)
        xs = [v.co.x for v in bm.verts]
        x0, xspan = min(xs), max(max(xs) - min(xs), 1e-6)
        vg = ob.vertex_groups.new(name='collapse')
        for v in bm.verts:
            max_ang = 0.0; has_seam = has_bnd = False
            for e in v.link_edges:
                has_seam |= e.seam
                if len(e.link_faces) < 2:
                    has_bnd = True
                elif len(e.link_faces) == 2:
                    max_ang = max(max_ang, e.calc_face_angle(0.0))
            protect = min(1.0, max_ang / math.radians(28.0)) * 0.80
            if has_bnd:
                protect = max(protect, 0.78)
            if has_seam:
                protect = max(protect, 0.50)
            b = int(((angs[v.index] / (2 * math.pi)) % 1.0) * BINS) % BINS
            if rs[v.index] <= bmin[b] + rtol:
                protect = max(protect, 0.86)
            if mat_bnd[v.index] and max_ang > math.radians(6.0):
                protect = max(protect, 0.85)
            if is_watch and (v.co.x - x0) / xspan > 0.65 and max_ang > math.radians(22.0):
                protect = max(protect, 0.88)
            if protect_ribs and vert_cls0[v.index] and max_ang > math.radians(12.0):
                protect = max(protect, 0.84)
            vg.add([v.index], float(np.clip(1.0 - protect, 0.12, 1.0)), 'REPLACE')
        bm.free()

        m = ob.modifiers.new('dec', 'DECIMATE')
        m.decimate_type = 'COLLAPSE'
        m.ratio = max(0.05, min(1.0, target_tris / cur_t))
        m.use_collapse_triangulate = True
        m.delimit = {'UV', 'SEAM'}
        m.vertex_group = 'collapse'; m.invert_vertex_group = False; m.vertex_group_factor = vg_factor
        bpy.ops.object.modifier_apply(modifier='dec')
        t = ob.modifiers.new('tri', 'TRIANGULATE'); t.quad_method = 'BEAUTY'; t.ngon_method = 'BEAUTY'
        bpy.ops.object.modifier_apply(modifier='tri')
        bm = bmesh.new(); bm.from_mesh(ob.data); _clean_non_manifold_bm(bm); bm.to_mesh(ob.data); bm.free()

    _mark_tripo_seams(ob, 0.30)
    _planar_tripo(ob, post_deg)

    me = ob.data
    for p in me.polygons:
        p.use_smooth = True
    bm = bmesh.new(); bm.from_mesh(me)
    uv_l = bm.loops.layers.uv.active
    face_cls = {}
    c_rad = math.radians(crease_deg)
    s_rad = math.radians(strap_crease_deg if strap_crease_deg is not None else crease_deg)
    if cls_map is not None and strap_crease_deg is not None:
        h, w = cls_map.shape
        for f in bm.faces:
            u = sum(l[uv_l].uv.x for l in f.loops) / len(f.loops)
            v = sum(l[uv_l].uv.y for l in f.loops) / len(f.loops)
            face_cls[f.index] = int(cls_map[int(np.clip(round(v * (h - 1)), 0, h - 1)), int(np.clip(round(u * (w - 1)), 0, w - 1))])
    for e in bm.edges:
        if len(e.link_faces) != 2:
            e.smooth = True; continue
        f0, f1 = e.link_faces[0], e.link_faces[1]
        lim = s_rad if (face_cls.get(f0.index) == 0 and face_cls.get(f1.index) == 0) else c_rad
        e.smooth = (e.calc_face_angle(0.0) <= lim)
    bm.to_mesh(me); bm.free()

    wn = ob.modifiers.new('wn', 'WEIGHTED_NORMAL'); wn.keep_sharp = True; wn.mode = 'FACE_AREA'
    bpy.ops.object.modifier_apply(modifier='wn')

    deps = bpy.context.evaluated_depsgraph_get()
    eob = ob.evaluated_get(deps); eme = eob.to_mesh(); eme.calc_loop_triangles()
    uv_data, cn, verts = eme.uv_layers.active.data, eme.corner_normals, eme.vertices
    u0, u1, v0, v1 = float(uv[:, 0].min()), float(uv[:, 0].max()), float(uv[:, 1].min()), float(uv[:, 1].max())
    vmap, out_p, out_n, out_u, out_i = {}, [], [], [], []
    for tri in eme.loop_triangles:
        ps = [verts[eme.loops[li].vertex_index].co for li in tri.loops]
        fn = (ps[1] - ps[0]).cross(ps[2] - ps[0])
        if fn.length < 1e-12:
            continue
        fnu = fn.normalized()
        ti = []
        for li in tri.loops:
            vi = eme.loops[li].vertex_index; co = verts[vi].co
            n = cn[li].vector; nl = n.length
            nx, ny, nz = (n.x / nl, n.y / nl, n.z / nl) if nl > 1e-8 else (fnu.x, fnu.y, fnu.z)
            if (nx * fnu.x + ny * fnu.y + nz * fnu.z) < 0.05:
                nx, ny, nz = fnu.x, fnu.y, fnu.z
            u = float(np.clip(uv_data[li].uv.x, u0, u1))
            v = float(np.clip(1.0 - uv_data[li].uv.y, v0, v1))
            key = (vi, round(nx, 4), round(ny, 4), round(nz, 4), round(u, 5), round(v, 5))
            iv = vmap.get(key)
            if iv is None:
                iv = len(out_p); vmap[key] = iv
                out_p.append((co.x, co.y, co.z)); out_n.append((nx, ny, nz)); out_u.append((u, v))
            ti.append(iv)
        out_i.append(ti)
    eob.to_mesh_clear()
    return _reorder_strip(np.array(out_p, np.float32), np.array(out_n, np.float32),
                          np.array(out_u, np.float32), np.array(out_i, np.uint32))


PALETTE = np.array([[.2, .2, .2], [1, .8, .1], [.1, .5, 1], [1, .2, .6]], np.float32)


def prep(name):
    c = CONF[name]
    ob = load(name)
    rgb = pixels(texture(ob), c['texture'])
    cls = classify(rgb, c['classes'])
    alpha = (255 - 80 * cls) / 255
    save(name, np.dstack([rgb, alpha]))
    view = PALETTE[cls] * .55 + rgb * .45
    save(name + '-class', np.dstack([view, np.ones(cls.shape)]))

    pos, _, uv, idx = read_glb(f'raw/{name}.glb')
    before = len(idx)
    is_watch = c['slot'] == 'watch'
    o_pos, o_nrm, o_uv, o_idx = optimize_tripo_mesh(
        name, pos, uv, idx, c['tris'], cls_map=cls, is_watch=is_watch,
        planar_deg=c.get('planar', 2.5),
        post_deg=c.get('postPlanar', 1.5),
        crease_deg=c.get('crease', 52 if is_watch else 58),
        strap_crease_deg=c.get('strapCrease', 68 if is_watch else None),
        vg_factor=c.get('vgFactor', 0.50 if is_watch else 0.60),
        protect_ribs=bool(c.get('protectRibs', name == 'abyss_gauge')),
    )
    write_glb(os.path.abspath(f'out/{name}.glb'), o_pos, o_nrm, o_uv, o_idx)
    counts = np.bincount(cls.ravel(), minlength=len(c['classes'])) / cls.size
    print('GEAR', json.dumps({'id': name, 'before': before, 'after': int(len(o_idx)), 'verts': int(len(o_pos)),
                              'classes': {k['name']: round(float(f), 3) for k, f in zip(c['classes'], counts)}}), flush=True)


def optimize(name):
    """Optimize raw/<name>.glb geometry directly (supports both Tripo textured and Atelier wrapVertices GLBs)."""
    c = CONF[name]
    pos, nrm, uv, idx = read_glb(f'raw/{name}.glb')
    before = len(idx)
    wrap_v = c.get('fit', {}).get('wrapVertices', 0)
    if 'classes' in c:
        is_watch = c['slot'] == 'watch'
        o_pos, o_nrm, o_uv, o_idx = optimize_tripo_mesh(
            name, pos, uv, idx, c['tris'], cls_map=None, is_watch=is_watch,
            planar_deg=c.get('planar', 2.5),
            post_deg=c.get('postPlanar', 1.5),
            crease_deg=c.get('crease', 52 if is_watch else 58),
            strap_crease_deg=c.get('strapCrease', 68 if is_watch else None),
            vg_factor=c.get('vgFactor', 0.50 if is_watch else 0.60),
            protect_ribs=bool(c.get('protectRibs', name == 'abyss_gauge')),
        )
        new_wrap = 0
    elif wrap_v > 0:
        (p0, n0, u0, i0), (p1, n1, u1, i1) = split_by_wrap(pos, nrm, uv, idx, wrap_v)
        op0, on0, ou0, oi0 = optimize_atelier_part(p0, n0, u0, i0)
        op1, on1, ou1, oi1 = optimize_atelier_part(p1, n1, u1, i1)
        new_wrap = len(op0)
        o_pos, o_nrm, o_uv = np.vstack([op0, op1]), np.vstack([on0, on1]), np.vstack([ou0, ou1])
        o_idx = np.vstack([oi0, oi1 + new_wrap])
    else:
        new_wrap = 0
        o_pos, o_nrm, o_uv, o_idx = optimize_atelier_part(pos, nrm, uv, idx)

    write_glb(os.path.abspath(f'out/{name}.glb'), o_pos, o_nrm, o_uv, o_idx)
    print('OPT', json.dumps({'id': name, 'before': before, 'after': int(len(o_idx)),
                             'verts': int(len(o_pos)), 'wrapVertices': new_wrap}), flush=True)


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
    {'prep': prep, 'optimize': optimize, 'shot': shot, 'crafted': crafted}[mode](n)
