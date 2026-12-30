"""Puts finished models in the app: takes a folder with <id>.glb, <id>.webp and <id>.look.json (made by lighten.mjs and
vendor/openplan3d/tooling/ready.mjs) and kinds.json ({"<id>": "sofa", ...}), copies the models to public/mebel3d and writes
shared/ready-list.ts. Needs Pillow and numpy.

    python scripts/ready-models/list.py <folder> <kinds.json>
"""
import hashlib
import json
import shutil
import sys
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
TINTS = {"oq": "f3f1ec", "bej": "cdb899", "kulrang": "8d9093", "qora": "2b2c2e", "jigar": "7a4f31", "kok": "48617a", "yashil": "5f6f5b", "qizil": "b2593a"}
LARGEST = 230 * 1024


def lab(rgb) -> np.ndarray:
    c = np.asarray(rgb, float) / 255
    c = np.where(c > 0.04045, ((c + 0.055) / 1.055) ** 2.4, c / 12.92)
    xyz = np.array([[0.4124, 0.3576, 0.1805], [0.2126, 0.7152, 0.0722], [0.0193, 0.1192, 0.9505]]) @ c / [0.9505, 1, 1.089]
    f = np.where(xyz > 0.008856, np.cbrt(xyz), 7.787 * xyz + 16 / 116)
    return np.array([116 * f[1] - 16, 500 * (f[0] - f[1]), 200 * (f[1] - f[2])])


def tint(rgb) -> str:
    """Lightness counts less than the hue."""
    light, a, b = lab(rgb)
    if np.hypot(a, b) < 9:
        return "oq" if light > 80 else "qora" if light < 32 else "kulrang"
    own = np.array([light * 0.6, a, b])
    far = {k: np.linalg.norm(own - lab([int(v[i : i + 2], 16) for i in (0, 2, 4)]) * [0.6, 1, 1]) for k, v in TINTS.items()}
    return min(far, key=far.get)


def main() -> None:
    folder, kinds = Path(sys.argv[1]), json.loads(Path(sys.argv[2]).read_text())
    models = []
    for key, kind in kinds.items():
        look, glb = json.loads((folder / f"{key}.look.json").read_text()), folder / f"{key}.glb"
        if glb.stat().st_size > LARGEST:
            continue
        im = Image.open(folder / f"{key}.webp").convert("RGBA").resize((80, 60))
        models.append({"id": key, "kind": kind, "size": look["size"], "tint": tint(look["color"]), "mask": np.asarray(im)[..., 3] > 128, "face": np.asarray(im.convert("L")).astype(float)})
    models.sort(key=lambda m: hashlib.sha1(m["id"].encode()).hexdigest())
    # The same thing in another size or cloth is not another model.
    kept: list = []
    for m in models:
        for q in kept:
            if q["kind"] == m["kind"] and max(abs(a - b) / max(a, b) for a, b in zip(q["size"], m["size"])) < 0.12:
                both = m["mask"] & q["mask"]
                if both.sum() / (m["mask"] | q["mask"]).sum() > 0.93 and np.corrcoef(m["face"][both], q["face"][both])[0, 1] > 0.8:
                    break
        else:
            kept.append(m)
    out = ROOT / "public" / "mebel3d"
    shutil.rmtree(out, ignore_errors=True)
    out.mkdir(parents=True)
    for m in kept:
        for end in ("glb", "webp"):
            shutil.copy(folder / f"{m['id']}.{end}", out)
    rows = " ".join("/".join(map(str, (m["id"], m["kind"], m["size"][0], m["size"][2], m["size"][1], m["tint"]))) for m in kept)
    (ROOT / "shared" / "ready-list.ts").write_text(f"/** Made by scripts/ready-models/list.py: id/kind/width/depth/height/colour. */\n/* prettier-ignore */\nexport const READY_LIST = '{rows}';\n")
    print(len(models), "->", len(kept), {t: sum(m["tint"] == t for m in kept) for t in TINTS}, {k: sum(m["kind"] == k for m in kept) for k in sorted({m["kind"] for m in kept})})


if __name__ == "__main__":
    main()
