"""The same pictures by Blender's Cycles: on an NVIDIA card when there is one, else on the processor.

    python render/blender.py scene.json picture.jpg [share of samples] [size factor]

Reads the scene and the materials with draw.py, so both programs show the same house.
"""
import json
import math
import sys
import tempfile
import time
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).parent))
import draw  # noqa: E402
import plants  # noqa: E402

import bpy  # noqa: E402
from mathutils import Matrix, Vector  # noqa: E402

draw.bitmap = lambda a: {"type": "bitmap", "data": a}
#: From the axes of the app (y up) to those of Blender (z up).
TURN = np.array([[1, 0, 0], [0, 0, -1], [0, 1, 0]], "f4")
UP = Matrix(((1, 0, 0, 0), (0, 0, -1, 0), (0, 1, 0, 0), (0, 0, 0, 1)))


def device() -> str:
    """The fastest thing that can draw here."""
    p = bpy.context.preferences.addons["cycles"].preferences
    for kind in ("OPTIX", "CUDA", "HIP", "ONEAPI", "METAL"):
        try:
            p.compute_device_type = kind
            p.get_devices()
        except (TypeError, RuntimeError):
            continue
        own = [d for d in p.devices if d.type == kind]
        if own:
            for d in p.devices:
                d.use = d.type == kind
            return f"{kind} {own[0].name}"
    return "CPU"


def image(a: np.ndarray, raw: bool):
    h, w = a.shape[:2]
    # Whole bytes take a quarter of the memory of the card.
    full = np.ones((h, w, 4), "f4")
    full[..., : a.shape[2]] = a if a.shape[2] > 1 else 0
    if a.shape[2] == 1:
        full[..., :3] = a
    if not raw:
        c = np.clip(full[..., :3], 0, 1)
        full[..., :3] = np.where(c <= 0.0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - 0.055)
    im = bpy.data.images.new("p", w, h, alpha=False, float_buffer=False)
    im.colorspace_settings.name = "Non-Color" if raw else "sRGB"
    im.pixels.foreach_set(full[::-1].ravel())
    im.pack()
    return im


class Material:
    def __init__(self, surface: dict, name: str = "m"):
        self.m = bpy.data.materials.new(name)
        self.m.use_nodes = True
        self.tree = self.m.node_tree
        self.tree.nodes.clear()
        out = self.tree.nodes.new("ShaderNodeOutputMaterial")
        self.link(self.shader(surface), out.inputs[0])

    def node(self, kind: str, **inputs):
        n = self.tree.nodes.new(f"ShaderNode{kind}")
        for key, value in inputs.items():
            self.set(n.inputs[key.replace("_", " ")], value)
        return n

    def link(self, a, b):
        self.tree.links.new(a, b)

    def set(self, socket, value, raw=True):
        if isinstance(value, dict) and value["type"] == "bitmap":
            n = self.tree.nodes.new("ShaderNodeTexImage")
            n.image = image(value["data"], raw)
            self.link(n.outputs[0], socket)
        elif isinstance(value, dict):
            socket.default_value = (*value["value"], 1)
        elif hasattr(value, "links"):
            self.link(value, socket)
        else:
            socket.default_value = value

    def shader(self, s: dict):
        kind = s["type"]
        if kind == "twosided":
            return self.shader(s["bsdf"])
        if kind == "normalmap":
            out = self.shader(s["bsdf"])
            n = self.node("NormalMap")
            self.set(n.inputs["Color"], s["normalmap"])
            self.link(n.outputs[0], out.node.inputs["Normal"])
            return out
        if kind == "mask":
            mix = self.node("MixShader")
            self.set(mix.inputs[0], s["opacity"])
            self.link(self.node("BsdfTransparent").outputs[0], mix.inputs[1])
            self.link(self.shader(s["bsdf"]), mix.inputs[2])
            return mix.outputs[0]
        if kind == "diffuse":
            return self.node("BsdfDiffuse", Color=s["reflectance"]).outputs[0]
        if kind == "conductor":
            return self.node("BsdfGlossy", Color=draw.rgb([0.95, 0.95, 0.95]), Roughness=0.01).outputs[0]
        if kind == "thindielectric":
            # A pane: what is seen through it is not bent, and light passes without noise.
            clear = self.node("BsdfTransparent")
            if "specular_transmittance" in s:
                self.set(clear.inputs[0], s["specular_transmittance"])
            mix = self.node("MixShader")
            self.link(self.node("Fresnel", IOR=1.75).outputs[0], mix.inputs[0])
            self.link(clear.outputs[0], mix.inputs[1])
            self.link(self.node("BsdfGlossy", Roughness=0.0).outputs[0], mix.inputs[2])
            return mix.outputs[0]
        if kind == "glow":
            return self.node("Emission", Color=draw.rgb(s["color"]), Strength=s["power"]).outputs[0]
        n = self.node("BsdfPrincipled")
        self.set(n.inputs["Base Color"], s["base_color"], raw=False)
        self.set(n.inputs["Roughness"], s.get("roughness", 0.6))
        self.set(n.inputs["Metallic"], s.get("metallic", 0.0))
        n.inputs["Specular IOR Level"].default_value = float(s.get("specular", 0.5))
        return n.outputs[0]


def mesh(points: np.ndarray, uv, normals, material, name="m"):
    n = len(points)
    m = bpy.data.meshes.new(name)
    m.vertices.add(n)
    m.vertices.foreach_set("co", np.ascontiguousarray(points, "f4").ravel())
    m.loops.add(n)
    m.loops.foreach_set("vertex_index", np.arange(n, dtype="i4"))
    m.polygons.add(n // 3)
    m.polygons.foreach_set("loop_start", np.arange(0, n, 3, dtype="i4"))
    if uv is not None:
        m.uv_layers.new(name="uv").data.foreach_set("uv", np.ascontiguousarray(uv, "f4").ravel())
    m.materials.append(material)
    m.update(calc_edges=True)
    if normals is not None:
        m.polygons.foreach_set("use_smooth", np.ones(n // 3, bool))
        long = np.linalg.norm(normals, axis=1, keepdims=True)
        m.normals_split_custom_set_from_vertices((normals / np.maximum(long, 1e-6)).tolist())
    else:
        m.polygons.foreach_set("use_smooth", np.zeros(n // 3, bool))
    return m


def put(data, at: Matrix = UP):
    o = bpy.data.objects.new("o", data)
    bpy.context.scene.collection.objects.link(o)
    o.matrix_world = at
    return o


def build(scene: dict, spp: int, threads: int) -> None:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    own = bpy.context.scene
    materials: dict = {}
    for name, m in scene["materials"].items():
        materials[name] = Material({"type": "glow", "color": draw.linear(m["color"]), "power": m.get("power", 8)} if m.get("kind") == "glow" else draw.look(m), name).m
    for part in scene["meshes"]:
        m = scene["materials"][part["material"]]
        p = draw.numbers(part["points"], 10_000)
        if not len(p):
            continue
        uv = draw.box_uv(p, m.get("size", 1), m.get("turn", False)) if m.get("map") else None
        nor = draw.numbers(part["normals"], 1000) if part.get("normals") else None
        put(mesh(p, uv, nor, materials[part["material"]]))
    groups: dict = {}

    def place(key: str, parts, at: dict) -> None:
        if key not in groups:
            groups[key] = parts()
        s = at.get("s", 1)
        scale = s if isinstance(s, list) else [s, s, s]
        turn = UP @ Matrix.Translation((at["x"], at["y"], at["z"])) @ Matrix.Rotation(math.radians(float(at.get("turn", 0))), 4, "Y") @ Matrix.Diagonal((*scale, 1))
        for data in groups[key]:
            put(data, turn)

    for at in scene.get("models", []):
        place(f"{at['name']}/{at.get('node', '')}", lambda: [mesh(p, uv * [1, -1] + [0, 1], n, Material(s).m) for p, uv, n, s in draw.model(at["name"], at.get("node", ""))], at)
    greens: dict = {}

    def green(key):
        what, c = key
        if key not in greens:
            greens[key] = Material({"type": "principled", "base_color": draw.rgb(c), "roughness": 0.35 if what == "fruit" else 0.55, "specular": 0.35 if what != "bark" else 0.1}).m
        return greens[key]

    for at in scene.get("plants", []):
        key = json.dumps({k: v for k, v in at.items() if k not in "xyz" and k != "turn"})
        place(key, lambda: [mesh(p, None, None, green(k)) for k, p in draw.plant(at).items() if len(p)], at)
    eye, to = scene["camera"]["from"], scene["camera"]["to"]
    if scene.get("grass"):
        blades = plants.grass(scene["grass"], eye, int(scene.get("blades", 260_000)), np.random.default_rng(4))
        cut = len(blades) // 9 * 3
        for k, c in enumerate([(0.085, 0.145, 0.035), (0.115, 0.18, 0.045), (0.155, 0.2, 0.065)]):
            put(mesh(blades[k * cut : (k + 1) * cut], None, None, green(("leaf", c))))
    for lamp in scene.get("lamps", []):
        w, h = lamp["w"] / 2, lamp["h"] / 2
        p = np.array([[-w, -h, 0], [w, -h, 0], [w, h, 0], [-w, -h, 0], [w, h, 0], [-w, h, 0]], "f4")
        a, b = (UP @ Vector(lamp[k]) for k in ("from", "to"))
        put(mesh(p, None, None, Material({"type": "glow", "color": draw.linear(lamp.get("color", "#ffffff")), "power": lamp["power"]}).m), Matrix.Translation(a) @ (b - a).to_track_quat("-Z", "Y").to_matrix().to_4x4())
    world = bpy.data.worlds.new("w")
    own.world = world
    world.use_nodes = True
    tree = world.node_tree
    back = next(n for n in tree.nodes if n.type == "BACKGROUND")
    if scene.get("sun"):
        sky = tree.nodes.new("ShaderNodeTexEnvironment")
        sky.image = bpy.data.images.load(str(draw.ASSETS / "sky.hdr"))
        w, h = sky.image.size
        px = np.empty(w * h * 4, "f4")
        sky.image.pixels.foreach_get(px)
        x = int(px.reshape(h, w, 4)[..., :3].sum(2).argmax()) % w
        sx, sz = scene["sun"]
        # Where the sun of the photo is and where the sun of the plot is, both around the upright axis.
        photo = math.pi - 2 * math.pi * (x + 0.5) / w
        spin = tree.nodes.new("ShaderNodeMapping")
        spin.inputs["Rotation"].default_value[2] = photo - math.atan2(-sz, sx)
        way = tree.nodes.new("ShaderNodeTexCoord")
        tree.links.new(way.outputs["Generated"], spin.inputs[0])
        tree.links.new(spin.outputs[0], sky.inputs[0])
        tree.links.new(sky.outputs[0], back.inputs[0])
        back.inputs[1].default_value = float(scene.get("light", 1))
    else:
        back.inputs[0].default_value = (*(float(x) for x in draw.linear(scene.get("back", "#dfe3e6"))), 1)
        back.inputs[1].default_value = float(scene.get("light", 1))
    cam = bpy.data.cameras.new("c")
    cam.sensor_fit, cam.angle, cam.clip_start, cam.clip_end = "HORIZONTAL", math.radians(scene["camera"]["fov"]), 0.05, 2000
    a, b = UP @ Vector(eye), UP @ Vector(to)
    way = b - a
    flat = abs(way.x) + abs(way.y) < 1e-3
    own.camera = put(cam, Matrix.Translation(a) @ (Matrix.Identity(4) if flat else way.to_track_quat("-Z", "Y").to_matrix().to_4x4()))
    r = own.render
    r.engine = "CYCLES"
    r.resolution_x, r.resolution_y, r.resolution_percentage = scene["w"], scene["h"], 100
    r.film_transparent = bool(scene.get("clear"))
    r.threads_mode, r.threads = "FIXED", threads
    r.image_settings.file_format, r.image_settings.color_mode, r.image_settings.color_depth = "OPEN_EXR", "RGBA", "32"
    own.view_settings.view_transform = "Raw"
    c = own.cycles
    c.samples, c.use_adaptive_sampling, c.use_denoising = spp, True, True
    c.adaptive_threshold = 0.02
    c.denoiser = "OPENIMAGEDENOISE"
    c.max_bounces, c.diffuse_bounces, c.glossy_bounces, c.transparent_max_bounces = int(scene.get("depth", 7)), 5, 5, 12
    c.sample_clamp_indirect = 8
    c.caustics_reflective = c.caustics_refractive = False


def shoot(on: str) -> np.ndarray:
    own = bpy.context.scene
    own.cycles.device = "CPU" if on == "CPU" else "GPU"
    with tempfile.TemporaryDirectory() as folder:
        own.render.filepath = str(Path(folder) / "p.exr")
        bpy.ops.render.render(write_still=True)
        im = bpy.data.images.load(own.render.filepath)
        w, h = im.size
        px = np.empty(w * h * 4, "f4")
        im.pixels.foreach_get(px)
        bpy.data.images.remove(im)
    px = px.reshape(h, w, 4)[::-1]
    if not np.isfinite(px).all() or px[..., :3].max() <= 0:
        raise RuntimeError("empty picture")
    return px


def picture(scene: dict, threads: int = 0, share: float = 1.0) -> tuple:
    import os

    threads = threads or os.cpu_count() or 1
    began = time.time()
    build(scene, max(8, int(scene.get("spp", 64) * share)), threads)
    on = device()
    ready = time.time()
    try:
        px = shoot(on)
    except RuntimeError as error:
        if on == "CPU":
            raise
        print("  Videokarta chiza olmadi, protsessor bilan chiziladi:", str(error)[:120])
        on = "CPU"
        px = shoot(on)
    out, exposure = draw.finish(px[..., :3], px[..., 3] < 0.5 if scene.get("clear") else None, scene)
    return out, {"on": on, "load": round(ready - began, 1), "render": round(time.time() - ready, 1), "exposure": round(exposure, 3)}


if __name__ == "__main__":
    from PIL import Image

    scene = draw.read(sys.argv[1])
    if len(sys.argv) > 4:
        scene["w"], scene["h"] = (round(scene[k] * float(sys.argv[4])) for k in "wh")
    out, spent = picture(scene, share=float(sys.argv[3]) if len(sys.argv) > 3 else 1)
    Image.fromarray(out).save(sys.argv[2], quality=90)
    print(Path(sys.argv[2]).name, spent)
