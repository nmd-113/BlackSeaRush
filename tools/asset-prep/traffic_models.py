"""Bake pinned CC0 Tevy GLBs into the offline WebGL 1 vehicle format.

Run Blender with -- <source folder> <output JS>. Name input files <slug>-<lod>.glb.
The output uses a fixed 17 byte vertex with quantized positions, material and wheel pivots.
"""
import array
import base64
import json
import math
import struct
import sys
from pathlib import Path

import bpy
from mathutils import Vector


MODELS = {
    "vesper-r": ("supercar-v2", (1, 2)),
    "tomis-rs": ("rally-car", (1, 2)),
    "car": ("family-sedan", (2, 2)),
    "bus": ("city-bus", (1, 2)),
    "truck": ("team-truck", (1, 2)),
    "motorcycle": ("sport-motorcycle", (2, 2)),
}
VERTEX = struct.Struct("<3h3b4B2h")
UNITS = 2048


def solid(name, rgb):
    material = bpy.data.materials.new(name)
    material.diffuse_color = (*rgb, 1)
    return material


def ellipsoid(name, origin, radii, material, axis=None):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=14, ring_count=8, location=origin)
    obj = bpy.context.object
    obj.name = name
    obj.scale = radii
    if axis is not None:
        obj.rotation_euler = axis.to_track_quat("Z", "Y").to_euler()
    obj.data.materials.append(material)
    for poly in obj.data.polygons:
        poly.use_smooth = True


def limb(name, a, b, rx, ry, material):
    begin, end = Vector(a), Vector(b)
    ellipsoid(name, (begin+end)*.5, (rx, ry, (begin-end).length*.65), material, end-begin)


def rider():
    suit = solid("Rider textile", (.055, .074, .089))
    armor = solid("Rider shoulder protection", (.13, .17, .20))
    boots = solid("Rider leather", (.031, .035, .043))
    helmet = solid("Helmet shell", (.61, .65, .68))
    visor = solid("Helmet visor", (.05, .079, .115))
    limb("Crouching rider", (0, .25, .92), (0, -.16, 1.22), .20, .14, suit)
    ellipsoid("Helmet", (0, -.30, 1.38), (.133, .150, .142), helmet,
              Vector((0, -.35, 1)))
    ellipsoid("Visor", (0, -.397, 1.382), (.119, .070, .067), visor)
    for side in (-1, 1):
        hip = (side*.135, .23, .95)
        knee = (side*.235, -.22, .72)
        ankle = (side*.185, .19, .45)
        shoulder = (side*.19, -.17, 1.19)
        elbow = (side*.27, -.23, 1.01)
        grip = (side*.255, -.50, .98)
        limb("Rider thigh", hip, knee, .094, .089, suit)
        limb("Rider shin", knee, ankle, .069, .065, suit)
        limb("Rider boot", ankle, (side*.19, .02, .44), .057, .059, boots)
        limb("Rider sleeve", shoulder, elbow, .073, .064, armor)
        limb("Rider forearm", elbow, grip, .054, .049, suit)
        ellipsoid("Rider glove", grip, (.054, .066, .047), boots)


def material_info(material, paintable, images):
    name = material.name.lower()
    rgb = material.diffuse_color[:3]
    color_image = None
    if material.node_tree:
        shader = next((node for node in material.node_tree.nodes if node.type == "BSDF_PRINCIPLED"), None)
        if shader:
            socket = shader.inputs["Base Color"]
            rgb = socket.default_value[:3]
            if socket.is_linked:
                node = socket.links[0].from_node
                if node.type == "TEX_IMAGE" and node.image and node.image.size[0]:
                    image = node.image
                    if image.name not in images:
                        samples = array.array("f", [0.0]) * len(image.pixels)
                        image.pixels.foreach_get(samples)
                        images[image.name] = (image.size[:], samples)
                    color_image = images[image.name]
    if "light_rear" in name or "tail_light" in name or "lamp_red" in name or name in ("red", "lens_red"):
        kind = 6
    elif "light_front" in name or "headlight" in name or name in ("lamp", "light_drl"):
        kind = 5
    elif ("glass" in name or "backlight" in name) and "mirror" not in name:
        kind = 2
    elif paintable and (name in ("paint", "paint_body") or name.startswith("livery_blue")):
        kind = 1
    elif name in ("chrome", "brushed_metal", "exhaust"):
        kind = 4
    else:
        kind = 0
    return rgb, color_image, kind, name


def sample_color(material, uv):
    rgb, image, _, name = material
    if name=="mesh":
        # Bake dark grille metal. Subpixel perforations are noisy at the default resolution.
        return (26, 29, 33)
    if image and uv is not None:
        (w, h), samples = image
        x = int((uv.x % 1) * w) % w
        y = int((uv.y % 1) * h) % h
        idx = 4*(y*w+x)
        return tuple(max(0, min(255, round(channel*255))) for channel in samples[idx:idx+3])
    return tuple(round(255*max(0, min(1, channel))**.70) for channel in rgb)


def wheel_node(obj):
    current = obj
    while current:
        name = current.name.lower()
        if ("wheel_" in name or name.startswith("wheel.")) and "steering" not in name and not name.endswith("_mesh") and not name.endswith("_fittings"):
            return current
        current = current.parent
    return None


def encode(blob):
    return base64.b64encode(blob).decode("ascii")


def clean_faces(vertices, indices):
    seen = set()
    result = array.array("H")

    def pose_key(index):
        start = index*VERTEX.size
        # Include the axle only for moving wheel surfaces.
        pose = struct.unpack_from("<3h",vertices,start)
        if vertices[start+12] in (3, 7):
            pose += struct.unpack_from("<2h",vertices,start+13)
        return pose

    for offset in range(0, len(indices), 3):
        triangle = indices[offset:offset+3]
        a,b,c = (pose_key(index) for index in triangle)
        if a[3:]==b[3:]==c[3:]:
            u = [b[i]-a[i] for i in range(3)]
            v = [c[i]-a[i] for i in range(3)]
            if all(u[i-2]*v[i-1]==u[i-1]*v[i-2] for i in range(3)):
                continue
        key = tuple(sorted((a,b,c)))
        if key in seen:
            continue
        seen.add(key)
        result.extend(triangle)
    return result


def refine_material(model, kind, color, points):
    if model=="truck" and kind==6 and all(z>-6.9 for x,y,z in points):
        # Side reflectors are fixed trim. Only lamps on the rear respond to braking.
        return 0,(132,52,34)
    if model=="vesper-r" and kind==2 and all(abs(z)>1.65 and y<.89 for x,y,z in points):
        return 4,(93,110,127)
    if model=="car" and kind==0 and min(color)>128 and all(
        z>2.16 and .48<abs(x)<.90 and .62<y<.83 for x,y,z in points
    ):
        # Bright forward inserts in the sedan's textured housings serve as lenses.
        return 5,color
    return kind,color


def bake(path, model, fallback_lod):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(path))
    if model == "motorcycle":
        rider()
    bpy.context.view_layer.update()
    objects = [obj for obj in bpy.context.scene.objects if obj.type == "MESH" and "kickstand" not in obj.name]
    ymin, ymax, zmin = math.inf, -math.inf, math.inf
    for obj in objects:
        for vert in obj.data.vertices:
            _, y, z = obj.matrix_world @ vert.co
            ymin, ymax, zmin = min(y, ymin), max(y, ymax), min(z, zmin)
    middle = (ymin+ymax)*.5
    paw = model in ("vesper-r", "tomis-rs", "car", "bus")
    vertices = bytearray()
    indices = array.array("H")
    seen = {}
    images = {}
    wheels = set()
    depsgraph = bpy.context.evaluated_depsgraph_get()
    for obj in objects:
        if any(tag in obj.name.lower() for tag in ("steering_wheel", "belts_headrests", "screen_driver")):
            continue
        if (fallback_lod or (model=="vesper-r" and path.stem.endswith("-1"))) and len(obj.data.polygons)>160:
            detail = obj.modifiers.new("Distance simplification", "DECIMATE")
            detail.ratio = .55
            bpy.context.view_layer.update()
        evaluated = obj.evaluated_get(depsgraph)
        mesh = evaluated.to_mesh()
        mesh.calc_loop_triangles()
        normals = mesh.corner_normals
        uv_data = mesh.uv_layers.active.data if mesh.uv_layers.active else None
        world = obj.matrix_world
        normal_matrix = world.to_3x3().inverted_safe().transposed()
        pivot = wheel_node(obj)
        axle = pivot.matrix_world.translation if pivot else None
        axle_y, axle_z = (axle.z-zmin, middle-axle.y) if pivot else (0, 0)
        if axle:
            wheels.add((round(axle_y, 3), round(axle_z, 3)))
        materials = [material_info(m, paw, images) if m else ((.4, .4, .4), None, 0, "")
                     for m in mesh.materials] or [((.4, .4, .4), None, 0, "")]
        points = [world @ v.co for v in mesh.vertices]
        for triangle in mesh.loop_triangles:
            material = materials[triangle.material_index]
            if material[3].startswith("panel_gap"):
                continue
            shape = [(x,z-zmin,middle-y) for x,y,z in (points[i] for i in triangle.vertices)]
            for corner in triangle.loops:
                x, y, z = points[mesh.loops[corner].vertex_index]
                nx, ny, nz = (normal_matrix @ normals[corner].vector).normalized()
                color = sample_color(material, uv_data[corner].uv if uv_data else None)
                kind = material[2]
                if material[3]=="lens_clear" and y<middle-1.6:
                    kind = 5
                if model == "motorcycle" and "sport-motorcycle_body" in material[3] and material[1] is None:
                    if axle is not None:
                        outer = math.hypot(z-zmin-axle_y, middle-y-axle_z)
                        kind = 3 if outer>axle_y*.72 else 7
                        color = (24,27,31) if kind==3 else (101,108,115)
                    elif z>.44 and abs(x)>.105 and -.65<y<.56:
                        color = (202,201,187)
                    else:
                        color = (44,48,54)
                elif axle is not None:
                    kind = 3 if "tire" in material[3] or "rubber" in material[3] or max(color)<76 else 7
                kind,color = refine_material(model,kind,color,shape)
                packed = VERTEX.pack(round(x*UNITS), round((z-zmin)*UNITS), round((middle-y)*UNITS),
                                     round(nx*127), round(nz*127), round(-ny*127),
                                     *color, kind, round(axle_y*UNITS), round(axle_z*UNITS))
                index = seen.get(packed)
                if index is None:
                    index = len(seen)
                    seen[packed] = index
                    vertices.extend(packed)
                indices.append(index)
        evaluated.to_mesh_clear()
    indices = clean_faces(vertices, indices)
    print(f"{model}: {len(seen)} vertices, {len(indices)//3} triangles, wheels {sorted(wheels)}", flush=True)
    return [encode(vertices), encode(indices.tobytes())]


def main():
    source, output = map(Path, sys.argv[sys.argv.index("--")+1:])
    bank = {}
    for model, (slug, levels) in MODELS.items():
        bank[model] = [bake(source / f"{slug}-{lod}.glb", model, i==1 and levels[0]==levels[1])
                       for i, lod in enumerate(levels)]
    output.write_text("// Generated by tools/asset-prep/traffic_models.py. See ASSET-CREDITS.md.\n"
                      "BSR.vehicleArt = " + json.dumps(bank, separators=(",", ":")) + ";\n",
                      encoding="utf-8")


if __name__ == "__main__":
    main()
