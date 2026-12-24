# Renders one sandbag in Blender: a pillow of cloth, inflated, dropped on a floor and pressed flat by a weight.
# blender -b --factory-startup -P bag.py -- SEED OUT.png WIDTH SAMPLES LABEL.png
import bpy, math, sys, random
import bmesh
a=sys.argv[sys.argv.index('--')+1:]; seed=int(a[0]); out=a[1]; res=int(a[2]); samples=int(a[3])
random.seed(seed)
bpy.ops.wm.read_factory_settings(use_empty=True)
sc=bpy.context.scene
W,H=1.95,1.5; nx,ny=58,44
bm=bmesh.new(); grid={}
for s in (0,1):
    for i in range(nx+1):
        for j in range(ny+1):
            edge=i in(0,nx) or j in(0,ny)
            if edge and s==1: grid[s,i,j]=grid[0,i,j]; continue
            x=(i/nx-.5)*W; y=(j/ny-.5)*H
            z=0 if edge else (.03 if s else -.03)
            grid[s,i,j]=bm.verts.new((x+random.uniform(-.004,.004),y+random.uniform(-.004,.004),z+random.uniform(-.006,.006)))
uvl=bm.loops.layers.uv.new('UV')
for s in (0,1):
    for i in range(nx):
        for j in range(ny):
            vs=[grid[s,i,j],grid[s,i+1,j],grid[s,i+1,j+1],grid[s,i,j+1]]
            uv=[(i/nx,j/ny),((i+1)/nx,j/ny),((i+1)/nx,(j+1)/ny),(i/nx,(j+1)/ny)]
            if s==0: vs=vs[::-1]; uv=uv[::-1]
            f=bm.faces.new(vs); f.smooth=True
            for l,u in zip(f.loops,uv): l[uvl].uv=u
me=bpy.data.meshes.new('bag'); bm.to_mesh(me); ob=bpy.data.objects.new('bag',me); sc.collection.objects.link(ob)
bpy.context.view_layer.objects.active=ob; ob.select_set(True)
ob.location.z=.55
m=ob.modifiers.new('c','CLOTH'); st=m.settings
st.quality=4; st.mass=.35; st.tension_stiffness=18; st.compression_stiffness=6; st.shear_stiffness=8; st.bending_stiffness=.15
st.use_pressure=True; st.uniform_pressure_force=7.5+random.uniform(-1,1); st.air_damping=2
st.shrink_min=random.uniform(-.06,-.02)
m.collision_settings.use_self_collision=False; m.collision_settings.distance_min=.004
bpy.ops.mesh.primitive_plane_add(size=20); fl=bpy.context.object
fl.modifiers.new('col','COLLISION'); fl.collision.cloth_friction=20
# a weight dropped on top, so it sags like sand, not like a balloon
bpy.ops.mesh.primitive_cube_add(size=1); wt=bpy.context.object; wt.scale=(3,2,.2)
wt.modifiers.new('col','COLLISION'); wt.collision.cloth_friction=2
wt.location.z=1.9; wt.keyframe_insert('location',frame=1); wt.location.z=1.9; wt.keyframe_insert('location',frame=18)
wt.location.z=.80+random.uniform(-.05,.05); wt.rotation_euler=(random.uniform(-.06,.06),random.uniform(-.09,.09),0); wt.keyframe_insert('location',frame=42); wt.location.z=1.9; wt.keyframe_insert('location',frame=62)
sc.frame_end=80; m.point_cache.frame_end=80
for f in range(1,76): sc.frame_set(f)
dg=bpy.context.evaluated_depsgraph_get(); me2=bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
ob.modifiers.clear(); ob.data=me2; ob.matrix_world=ob.matrix_world
bpy.data.objects.remove(wt)
sub=ob.modifiers.new('s','SUBSURF'); sub.levels=sub.render_levels=3
tx=bpy.data.textures.new('lump','CLOUDS'); tx.noise_scale=.34; dm=ob.modifiers.new('d','DISPLACE'); dm.texture=tx; dm.strength=.06; dm.texture_coords='GLOBAL'
tx2=bpy.data.textures.new('lump2','CLOUDS'); tx2.noise_scale=.11; d2=ob.modifiers.new('d2','DISPLACE'); d2.texture=tx2; d2.strength=.018; d2.texture_coords='GLOBAL'
ob.rotation_euler[2]=random.uniform(-.09,.09)
for p in ob.data.polygons: p.use_smooth=True
zs=[(ob.matrix_world@v.co) for v in ob.data.vertices]
print('BBOX',[round(min(v[i] for v in zs),2) for i in range(3)],[round(max(v[i] for v in zs),2) for i in range(3)])
# burlap
mat=bpy.data.materials.new('burlap'); mat.use_nodes=True; ob.data.materials.clear(); ob.data.materials.append(mat)
nt=mat.node_tree; N=nt.nodes; L=nt.links
bs=next(n for n in N if n.type=='BSDF_PRINCIPLED'); bs.inputs['Roughness'].default_value=.95
tc=N.new('ShaderNodeTexCoord')
def wave(dirn,scale):
    mp=N.new('ShaderNodeMapping'); L.new(tc.outputs['UV'],mp.inputs[0]); mp.inputs['Scale'].default_value=(W,H,1)
    w=N.new('ShaderNodeTexWave'); w.bands_direction=dirn; w.inputs['Scale'].default_value=scale; w.inputs['Distortion'].default_value=2.2; w.inputs['Detail'].default_value=2; w.inputs['Detail Scale'].default_value=1.5
    L.new(mp.outputs[0],w.inputs['Vector']); return w
wx=wave('X',21); wy=wave('Y',21)
mul=N.new('ShaderNodeMath'); mul.operation='MULTIPLY'; L.new(wx.outputs['Fac'],mul.inputs[0]); L.new(wy.outputs['Fac'],mul.inputs[1])
ns=N.new('ShaderNodeTexNoise'); ns.inputs['Scale'].default_value=5; ns.inputs['Detail'].default_value=8; L.new(tc.outputs['UV'],ns.inputs['Vector'])
ramp=N.new('ShaderNodeValToRGB'); L.new(ns.outputs[0],ramp.inputs[0])
t=random.uniform(-.03,.03)
ramp.color_ramp.elements[0].position=.3; ramp.color_ramp.elements[0].color=(.40+t,.27+t,.13+t,1); ramp.color_ramp.elements[1].position=.72; ramp.color_ramp.elements[1].color=(.66+t,.49+t,.27+t,1)
mix=N.new('ShaderNodeMix'); mix.data_type='RGBA'; mix.blend_type='MULTIPLY'; mix.inputs[0].default_value=.6
r2=N.new('ShaderNodeValToRGB'); r2.color_ramp.elements[0].color=(.35,.3,.25,1); r2.color_ramp.elements[1].color=(1,1,1,1); r2.color_ramp.elements[1].position=.45; L.new(mul.outputs[0],r2.inputs[0])
L.new(ramp.outputs[0],mix.inputs[6]); L.new(r2.outputs[0],mix.inputs[7]); 
label=a[4] if len(a)>4 else ''
if label:
    img=bpy.data.images.load(label); im=N.new('ShaderNodeTexImage'); im.image=img; im.extension='CLIP'
    ge=N.new('ShaderNodeNewGeometry'); sx=N.new('ShaderNodeSeparateXYZ'); L.new(ge.outputs['Position'],sx.inputs[0])
    cb=N.new('ShaderNodeCombineXYZ')
    def ma(op,x,y):
        n=N.new('ShaderNodeMath'); n.operation=op; L.new(x,n.inputs[0]); n.inputs[1].default_value=y; return n.outputs[0]
    zmid=(min(v[2] for v in zs)+max(v[2] for v in zs))/2
    sw=N.new('ShaderNodeSeparateXYZ'); L.new(tc.outputs['Window'],sw.inputs[0])
    L.new(ma('ADD',ma('DIVIDE',ma('SUBTRACT',sw.outputs[0],.5),.70),.5),cb.inputs[0]); L.new(ma('ADD',ma('DIVIDE',ma('SUBTRACT',sw.outputs[1],.40),.389),.5),cb.inputs[1])
    L.new(cb.outputs[0],im.inputs['Vector'])
    # paint: worn where the weave is high, only on the front half
    nn=N.new('ShaderNodeTexNoise'); nn.inputs['Scale'].default_value=26; nn.inputs['Detail'].default_value=6; L.new(tc.outputs['UV'],nn.inputs['Vector'])
    wr=N.new('ShaderNodeValToRGB'); wr.color_ramp.elements[0].position=.30; wr.color_ramp.elements[1].position=.43; L.new(nn.outputs[0],wr.inputs[0])
    fr=N.new('ShaderNodeMath'); fr.operation='LESS_THAN'; L.new(sx.outputs[1],fr.inputs[0]); fr.inputs[1].default_value=.3
    m1=N.new('ShaderNodeMath'); m1.operation='MULTIPLY'; L.new(im.outputs['Alpha'],m1.inputs[0]); L.new(wr.outputs[0],m1.inputs[1])
    m2=N.new('ShaderNodeMath'); m2.operation='MULTIPLY'; L.new(m1.outputs[0],m2.inputs[0]); L.new(fr.outputs[0],m2.inputs[1])
    pm=N.new('ShaderNodeMix'); pm.data_type='RGBA'; L.new(m2.outputs[0],pm.inputs[0]); L.new(mix.outputs[2],pm.inputs[6]); pm.inputs[7].default_value=(.016,.013,.012,1)
    L.new(pm.outputs[2],bs.inputs['Base Color'])
else: L.new(mix.outputs[2],bs.inputs['Base Color'])
bp=N.new('ShaderNodeBump'); bp.inputs['Strength'].default_value=.55; bp.inputs['Distance'].default_value=.012; L.new(mul.outputs[0],bp.inputs['Height']); L.new(bp.outputs[0],bs.inputs['Normal'])
fl.is_shadow_catcher=False; fl.hide_render=True
def area(loc,e,size,rot):
    l=bpy.data.lights.new('l','AREA'); l.energy=e; l.size=size; o=bpy.data.objects.new('l',l); o.location=loc; o.rotation_euler=rot; sc.collection.objects.link(o)
area((-2.4,-1.6,4),330,.9,(math.radians(38),0,math.radians(-35)))
area((3,-3,1.4),40,3,(math.radians(70),0,math.radians(45)))
wd=bpy.data.worlds.new('w'); sc.world=wd; wd.use_nodes=True; wd.node_tree.nodes['Background'].inputs[0].default_value=(.75,.85,1,1); wd.node_tree.nodes['Background'].inputs[1].default_value=.28
cam=bpy.data.cameras.new('c'); cam.type='ORTHO'; cam.ortho_scale=2.3; co=bpy.data.objects.new('c',cam); sc.collection.objects.link(co); sc.camera=co
el=math.radians(13); co.location=(0,-8*math.cos(el),.3+8*math.sin(el)); co.rotation_euler=(math.pi/2-el,0,0)
sc.render.engine='CYCLES'; pr=bpy.context.preferences.addons['cycles'].preferences; pr.compute_device_type='METAL'; pr.get_devices()
for d in pr.devices: d.use=d.type=='METAL'
sc.cycles.device='GPU'; sc.cycles.samples=samples; sc.cycles.use_denoising=True; sc.render.film_transparent=True
sc.render.resolution_x=res; sc.render.resolution_y=int(res*.6); sc.view_settings.view_transform='Standard'
sc.render.image_settings.file_format='PNG'; sc.render.image_settings.color_mode='RGBA'; sc.render.filepath=out
bpy.ops.render.render(write_still=True)
