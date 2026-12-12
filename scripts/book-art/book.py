"""
The journal, modelled and path-traced in Blender from photo-scanned materials (all CC0 / OFL).
  blender -b --factory-startup --disable-autoexec -P book.py -- <assets dir> <out dir> <what...>
what: open closed cover endpaper grass card icon
One Blender unit is 100 px of the 1360x940 stage that src/components/Tome.tsx lays text over.
"""
import bpy, sys, os, math, random, subprocess
import numpy as np
from mathutils import Vector

argv = sys.argv[sys.argv.index("--") + 1:]
ASSETS, OUT, WHAT = argv[0], argv[1], argv[2:]
SAMPLES = int(os.environ.get("SAMPLES", "128"))


def X(px): return (px - 680) / 100
def Y(py): return (470 - py) / 100


def lin(hexs):
    h = hexs.lstrip("#")
    out = []
    for i in (0, 2, 4):
        c = int(h[i:i + 2], 16) / 255
        out.append(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4)
    return (*out, 1.0)


# ----------------------------------------------------------------------------------------------- scene
def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    s.render.engine = "CYCLES"
    prefs = bpy.context.preferences.addons["cycles"].preferences
    try:
        prefs.compute_device_type = "METAL"
        prefs.get_devices()
        for d in prefs.devices:
            d.use = True
        s.cycles.device = "GPU"
    except Exception as e:
        print("cpu render", e)
    s.cycles.samples = SAMPLES
    s.cycles.use_denoising = True
    s.cycles.transparent_max_bounces = 48
    s.view_settings.view_transform = "Standard"
    s.render.image_settings.file_format = "PNG"
    s.render.image_settings.color_mode = "RGBA"
    return s


def lights(s, sun=3.0, ambient=0.5, hdri="studio_small_09", sun_angle=14):
    w = bpy.data.worlds.new("w")
    s.world = w
    w.use_nodes = True
    nt = w.node_tree
    env = nt.nodes.new("ShaderNodeTexEnvironment")
    env.image = bpy.data.images.load(f"{ASSETS}/hdri/{hdri}.hdr")
    hsv = nt.nodes.new("ShaderNodeHueSaturation")
    hsv.inputs["Saturation"].default_value = 1.0 if hdri.startswith("meadow") else 0.35  # the sky shouldn't tint the paper
    nt.links.new(env.outputs["Color"], hsv.inputs["Color"])
    bg = nt.nodes["Background"]
    nt.links.new(hsv.outputs["Color"], bg.inputs["Color"])
    bg.inputs["Strength"].default_value = ambient
    l = bpy.data.lights.new("sun", "SUN")
    l.energy = sun
    l.angle = math.radians(sun_angle)
    l.color = (1.0, 0.95, 0.86)
    o = bpy.data.objects.new("sun", l)
    s.collection.objects.link(o)
    # light falls from the top left
    o.rotation_euler = Vector((0.45, -0.55, -0.70)).to_track_quat("-Z", "Y").to_euler()


def ortho(s, x0, y0, x1, y1, res=2):
    """Camera that frames exactly the stage rectangle."""
    w, h = x1 - x0, y1 - y0
    cam = bpy.data.cameras.new("c")
    cam.type = "ORTHO"
    cam.ortho_scale = max(w, h) / 100
    o = bpy.data.objects.new("c", cam)
    o.location = (X((x0 + x1) / 2), Y((y0 + y1) / 2), 20)
    s.collection.objects.link(o)
    s.camera = o
    s.render.resolution_x, s.render.resolution_y = int(w * res), int(h * res)


def catcher(s):
    me = bpy.data.meshes.new("g")
    me.from_pydata([(-20, -20, -0.002), (20, -20, -0.002), (20, 20, -0.002), (-20, 20, -0.002)], [], [(0, 1, 2, 3)])
    o = bpy.data.objects.new("ground", me)
    o.is_shadow_catcher = True
    s.collection.objects.link(o)


def render(s, name):
    s.render.film_transparent = name != "grass"
    s.render.filepath = f"{OUT}/{name}.png"
    bpy.ops.render.render(write_still=True)


def obj(name, verts, faces, mat, uvs=None, attr=None, smooth=True):
    me = bpy.data.meshes.new(name)
    me.from_pydata(verts, [], faces)
    if smooth:
        me.polygons.foreach_set("use_smooth", [True] * len(me.polygons))
    if uvs is not None:
        uv = me.uv_layers.new(name="UVMap")
        flat = []
        for p in me.polygons:
            for li in p.loop_indices:
                flat.extend(uvs[me.loops[li].vertex_index])
        uv.data.foreach_set("uv", flat)
    if attr is not None:
        for key, values in attr.items():
            a = me.attributes.new(key, "FLOAT", "POINT")
            a.data.foreach_set("value", values)
    me.materials.append(mat)
    me.update()
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    return o


# ----------------------------------------------------------------------------------------------- materials
def nodes(name):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    return m, nt, nt.nodes["Principled BSDF"]


def node(nt, kind, **kw):
    n = nt.nodes.new(kind)
    for k, v in kw.items():
        setattr(n, k, v)
    return n


def teximg(nt, path, coords, data=False):
    t = node(nt, "ShaderNodeTexImage")
    t.image = bpy.data.images.load(path, check_existing=True)
    if data:
        t.image.colorspace_settings.name = "Non-Color"
    nt.links.new(coords, t.inputs["Vector"])
    return t


def mapping(nt, scale):
    tc = node(nt, "ShaderNodeTexCoord")
    mp = node(nt, "ShaderNodeMapping")
    mp.inputs["Scale"].default_value = (scale, scale, scale)
    nt.links.new(tc.outputs["Object"], mp.inputs["Vector"])
    return mp.outputs["Vector"]


def ramp(nt, fac, stops):
    r = node(nt, "ShaderNodeValToRGB")
    el = r.color_ramp.elements
    while len(el) < len(stops):
        el.new(0.5)
    for e, (pos, col) in zip(el, stops):
        e.position, e.color = pos, col
    nt.links.new(fac, r.inputs["Fac"])
    return r.outputs["Color"]


def mix(nt, fac, a, b, blend="MIX"):
    n = node(nt, "ShaderNodeMix", data_type="RGBA", blend_type=blend)
    if isinstance(fac, float):
        n.inputs[0].default_value = fac
    else:
        nt.links.new(fac, n.inputs[0])
    for sock, v in ((n.inputs[6], a), (n.inputs[7], b)):
        if isinstance(v, tuple):
            sock.default_value = v
        else:
            nt.links.new(v, sock)
    return n.outputs[2]


def noise(nt, coords, scale, detail=8, rough=0.62):
    n = node(nt, "ShaderNodeTexNoise")
    n.inputs["Scale"].default_value = scale
    n.inputs["Detail"].default_value = detail
    n.inputs["Roughness"].default_value = rough
    nt.links.new(coords, n.inputs["Vector"])
    return n.outputs["Fac"]


def leather(name, dark, mid, light, wear="#8a8f6a", mask=None):
    m, nt, p = nodes(name)
    co = mapping(nt, 1.0)
    col = ramp(nt, noise(nt, co, 0.55), [(0.34, lin(dark)), (0.52, lin(mid)), (0.72, lin(light))])
    col = mix(nt, ramp(nt, noise(nt, co, 9.0, 6, 0.7), [(0.45, (0, 0, 0, 1)), (0.75, (0.5, 0.5, 0.5, 1))]), col, lin(dark))
    # rubbed pale along the edges, in patches
    geo = node(nt, "ShaderNodeNewGeometry")
    edge = ramp(nt, geo.outputs["Pointiness"], [(0.50, (0, 0, 0, 1)), (0.56, (1, 1, 1, 1))])
    patchy = ramp(nt, noise(nt, co, 3.2, 10, 0.75), [(0.48, (0, 0, 0, 1)), (0.64, (0.8, 0.8, 0.8, 1))])
    worn = mix(nt, 1.0, edge, patchy, "MULTIPLY")
    col = mix(nt, worn, col, lin(wear))
    rough_t = teximg(nt, f"{ASSETS}/Leather037/Leather037_2K-JPG_Roughness.jpg", mapping(nt, 0.3), data=True)
    mr = node(nt, "ShaderNodeMapRange")
    mr.inputs["To Min"].default_value, mr.inputs["To Max"].default_value = 0.2, 0.48
    nt.links.new(rough_t.outputs["Color"], mr.inputs["Value"])
    nt.links.new(mr.outputs["Result"], p.inputs["Roughness"])
    nrm = teximg(nt, f"{ASSETS}/Leather026/Leather026_2K-JPG_NormalGL.jpg", mapping(nt, 0.55), data=True)
    nm = node(nt, "ShaderNodeNormalMap")
    nm.inputs["Strength"].default_value = 1.8
    nt.links.new(nrm.outputs["Color"], nm.inputs["Color"])
    nt.links.new(nm.outputs["Normal"], p.inputs["Normal"])
    if mask:
        # pressed-in lines burnish darker; the name is stamped in old silver
        uv = node(nt, "ShaderNodeTexCoord").outputs["UV"]
        blind = teximg(nt, mask[0], uv, data=True).outputs["Color"]
        foil = teximg(nt, mask[1], uv, data=True).outputs["Color"]
        col = mix(nt, mix(nt, 1.0, blind, (0.65, 0.65, 0.65, 1), "MULTIPLY"), col, lin("#020705"))
        col = mix(nt, foil, col, lin("#c6c2b2"))
        sep = node(nt, "ShaderNodeSeparateColor")
        nt.links.new(foil, sep.inputs["Color"])
        nt.links.new(sep.outputs["Red"], p.inputs["Metallic"])
        rr = node(nt, "ShaderNodeMapRange")
        rr.inputs["To Min"].default_value, rr.inputs["To Max"].default_value = 0.0, 1.0
        rough_mix = node(nt, "ShaderNodeMix", data_type="FLOAT")
        nt.links.new(sep.outputs["Red"], rough_mix.inputs[0])
        nt.links.new(mr.outputs["Result"], rough_mix.inputs[2])
        rough_mix.inputs[3].default_value = 0.34
        nt.links.new(rough_mix.outputs[0], p.inputs["Roughness"])
    nt.links.new(col, p.inputs["Base Color"])
    p.inputs["Specular IOR Level"].default_value = 0.4
    return m


GREEN = ("#092719", "#13442a", "#20603b")


def paper(name, tint="#efe6cd", aged="#c9a86f", spots=0.55, mottle=0.22, browned=0.75):
    m, nt, p = nodes(name)
    co = mapping(nt, 1.0)
    grain = teximg(nt, f"{ASSETS}/Paper001/Paper001_2K-JPG_Color.jpg", mapping(nt, 0.22)).outputs["Color"]
    col = mix(nt, 1.0, lin(tint), grain, "MULTIPLY")
    # browner toward the cut edges ('edge' is the distance from them, in stage px)
    a = node(nt, "ShaderNodeAttribute", attribute_name="edge")
    near = node(nt, "ShaderNodeMapRange")
    near.inputs["From Min"].default_value, near.inputs["From Max"].default_value = 0.0, 46.0
    near.inputs["To Min"].default_value, near.inputs["To Max"].default_value = browned, 0.0
    nt.links.new(a.outputs["Fac"], near.inputs["Value"])
    blot = ramp(nt, noise(nt, co, 1.6), [(0.35, (0.25, 0.25, 0.25, 1)), (0.7, (1, 1, 1, 1))])
    col = mix(nt, mix(nt, 1.0, near.outputs["Result"], blot, "MULTIPLY"), col, lin(aged))
    # mottling and a scatter of foxing
    col = mix(nt, ramp(nt, noise(nt, co, 0.45), [(0.42, (0, 0, 0, 1)), (0.75, (mottle, mottle, mottle, 1))]), col, lin("#dcc596"))
    fox = ramp(nt, noise(nt, co, 7.5, 2, 0.4), [(0.71, (0, 0, 0, 1)), (0.76, (spots, spots, spots, 1))])
    col = mix(nt, fox, col, lin("#a57d45"))
    nt.links.new(col, p.inputs["Base Color"])
    p.inputs["Roughness"].default_value = 0.86
    p.inputs["Specular IOR Level"].default_value = 0.22
    nrm = teximg(nt, f"{ASSETS}/Paper001/Paper001_2K-JPG_NormalGL.jpg", mapping(nt, 0.22), data=True)
    nm = node(nt, "ShaderNodeNormalMap")
    nm.inputs["Strength"].default_value = 0.6
    nt.links.new(nrm.outputs["Color"], nm.inputs["Color"])
    nt.links.new(nm.outputs["Normal"], p.inputs["Normal"])
    return m


def plain(name, color, rough=0.6, metal=0.0, sheen=0.0, bump=0.0, bump_scale=30):
    m, nt, p = nodes(name)
    p.inputs["Base Color"].default_value = lin(color)
    p.inputs["Roughness"].default_value = rough
    p.inputs["Metallic"].default_value = metal
    p.inputs["Sheen Weight"].default_value = sheen
    if bump:
        b = node(nt, "ShaderNodeBump")
        b.inputs["Strength"].default_value = bump
        b.inputs["Distance"].default_value = 0.02
        nt.links.new(noise(nt, mapping(nt, 1.0), bump_scale), b.inputs["Height"])
        nt.links.new(b.outputs["Normal"], p.inputs["Normal"])
    return m


# ----------------------------------------------------------------------------------------------- shapes
def rr_clamp(px, py, x0, y0, x1, y1, r):
    """Move points outside a rounded rectangle onto its outline; returns points and distance inside it."""
    cx = np.clip(px, x0 + r, x1 - r)
    cy = np.clip(py, y0 + r, y1 - r)
    dx, dy = px - cx, py - cy
    d = np.hypot(dx, dy)
    out = d > r
    k = np.where(out, r / np.maximum(d, 1e-9), 1.0)
    px2, py2 = np.where(out, cx + dx * k, px), np.where(out, cy + dy * k, py)
    inside = np.minimum.reduce([px2 - x0, x1 - px2, py2 - y0, y1 - py2])
    corner = (np.abs(dx) > 0) & (np.abs(dy) > 0)
    inside = np.where(corner, np.maximum(0, r - np.minimum(d, r)), inside)
    return px2, py2, inside


def grid_faces(nx, ny, base=0):
    faces = []
    for j in range(ny - 1):
        for i in range(nx - 1):
            a = base + j * nx + i
            faces.append((a, a + nx, a + nx + 1, a + 1))
    return faces


def slab(name, rect, r, top, thick, mat, height=None, bottom=None, step=2.0, uvrect=None, round_px=10, shear=None):
    """A rounded board: a fine grid on top (so it can be pressed and moulded) and walls down its sides."""
    x0, y0, x1, y1 = rect
    nx, ny = int((x1 - x0) / step) + 1, int((y1 - y0) / step) + 1
    gx, gy = np.meshgrid(np.linspace(x0, x1, nx), np.linspace(y0, y1, ny))
    px, py, inside = rr_clamp(gx, gy, x0, y0, x1, y1, r)
    t = np.clip(inside / round_px, 0, 1)
    z = top - 0.05 * (1 - np.sqrt(np.clip(1 - (1 - t) ** 2, 0, 1)))
    if height is not None:
        z = height(px, py, z)
    ux0, uy0, ux1, uy1 = uvrect or rect
    u = (px - ux0) / (ux1 - ux0)
    v = 1 - (py - uy0) / (uy1 - uy0)
    verts = [(X(a), Y(b), c) for a, b, c in zip(px.ravel(), py.ravel(), z.ravel())]
    uvs = list(zip(u.ravel(), v.ravel()))
    faces = grid_faces(nx, ny)
    # walls
    ring = [(0, i) for i in range(nx)] + [(j, nx - 1) for j in range(1, ny)] + \
           [(ny - 1, i) for i in range(nx - 2, -1, -1)] + [(j, 0) for j in range(ny - 2, 0, -1)]
    base = len(verts)
    for j, i in ring:
        a, b = px[j, i], py[j, i]
        zb = bottom(a, b) if bottom else top - thick
        verts.append((X(a), Y(b), zb))
        uvs.append(uvs[j * nx + i])
    n = len(ring)
    for k in range(n):
        j0, i0 = ring[k]
        j1, i1 = ring[(k + 1) % n]
        faces.append((j0 * nx + i0, j1 * nx + i1, base + (k + 1) % n, base + k))
    if shear:
        verts = [shear(v) for v in verts]
    return obj(name, verts, faces, mat, uvs=uvs)


def stitches(rect, r, inset, z, mat, pitch=17, length=10, width=2.2, shear=None, skip=None):
    x0, y0, x1, y1 = rect[0] + inset, rect[1] + inset, rect[2] - inset, rect[3] - inset
    proto = bpy.data.meshes.new("st")
    import bmesh
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=2, radius=1.0)
    bm.to_mesh(proto)
    bm.free()
    proto.materials.append(mat)
    pts = []
    for (ax, ay, bx, by) in ((x0 + r, y0, x1 - r, y0), (x1, y0 + r, x1, y1 - r), (x1 - r, y1, x0 + r, y1), (x0, y1 - r, x0, y0 + r)):
        L = math.hypot(bx - ax, by - ay)
        n = int(L / pitch)
        for k in range(n + 1):
            f = (k + 0.5) / (n + 1)
            pts.append((ax + (bx - ax) * f, ay + (by - ay) * f, math.atan2(-(by - ay), bx - ax)))
    for (a, b, ang) in pts:
        if skip and skip(a, b):
            continue
        o = bpy.data.objects.new("st", proto)
        loc = (X(a), Y(b), z(a, b) if callable(z) else z)
        o.location = shear(loc) if shear else loc
        o.scale = (length / 200, width / 200, width / 260)
        o.rotation_euler = (0, 0, ang + 0.22 + random.uniform(-0.08, 0.08))
        bpy.context.scene.collection.objects.link(o)


def ribbon(path, mat, width=17):
    """A strip of silk through (px, py, z) points."""
    pts = []
    for k in range(len(path) - 1):
        p0, p1, p2, p3 = (Vector(path[max(0, min(len(path) - 1, k + d))]) for d in (-1, 0, 1, 2))
        for s in range(14):
            t = s / 14
            pts.append(0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (-p0 + 3 * p1 - 3 * p2 + p3) * t ** 3))
    pts.append(Vector(path[-1]))
    verts, uvs = [], []
    for k, p in enumerate(pts):
        a, b = pts[max(0, k - 1)], pts[min(len(pts) - 1, k + 1)]
        d = Vector((b.x - a.x, b.y - a.y))
        d.normalize()
        nx, ny = -d.y, d.x
        for i, w in enumerate((-0.5, -0.2, 0.2, 0.5)):
            tail = 9 if (k == len(pts) - 1 and i in (1, 2)) else 0
            qx = p.x + nx * w * width - d.x * tail
            qy = p.y + ny * w * width - d.y * tail
            verts.append((X(qx), Y(qy), p.z + (0.012 if i in (1, 2) else 0)))
            uvs.append((w + 0.5, k / len(pts)))
    faces = grid_faces(4, len(pts))
    return obj("ribbon", verts, faces, mat, uvs=uvs)


def brass_corner(cx, cy, dx, dy, z, mat, size=62, shear=None):
    """A worn metal corner piece; dx, dy point into the book."""
    pts = [(cx + dx * 1, cy + dy * 1), (cx + dx * size, cy + dy * 1), (cx + dx * size, cy + dy * 9),
           (cx + dx * 9, cy + dy * size), (cx + dx * 1, cy + dy * size)]
    n = len(pts)
    verts = [(X(a), Y(b), z - 0.03) for a, b in pts] + [(X(a), Y(b), z + 0.028) for a, b in pts]
    if shear:
        verts = [shear(v) for v in verts]
    faces = [tuple(range(n, 2 * n))] + [(k, (k + 1) % n, n + (k + 1) % n, n + k) for k in range(n)]
    o = obj("corner", verts, faces, mat, smooth=False)
    bev = o.modifiers.new("bevel", "BEVEL")
    bev.width, bev.segments = 0.012, 3
    for (a, b) in ((14, 14), (44, 9), (9, 44)):
        bpy.ops.mesh.primitive_uv_sphere_add(radius=0.034, location=(X(cx + dx * a), Y(cy + dy * b), z + 0.026))
        r = bpy.context.object
        if shear:
            r.location = shear(tuple(r.location))
        r.scale = (1, 1, 0.55)
        r.data.materials.append(mat)


# ----------------------------------------------------------------------------------------------- cover art
def masks():
    """The tooling on the front board, drawn flat at 2x: blind lines, and the name."""
    W, H = 1280, 1660
    blind, foil = f"{OUT}/mask_blind.png", f"{OUT}/mask_foil.png"
    font = f"{ASSETS}/PinyonScript.ttf"

    def rect(i, w, c="white"):
        return ["-fill", "none", "-stroke", c, "-strokewidth", str(w), "-draw",
                f"roundrectangle {96 + i},{i} {W - i},{H - i} 14,14"]

    def flourish(cx, cy, sx, sy):
        def p(x, y): return f"{cx + sx * x},{cy + sy * y}"
        return ["-fill", "none", "-stroke", "white", "-strokewidth", "5", "-draw",
                f"path 'M {p(0, 150)} C {p(0, 60)} {p(60, 0)} {p(150, 0)} M {p(26, 118)} C {p(26, 58)} {p(58, 26)} {p(118, 26)} "
                f"M {p(52, 52)} C {p(92, 46)} {p(112, 80)} {p(84, 92)} C {p(62, 100)} {p(58, 72)} {p(78, 72)} "
                f"M {p(52, 52)} C {p(46, 92)} {p(80, 112)} {p(92, 84)}'",
                "-fill", "white", "-stroke", "none", "-draw", f"circle {p(40, 40)} {p(47, 40)}"]

    cmd = ["magick", "-size", f"{W}x{H}", "xc:black"] + rect(58, 11) + rect(92, 4)
    for (cx, cy, sx, sy) in ((96 + 130, 130, 1, 1), (W - 130, 130, -1, 1), (96 + 130, H - 130, 1, -1), (W - 130, H - 130, -1, -1)):
        cmd += flourish(cx, cy, sx, sy)
    mid = (96 + W) // 2
    cmd += ["-fill", "none", "-stroke", "white", "-strokewidth", "4", "-draw",
            f"path 'M {mid - 250},1050 C {mid - 130},1005 {mid - 60},1095 {mid},1050 C {mid + 60},1005 {mid + 130},1095 {mid + 250},1050'",
            "-fill", "white", "-stroke", "none", "-draw", f"circle {mid},1100 {mid + 9},1100", "-depth", "8", blind]
    subprocess.run(cmd, check=True)
    subprocess.run(["magick", "-size", f"{W}x{H}", "xc:black", "-font", font, "-fill", "white", "-stroke", "white",
                    "-strokewidth", "3", "-pointsize", "430", "-gravity", "center",
                    "-annotate", "+48-150", "Hugo", "-pointsize", "150", "-strokewidth", "2",
                    "-annotate", "+48+450", "journal", "-depth", "8", foil], check=True)
    return blind, foil


def sampler(path, rect, soften=1):
    img = bpy.data.images.load(path, check_existing=True)
    w, h = img.size
    a = np.array(img.pixels[:], dtype=np.float32).reshape(h, w, 4)[::-1, :, 0]
    for _ in range(soften):
        a = (a + np.roll(a, 1, 0) + np.roll(a, -1, 0) + np.roll(a, 1, 1) + np.roll(a, -1, 1)) / 5
    x0, y0, x1, y1 = rect

    def f(px, py):
        i = np.clip(((px - x0) / (x1 - x0) * (w - 1)).astype(int), 0, w - 1)
        j = np.clip(((py - y0) / (y1 - y0) * (h - 1)).astype(int), 0, h - 1)
        return a[j, i]
    return f


FRONT = (360, 40, 1000, 870)  # the front board of the shut book, on the stage


def front_board(shear=None, art=masks, corner=62):
    blind, foil = art()
    mat = leather("front", *GREEN, mask=(blind, foil))
    sb, sf = sampler(blind, FRONT, 3), sampler(foil, FRONT, 2)
    top = 0.96

    def height(px, py, z):
        u = px - FRONT[0]
        t = np.clip(u / 44, 0, 1)
        spine = np.sqrt(np.clip(1 - (1 - t) ** 2, 0, 1))
        bands = sum(np.exp(-((py - b) / 9.0) ** 2) for b in (130, 270, 640, 780))
        z = np.where(u < 44, 0.14 + (z - 0.14) * spine, z) + np.where(u < 50, 0.055 * bands * np.clip(u / 10, 0, 1), 0)
        z -= 0.075 * np.exp(-((u - 56) / 7.0) ** 2)  # the hinge
        return z - 0.05 * sb(px, py) - 0.028 * sf(px, py)

    slab("front", FRONT, 16, top, 0.14, mat, height=height, step=1.0, uvrect=FRONT,
         bottom=lambda a, b: 0.02 if a - FRONT[0] < 24 else top - 0.14, shear=shear)
    thread = plain("thread", "#b9ab86", 0.55, sheen=0.3)
    stitches((FRONT[0] + 58, FRONT[1], FRONT[2], FRONT[3]), 16, 11, top - 0.004, thread, shear=shear)
    metal = plain("pewter", "#8d8778", 0.36, metal=1.0, bump=0.5, bump_scale=14)
    brass_corner(FRONT[2] + 2, FRONT[1] - 2, -1, 1, top - 0.01, metal, size=corner, shear=shear)
    brass_corner(FRONT[2] + 2, FRONT[3] + 2, -1, -1, top - 0.01, metal, size=corner, shear=shear)


# ----------------------------------------------------------------------------------------------- the pieces
def icon_masks():
    """The app icon's cover: one bold initial in a silver frame, so it still reads at 32 px."""
    W, H = 1280, 1660
    blind, foil = f"{OUT}/icon_blind.png", f"{OUT}/icon_foil.png"
    subprocess.run(["magick", "-size", f"{W}x{H}", "xc:black", "-fill", "none", "-stroke", "white", "-strokewidth", "14",
                    "-draw", f"roundrectangle 162,66 {W - 66},{H - 66} 22,22", "-depth", "8", blind], check=True)
    subprocess.run(["magick", "-size", f"{W}x{H}", "xc:black", "-fill", "none", "-stroke", "white", "-strokewidth", "20",
                    "-draw", f"roundrectangle 206,110 {W - 110},{H - 110} 14,14",
                    "-font", f"{ASSETS}/PinyonScript.ttf", "-fill", "white", "-strokewidth", "30", "-pointsize", "780",
                    "-gravity", "center", "-annotate", "+48+0", "H", "-depth", "8", foil], check=True)
    return blind, foil


def closed_book(name="closed", frame=(320, 0, 1040, 940), art=masks, corner=62, res=2):
    s = reset()
    lights(s, sun=3.4, ambient=0.55)
    ortho(s, *frame, res=res)
    catcher(s)
    random.seed(3)

    def shear(v):  # look very slightly from the top left, so the thickness shows at the right and foot
        d = max(0.0, 0.96 - v[2])
        return (v[0] + 0.25 * d, v[1] - 0.25 * d, v[2])

    cover_m = leather("back", *GREEN)
    slab("back", (360, 40, 1000, 870), 16, 0.14, 0.14, cover_m, step=4, shear=shear)
    leaves = [paper(f"leaf{i}", c, "#b9965a", 0.2) for i, c in enumerate(("#e9dcb8", "#d8c69b", "#f0e6c9", "#cdb98d"))]
    for i in range(34):
        z = 0.15 + i * (0.66 / 34)
        j = random.uniform(-1.4, 1.4)
        rect = (396, 49 + random.uniform(-1, 1), 991 + j, 861 + random.uniform(-1, 1))
        o = slab("leaf", rect, 5, z + 0.016, 0.014, random.choice(leaves), step=12, round_px=3, shear=shear)
        a = o.data.attributes.new("edge", "FLOAT", "POINT")
        a.data.foreach_set("value", [40.0] * len(o.data.vertices))
    front_board(shear, art, corner)
    silk = plain("silk", "#560a15", 0.34, sheen=0.8, bump=0.25, bump_scale=60)
    ribbon([(690, 850, 0.45), (692, 874, 0.42), (698, 896, 0.04), (690, 915, 0.02), (700, 934, 0.02)], silk)
    render(s, name)


def icon():
    closed_book("icon_book", (160, -33, 1200, 1007), icon_masks, corner=108, res=1.2)


def cover():
    s = reset()
    lights(s, sun=3.4, ambient=0.55)
    ortho(s, *FRONT)
    random.seed(3)
    front_board()
    render(s, "cover")


def lift(u):
    """Height of the open pages, u px out from the gutter."""
    u = np.maximum(u, 0)
    return (1 - np.exp(-u / 26.0)) - 0.10 * np.clip(u / 600, 0, 1) ** 2


def leaf_block(side, mats):
    """One side of the open book: two dozen leaves, each a touch narrower than the one beneath."""
    N = 24
    for i in range(N):
        below = N - 1 - i
        top = i == N - 1
        outer = 600 + below * 0.62
        y0, y1 = 64 - below * 0.12, 834 + below * 0.78
        nx, ny = (200, 90) if top else (90, 3)
        u = (np.linspace(0, 1, nx) ** 1.7) * outer
        gx = 680 + side * u
        vy = np.linspace(y0, y1, ny)
        PX, PY = np.meshgrid(gx, vy)
        U, _ = np.meshgrid(u, vy)
        height = 0.26 + i * 0.016
        # the fold dives into the gutter, the leaf swells just past it and settles toward the fore-edge
        swell = 0.17 * np.exp(-((U - 105) / 95.0) ** 2) * np.clip(U / 60, 0, 1)
        Z = 0.125 + (height + swell * (i + 1) / N) * lift(U)
        # every leaf takes the same slight cockle, so none pokes through the one above
        Z += (0.007 * np.sin(PY / 95 + side) * np.clip(U / 200, 0, 1) + 0.004 * np.sin(U / 70 + PY / 210)) * np.clip(U / 120, 0, 1)
        verts = [(X(a), Y(b), c) for a, b, c in zip(PX.ravel(), PY.ravel(), Z.ravel())]
        faces = grid_faces(nx, ny)
        if side < 0:
            faces = [f[::-1] for f in faces]
        edge = np.minimum.reduce([outer - U, PY - y0, y1 - PY]).ravel().astype(np.float32)
        obj("leaf", verts, faces, mats[0] if top else mats[1 + i % 3], attr={"edge": edge})


def open_boards(mat, thread):
    def height(px, py, z):
        u = np.abs(px - 680)
        z -= 0.035 * np.exp(-((u - 16) / 6.0) ** 2)
        inner = np.minimum.reduce([px - 36, 1324 - px, py - 34, 878 - py])
        return z - 0.022 * np.exp(-((inner - 22) / 2.2) ** 2)  # a pressed line round the turn-ins

    slab("board", (36, 34, 1324, 878), 16, 0.12, 0.12, mat, height=height, step=1.6)
    stitches((36, 34, 1324, 878), 16, 10, 0.118, thread, skip=lambda a, b: abs(a - 680) < 30)


def open_book():
    s = reset()
    lights(s, sun=3.1, ambient=0.48, sun_angle=30)
    ortho(s, 0, 0, 1360, 940)
    catcher(s)
    random.seed(5)
    green = leather("cover", *GREEN)
    thread = plain("thread", "#b9ab86", 0.55, sheen=0.3)
    open_boards(green, thread)
    mats = [paper("page", "#eee7d3", "#bc9a60", 0.06, mottle=0.07, browned=0.45), paper("s0", "#eaddba", "#b9965a", 0.08),
            paper("s1", "#d6c398", "#a8854c", 0.08), paper("s2", "#f1e8cc", "#b9965a", 0.08)]
    leaf_block(-1, mats)
    leaf_block(1, mats)
    # binding thread, showing in the fold
    linen = plain("linen", "#d9cdac", 0.6)
    for y in (190, 450, 712):
        for dy in range(0, 46, 3):
            bpy.ops.mesh.primitive_uv_sphere_add(radius=0.014, location=(X(680), Y(y + dy), 0.14))
            bpy.context.object.data.materials.append(linen)
    silk = plain("silk", "#560a15", 0.34, sheen=0.8, bump=0.25, bump_scale=60)
    ribbon([(681, 800, 0.135), (683, 836, 0.18), (690, 868, 0.2), (697, 888, 0.05), (686, 912, 0.02), (696, 936, 0.02)], silk)
    metal = plain("pewter", "#8d8778", 0.36, metal=1.0, bump=0.5, bump_scale=14)
    for cx, cy, dx, dy in ((34, 32, 1, 1), (1326, 32, -1, 1), (34, 880, 1, -1), (1326, 880, -1, -1)):
        brass_corner(cx, cy, dx, dy, 0.13, metal, size=50)
    render(s, "open")


def marble():
    m, nt, p = nodes("marble")
    uv = node(nt, "ShaderNodeTexCoord").outputs["UV"]
    t = teximg(nt, f"{ASSETS}/marble.jpg", uv).outputs["Color"]
    hsv = node(nt, "ShaderNodeHueSaturation")
    hsv.inputs["Saturation"].default_value = 0.7
    hsv.inputs["Value"].default_value = 0.72
    nt.links.new(t, hsv.inputs["Color"])
    nt.links.new(hsv.outputs["Color"], p.inputs["Base Color"])
    p.inputs["Roughness"].default_value = 0.55
    nrm = teximg(nt, f"{ASSETS}/Paper001/Paper001_2K-JPG_NormalGL.jpg", mapping(nt, 0.3), data=True)
    nm = node(nt, "ShaderNodeNormalMap")
    nm.inputs["Strength"].default_value = 0.5
    nt.links.new(nrm.outputs["Color"], nm.inputs["Color"])
    nt.links.new(nm.outputs["Normal"], p.inputs["Normal"])
    return m


def endpaper():
    s = reset()
    lights(s, sun=3.0, ambient=0.62, sun_angle=30)
    ortho(s, 38, 36, 680, 876)
    random.seed(5)
    green = leather("cover", *GREEN)
    thread = plain("thread", "#b9ab86", 0.55, sheen=0.3)
    open_boards(green, thread)
    slab("paste", (80, 76, 680, 836), 3, 0.135, 0.015, marble(), step=8, round_px=2)
    metal = plain("pewter", "#8d8778", 0.36, metal=1.0, bump=0.5, bump_scale=14)
    for cx, cy, dx, dy in ((34, 32, 1, 1), (34, 880, 1, -1)):
        brass_corner(cx, cy, dx, dy, 0.13, metal, size=50)
    render(s, "endpaper")


# ----------------------------------------------------------------------------------------------- the lawn
def blade_mat(name, base, tip):
    """A leaf of grass: glossy green, letting some light through, darker at the root."""
    m, nt, p = nodes(name)
    uv = node(nt, "ShaderNodeTexCoord").outputs["UV"]
    sep = node(nt, "ShaderNodeSeparateXYZ")
    nt.links.new(uv, sep.inputs[0])
    col = ramp(nt, sep.outputs["Y"], [(0.0, lin("#0c2205")), (0.45, lin(base)), (1.0, lin(tip))])
    rnd = node(nt, "ShaderNodeObjectInfo").outputs["Random"]
    hsv = node(nt, "ShaderNodeHueSaturation")
    for sock, lo, hi in (("Hue", 0.482, 0.522), ("Value", 0.7, 1.3)):
        mr = node(nt, "ShaderNodeMapRange")
        mr.inputs["To Min"].default_value, mr.inputs["To Max"].default_value = lo, hi
        nt.links.new(rnd, mr.inputs["Value"])
        nt.links.new(mr.outputs["Result"], hsv.inputs[sock])
    nt.links.new(col, hsv.inputs["Color"])
    nt.links.new(hsv.outputs["Color"], p.inputs["Base Color"])
    p.inputs["Roughness"].default_value = 0.42
    p.inputs["Specular IOR Level"].default_value = 0.3
    tr = node(nt, "ShaderNodeBsdfTranslucent")
    nt.links.new(hsv.outputs["Color"], tr.inputs["Color"])
    ms = node(nt, "ShaderNodeMixShader")
    ms.inputs[0].default_value = 0.35
    nt.links.new(p.outputs["BSDF"], ms.inputs[1])
    nt.links.new(tr.outputs["BSDF"], ms.inputs[2])
    nt.links.new(ms.outputs[0], nt.nodes["Material Output"].inputs["Surface"])
    return m


def clump(mat, blades, spread, length, width):
    """A tuft of creased, arching blades."""
    verts, faces, uvs = [], [], []
    for _ in range(blades):
        ang = random.uniform(0, 6.283)
        d = Vector((math.cos(ang), math.sin(ang), 0))
        side = Vector((-d.y, d.x, 0))
        root = Vector((random.gauss(0, spread), random.gauss(0, spread), 0))
        L = length * random.uniform(0.55, 1.25)
        W = width * random.uniform(0.7, 1.3)
        up, out = random.uniform(0.55, 1.0), random.uniform(0.25, 0.85)
        bend = random.uniform(-0.18, 0.18)
        base = len(verts)
        N = 6
        for k in range(N + 1):
            t = k / N
            c = root + d * (L * out * t * (0.5 + 0.5 * t)) + side * (bend * L * t * t)
            c.z = L * up * (t - 0.42 * t * t * out * 1.6)
            w = W * (1 - t ** 2.2) * 0.5 + 0.003
            for s_, lift_ in ((-1, 0.35), (0, 0.0), (1, 0.35)):
                v = c + side * (w * s_)
                v.z += w * lift_
                verts.append(tuple(v))
                uvs.append((0.5 + 0.5 * s_, t))
        for k in range(N):
            r = base + k * 3
            faces += [(r, r + 1, r + 4, r + 3), (r + 1, r + 2, r + 5, r + 4)]
    me = bpy.data.meshes.new("clump")
    me.from_pydata(verts, [], faces)
    me.polygons.foreach_set("use_smooth", [True] * len(me.polygons))
    uv = me.uv_layers.new(name="UVMap")
    flat = []
    for poly in me.polygons:
        for li in poly.loop_indices:
            flat.extend(uvs[me.loops[li].vertex_index])
    uv.data.foreach_set("uv", flat)
    me.materials.append(mat)
    return me


def clover(mat):
    verts, faces, uvs = [], [], []
    for leaf in range(3):
        a = leaf * 2.094
        base = len(verts)
        verts.append((0, 0, 0.0))
        uvs.append((0.5, 0.4))
        N = 16
        for k in range(N + 1):
            t = -1 + 2 * k / N
            r = 0.2 * (1 - 0.28 * math.exp(-(t / 0.22) ** 2)) * (1 - 0.35 * abs(t) ** 3)
            th = a + t * 0.95
            verts.append((r * math.cos(th), r * math.sin(th), 0.035))
            uvs.append((0.5, 0.75))
        faces += [(base, base + 1 + k, base + 2 + k) for k in range(N)]
    me = bpy.data.meshes.new("clover")
    me.from_pydata(verts, [], faces)
    uv = me.uv_layers.new(name="UVMap")
    flat = []
    for poly in me.polygons:
        for li in poly.loop_indices:
            flat.extend(uvs[me.loops[li].vertex_index])
    uv.data.foreach_set("uv", flat)
    me.materials.append(mat)
    return me


def daisy(x, y, z, size):
    white = plain("petal", "#f4f2ea", 0.55, sheen=0.3)
    gold = plain("eye", "#e2a410", 0.7, bump=1.0, bump_scale=60)
    for ring, (n, L, h) in enumerate(((19, 0.34, 0.0), (15, 0.28, 0.025))):
        for k in range(n):
            a = k / n * 6.283 + ring * 0.2 + random.uniform(-0.07, 0.07)
            l = L * size * random.uniform(0.82, 1.1)
            bpy.ops.mesh.primitive_uv_sphere_add(segments=12, ring_count=8, location=(x + math.cos(a) * l * 0.55, y + math.sin(a) * l * 0.55, z + h * size))
            o = bpy.context.object
            o.scale = (l * 0.5, 0.042 * size, 0.012 * size)
            o.rotation_euler = (0, random.uniform(-0.28, -0.05), a)
            o.data.materials.append(white)
    bpy.ops.mesh.primitive_uv_sphere_add(location=(x, y, z + 0.05 * size))
    o = bpy.context.object
    o.scale = (0.11 * size, 0.11 * size, 0.07 * size)
    o.data.materials.append(gold)


def lawn():
    s = reset()
    lights(s, sun=5.2, ambient=1.25, hdri="meadow_2", sun_angle=8)
    random.seed(11)
    # a perspective camera looking straight down, with a shallow depth of field
    W = 19.2
    cam = bpy.data.cameras.new("c")
    cam.lens = 110
    dist = W * cam.lens / cam.sensor_width
    cam.dof.use_dof = True
    cam.dof.focus_distance = dist - 0.9
    cam.dof.aperture_fstop = 0.13
    o = bpy.data.objects.new("c", cam)
    o.location = (0, 0, dist)
    s.collection.objects.link(o)
    s.camera = o
    s.render.resolution_x, s.render.resolution_y = 2720, 1768
    soil, nt, p = nodes("soil")
    t = teximg(nt, f"{ASSETS}/Ground037/Ground037_2K-JPG_Color.jpg", mapping(nt, 0.09)).outputs["Color"]
    nt.links.new(mix(nt, 1.0, t, (0.25, 0.55, 0.1, 1), "MULTIPLY"), p.inputs["Base Color"])
    p.inputs["Roughness"].default_value = 1.0
    obj("soil", [(-16, -12, 0), (16, -12, 0), (16, 12, 0), (-16, 12, 0)], [(0, 1, 2, 3)], soil)

    mats = [blade_mat("g0", "#2f6d0c", "#79b626"), blade_mat("g1", "#245c10", "#5d9d22"), blade_mat("g2", "#447a10", "#9cc43a")]
    turf = [clump(random.choice(mats), 26, 0.13, 0.62, 0.075) for _ in range(12)]
    long_ = [clump(random.choice(mats), 11, 0.08, 1.15, 0.085) for _ in range(6)]
    leaves = [clover(blade_mat("clover", "#2c6a14", "#6aa83a"))]

    def scatter(kinds, cell, jitter, lo, hi, tilt=0.1, z=(0.0, 0.0), keep=1.0):
        nx, ny = int(23 / cell), int(15.4 / cell)
        for j in range(ny):
            for i in range(nx):
                if random.random() > keep:
                    continue
                ob = bpy.data.objects.new("p", random.choice(kinds))
                ob.location = (-11.5 + (i + 0.5) * cell + random.uniform(-jitter, jitter),
                               -7.7 + (j + 0.5) * cell + random.uniform(-jitter, jitter), random.uniform(*z))
                k = random.uniform(lo, hi)
                ob.scale = (k, k, k * random.uniform(0.75, 1.0))
                ob.rotation_euler = (random.uniform(-tilt, tilt), random.uniform(-tilt, tilt), random.uniform(0, 6.283))
                s.collection.objects.link(ob)

    scatter(turf, 0.27, 0.13, 0.7, 1.15, 0.25)
    scatter(long_, 0.85, 0.4, 0.6, 1.1, 0.2)
    # patches of clover
    for _ in range(26):
        cx, cy = random.uniform(-10, 10), random.uniform(-6.5, 6.5)
        for _ in range(random.randint(8, 30)):
            ob = bpy.data.objects.new("c", leaves[0])
            ob.location = (cx + random.gauss(0, 0.45), cy + random.gauss(0, 0.45), random.uniform(0.22, 0.45))
            k = random.uniform(0.6, 1.15)
            ob.scale = (k, k, k)
            ob.rotation_euler = (random.uniform(-0.3, 0.3), random.uniform(-0.3, 0.3), random.uniform(0, 6.283))
            s.collection.objects.link(ob)
    random.seed(29)
    for (x, y, k) in ((-8.3, 3.6, 1.1), (-7.6, 3.0, 0.75), (8.0, 3.9, 0.95), (8.6, -2.6, 1.15), (7.8, -3.4, 0.8), (-8.0, -3.1, 1.0), (-6.9, -4.6, 0.7), (7.0, 5.0, 0.7), (-9.0, 0.2, 0.8)):
        daisy(x, y, 0.72, k)
    render(s, "grass")


def card():
    """A card lying on the lawn, a few blades of grass over its edges: the book's buttons are written on it.
    The frame is 210x130 stage px with the 140x64 card in the middle."""
    s = reset()
    lights(s, sun=2.6, ambient=0.45, sun_angle=10)
    ortho(s, 0, 0, 210, 130, res=4)
    catcher(s)
    random.seed(8)
    # a weathered, dull stock: it must never be brighter than the pages of the book
    stock = paper("card", "#aca286", "#6f5f3c", 0.1, mottle=0.2, browned=0.6)
    o = slab("card", (35, 33, 175, 97), 3, 0.17, 0.035, stock, step=1.5, round_px=3)
    a = o.data.attributes.new("edge", "FLOAT", "POINT")
    a.data.foreach_set("value", [min(v.co.x - X(35), X(175) - v.co.x, v.co.y - Y(97), Y(33) - v.co.y) * 100 for v in o.data.vertices])
    mats = [blade_mat("g0", "#2f6d0c", "#79b626"), blade_mat("g1", "#245c10", "#5d9d22"), blade_mat("g2", "#447a10", "#9cc43a")]
    # tufts rooted just outside the corners and sides, leaning over the card but clear of the writing
    for px, py, k in ((34, 100, 1.0), (54, 105, 0.75), (176, 99, 0.95), (29, 70, 0.7), (182, 47, 0.65), (138, 106, 0.7), (37, 29, 0.6), (101, 108, 0.55)):
        t = bpy.data.objects.new("t", clump(random.choice(mats), 15, 0.05, 0.42 * k, 0.026))
        t.location = (X(px), Y(py), 0.0)
        s.collection.objects.link(t)
    render(s, "card")


JOBS = {"open": open_book, "closed": closed_book, "cover": cover, "endpaper": endpaper, "grass": lawn, "card": card, "icon": icon}
os.makedirs(OUT, exist_ok=True)
for name in WHAT:
    JOBS[name]()
    print("DONE", name)
