"""把船體烘焙成貼圖並輸出 GLB。

烘焙：Blender 先算好縫隙陰影（AO）、邊緣磨損與倒角法線，存成三張貼圖；
遊戲只要貼上去，不必即時計算，也不需要真的做出每一道倒角。
"""
import math

import bmesh
import bpy
from mathutils import Vector

from ship_kit import to_blender

MATERIALS = ('hull', 'glow', 'window')


def to_object(ship, name):
    bmesh.ops.remove_doubles(ship.mesh, verts=ship.mesh.verts, dist=1e-5)
    mesh = bpy.data.meshes.new(name)
    ship.mesh.to_mesh(mesh)
    ship.mesh.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    mesh.shade_smooth()
    mesh.set_sharp_from_angle(angle=math.radians(32))
    return obj


def select_only(obj):
    bpy.ops.object.select_all(action='DESELECT')
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj


def set_materials(mesh, materials, slots):
    """materials.clear() 會把每個面的材質編號歸零，所以要重新寫回。"""
    mesh.materials.clear()
    for material in materials:
        mesh.materials.append(material)
    mesh.polygons.foreach_set('material_index', slots)
    mesh.update()


class Nodes:
    """少量包裝，讓節點接線讀起來像算式。"""

    def __init__(self, material):
        material.use_nodes = True
        self.tree = material.node_tree
        self.tree.nodes.clear()

    def add(self, kind, **settings):
        node = self.tree.nodes.new(kind)
        for key, value in settings.items():
            setattr(node, key, value)
        return node

    def link(self, source, target):
        self.tree.links.new(source, target)

    def math(self, operation, a, b, clamp=False):
        node = self.add('ShaderNodeMath', operation=operation, use_clamp=clamp)
        for socket, value in zip(node.inputs, (a, b)):
            if isinstance(value, (int, float)):
                socket.default_value = value
            else:
                self.link(value, socket)
        return node.outputs[0]


def use_gpu(scene):
    preferences = bpy.context.preferences.addons['cycles'].preferences
    try:
        preferences.compute_device_type = 'OPTIX'
        preferences.get_devices()
        for device in preferences.devices:
            device.use = device.type == 'OPTIX'
        scene.cycles.device = 'GPU'
    except TypeError:
        print('沒有可用的 NVIDIA 顯示卡，改用 CPU 烘焙')


def bake_textures(obj, name, resolution):
    size = max(obj.dimensions)
    images = {
        key: bpy.data.images.new(f'{name}_{key}', resolution, resolution, is_data=key != 'base')
        for key in ('base', 'orm', 'normal')
    }
    material = bpy.data.materials.new('bake')
    n = Nodes(material)
    output = n.add('ShaderNodeOutputMaterial')
    emission = n.add('ShaderNodeEmission')
    tint = n.add('ShaderNodeVertexColor', layer_name='tint')

    occlusion = n.add('ShaderNodeAmbientOcclusion', samples=16)
    occlusion.inputs['Distance'].default_value = size * 0.035
    ao = occlusion.outputs['AO']

    position = n.add('ShaderNodeTexCoord')
    noise_node = n.add('ShaderNodeTexNoise')
    noise_node.inputs['Scale'].default_value = 54 / size
    noise_node.inputs['Detail'].default_value = 8
    n.link(position.outputs['Object'], noise_node.inputs['Vector'])
    noise = noise_node.outputs[0]

    # 倒角後的法線和原本的法線差越多，代表越靠近邊緣，油漆越容易磨掉
    bevel = n.add('ShaderNodeBevel', samples=8)
    bevel.inputs['Radius'].default_value = size * 0.0016
    geometry = n.add('ShaderNodeNewGeometry')
    facing = n.add('ShaderNodeVectorMath', operation='DOT_PRODUCT')
    n.link(bevel.outputs[0], facing.inputs[0])
    n.link(geometry.outputs['Normal'], facing.inputs[1])
    edge = n.math('MULTIPLY', n.math('SUBTRACT', 1, facing.outputs['Value']), 7, True)
    patchy = n.math('MULTIPLY', n.math('SUBTRACT', noise, 0.38), 4, True)
    wear = n.math('MULTIPLY', edge, patchy, True)

    # 底色 = 塗裝 × 縫隙陰影 × 髒污，邊緣再混入裸露金屬色
    crevice = n.math('ADD', 0.1, n.math('MULTIPLY', n.math('POWER', ao, 1.5), 0.9))
    grime = n.math('ADD', 0.72, n.math('MULTIPLY', noise, 0.5))
    shaded = n.add('ShaderNodeVectorMath', operation='SCALE')
    n.link(tint.outputs['Color'], shaded.inputs[0])
    n.link(n.math('MULTIPLY', crevice, grime), shaded.inputs['Scale'])
    base = n.add('ShaderNodeMix', data_type='RGBA')
    n.link(wear, base.inputs[0])
    n.link(shaded.outputs[0], base.inputs[6])
    base.inputs[7].default_value = (0.5, 0.5, 0.52, 1)

    # ORM：紅 = 遮蔽、綠 = 粗糙度、藍 = 金屬度（glTF 規定的排列）
    orm = n.add('ShaderNodeCombineColor')
    rough = n.math('ADD', n.math('MULTIPLY', tint.outputs['Alpha'], 0.75), n.math('MULTIPLY', noise, 0.25), True)
    n.link(ao, orm.inputs[0])
    n.link(rough, orm.inputs[1])
    n.link(n.math('ADD', 0.45, n.math('MULTIPLY', wear, 0.5)), orm.inputs[2])

    surface = n.add('ShaderNodeBsdfPrincipled')
    n.link(bevel.outputs[0], surface.inputs['Normal'])
    target = n.add('ShaderNodeTexImage')
    n.tree.nodes.active = target

    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = 24
    scene.render.bake.margin = 6
    use_gpu(scene)

    slots = [face.material_index for face in obj.data.polygons]
    set_materials(obj.data, [material] * len(MATERIALS), slots)
    for key, source in (('base', base.outputs[2]), ('orm', orm.outputs[0])):
        target.image = images[key]
        n.link(source, emission.inputs[0])
        n.link(emission.outputs[0], output.inputs[0])
        bpy.ops.object.bake(type='EMIT')
    target.image = images['normal']
    n.link(surface.outputs[0], output.inputs[0])
    bpy.ops.object.bake(type='NORMAL')
    images['orm'].scale(resolution // 2, resolution // 2)  # 粗糙度看不出細節差異，縮小省流量
    for image in images.values():
        image.pack()
    return images, slots


def hull_material(images):
    material = bpy.data.materials.new('hull')
    n = Nodes(material)
    output = n.add('ShaderNodeOutputMaterial')
    surface = n.add('ShaderNodeBsdfPrincipled')
    n.link(surface.outputs[0], output.inputs[0])
    textures = {key: n.add('ShaderNodeTexImage', image=image) for key, image in images.items()}
    n.link(textures['base'].outputs[0], surface.inputs['Base Color'])
    channels = n.add('ShaderNodeSeparateColor')
    n.link(textures['orm'].outputs[0], channels.inputs[0])
    n.link(channels.outputs[1], surface.inputs['Roughness'])
    n.link(channels.outputs[2], surface.inputs['Metallic'])
    normal = n.add('ShaderNodeNormalMap')
    n.link(textures['normal'].outputs[0], normal.inputs['Color'])
    n.link(normal.outputs[0], surface.inputs['Normal'])
    return material


def split_parts(hull, parts):
    """把砲塔從船體切成獨立物件，原點放在轉軸上。"""
    for index, (name, pivot) in enumerate(parts[1:], start=1):
        origin = to_blender(pivot)
        piece = bmesh.new()
        piece.from_mesh(hull.data)
        layer = piece.faces.layers.int['part']
        bmesh.ops.delete(piece, geom=[f for f in piece.faces if f[layer] != index], context='FACES')
        bmesh.ops.translate(piece, verts=piece.verts, vec=-origin)
        mesh = hull.data.copy()
        piece.to_mesh(mesh)
        piece.free()
        obj = bpy.data.objects.new(name, mesh)
        obj.location = origin
        obj.parent = hull
        bpy.context.collection.objects.link(obj)
    rest = bmesh.new()
    rest.from_mesh(hull.data)
    layer = rest.faces.layers.int['part']
    bmesh.ops.delete(rest, geom=[f for f in rest.faces if f[layer] != 0], context='FACES')
    rest.to_mesh(hull.data)
    rest.free()


def add_marks(hull, marks):
    """空物件：名稱是用途，縮放是大小。"""
    for index, (kind, position, size) in enumerate(marks):
        empty = bpy.data.objects.new(f'{kind}_{index}', None)
        empty.location = to_blender(position)
        empty.scale = Vector((size, size, size))
        empty.parent = hull
        bpy.context.collection.objects.link(empty)


def export(name, detailed, simple, resolution, path):
    hull = to_object(detailed, 'hull')
    triangles = sum(len(face.vertices) - 2 for face in hull.data.polygons)
    select_only(hull)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(50), island_margin=0.0012)
    bpy.ops.object.mode_set(mode='OBJECT')
    images, slots = bake_textures(hull, name, resolution)
    materials = [hull_material(images)] + [bpy.data.materials.new(key) for key in MATERIALS[1:]]
    set_materials(hull.data, materials, slots)
    hull.data.color_attributes.remove(hull.data.color_attributes['tint'])
    size = hull.dimensions.copy()
    split_parts(hull, detailed.parts)
    add_marks(hull, detailed.marks)

    far = to_object(simple, 'far')  # 遠距離版只帶頂點色，不需要貼圖
    far_triangles = sum(len(face.vertices) - 2 for face in far.data.polygons)
    plain = bpy.data.materials.new('far')
    set_materials(far.data, [plain], [0] * len(far.data.polygons))
    while far.data.uv_layers:
        far.data.uv_layers.remove(far.data.uv_layers[0])

    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.export_scene.gltf(
        filepath=path,
        export_format='GLB',
        export_image_format='WEBP',
        export_image_quality=68,
        export_vertex_color='ACTIVE',
        export_draco_mesh_compression_enable=True,
        export_draco_position_quantization=14,
        export_draco_normal_quantization=9,
        export_draco_texcoord_quantization=13,
    )
    print(f'SHIP {name}: {triangles} 面，遠距離版 {far_triangles} 面，'
          f'寬 {size.x:.1f} 長 {size.y:.1f} 高 {size.z:.1f}，零件 {len(detailed.parts)}')
