"""Build the course authoring scene and export its offline game data.

Run with Blender -b --python-exit-code 1 --python blender_course.py -- SNAPSHOT ASSETS JS BLEND.
"""
import base64
import json
import math
import struct
import sys
from pathlib import Path

import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree


sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
from race_coupe import build as build_race_coupe


SNAPSHOT, ASSETS, OUTPUT, BLEND = map(Path, sys.argv[sys.argv.index("--") + 1:])
COURSE = json.loads(SNAPSHOT.read_text())
SUN = Vector((-.474, .859, .19)).normalized()


def new_collection(name):
    collection = bpy.data.collections.new(name)
    bpy.context.scene.collection.children.link(collection)
    return collection


def move(obj, collection):
    for old in list(obj.users_collection):
        old.objects.unlink(obj)
    collection.objects.link(obj)
    return obj


def editor_pos(x, y, z):
    return x, z, y


def game_pos(p):
    return p.x, p.z, p.y


def material(name, color):
    m = bpy.data.materials.new(name)
    m.diffuse_color = (*color, 1)
    return m


def mesh(name, verts, faces, collection, mat):
    md = bpy.data.meshes.new(name)
    md.from_pydata(verts, [], faces)
    md.update()
    obj = bpy.data.objects.new(name, md)
    collection.objects.link(obj)
    md.materials.append(mat)
    return obj


def box(name, pos, dimensions, collection, mat, angle=0, bevel=0):
    bpy.ops.mesh.primitive_cube_add(size=1, location=pos)
    obj = move(bpy.context.object, collection)
    obj.name = name
    obj.scale = dimensions
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    obj.rotation_euler.z = -angle
    obj.data.materials.append(mat)
    if bevel:
        mod = obj.modifiers.new("Rounded fabrication edges", 'BEVEL')
        mod.width, mod.segments = bevel, 2
        obj.modifiers.new("Weighted corner normals", 'WEIGHTED_NORMAL')
    return obj


def import_model(path, name, collection):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=str(path))
    added = [o for o in bpy.data.objects if o not in before]
    for obj in added:
        move(obj, collection)
    models = [o for o in added if o.type == 'MESH']
    if not models:
        raise ValueError(f"{name} has no meshes")
    return models


def geometry(objects):
    deps = bpy.context.evaluated_depsgraph_get()
    vertices, triangle_faces = [], []
    for obj in objects:
        copy = obj.evaluated_get(deps)
        md = copy.to_mesh()
        md.calc_loop_triangles()
        start = len(vertices)
        vertices.extend(copy.matrix_world @ v.co for v in md.vertices)
        triangle_faces.extend(tuple(start + i for i in t.vertices) for t in md.loop_triangles)
        copy.to_mesh_clear()
    return BVHTree.FromPolygons(vertices, triangle_faces, all_triangles=True)


def packed_asset(objects, bvh, remove_duplicate_faces=False):
    deps = bpy.context.evaluated_depsgraph_get()
    points, elements, seen = [], [], {}
    sky = (Vector((.37, .22, .90)), Vector((-.50, .33, .77)), Vector((.21, -.56, .80)))
    for obj in objects:
        evaluated = obj.evaluated_get(deps)
        md = evaluated.to_mesh()
        md.calc_loop_triangles()
        matrix = evaluated.matrix_world
        normals = matrix.to_3x3().inverted_safe().transposed()
        for triangle in md.loop_triangles:
            mat = md.materials[triangle.material_index] if md.materials else None
            tint = tuple(mat.diffuse_color[:3]) if mat else (.53, .59, .61)
            for li in reversed(triangle.loops):
                vertex = md.vertices[md.loops[li].vertex_index]
                p = matrix @ vertex.co
                n = (normals @ md.corner_normals[li].vector).normalized()
                origin = p + n * .008
                occluded = sum(bvh.ray_cast(origin, direction, .56)[0] is not None
                               for direction in sky if n.dot(direction) > .02)
                ao = 1 - .13 * occluded
                daylight = 1.0 if bvh.ray_cast(origin, SUN, .65)[0] is None else .84
                k = (*map(lambda x: round(x * 2048), game_pos(p)),
                     *map(lambda x: round(x * 127), game_pos(n)),
                     *(min(255, round(c * ao * daylight * 255)) for c in tint))
                if k not in seen:
                    seen[k] = len(points)
                    points.append(k)
                elements.append(seen[k])
        evaluated.to_mesh_clear()
    if remove_duplicate_faces:
        faces, unique = set(), []
        for i in range(0, len(elements), 3):
            face = elements[i:i+3]
            key = tuple(sorted(points[index][:3] for index in face))
            if key not in faces:
                faces.add(key)
                unique.extend(face)
        elements = unique
    vertices = b''.join(struct.pack('<hhhbbbBBB', *p) for p in points)
    return {"vertices": base64.b64encode(vertices).decode(), "indices": base64.b64encode(struct.pack(f'<{len(elements)}H', *elements)).decode()}


bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.scene.world = bpy.data.worlds.new("Constanța sunset")
bpy.context.scene.world.color = (.23, .27, .33)
track = new_collection("01 Drivable surfaces")
collision = new_collection("02 Shared collision footprints")
details = new_collection("03 Game prop masters")
road_mat = material("Asphalt", (.17, .18, .19))
track_mat = material("Ramp deck", (.29, .38, .44))
proxy_mat = material("Collision volumes", (.51, .38, .28))
dark = material("Painted steel", (.29, .37, .40))
shell = material("Tread plate", (.47, .52, .53))
guard = material("Amber paint", (.91, .51, .16))

stations = COURSE["stations"]
verts = [editor_pos(p["x"], p["y"], p["z"]) for frame in stations for p in (frame["left"], frame["center"], frame["right"])]
faces = [(i, i+3, i+4, i+1) for i in range(len(verts)-3) if i % 3 < 2]
road = mesh("Boulevard, city, port and yard", verts, faces, track, road_mat)
mesh("Split route banked takeoff",
     [editor_pos(*v) for row in COURSE["ramp"] for v in row],
     [(i, i+3, i+4, i+1) for i in range(len(COURSE["ramp"])*3-3) if i % 3 < 2],
     track, track_mat)
major = []
for p in COURSE["solids"]:
    if p["type"] not in {"hotel", "pavilion", "marina", "tidehouse", "dock", "container", "tower", "tank", "city", "warehouse", "viaduct"}:
        continue
    major.append(box(p["type"], editor_pos(p["x"], p["y"] + p["height"]/2, p["z"]),
                     (p["w"], p["l"], p["height"]), collision, proxy_mat, p["yaw"]))
bpy.context.view_layer.update()
course_bvh = geometry(major)
lighting = []
for frame in stations:
    for key in ("left", "center", "right"):
        p = Vector(editor_pos(*(frame[key][dimension] for dimension in "xyz"))) + Vector((0, 0, .13))
        sun_blocked = course_bvh.ray_cast(p, SUN, 49)[0] is not None
        ao = sum(course_bvh.ray_cast(p, direction, 16)[0] is not None for direction in
                 (Vector((.82, .05, .57)), Vector((-.82, .05, .57)), Vector((.05, .82, .57)), Vector((.05, -.82, .57))))
        lighting.append(round(255 * (1 - .19 * sun_blocked - .038 * ao)))
light = road.data.attributes.new("Daylight and ambient occlusion", 'FLOAT', 'POINT')
for entry, value in zip(light.data, lighting):
    entry.value = value / 255

lamp = import_model(ASSETS / "street-lamp.glb", "Street lamp", details)
bpy.ops.object.select_all(action='DESELECT')
for obj in lamp:
    for slot in obj.material_slots:
        if slot.material:
            slot.material.diffuse_color = (.38, .43, .44, 1)
    bpy.context.view_layer.objects.active = obj
    mod = obj.modifiers.new("Street LOD", 'DECIMATE')
    mod.ratio = min(1, 420 / sum(len(o.data.polygons) for o in lamp))
bpy.context.view_layer.update()
lamp_asset = packed_asset(lamp, geometry(lamp), remove_duplicate_faces=True)

truck = [
    box("Service tractor chassis", (0, 0, .67), (2.34, 6.7, .40), details, dark, bevel=.07),
    box("Service tractor cab", (0, 1.65, 1.78), (2.32, 2.26, 2.24), details, guard, bevel=.12),
    box("Cab glass", (0, 2.50, 2.23), (2.02, .38, .59), details, dark, bevel=.05),
    box("Service equipment body", (0, -1.41, 1.89), (2.45, 3.40, 2.52), details, shell, bevel=.10),
    box("Rear buffer", (0, -3.08, .73), (2.51, .30, .32), details, guard, bevel=.04)
]
for x in (-1.10, 1.10):
    for y in (-2.12, -.98, 1.80):
        bpy.ops.mesh.primitive_cylinder_add(vertices=10, radius=.45, depth=.32,
                                           location=(x,y,.46), rotation=(0,math.pi/2,0))
        wheel = move(bpy.context.object, details)
        wheel.data.materials.append(dark)
        truck.append(wheel)
bpy.context.view_layer.update()
truck_asset = packed_asset(truck, geometry(truck))

pylons = []
for base in (-1.25, 1.25):
    pylons.append(box("Ramp marker footing", (base,0,.10), (.56,.59,.20), details, dark, bevel=.04))
    pylons.append(box("Ramp marker body", (base,0,.62), (.36,.41,1.10), details, guard, bevel=.05))
    pylons.append(box("Ramp marker reflective panel", (base,-.213,.81), (.26,.04,.39), details, shell, bevel=.02))
bpy.context.view_layer.update()
marker_asset = packed_asset(pylons, geometry(pylons))

hero = new_collection("04 Harbour GT race coupe")
coupe = build_race_coupe(hero, mesh, box, material)
bpy.context.view_layer.update()
coupe_bvh = geometry([obj for group in coupe.values() for obj in group])
car_asset = [[kind, packed_asset(objects, coupe_bvh)] for kind, objects in coupe.items()]
for collection in (details, hero):
    for obj in collection.objects:
        obj.hide_render = True
        obj.hide_set(True)
sun = bpy.data.lights.new("Waterfront key", 'SUN')
sun.energy = 2.1
sun_obj = bpy.data.objects.new("Waterfront key", sun)
bpy.context.scene.collection.objects.link(sun_obj)
sun_obj.rotation_euler = (-SUN).to_track_quat('-Z','Y').to_euler()
collision.hide_render = False
bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=str(BLEND), compress=True)

data = {"streetLamp":lamp_asset, "serviceTruck":truck_asset, "rampMarkers":marker_asset, "raceCoupe":car_asset,
        "light":base64.b64encode(bytes(lighting)).decode(),
        "lightStart":stations[0]["s"], "lightStep":stations[1]["s"] - stations[0]["s"]}
OUTPUT.write_text("// Blender course export. See tools/asset-prep/blender_course.py.\nBSR.courseArt = " +
                  json.dumps(data, separators=(",",":")) + ";\n", encoding="utf-8")
print("Exported", len(major), "collision volumes and", len(lighting), "lighting samples.")
