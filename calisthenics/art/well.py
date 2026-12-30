"""The Well: hero, Keeper and shaft, rendered with Cycles. python well.py out.png [key=value ...]"""
import bpy, bmesh, json, math, random, sys, os
from mathutils import Vector, Matrix, noise, Euler
HERE = os.path.dirname(os.path.abspath(__file__)); out = os.path.abspath(sys.argv[1]); O = dict(a.split('=') for a in sys.argv[2:])
opt = lambda k, d: type(d)(O.get(k, d))
rnd = random.Random(7)
bpy.ops.wm.read_factory_settings(use_empty=True); S = bpy.context.scene

# ---------- materials ----------
def mat(name):
    m = bpy.data.materials.new(name); m.use_nodes = True; n = m.node_tree; return m, n, n.nodes['Principled BSDF']
def link(n, a, b): n.links.new(a, b)
def rock_mat(name, base, crack=0.0, scale=1.0):
    m, n, p = mat(name); N = n.nodes
    co = N.new('ShaderNodeTexCoord'); big = N.new('ShaderNodeTexNoise'); big.inputs['Scale'].default_value = 1.7 * scale; big.inputs['Detail'].default_value = 12; big.inputs['Roughness'].default_value = .68
    fine = N.new('ShaderNodeTexNoise'); fine.inputs['Scale'].default_value = 14 * scale; fine.inputs['Detail'].default_value = 8; fine.inputs['Roughness'].default_value = .7
    geo = N.new('ShaderNodeNewGeometry')
    for t in (big, fine): link(n, geo.outputs['Position'] if crack == 0 else co.outputs['Object'], t.inputs['Vector'])
    ramp = N.new('ShaderNodeValToRGB'); ramp.color_ramp.elements[0].color = (*[c * .35 for c in base], 1); ramp.color_ramp.elements[1].color = (*[c * 1.7 for c in base], 1); ramp.color_ramp.elements[0].position = .32; ramp.color_ramp.elements[1].position = .72
    link(n, big.outputs['Fac'], ramp.inputs['Fac']); link(n, ramp.outputs['Color'], p.inputs['Base Color'])
    rough = N.new('ShaderNodeMapRange'); rough.inputs['To Min'].default_value = .42; rough.inputs['To Max'].default_value = .95; link(n, fine.outputs['Fac'], rough.inputs['Value']); link(n, rough.outputs['Result'], p.inputs['Roughness'])
    b1 = N.new('ShaderNodeBump'); b1.inputs['Strength'].default_value = .9; b1.inputs['Distance'].default_value = .16; link(n, big.outputs['Fac'], b1.inputs['Height'])
    b2 = N.new('ShaderNodeBump'); b2.inputs['Strength'].default_value = .6; b2.inputs['Distance'].default_value = .03; link(n, fine.outputs['Fac'], b2.inputs['Height']); link(n, b1.outputs['Normal'], b2.inputs['Normal'])
    last = b2
    if crack:
        warp = N.new('ShaderNodeTexNoise'); warp.inputs['Scale'].default_value = 3; warp.inputs['Detail'].default_value = 5; link(n, co.outputs['Object'], warp.inputs['Vector'])
        mix = N.new('ShaderNodeVectorMath'); mix.operation = 'MULTIPLY_ADD'; mix.inputs[1].default_value = (.35, .35, .35); link(n, warp.outputs['Color'], mix.inputs[0]); link(n, co.outputs['Object'], mix.inputs[2])
        v = N.new('ShaderNodeTexVoronoi'); v.feature = 'DISTANCE_TO_EDGE'; v.inputs['Scale'].default_value = 1.9; link(n, mix.outputs['Vector'], v.inputs['Vector'])
        r = N.new('ShaderNodeMapRange'); r.inputs['From Min'].default_value = .0; r.inputs['From Max'].default_value = .035; r.inputs['To Min'].default_value = 1; r.inputs['To Max'].default_value = 0; link(n, v.outputs['Distance'], r.inputs['Value'])
        mask = N.new('ShaderNodeMapRange'); mask.inputs['From Min'].default_value = .5; mask.inputs['From Max'].default_value = .62; link(n, warp.outputs['Fac'], mask.inputs['Value'])
        mul = N.new('ShaderNodeMath'); mul.operation = 'MULTIPLY'; link(n, r.outputs['Result'], mul.inputs[0]); link(n, mask.outputs['Result'], mul.inputs[1])
        st = N.new('ShaderNodeMath'); st.operation = 'MULTIPLY'; st.inputs[1].default_value = crack; link(n, mul.outputs[0], st.inputs[0]); link(n, st.outputs[0], p.inputs['Emission Strength']); p.inputs['Emission Color'].default_value = (1, 1, 1, 1)
        b3 = N.new('ShaderNodeBump'); b3.inputs['Strength'].default_value = 1; b3.inputs['Distance'].default_value = .09; b3.invert = True; link(n, r.outputs['Result'], b3.inputs['Height']); link(n, b2.outputs['Normal'], b3.inputs['Normal']); last = b3
    link(n, last.outputs['Normal'], p.inputs['Normal']); return m
def glow_mat(name, colour, power):
    m = bpy.data.materials.new(name); m.use_nodes = True; n = m.node_tree; n.nodes.clear(); e = n.nodes.new('ShaderNodeEmission'); e.inputs['Color'].default_value = (*colour, 1); e.inputs['Strength'].default_value = power; o = n.nodes.new('ShaderNodeOutputMaterial'); link(n, e.outputs[0], o.inputs['Surface']); return m
STONE = rock_mat('stone', (.045, .043, .05)); FLESH = rock_mat('keeper', (.05, .046, .052), crack=opt('crack', 26.0)); FIRE = glow_mat('fire', (1, 1, 1), opt('fire', 9.0)); HOT = glow_mat('hot', (1, 1, 1), 40)

# ---------- rocks ----------
def boulder(name, w, h, d, material, points=26, seed=0, level=3, rough=.07):
    r = random.Random(seed); bm = bmesh.new()
    for _ in range(points):
        v = Vector([r.uniform(-1, 1) for _ in range(3)]); k = max(abs(c) for c in v); v = v / k * r.uniform(.72, 1)
        bm.verts.new((v.x * w / 2, v.y * d / 2, v.z * h / 2))
    hull = bmesh.ops.convex_hull(bm, input=bm.verts); bmesh.ops.delete(bm, geom=[g for g in hull['geom_interior'] if isinstance(g, bmesh.types.BMVert)], context='VERTS')
    bmesh.ops.triangulate(bm, faces=bm.faces); bmesh.ops.bevel(bm, geom=list(bm.edges), offset=min(w, h, d) * .035, segments=2, affect='EDGES', profile=.6)
    bmesh.ops.triangulate(bm, faces=bm.faces)
    for _ in range(level):
        long = [e for e in bm.edges if e.calc_length() > min(w, h, d) * .055]
        if not long or len(bm.verts) > 14000: break
        bmesh.ops.subdivide_edges(bm, edges=long, cuts=1); bmesh.ops.triangulate(bm, faces=bm.faces)
    bm.normal_update(); size = min(w, h, d); off = Vector((seed * 3.1, seed * 1.7, seed * .9))
    for v in bm.verts:
        q = v.co / size + off; v.co += v.normal * size * rough * ((noise.ridged_multi_fractal(q * 1.6, 1, 2.1, 4, .9, 2) - 1.2) * .55 + noise.noise(q * 6) * .35)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); me.materials.append(material)
    for p in me.polygons: p.use_smooth = True
    ob = bpy.data.objects.new(name, me); S.collection.objects.link(ob); return ob

# ---------- the shaft ----------
kinds = [boulder(f'wall{i}', rnd.uniform(1.2, 2.2), rnd.uniform(1.4, 3), rnd.uniform(1.2, 2.2), STONE, seed=20 + i) for i in range(9)]
for k in kinds: k.hide_render = True
def place(kind, at, turn, size):
    o = bpy.data.objects.new('w', kinds[kind].data); S.collection.objects.link(o); o.location = at; o.rotation_euler = turn; o.scale = size; return o
for ring in range(13):
    y = -3.5 + ring * 1.55
    for i in range(24):
        a = i / 24 * 2 * math.pi + rnd.uniform(-.1, .1); far = 5.6 + rnd.uniform(-.35, .8) + (ring % 3 == 0) * -.35
        s = rnd.uniform(.75, 1.35); place(rnd.randrange(9), (math.cos(a) * far, y + rnd.uniform(-.5, .5), .4 + math.sin(a) * far), (rnd.uniform(-.4, .4), a * -1 + rnd.uniform(-.4, .4), rnd.uniform(-3, 3)), (s, s, s * rnd.uniform(.8, 1.3)))
for _ in range(60):  # things torn loose, hanging in the air
    a = rnd.uniform(0, 6.28); f = rnd.uniform(3.1, 5); s = rnd.uniform(.05, .22); place(rnd.randrange(9), (math.cos(a) * f, rnd.uniform(-1, 11), .4 + math.sin(a) * f), [rnd.uniform(0, 6) for _ in range(3)], (s, s, s * 1.3))
fire = bpy.data.meshes.new('fire'); bm = bmesh.new(); bmesh.ops.create_circle(bm, cap_ends=True, radius=5.2, segments=48); bm.to_mesh(fire); bm.free(); fire.materials.append(FIRE)
f = bpy.data.objects.new('fire', fire); f.location = (0, 15.5, .6); f.rotation_euler = (math.pi / 2, 0, 0); S.collection.objects.link(f)

# ---------- the Keeper ----------
BODY = [(0, 0, 1.95, .5, .78, .8, .85, 0), (0, 0, 2.27, .74, .95, .3, .52, 0), (0, 0, 1.62, .78, .6, .34, .5, 0), (1, .52, 1.02, .1, 1.18, 1.25, 1.15, .16), (0, 0, .2, .05, 1.05, .85, .95, 0), (1, .42, -.42, 0, .88, .78, .9, -.12), (1, 1.42, 1.62, 0, 1.42, 1.1, 1.3, -.32), (1, 1.62, 2.34, -.1, .5, 1.15, .52, -.42), (1, 1.14, 2.4, -.25, .38, .95, .42, -.2), (1, 2.05, 2.0, -.05, .38, .85, .44, -.8),
    (1, 1.86, .72, .14, .86, 1.18, .92, .1), (1, 2.06, -.32, .42, 1.14, 1.42, 1.15, .06), (1, 2.42, .05, .3, .32, .85, .46, -.35), (1, 2.02, -1.3, .62, 1.12, .9, 1.15, 0), (1, .72, -1.12, .1, .9, 1.1, .96, .08), (1, .84, -1.86, .3, 1.08, .6, 1.3, 0), (0, 0, 2.6, -.4, .42, 1.0, .46, 0), (1, .5, 2.48, -.5, .34, .78, .36, -.25), (0, 0, 1.02, .66, .5, .8, .42, 0)]
keeper = bpy.data.objects.new('keeper', None); S.collection.objects.link(keeper)
def on(ob, x, y, z, turn=0): ob.parent = keeper; ob.location = (x, -z, y); ob.rotation_euler = (0, -turn, 0)
for i, (pair, x, y, z, w, h, d, turn) in enumerate(BODY):
    for s in ((1, -1) if pair else (1,)): on(boulder(f'k{i}{s}', w * 1.06, h * 1.06, d * 1.06, FLESH, points=34, seed=100 + i * 2 + s, rough=.085), x * s, y, z, turn * s)
for i in range(120):  # rubble in the joints
    pair, x, y, z, w, h, d, turn = BODY[rnd.randrange(3, 16)]; s = rnd.choice((1, -1)) if pair else 1; k = rnd.uniform(.1, .3); a, b = rnd.uniform(0, 6.28), rnd.uniform(.42, .56)
    on(boulder(f'r{i}', k, k * rnd.uniform(.8, 1.7), k, FLESH, points=12, seed=300 + i, level=1), x * s + math.cos(a) * w * b, y + math.sin(a) * h * b, z + rnd.uniform(-.2, .55) * d, rnd.uniform(-1, 1))
def ball(r, m, at, scale=(1, 1, 1)):
    bpy.ops.mesh.primitive_uv_sphere_add(radius=r, segments=24, ring_count=12); o = bpy.context.object; o.data.materials.append(m); o.scale = scale; on(o, *at); return o
for s in (1, -1): e = ball(.09, HOT, (.2 * s, 1.97, .93), (1.25, .5, .36)); e.rotation_euler = (0, -.32 * s, 0)
ball(.24, HOT, (0, 1.02, .83)); keeper.location = (.55, .4, .15); keeper.scale = (1.14,) * 3

# ---------- the hero ----------
def body():
    verts, faces, group = [], {}, None
    for l in open(f'{HERE}/mh/base.obj'):
        t = l.split()
        if not t: continue
        if t[0] == 'v': verts.append(Vector(map(float, t[1:4])))
        elif t[0] == 'g': group = t[1]
        elif t[0] == 'f': faces.setdefault(group, []).append([int(x.split('/')[0]) - 1 for x in t[1:]])
    for name, w in (('universal-male-young-maxmuscle-averageweight', .85), ('asian-male-young', .5), ('caucasian-male-young', .5), ('male-young-maxmuscle-averageweight-idealproportions', .9), ('male-young-maxmuscle-averageweight-maxheight', .25)):
        for l in open(f'{HERE}/mh/{name}.target'):
            if l[0] != '#' and l.strip(): i, *d = l.split(); verts[int(i)] += Vector(map(float, d)) * w
    skel = json.load(open(f'{HERE}/mh/default.mhskel')); weights = json.load(open(f'{HERE}/mh/default_weights.mhw'))['weights']
    conv = lambda v: Vector((v.x, -v.z, v.y)) * .1
    joint = {k: conv(sum((verts[i] for i in ids), Vector()) / len(ids)) for k, ids in skel['joints'].items()}
    arm = bpy.data.objects.new('rig', bpy.data.armatures.new('rig')); S.collection.objects.link(arm); bpy.context.view_layer.objects.active = arm; bpy.ops.object.mode_set(mode='EDIT')
    for n, b in skel['bones'].items(): e = arm.data.edit_bones.new(n); e.head, e.tail = joint[b['head']], joint[b['tail']]
    for n, b in skel['bones'].items():
        if b['parent']: arm.data.edit_bones[n].parent = arm.data.edit_bones[b['parent']]
    bpy.ops.object.mode_set(mode='OBJECT')
    owner = {}
    for b, rows in weights.items():
        for i, w in rows: owner.setdefault(i, []).append((b, w))
    def skin(name, polys, m, puff=0, keep=None):
        used = sorted({i for p in polys for i in p}); at = {i: k for k, i in enumerate(used)}
        me = bpy.data.meshes.new(name); me.from_pydata([conv(verts[i]) for i in used], [], [[at[i] for i in p] for p in polys]); me.update()
        if puff:
            bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(me); bm.free(); me.update()
            no = [v.normal.copy() for v in me.vertices]
            for v, n in zip(me.vertices, no): q = v.co * 7; v.co += n * puff * (1 + .55 * noise.noise(Vector((q.x * 1.4, q.y * 1.4, q.z * .7))) + .5 * abs(noise.noise(Vector((q.x * 2, q.y * 2, q.z * 3.6)))))
        me.materials.append(m)
        for p in me.polygons: p.use_smooth = True
        ob = bpy.data.objects.new(name, me); S.collection.objects.link(ob); vg = {}
        for i in used:
            for b, w in owner.get(i, ()): vg.setdefault(b, ob.vertex_groups.get(b) or ob.vertex_groups.new(name=b)).add([at[i]], w, 'REPLACE')
        a = ob.modifiers.new('rig', 'ARMATURE'); a.object = arm; a.use_deform_preserve_volume = True; ob.parent = arm
        if puff: so = ob.modifiers.new('thick', 'SOLIDIFY'); so.thickness = .006
        sub = ob.modifiers.new('sub', 'SUBSURF'); sub.levels = sub.render_levels = 2; return ob
    return verts, faces, joint, owner, skin, arm, conv
verts, faces, joint, owner, skin, arm, conv = body()
sk, n, p = mat('skin'); p.inputs['Base Color'].default_value = (.32, .17, .11, 1); p.inputs['Roughness'].default_value = .42; p.inputs['Subsurface Weight'].default_value = .12
wet = n.nodes.new('ShaderNodeTexNoise'); wet.inputs['Scale'].default_value = 90; bp = n.nodes.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = .12; link(n, wet.outputs['Fac'], bp.inputs['Height']); link(n, bp.outputs['Normal'], p.inputs['Normal'])
def cloth_mat(name, c, rough):
    m, n, p = mat(name); p.inputs['Base Color'].default_value = (*c, 1); p.inputs['Roughness'].default_value = rough; p.inputs['Sheen Weight'].default_value = .35
    t = n.nodes.new('ShaderNodeTexNoise'); t.inputs['Scale'].default_value = 26; t.inputs['Detail'].default_value = 6; b = n.nodes.new('ShaderNodeBump'); b.inputs['Strength'].default_value = .35; b.inputs['Distance'].default_value = .02; link(n, t.outputs['Fac'], b.inputs['Height']); link(n, b.outputs['Normal'], p.inputs['Normal']); return m
CLOTH, PANTS, HAIR = cloth_mat('vest', (.018, .018, .022), .8), cloth_mat('pants', (.026, .026, .032), .85), cloth_mat('hair', (.012, .01, .012), .38)
main = skin('body', faces['body'], sk)
main_bone = lambda i: max(owner.get(i, [('none', 0)]), key=lambda b: b[1])[0]
mean = lambda poly: sum((conv(verts[i]) for i in poly), Vector()) / len(poly)
tights = faces['helper-tights']; waist = joint['spine05____head'].z + .05; ankle = joint['foot.L____head'].z + .05; neck = joint['neck01____head'].z; wide = abs(joint['upperarm01.L____head'].x)
print('CLOTH', waist, ankle, neck, wide, len(tights), sum(ankle < mean(q).z < waist + .03 for q in tights), [round(mean(q).z, 2) for q in tights[::300]], main_bone(tights[0][0]))
skin('pants', [q for q in tights if ankle < mean(q).z < waist + .03 and abs(mean(q).x) < .34 and not main_bone(q[0]).startswith(('lowerarm', 'wrist', 'finger', 'metacarpal', 'upperarm'))], PANTS, .02)
skin('vest', [q for q in tights if waist - .05 < mean(q).z < neck + .015 and abs(mean(q).x) < wide + .012 and not main_bone(q[0]).startswith(('lowerarm', 'upperarm', 'wrist', 'finger', 'metacarpal'))], CLOTH, .012)
def spikes():
    head = [q for q in faces['body'] if main_bone(q[0]).startswith('head')]; me = bpy.data.meshes.new('hair'); bm = bmesh.new(); r = random.Random(3)
    top = max(mean(q).z for q in head); mid = Vector((0, joint['head____head'].y, top - .11)); front = min(mean(q).y for q in head)
    for q in head:
        c = mean(q); d = c - mid
        if c.z < top - .17 or (c.y < front + .05 and c.z < top - .055) or abs(c.x) > .085: continue
        for _ in range(3):
            n = d.normalized(); way = (n * .9 + Vector((r.uniform(-.5, .5), .55 + r.uniform(-.2, .4), r.uniform(-.55, .25)))).normalized(); size = r.uniform(.05, .095); at = c + n * -.004 + Vector([r.uniform(-.008, .008) for _ in range(3)])
            rot = way.to_track_quat('Z', 'Y').to_matrix().to_4x4(); bmesh.ops.create_cone(bm, segments=6, radius1=.017, radius2=.0008, depth=size, matrix=Matrix.Translation(at + way * size * .42) @ rot)
    bm.to_mesh(me); bm.free(); me.materials.append(HAIR)
    for p in me.polygons: p.use_smooth = True
    o = bpy.data.objects.new('hair', me); S.collection.objects.link(o); g = o.vertex_groups.new(name='head'); g.add(range(len(me.vertices)), 1, 'REPLACE'); a = o.modifiers.new('rig', 'ARMATURE'); a.object = arm; o.parent = arm
spikes()
def turn(bone, x=0, y=0, z=0):
    """Turns a bone about the world's axes, in degrees."""
    b = arm.pose.bones.get(bone)
    if not b: print('no bone', bone); return
    rest = b.bone.matrix_local.to_3x3(); w = Euler([math.radians(v) for v in (x, y, z)]).to_matrix(); b.rotation_mode = 'QUATERNION'; b.rotation_quaternion = (rest.inverted() @ w @ rest).to_quaternion()
for s, k in (('L', 1), ('R', -1)):
    turn(f'upperarm01.{s}', y=33 * k); turn(f'lowerarm01.{s}', x=-16, y=8 * k); turn(f'upperleg01.{s}', y=-5 * k)
    for f_ in range(1, 6):
        for j in range(1, 4): turn(f'finger{f_}-{j}.{s}', y=(50 if f_ > 1 else 22) * k)
turn('head', x=-14); turn('spine02', x=4)
for o in S.objects:
    if o.name in ('pants', 'vest', 'body', 'hair'): print('OBJ', o.name, len(o.data.polygons), [round(c, 2) for c in o.bound_box[0]], [round(c, 2) for c in o.bound_box[6]], len(o.vertex_groups))
if 'dry' in O: sys.exit()
low = min((arm.matrix_world @ conv(verts[i])).z for q in faces['body'] for i in q)
size = opt('hero', 1.0); arm.scale = (size,) * 3; arm.rotation_euler = (0, 0, math.radians(180 + 14)); arm.location = (-.62, -4.1, -1.62 - low * size)
ledge = boulder('ledge', 3.4, 1.0, 2.0, STONE, points=30, seed=77, level=5, rough=.05); ledge.location = (-.7, -4.2, -2.1)

# ---------- light, air, camera ----------
def lamp(kind, at, power, colour, size=1, aim=None):
    l = bpy.data.lights.new('l', kind); l.energy = power; l.color = colour
    if kind == 'AREA': l.size = size
    o = bpy.data.objects.new('l', l); o.location = at; S.collection.objects.link(o)
    if aim: o.rotation_euler = (Vector(aim) - Vector(at)).to_track_quat('-Z', 'Y').to_euler()
    return o
part = O.get('part', 'all'); W = (1, 1, 1)
for g in ('fire', 'heart', 'key'): bpy.context.view_layer.lightgroups.add(name=g)
def grp(o, g): o.lightgroup = g; return o
grp(lamp('AREA', (0, 5.2, 3.6), opt('rim', 1500.0), W, 5, (0, 0, .8)), 'fire'); grp(lamp('AREA', (0, 4.2, -3), 500, W, 4, (0, 0, 0)), 'fire'); grp(lamp('AREA', (0, 14.8, .6), opt('mouth', 5200.0), W, 9, (0, 0, .6)), 'fire')
grp(lamp('POINT', (.55, -1.35, 1.2), opt('heart', 70.0), W), 'heart'); grp(lamp('AREA', (-5, -7.5, 6), opt('key', 420.0), W, 3, (0, 0, .5)), 'key'); grp(lamp('AREA', (4.5, -8, 1), opt('key', 420.0) * .16, W, 4, (0, 0, .5)), 'key')
w = bpy.data.worlds.new('w'); S.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (1, 1, 1, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .006; w.lightgroup = 'key'
f.hide_render = True
for o in S.objects:
    if o.type != 'MESH': continue
    boss = o.parent == keeper; me_ = o.parent == arm or o == ledge
    if boss: o.lightgroup = 'heart'
    if part == 'shaft' and (boss or me_): o.hide_render = True
    if part == 'keeper' and not boss: o.visible_camera = False
    if part == 'keeper' and me_: o.hide_render = True
    if part == 'hero' and not me_: o.visible_camera = False
S.render.film_transparent = part != 'all'
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); S.collection.objects.link(cam); S.camera = cam; cam.location = (0, -8.4, .1); cam.rotation_euler = (Vector((0, 0, .32)) - cam.location).to_track_quat('-Z', 'Y').to_euler(); cam.data.angle = math.radians(54); cam.data.dof.use_dof = part == 'all'; cam.data.dof.focus_distance = 6.6; cam.data.dof.aperture_fstop = 1.6
S.render.engine = 'CYCLES'; c = S.cycles; c.device = 'CPU'; c.samples = opt('samples', 48); c.use_denoising = True; c.denoiser = 'OPENIMAGEDENOISE'; c.max_bounces = 5; c.volume_bounces = 0; c.use_adaptive_sampling = True; c.adaptive_threshold = .03
S.render.threads_mode = 'FIXED'; S.render.threads = opt('threads', 3); S.render.resolution_x = opt('w', 390); S.render.resolution_y = opt('h', 520); S.render.filepath = out; S.render.image_settings.file_format = 'PNG'
v_ = bpy.context.view_layer; v_.use_pass_z = True; S.render.image_settings.file_format = 'OPEN_EXR_MULTILAYER' if S.render.image_settings.bl_rna.properties.get('media_type') is None else S.render.image_settings.file_format
if hasattr(S.render.image_settings, 'media_type'): S.render.image_settings.media_type = 'MULTI_LAYER_IMAGE'; S.render.image_settings.file_format = 'OPEN_EXR_MULTILAYER'
S.render.image_settings.color_depth = '16'; S.view_settings.view_transform = 'Raw' if 'Raw' in [t.name for t in S.view_settings.bl_rna.properties['view_transform'].enum_items] else 'Standard'
bpy.ops.render.render(write_still=True)
