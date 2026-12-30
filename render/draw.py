"""Draws one picture of a scene that the app describes: triangles by material, ready models, plants, a camera and the sun.

    python render/draw.py scene.json picture.jpg [threads] [share of samples]
"""
import base64
import gzip
import json
import os
import sys
import time
from functools import lru_cache
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).parent))
import get_assets  # noqa: E402
import plants  # noqa: E402

ASSETS = Path(os.environ.get("RENDER_ASSETS", Path(__file__).parent / "assets"))
mi = None


def start(threads: int):
    global mi
    if mi is None:
        import drjit as dr
        import mitsuba

        mitsuba.set_variant("scalar_rgb")
        dr.set_thread_count(threads)
        mi = mitsuba
    return mi


def linear(c):
    if isinstance(c, str):
        c = [int(c[i : i + 2], 16) / 255 for i in (1, 3, 5)]
        return np.array([x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c], "f4")
    return np.array(c, "f4")


@lru_cache(maxsize=80)
def pixels(path: str, raw: bool) -> np.ndarray:
    from PIL import Image

    im = np.asarray(Image.open(path)).astype("f4") / 255
    if im.ndim == 2:
        im = im[..., None]
    if not raw:
        im = np.where(im <= 0.04045, im / 12.92, ((im + 0.055) / 1.055) ** 2.4) if im.shape[2] < 4 else np.concatenate([np.where(im[..., :3] <= 0.04045, im[..., :3] / 12.92, ((im[..., :3] + 0.055) / 1.055) ** 2.4), im[..., 3:]], 2)
    return im.astype("f4")


def bitmap(a: np.ndarray):
    return {"type": "bitmap", "bitmap": mi.Bitmap(np.ascontiguousarray(a.astype("f4"))), "raw": True}


def rgb(c):
    return {"type": "rgb", "value": [float(x) for x in np.clip(c, 0, 0.98)]}


def look(m: dict) -> dict:
    """A material of the app as a surface."""
    kind = m.get("kind", "")
    color = linear(m.get("color", "#ffffff"))
    if kind == "glass":
        return {"type": "thindielectric", "int_ior": 1.5, "specular_transmittance": rgb(color)}
    if kind == "mirror":
        return {"type": "twosided", "bsdf": {"type": "conductor", "material": "Ag"}}
    if kind == "water":
        return {"type": "twosided", "bsdf": {"type": "principled", "base_color": rgb(color), "roughness": 0.05, "specular": 0.6}}
    if kind == "sheer":
        # Thin curtain: a part of the light goes through.
        return {"type": "mask", "opacity": 0.62, "bsdf": {"type": "twosided", "bsdf": {"type": "diffuse", "reflectance": rgb(color)}}}
    rough, metal = float(m.get("rough", 0.7)), float(m.get("metal", 0))
    if not m.get("map"):
        if rough >= 0.85 and not metal:
            return {"type": "twosided", "bsdf": {"type": "diffuse", "reflectance": rgb(color)}}
        return {"type": "twosided", "bsdf": {"type": "principled", "base_color": rgb(color), "roughness": max(rough, 0.03), "metallic": metal, "specular": float(m.get("shine", 0.5))}}
    base = ASSETS / "tex" / m["map"]
    own = pixels(f"{base}_col.jpg", False)[..., :3]
    if "color" in m:
        # The grain of the picture in the colour that was asked for.
        k = float(m.get("grain", 1))
        gray = own.mean(axis=2, keepdims=True) / own.mean()
        own = (1 - k + k * gray) * color if m.get("plain", True) else own / own.mean((0, 1)) * color
    b = {"type": "principled", "base_color": bitmap(np.clip(own, 0, 0.92)), "metallic": metal, "specular": float(m.get("shine", 0.4))}
    r = Path(f"{base}_rough.jpg")
    b["roughness"] = bitmap(np.clip(pixels(str(r), True)[..., :1] * float(m.get("roughK", 1)), 0.04, 1)) if r.exists() else rough
    n = Path(f"{base}_nor.jpg")
    if n.exists() and m.get("bump", 1):
        b = {"type": "normalmap", "normalmap": bitmap(pixels(str(n), True)[..., :3]), "bsdf": b}
    return {"type": "twosided", "bsdf": b}


def mesh(points: np.ndarray, uv=None, normals=None, surface=None, name="m"):
    n = len(points)
    none = mi.TensorXf(np.zeros((0, 3), "f4"))
    m = mi.Mesh(
        name,
        faces=mi.TensorXu(np.arange(n, dtype="u4").reshape(-1, 3)),
        positions=mi.TensorXf(np.ascontiguousarray(points, "f4")),
        normals=none if normals is None else mi.TensorXf(np.ascontiguousarray(normals, "f4")),
        texcoords=mi.TensorXf(np.zeros((0, 2), "f4") if uv is None else np.ascontiguousarray(uv, "f4")),
        face_normals=normals is None,
    )
    if surface is not None:
        m.set_bsdf(surface)
    return m


def box_uv(p: np.ndarray, size: float, turn: bool = False) -> np.ndarray:
    """Pictures keep their real size on every side, whatever the shape."""
    q = p.reshape(-1, 3, 3)
    side = np.repeat(np.abs(np.cross(q[:, 1] - q[:, 0], q[:, 2] - q[:, 0])).argmax(1), 3)
    u = np.where(side == 0, p[:, 2], p[:, 0])
    v = np.where(side == 1, p[:, 2], p[:, 1])
    return (np.stack([v, u], 1) if turn else np.stack([u, v], 1)) / size


def numbers(text: str, step: float) -> np.ndarray:
    """Whole numbers whose equal bytes lie side by side, see `packed` in server/scene/stage.ts."""
    raw = np.frombuffer(base64.b64decode(text), "u1").reshape(4, -1).T
    return (np.ascontiguousarray(raw).view("<i4").reshape(-1, 3) / step).astype("f4")


@lru_cache(maxsize=64)
def model(name: str, node: str) -> list:
    if name.startswith("abo-"):
        get_assets.ready(name, ASSETS)
    folder = ASSETS / "models" / name
    z, info = np.load(folder / "mesh.npz"), json.loads((folder / "look.json").read_text())
    out = []
    keep = [k for k, p in enumerate(info["parts"]) if not node or node in p["node"]]
    whole = np.concatenate([z[f"p{k}"] for k in keep])
    # Stands on its own middle.
    foot = np.array([(whole[:, 0].min() + whole[:, 0].max()) / 2, 0, (whole[:, 2].min() + whole[:, 2].max()) / 2]) if node else np.zeros(3)
    for k in keep:
        m = info["materials"][info["parts"][k]["material"]]
        i = z[f"i{k}"].ravel()
        glass = m["glass"] or "glass" in (m["name"] or "") or (m["mode"] == "BLEND" and not (m["col"] or "").endswith(".png"))
        if glass:
            surface = {"type": "thindielectric"}
        else:
            col = pixels(str(folder / m["col"]), False) if m["col"] else np.array(m["color"][:3], "f4").reshape(1, 1, 3)
            surface = {"type": "principled", "base_color": bitmap(np.clip(col[..., :3], 0, 0.9)), "specular": 0.4, "roughness": 0.6}
            if m["arm"]:
                arm = pixels(str(folder / m["arm"]), True)
                surface["roughness"] = bitmap(np.clip(arm[..., 1:2], 0.05, 1))
                surface["metallic"] = bitmap(arm[..., 2:3])
            surface = {"type": "twosided", "bsdf": surface}
            if col.shape[2] == 4:
                surface = {"type": "mask", "opacity": bitmap(col[..., 3:]), "bsdf": surface}
        uv = z[f"t{k}"][i] * [1, 1]
        out.append((z[f"p{k}"][i] - foot, uv, z[f"n{k}"][i], surface))
    return out


def plant(p: dict) -> dict:
    kind, seed = p["kind"], int(p.get("seed", 1))
    if kind == "atirgul":
        return plants.rose(seed, p["r"], p["h"])
    if kind == "tok":
        return plants.vine(p["w"], p["d"], p["h"], seed)
    if kind == "ekin":
        return plants.vegetables(p["w"], p["d"], seed)
    return plants.tree(kind, p["r"], p["h"], seed, float(p.get("fine", 1)))


def sky(scene: dict) -> dict:
    """The photo of a real sky, turned so that its sun stands where the sun of the plot does."""
    env = mi.Bitmap(str(ASSETS / "sky.hdr")).convert(mi.Bitmap.PixelFormat.RGB, mi.Struct.Type.Float32, False)
    a = np.array(env)
    h, w = a.shape[:2]
    y, x = np.unravel_index(a.sum(2).argmax(), (h, w))
    sx, sz = scene["sun"]
    turn = np.degrees(2 * np.pi * (x + 0.5) / w - np.arctan2(sx, -sz))
    return {"type": "envmap", "bitmap": mi.Bitmap(a), "scale": float(scene.get("light", 1)), "to_world": mi.ScalarTransform4f().rotate([0, 1, 0], float(turn))}


def build(scene: dict, spp: int, threads: int) -> object:
    X = mi.ScalarTransform4f
    d: dict = {"type": "scene", "integrator": {"type": "aov", "aovs": "al:albedo,nn:sh_normal", "img": {"type": "path", "max_depth": int(scene.get("depth", 7)), "rr_depth": 5}}}
    surfaces: dict = {}
    for name, m in scene["materials"].items():
        if m.get("kind") != "glow":
            surfaces[name] = mi.load_dict(look(m), parallel=False)
    for i, part in enumerate(scene["meshes"]):
        m = scene["materials"][part["material"]]
        p = numbers(part["points"], 10_000)
        if not len(p):
            continue
        uv = box_uv(p, m.get("size", 1), m.get("turn", False)) if m.get("map") else None
        nor = numbers(part["normals"], 1000) if part.get("normals") else None
        if m.get("kind") == "glow":
            d[f"glow{i}"] = {"type": "ply", "filename": ply(p), "emitter": {"type": "area", "radiance": {"type": "rgb", "value": [float(x) * m.get("power", 8) for x in linear(m["color"])]}}}
        else:
            d[f"mesh{i}"] = mesh(p, uv, nor, surfaces[part["material"]])
    groups: dict = {}

    def place(key: str, parts, at: dict) -> None:
        if key not in groups:
            groups[key] = f"group{len(groups)}"
            d[groups[key]] = {"type": "shapegroup"} | {f"s{k}": s for k, s in enumerate(parts())}
        s = at.get("s", 1)
        scale = s if isinstance(s, list) else [s, s, s]
        d[f"copy{len(d)}"] = {"type": "instance", "to_world": X().translate([at["x"], at["y"], at["z"]]).rotate([0, 1, 0], float(at.get("turn", 0))).scale(scale), "group": {"type": "ref", "id": groups[key]}}

    for at in scene.get("models", []):
        place(f"{at['name']}/{at.get('node', '')}", lambda: [mesh(p, uv, n, mi.load_dict(s, parallel=False)) for p, uv, n, s in model(at["name"], at.get("node", ""))], at)
    greens: dict = {}

    def green(key):
        what, c = key
        if key not in greens:
            greens[key] = mi.load_dict({"type": "twosided", "bsdf": {"type": "principled", "base_color": rgb(c), "roughness": 0.35 if what == "fruit" else 0.55, "specular": 0.35 if what != "bark" else 0.1}}, parallel=False)
        return greens[key]

    for at in scene.get("plants", []):
        key = json.dumps({k: v for k, v in at.items() if k not in "xyz" and k != "turn"})
        place(key, lambda: [mesh(p, None, None, green(k)) for k, p in plant(at).items() if len(p)], at)
    eye, to = scene["camera"]["from"], scene["camera"]["to"]
    lawns = scene.get("grass", [])
    if lawns:
        blades = plants.grass(lawns, eye, int(scene.get("blades", 260_000)), np.random.default_rng(4))
        cut = len(blades) // 9 * 3
        for k, c in enumerate([(0.085, 0.145, 0.035), (0.115, 0.18, 0.045), (0.155, 0.2, 0.065)]):
            d[f"grass{k}"] = mesh(blades[k * cut : (k + 1) * cut], None, None, green(("leaf", c)))
    if scene.get("sun"):
        d["sky"] = sky(scene)
    else:
        d["sky"] = {"type": "constant", "radiance": {"type": "rgb", "value": [float(x) for x in linear(scene.get("back", "#dfe3e6")) * scene.get("light", 1)]}}
    for k, lamp in enumerate(scene.get("lamps", [])):
        d[f"lamp{k}"] = {"type": "rectangle", "to_world": X().look_at(origin=lamp["from"], target=lamp["to"], up=[0, 1, 0.01]).scale([lamp["w"] / 2, lamp["h"] / 2, 1]), "emitter": {"type": "area", "radiance": {"type": "rgb", "value": [float(c) * lamp["power"] for c in linear(lamp.get("color", "#ffffff"))]}}}
    up = [0, 0, -1] if abs(eye[0] - to[0]) + abs(eye[2] - to[2]) < 1e-3 else [0, 1, 0]
    d["camera"] = {"type": "perspective", "fov": float(scene["camera"]["fov"]), "fov_axis": "x", "near_clip": 0.05, "far_clip": 2000.0, "to_world": X().look_at(origin=eye, target=to, up=up), "film": {"type": "hdrfilm", "width": scene["w"], "height": scene["h"], "rfilter": {"type": "box"}, "pixel_format": "rgb"}, "sampler": {"type": "independent", "sample_count": spp}}
    return mi.load_dict(d, parallel=threads > 1)


def ply(p: np.ndarray) -> str:
    import tempfile

    n = len(p)
    faces = np.empty(n // 3, [("n", "u1"), ("i", "<i4", 3)])
    faces["n"], faces["i"] = 3, np.arange(n).reshape(-1, 3)
    with tempfile.NamedTemporaryFile(suffix=".ply", delete=False) as f:
        f.write(f"ply\nformat binary_little_endian 1.0\nelement vertex {n}\nproperty float x\nproperty float y\nproperty float z\nelement face {n // 3}\nproperty list uchar int vertex_indices\nend_header\n".encode())
        f.write(p.astype("<f4").tobytes() + faces.tobytes())
    return f.name


# AgX tone mapping, the minimal fit by Benjamin Wrensch (MIT).
IN = np.array([[0.842479062253094, 0.0784335999999992, 0.0792237451477643], [0.0423282422610123, 0.878468636469772, 0.0791661274605434], [0.0423756549057051, 0.0784336, 0.879142973793104]])
OUT = np.array([[1.19687900512017, -0.0980208811401368, -0.0990297440797205], [-0.0528968517574562, 1.15190312990417, -0.0989611768448433], [-0.0529716355144438, -0.0980434501171241, 1.15107367264116]])


def develop(c: np.ndarray, exposure: float, contrast: float = 1.22, colour: float = 1.25) -> np.ndarray:
    x = np.clip((np.log2(np.maximum(c * exposure @ IN.T, 1e-10)) + 12.47393) / (4.026069 + 12.47393), 0, 1)
    x = 15.5 * x**6 - 40.14 * x**5 + 31.96 * x**4 - 6.868 * x**3 + 0.4298 * x**2 + 0.1191 * x - 0.00232
    x = np.clip(x, 0, 1) ** contrast
    gray = (x @ [0.2126, 0.7152, 0.0722])[..., None]
    return np.clip((gray + (x - gray) * colour) @ OUT.T, 0, 1)


def finish(clean: np.ndarray, empty, scene: dict) -> tuple:
    """Light as numbers becomes a picture; `empty` is where nothing stands, it stays white."""
    exposure = scene.get("exposure")
    if exposure is None:
        # As a camera does: the middle of the picture decides.
        gray = (clean if empty is None else clean[~empty]) @ np.array([0.2126, 0.7152, 0.0722], "f4")
        exposure = float(scene.get("key", 0.23)) / max(1e-3, float(np.exp(np.log(gray + 1e-3).mean())))
        exposure = min(max(exposure, scene.get("least", 0.02)), scene.get("most", 50))
    seen = develop(clean, exposure, scene.get("contrast", 1.22), scene.get("colour", 1.12))
    if empty is not None:
        seen[empty] = 1
    return (seen * 255 + 0.5).astype("u1"), float(exposure)


def read(path: str) -> dict:
    raw = Path(path).read_bytes()
    return json.loads(gzip.decompress(raw) if raw[:2] == b"\x1f\x8b" else raw)


def draw(scene: dict, threads: int = 1, share: float = 1.0) -> tuple:
    """The finished picture as an array of bytes, and how long it took."""
    start(threads)
    began = time.time()
    spp = max(4, int(scene.get("spp", 64) * share))
    world = build(scene, spp, threads)
    ready = time.time()
    im = np.array(mi.render(world, spp=spp)).astype("f4")
    drawn = time.time()
    import pyoidn

    c, al, n = (np.ascontiguousarray(im[..., i : i + 3]) for i in (0, 3, 6))
    clean = np.asarray(pyoidn.denoise(np.nan_to_num(c), albedo=np.clip(al, 0, 1), normal=n, hdr=True))
    empty = np.abs(n).sum(2) < 0.05 if scene.get("clear") else None
    out, exposure = finish(clean, empty, scene)
    return out, {"load": round(ready - began, 1), "render": round(drawn - ready, 1), "clean": round(time.time() - drawn, 1), "exposure": round(exposure, 3), "spp": spp}


def main() -> None:
    scene = read(sys.argv[1])
    threads = int(sys.argv[3]) if len(sys.argv) > 3 else os.cpu_count() or 1
    if len(sys.argv) > 5:
        # A small one for a quick look.
        scene["w"], scene["h"] = (round(scene[k] * float(sys.argv[5])) for k in "wh")
    picture, spent = draw(scene, threads, float(sys.argv[4]) if len(sys.argv) > 4 else 1)
    from PIL import Image

    Image.fromarray(picture).save(sys.argv[2], quality=90)
    print(Path(sys.argv[2]).name, spent)


if __name__ == "__main__":
    main()
