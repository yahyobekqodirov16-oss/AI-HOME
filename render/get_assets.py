"""Downloads the CC0 textures and models of Poly Haven once and keeps them small: 1k pictures, models as plain arrays.

    python render/get_assets.py [folder]
"""
import concurrent.futures as pool
import io
import json
import sys
import urllib.request
from pathlib import Path

import numpy as np
from PIL import Image

HERE = Path(__file__).parent / "assets"
API = "https://api.polyhaven.com/files/"
TEXTURES = """laminate_floor_02 wood_floor marble_01 grey_tiles granite_tile long_white_tiles plastered_wall beige_wall_001 clean_asphalt
concrete_pavers_02 hexagonal_concrete_paving red_brick brown_mud gravel_floor coast_sand_01 concrete_wall_008 concrete_floor_02
rough_linen poly_wool_herringbone quatrefoil_jacquard_fabric velour_velvet oak_veneer_01 kitchen_wood rosewood_veneer1 wood_table_001
sandstone_blocks_05 leafy_grass clay_roof_tiles_02 herringbone_parquet dirt""".split()
MODELS = """modern_arm_chair_01 dining_chair_02 modern_coffee_table_01 side_table_01 modern_wooden_cabinet modern_ceiling_lamp_01 Chandelier_02
potted_plant_01 potted_plant_02 potted_plant_04 pachira_aquatica_01 ceramic_vase_01 ceramic_vase_03 hanging_picture_frame_02
fancy_picture_frame_01 tea_set_01 wall_clock standing_picture_frame_01 mid_century_lounge_chair wooden_bowl_01
food_apple_01 exterior_aircon_unit street_lamp_01 outdoor_table_chair_set_01 covered_car shrub_03 shrub_04 periwinkle_plant
flower_gazania Ottoman_01 planter_box_01""".split()
# Finished furniture: Amazon Berkeley Objects, Amazon.com, CC BY 4.0. Loaded one by one, when an order has it.
READY = "https://amazon-berkeley-objects.s3.amazonaws.com/3dmodels/original/"
SKY = "kloofendal_48d_partly_cloudy_puresky"


def get(url: str) -> bytes:
    for again in range(4):
        try:
            return urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"}), timeout=90).read()
        except OSError:
            if again == 3:
                raise
    raise OSError(url)


def small(data: bytes, path: Path, size: int = 1024, quality: int = 86) -> None:
    im = Image.open(io.BytesIO(data))
    if im.mode in ("I;16", "I", "F"):
        im = im.point(lambda x: x / 256).convert("L")
    if im.mode == "P":
        im = im.convert("RGBA")
    im.thumbnail((size, size))
    if im.mode == "RGBA":
        im.save(path.with_suffix(".png"))
    else:
        im.convert("RGB").save(path, quality=quality)


def texture(name: str) -> None:
    if (HERE / "tex" / f"{name}_nor.jpg").exists():
        return
    files = json.loads(get(API + name))
    for kind, short in (("Diffuse", "col"), ("Rough", "rough"), ("nor_gl", "nor")):
        if kind in files:
            small(get(files[kind]["1k"]["jpg"]["url"]), HERE / "tex" / f"{name}_{short}.jpg")


KINDS = {5121: "u1", 5123: "u2", 5125: "u4", 5126: "f4"}
WIDTH = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4}


def turn(q):
    x, y, z, w = q
    return np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])


def model(name: str) -> None:
    folder = HERE / "models" / name
    if (folder / "look.json").exists():
        return
    folder.mkdir(parents=True, exist_ok=True)
    pack = json.loads(get(API + name))["gltf"]["1k"]["gltf"]
    g = json.loads(get(pack["url"]))
    parts = {k: get(v["url"]) for k, v in pack["include"].items()}
    keep(folder, g, [parts[b["uri"]] for b in g["buffers"]], lambda im: (Path(im["uri"]).stem, parts[im["uri"]]))


def ready(name: str, base: Path | None = None) -> None:
    """abo-<id>: one .glb file, its pictures lie inside it."""
    folder = (base or HERE) / "models" / name
    if (folder / "look.json").exists():
        return
    key = name.removeprefix("abo-")
    if not (key.isascii() and key.isalnum()):
        raise ValueError(name)
    raw = get(f"{READY}{key[-1]}/{key}.glb")
    if raw[:4] != b"glTF":
        raise ValueError(f"{name} is not a model")
    long = int.from_bytes(raw[12:16], "little")
    g, body = json.loads(raw[20 : 20 + long]), raw[28 + long :]

    def inside(im: dict) -> tuple:
        v = g["bufferViews"][im["bufferView"]]
        start = v.get("byteOffset", 0)
        return f"pic{g['images'].index(im)}", body[start : start + v["byteLength"]]

    folder.mkdir(parents=True, exist_ok=True)
    keep(folder, g, [body], inside)


def keep(folder: Path, g: dict, data: list, image) -> None:
    """The model as plain arrays and small pictures."""

    def read(i: int) -> np.ndarray:
        a = g["accessors"][i]
        v = g["bufferViews"][a["bufferView"]]
        kind, wide = np.dtype("<" + KINDS[a["componentType"]]), WIDTH[a["type"]]
        start, step = v.get("byteOffset", 0) + a.get("byteOffset", 0), v.get("byteStride") or kind.itemsize * wide
        raw = np.frombuffer(data[v["buffer"]], "u1", step * (a["count"] - 1) + kind.itemsize * wide, start)
        rows = np.lib.stride_tricks.as_strided(raw, (a["count"], kind.itemsize * wide), (step, 1))
        return np.frombuffer(rows.tobytes(), kind).reshape(a["count"], wide)

    arrays, looks = {}, []

    def walk(i: int, m: np.ndarray) -> None:
        n = g["nodes"][i]
        own = np.eye(4)
        if "matrix" in n:
            own = np.array(n["matrix"]).reshape(4, 4).T
        else:
            own[:3, :3] = turn(n.get("rotation", [0, 0, 0, 1])) * np.array(n.get("scale", [1, 1, 1]))
            own[:3, 3] = n.get("translation", [0, 0, 0])
        m = m @ own
        for p in g["meshes"][n["mesh"]]["primitives"] if "mesh" in n else []:
            pos = read(p["attributes"]["POSITION"]) @ m[:3, :3].T + m[:3, 3]
            nor = read(p["attributes"]["NORMAL"]) @ np.linalg.inv(m[:3, :3])
            uv = read(p["attributes"]["TEXCOORD_0"]) if "TEXCOORD_0" in p["attributes"] else np.zeros((len(pos), 2))
            k = len(looks)
            arrays[f"p{k}"], arrays[f"n{k}"], arrays[f"t{k}"] = pos.astype("f4"), nor.astype("f4"), uv.astype("f4")
            arrays[f"i{k}"] = read(p["indices"]).reshape(-1, 3).astype("u4")
            arrays_node.append(n.get("name", ""))
            looks.append(p.get("material", 0))
        for c in n.get("children", []):
            walk(c, m)

    arrays_node: list = []
    for root in g["scenes"][g.get("scene", 0)]["nodes"]:
        walk(root, np.eye(4))

    def pic(ref, tag):
        if not ref:
            return None
        t = g["textures"][ref["index"]]
        own = t.get("source", t.get("extensions", {}).get("EXT_texture_webp", {}).get("source"))
        stem, content = image(g["images"][own])
        path = folder / f"{stem}.jpg"
        small(content, path, 512 if tag != "col" else 1024)
        return path.with_suffix(".png").name if path.with_suffix(".png").exists() else path.name

    materials = []
    for m in g["materials"]:
        p = m.get("pbrMetallicRoughness", {})
        materials.append({"name": m.get("name"), "col": pic(p.get("baseColorTexture"), "col"), "arm": pic(p.get("metallicRoughnessTexture"), "arm"), "nor": pic(m.get("normalTexture"), "nor"), "color": p.get("baseColorFactor", [1, 1, 1, 1]), "metal": p.get("metallicFactor", 1), "rough": p.get("roughnessFactor", 1), "mode": m.get("alphaMode", "OPAQUE"), "glass": "KHR_materials_transmission" in m.get("extensions", {}), "glow": m.get("emissiveFactor")})
    # Leaves of Poly Haven keep their outline in a separate picture beside the colour.
    np.savez_compressed(folder / "mesh.npz", **arrays)
    (folder / "look.json").write_text(json.dumps({"materials": materials, "parts": [{"material": k, "node": n} for k, n in zip(looks, arrays_node)]}))


def main() -> None:
    global HERE
    HERE = Path(sys.argv[1]) if len(sys.argv) > 1 else HERE
    (HERE / "tex").mkdir(parents=True, exist_ok=True)
    if not (HERE / "sky.hdr").exists():
        (HERE / "sky.hdr").write_bytes(get(json.loads(get(API + SKY))["hdri"]["2k"]["hdr"]["url"]))
    with pool.ThreadPoolExecutor(8) as crew:
        jobs = {crew.submit(texture, n): n for n in TEXTURES} | {crew.submit(model, n): n for n in MODELS}
        failed = []
        for k, job in enumerate(pool.as_completed(jobs), 1):
            print(f"\r  {k} / {len(jobs)}", end="", flush=True)
            if job.exception():
                failed.append(jobs[job])
        print()
    if failed:
        sys.exit("Not loaded, run again: " + ", ".join(failed))


if __name__ == "__main__":
    main()
