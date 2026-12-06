"""Bake the downloaded gantry crane GLB into a static mesh for the game."""
import argparse
import base64
import io
import json
import re
import struct
from pathlib import Path

import fast_simplification
import numpy as np
from PIL import Image


class Glb:
    def __init__(self, path):
        blob = path.read_bytes()
        if blob[:4] != b"glTF":
            raise ValueError(f"{path} is not a binary glTF file")
        length = struct.unpack_from("<I", blob, 12)[0]
        self.data = json.loads(blob[20:20 + length])
        self.binary = memoryview(blob)[28 + length:]
        self.images = {}

    def accessor(self, index):
        entry = self.data["accessors"][index]
        view = self.data["bufferViews"][entry["bufferView"]]
        dtype = np.dtype({5121: "u1", 5123: "<u2", 5125: "<u4", 5126: "<f4"}[entry["componentType"]])
        size = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4}[entry["type"]]
        offset = view.get("byteOffset", 0) + entry.get("byteOffset", 0)
        stride = view.get("byteStride", dtype.itemsize * size)
        return np.ndarray((entry["count"], size), dtype, self.binary, offset, (stride, dtype.itemsize))

    def image(self, texture):
        if texture not in self.images:
            entry = self.data["images"][self.data["textures"][texture]["source"]]
            view = self.data["bufferViews"][entry["bufferView"]]
            start = view.get("byteOffset", 0)
            image = Image.open(io.BytesIO(self.binary[start:start + view["byteLength"]])).convert("RGB")
            self.images[texture] = np.asarray(image)
        return self.images[texture]

    def walk(self):
        def visit(index, parent):
            node = self.data["nodes"][index]
            world = parent @ transform(node)
            if "mesh" in node:
                for primitive in self.data["meshes"][node["mesh"]]["primitives"]:
                    yield node.get("name", ""), primitive, world
            for child in node.get("children", []):
                yield from visit(child, world)

        for root in self.data["scenes"][self.data.get("scene", 0)]["nodes"]:
            yield from visit(root, np.eye(4))


def transform(node):
    if "matrix" in node:
        return np.asarray(node["matrix"]).reshape(4, 4).T
    x, y, z, w = node.get("rotation", [0, 0, 0, 1])
    rotation = np.array([
        [1 - 2 * (y*y + z*z), 2 * (x*y - z*w), 2 * (x*z + y*w)],
        [2 * (x*y + z*w), 1 - 2 * (x*x + z*z), 2 * (y*z - x*w)],
        [2 * (x*z - y*w), 2 * (y*z + x*w), 1 - 2 * (x*x + y*y)],
    ])
    matrix = np.eye(4)
    matrix[:3, :3] = rotation * np.array(node.get("scale", [1, 1, 1]))
    matrix[:3, 3] = node.get("translation", [0, 0, 0])
    return matrix


def nearest(points, original):
    nearest_indices = []
    for start in range(0, len(points), 256):
        query = points[start:start + 256]
        distances = np.sum((query[:, None] - original[None]) ** 2, axis=2)
        nearest_indices.extend(np.argmin(distances, axis=1))
    return np.asarray(nearest_indices, dtype=int)


def reduce_mesh(points, faces, wanted):
    if wanted >= len(faces):
        return points, faces, np.arange(len(points))
    unique, reverse = np.unique(points.round(5), axis=0, return_inverse=True)
    faces = reverse[faces]
    distinct = (faces[:, 0] != faces[:, 1]) & (faces[:, 0] != faces[:, 2]) & (faces[:, 1] != faces[:, 2])
    faces = faces[distinct]
    if wanted < len(faces):
        unique, faces = fast_simplification.simplify(unique, faces, target_count=wanted, agg=6)
    return unique, faces, nearest(unique, points)


def primitive_data(glb, primitive, matrix):
    attrs = primitive["attributes"]
    points = glb.accessor(attrs["POSITION"]) @ matrix[:3, :3].T + matrix[:3, 3]
    normals = glb.accessor(attrs["NORMAL"]) @ np.linalg.inv(matrix[:3, :3])
    faces = glb.accessor(primitive["indices"]).reshape(-1, 3).astype(np.int32)
    mat = glb.data["materials"][primitive.get("material", 0)]
    colors = np.ones_like(points)
    base = mat.get("pbrMetallicRoughness", {})
    texture = base.get("baseColorTexture")
    if texture and "TEXCOORD_0" in attrs:
        image = glb.image(texture["index"])
        uv = glb.accessor(attrs["TEXCOORD_0"])
        size = np.array([image.shape[1], image.shape[0]])
        pixel = np.minimum(((uv % 1) * size).astype(int), size - 1)
        colors = image[pixel[:, 1], pixel[:, 0]] / 255.0
    # glTF material factors multiply in linear space. Carry sRGB color to the runtime format.
    colors *= np.array(base.get("baseColorFactor", [1, 1, 1, 1])[:3]) ** (1 / 2.2)
    return points, normals, faces, colors


def bake(glb):
    all_points, all_normals, all_faces, all_colors = [], [], [], []
    count = 0
    for name, primitive, matrix in glb.walk():
        base_name = re.sub(r"\.\d+$", "", name)
        if base_name in {"Ladders", "Wheels"}:
            continue
        points, normals, faces, colors = primitive_data(glb, primitive, matrix)
        if len(faces) > 85:
            points, faces, source_points = reduce_mesh(points, faces, int(len(faces) * .65))
            normals, colors = normals[source_points], colors[source_points]
        lengths = np.linalg.norm(normals, axis=1, keepdims=True)
        normals = normals / np.maximum(lengths, .00001)
        all_points.append(points)
        all_normals.append(normals)
        all_colors.append(colors)
        all_faces.append(faces + count)
        count += len(points)
    points = np.concatenate(all_points)
    extent = (points.min(axis=0), points.max(axis=0))
    points -= [np.mean([p[0] for p in extent]), extent[0][1], np.mean([p[2] for p in extent])]
    faces = np.concatenate(all_faces)
    print("crane triangles", len(faces), "vertices", len(points), "extent", points.min(axis=0), points.max(axis=0))
    return points, np.concatenate(all_normals), np.concatenate(all_colors), faces


def packed_asset(baked):
    points, normals, colors, faces = baked
    scale = 100
    vertices = np.zeros(len(points), dtype=[("p", "<i2", 3), ("n", "i1", 3), ("color", "u1", 3), ("material", "u1")])
    vertices["p"] = np.rint(points * scale)
    vertices["n"] = np.rint(normals * 127)
    vertices["color"] = np.rint(colors * 255)
    if len(points) > 65535:
        raise ValueError("Runtime supports 16-bit indices")
    quantized = vertices["p"].astype(float)
    a, b, c = np.moveaxis(quantized[faces], 1, 0)
    faces = faces[np.any(np.cross(b - a, c - a), axis=1)]

    def encoded(data):
        text = base64.b64encode(data).decode("ascii")
        return "\n" + "\n".join(f"      '{text[i:i + 100]}'" + (" +" if i + 100 < len(text) else "")
                                for i in range(0, len(text), 100))

    return f"  BSR.crane = unpack({encoded(vertices.tobytes())}, {encoded(faces.astype('<u2').tobytes())}, {scale});\n"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("crane", type=Path)
    parser.add_argument("output", type=Path)
    arguments = parser.parse_args()
    result = """/* Licensed source and processing details are in ASSET-CREDITS.md. Generated by tools/asset-prep/mesh.py. */
(() => {
  function unpack(verticesCode, indicesCode, scale) {
    const raw = Uint8Array.from(atob(verticesCode), c => c.charCodeAt(0));
    const data = new DataView(raw.buffer);
    const vertices = new Float32Array(raw.length / 13 * 10);
    for (let src = 0, dst = 0; src < raw.length; src += 13, dst += 10) {
      for (let j = 0; j < 3; j++) {
        vertices[dst + j] = data.getInt16(src + j * 2, true) / scale;
        vertices[dst + j + 3] = data.getInt8(src + j + 6) / 127;
        vertices[dst + j + 6] = raw[src + j + 9] / 255;
      }
      vertices[dst + 9] = raw[src + 12];
    }
    const bytes = Uint8Array.from(atob(indicesCode), c => c.charCodeAt(0));
    return { vertices, indices: new Uint16Array(bytes.buffer) };
  }
"""
    result += packed_asset(bake(Glb(arguments.crane)))
    arguments.output.write_text(result + "})();\n", encoding="utf-8")


if __name__ == "__main__":
    main()
