"""Spike: does the renderer start and how fast is one processor here."""
import json
import os
import platform
import subprocess
import sys
import traceback
from http.server import BaseHTTPRequestHandler
from importlib.util import find_spec
from urllib.parse import parse_qs, urlparse

CHILD = r"""
import sys, json, time, os, resource
sys.path[:0] = json.loads(sys.argv[1])
import ctypes
for lib in ("libatomic.so.1", "libz.so.1"):
    try: ctypes.CDLL(lib, mode=ctypes.RTLD_GLOBAL)
    except OSError: ctypes.CDLL(os.path.join(sys.argv[2], lib), mode=ctypes.RTLD_GLOBAL)
t = [time.time()]
import drjit as dr, mitsuba as mi, numpy as np
mi.set_variant("scalar_rgb"); dr.set_thread_count(1); t.append(time.time())
d = mi.cornell_box(); d["sensor"]["film"].update(width=640, height=640, rfilter={"type": "box"})
im = np.array(mi.render(mi.load_dict(d, parallel=False), spp=16)).astype("f4"); t.append(time.time())
import pyoidn
np.asarray(pyoidn.denoise(np.ascontiguousarray(im[..., :3]), hdr=True)); t.append(time.time())
print(json.dumps({"RENDER_SEKUND": round(t[2]-t[1], 1), "import": round(t[1]-t[0], 1), "denoise": round(t[3]-t[2], 1), "mb": resource.getrusage(resource.RUSAGE_SELF).ru_maxrss // 1024}))
"""


def attempt(name: str, extra: dict) -> str:
    try:
        run = subprocess.run([sys.executable, "-c", CHILD, json.dumps(sys.path), os.path.join(os.path.dirname(os.path.abspath(__file__)), "lib")], env={**os.environ, **extra}, capture_output=True, text=True, timeout=120)
        if run.returncode == 0:
            return run.stdout.strip()
        lines = [x for x in run.stderr.splitlines() if x and not x.startswith(" ")]
        return f"{run.returncode}: " + " | ".join(lines)[:700]
    except Exception as error:  # noqa: BLE001
        return repr(error)[:300]


def report() -> list:
    out = [f"python {platform.python_version()}, {platform.libc_ver()}, {os.cpu_count()} cpu, exe {sys.executable}"]
    first = attempt("oddiy", {})
    out.append("1) " + first)
    if "RENDER_SEKUND" in first:
        return out
    spec = find_spec("drjit")
    root = os.path.dirname(spec.origin) if spec and spec.origin else ""
    out.append(f"drjit: {root} " + (", ".join(f"{f}:{os.path.getsize(os.path.join(root, f)) // 1024}k" for f in sorted(os.listdir(root)) if ".so" in f) if root else "yo'q"))
    backend = find_spec("nanobind_backend")
    where = os.path.dirname(backend.origin) if backend and backend.origin else ""
    out.append(f"nanobind_backend: {where} {sorted(os.listdir(where)) if where else ''}")
    import ctypes

    for lib in ("libnanothread.so", "libdrjit-core.so", "libdrjit-extra.so", "_drjit_ext.abi3.so"):
        try:
            ctypes.CDLL(os.path.join(root, lib))
            out.append(f"{lib}: ok")
        except OSError as error:
            out.append(f"{lib}: {str(error)[:200]}")
    out.append("2) " + attempt("deepbind", {"DRJIT_NO_RTLD_DEEPBIND": "1"}))
    out.append("3) " + attempt("path", {"LD_LIBRARY_PATH": f"{root}:{os.environ.get('LD_LIBRARY_PATH', '')}"}))
    return out


class handler(BaseHTTPRequestHandler):
    def do_GET(self):
        asked = parse_qs(urlparse(self.path).query)
        if os.environ.get("VERCEL_ENV") == "production":
            self.send_response(404)
            self.end_headers()
            return
        del asked
        try:
            body = "\n\n".join(report())
        except Exception:  # noqa: BLE001
            body = traceback.format_exc()[-1500:]
        self.send_response(200)
        self.send_header("Content-Type", "text/plain; charset=utf-8")
        self.end_headers()
        self.wfile.write(body.encode())
