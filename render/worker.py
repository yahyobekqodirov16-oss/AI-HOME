"""Takes catalog orders from the app and draws their pictures, one after another, as long as it is running.

    python render/worker.py [bir]        "bir": stop when the queue is empty

The address of the app and the key stand in sozlama.txt beside this file; the bot sends that file to the admin.
"""
import base64
import gzip
import importlib.util
import io
import json
import os
import socket
import struct
import sys
import time
import traceback
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

HERE = Path(__file__).parent
#: Asking often keeps the free database awake for nothing.
REST = 15 * 60


def say(*words) -> None:
    print(time.strftime("%H:%M"), *words, flush=True)


class App:
    def __init__(self) -> None:
        file = HERE / "sozlama.txt"
        if not file.exists():
            sys.exit("sozlama.txt topilmadi. Botga /kompyuter deb yozing, kelgan faylni shu papkaga qo‘ying.")
        self.address, self.key = file.read_text("utf-8-sig").split()[:2]
        self.drawn = False
        self.failed: list[tuple[str, str]] = []

    def ask(self, method: str, path: str, data: bytes | None = None, times: int = 6) -> bytes:
        for again in range(times):
            request = urllib.request.Request(f"{self.address}/api/worker/{path}", data, {"X-Worker-Key": self.key, "Content-Type": "image/jpeg", "User-Agent": "ai-home-render"}, method=method)
            try:
                with urllib.request.urlopen(request, timeout=180) as answer:
                    return answer.read()
            except urllib.error.HTTPError as error:
                if error.code == 401:
                    sys.exit("Kalit to‘g‘ri kelmadi. Botga /kompyuter deb yozing va sozlama.txt faylini yangilang.")
                if error.code < 500 and error.code != 429:
                    raise
                say("Server javob bermadi, qayta urinaman:", error.code)
            except (urllib.error.URLError, socket.timeout, ConnectionError) as error:
                say("Internet yo‘q, qayta urinaman:", getattr(error, "reason", error))
            if again + 1 < times:
                time.sleep(min(300, 15 * 2**again))
        raise ConnectionError(path)


#: What boshlash.bat reads: the parts of Windows that Blender needs are missing; nothing can be drawn here.
NO_BLENDER, NO_PICTURE = 3, 4


def painter():
    """Blender; Mitsuba on the processor only where someone has installed it instead."""
    try:
        import blender

        return lambda scene: blender.picture(scene)
    except ImportError as error:
        if importlib.util.find_spec("mitsuba"):
            import draw

            return lambda scene: draw.draw(scene, os.cpu_count() or 1)
        say("Blender ochilmadi:", error)
        sys.exit(NO_BLENDER)


def try_out(paint) -> None:
    """A tiny picture before the first order is taken: what is wrong with this computer must not cost an order its pictures."""
    whole = [c * 10_000 for tri in ([-3, 0, 3], [3, 0, 3], [3, 0, -3], [-3, 0, 3], [3, 0, -3], [-3, 0, -3], [-1, 0, 0], [1, 0, 0], [0, 2, 0]) for c in tri]
    raw = struct.pack(f"<{len(whole)}i", *whole)
    scene = {
        "w": 160, "h": 100, "spp": 16, "sun": [1, 1],
        "camera": {"from": [0, 1.5, 5], "to": [0, 0.7, 0], "fov": 50},
        "materials": {"a": {"color": "#c08060"}},
        "meshes": [{"material": "a", "points": base64.b64encode(b"".join(raw[i::4] for i in range(4))).decode()}],
    }
    try:
        out, spent = paint(scene)
        if out.shape != (100, 160, 3):
            raise RuntimeError(f"picture of {out.shape}")
        say("Sinov rasmi chizildi:", "videokarta" if spent.get("on", "CPU") != "CPU" else "protsessor (videokarta topilmadi, sekinroq bo‘ladi)", spent)
    except Exception:  # noqa: BLE001
        traceback.print_exc()
        say("Bu kompyuterda sinov rasmi chiqmadi. Buyurtmalar joyida turibdi. Shu oynani suratga olib yuboring.")
        sys.exit(NO_PICTURE)


def stay_awake() -> None:
    """Windows must not fall asleep while it draws; the screen may."""
    if sys.platform == "win32":
        import ctypes

        ctypes.windll.kernel32.SetThreadExecutionState(0x80000000 | 0x00000001)


def skip(app: App, order: str, name: str) -> None:
    say(f"  {name}: chiqmadi, katalog bu rasmsiz ketadi")
    app.ask("DELETE", f"orders/{order}/{urllib.parse.quote(name)}")


def draw_job(app: App, paint, job: dict) -> None:
    from PIL import Image

    for name in job["names"]:
        for again in range(2):
            try:
                out, spent = paint({**job["scene_file"], **job["shots"][name]})
                break
            except Exception:  # noqa: BLE001  one bad picture must not stop the queue
                traceback.print_exc()
        else:
            if app.drawn:
                skip(app, job["order"], name)
                continue
            # Nothing has come out yet, so it may be this computer and not the picture.
            app.failed.append((job["order"], name))
            if len(app.failed) == 3:
                give_up()
            continue
        file = io.BytesIO()
        Image.fromarray(out).save(file, "JPEG", quality=88, optimize=True)
        kept = json.loads(app.ask("PUT", f"orders/{job['order']}/{urllib.parse.quote(name)}", file.getvalue()))["kept"]
        say(f"  {name}: tayyor", spent)
        app.drawn = True
        while app.failed:
            skip(app, *app.failed.pop())
        if not kept:
            return say("  Buyurtma bekor qilingan")


def give_up() -> None:
    say("Rasmlar ketma-ket chiqmadi, to‘xtadim. Buyurtma joyida turibdi. Shu oynani suratga olib yuboring.")
    sys.exit(NO_PICTURE)


def main() -> None:
    app, once = App(), "bir" in sys.argv[1:]
    paint = painter()
    stay_awake()
    try_out(paint)
    say("Ishga tushdi. Oynani yopmang, to‘xtatish uchun yoping.")
    first = True
    while True:
        try:
            raw = app.ask("POST", "next?restart=1" if first else "next", b"")
            first = False
            if not raw:
                if app.failed:
                    give_up()
                if once:
                    return say("Navbat bo‘sh")
                say("Navbat bo‘sh. 15 daqiqadan keyin yana qarayman.")
                time.sleep(REST)
                continue
            job = json.loads(gzip.decompress(raw) if raw[:2] == b"\x1f\x8b" else raw)
            if job["kind"] == "finish":
                say("Hamma rasm tayyor, PDF yig‘ilyapti")
                end = json.loads(app.ask("POST", f"orders/{job['order']}/finish", b"", 1))
                if end.get("again"):
                    say("Ko‘p rasm chiqmagan, ular qayta chiziladi")
                    continue
                sent = end["sent"]
                say("Katalog mijozga yuborildi" if sent else "Katalog yuborilmadi. Sababi botga, admin chatiga yozildi")
                continue
            job["scene_file"] = job.pop("scene_data")
            say(f"Buyurtma {job['order'][:8]}: {job['scene']}, yana {job['left']} ta rasm")
            draw_job(app, paint, job)
        except (ConnectionError, urllib.error.HTTPError) as error:
            say("Keyinroq davom etaman:", error)
            time.sleep(REST)


if __name__ == "__main__":
    main()
