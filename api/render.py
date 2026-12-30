"""Spike: does the renderer start and how fast is one processor here."""
import json
import os
import resource
import time
from http.server import BaseHTTPRequestHandler
from urllib.parse import parse_qs, urlparse


def trial(spp: int) -> dict:
    t = [time.time()]
    import drjit as dr
    import mitsuba as mi
    import numpy as np

    mi.set_variant("scalar_rgb")
    dr.set_thread_count(1)
    t.append(time.time())
    scene = mi.cornell_box()
    scene["sensor"]["film"]["width"] = 640
    scene["sensor"]["film"]["height"] = 640
    scene["sensor"]["film"]["rfilter"] = {"type": "box"}
    s = mi.load_dict(scene, parallel=False)
    image = np.array(mi.render(s, spp=spp)).astype("f4")
    t.append(time.time())
    import pyoidn

    out = np.asarray(pyoidn.denoise(np.ascontiguousarray(image[..., :3]), hdr=True))
    t.append(time.time())
    return {
        "import": t[1] - t[0],
        "render": t[2] - t[1],
        "denoise": t[3] - t[2],
        "mean": float(out.mean()),
        "mb": resource.getrusage(resource.RUSAGE_SELF).ru_maxrss // 1024,
        "cpus": os.cpu_count(),
    }


class handler(BaseHTTPRequestHandler):
    def do_GET(self):
        asked = parse_qs(urlparse(self.path).query)
        if os.environ.get("VERCEL_ENV") == "production":
            self.send_response(404)
            self.end_headers()
            return
        try:
            body, status = trial(min(64, int(asked.get("spp", ["16"])[0]))), 200
        except Exception as error:  # noqa: BLE001
            body, status = {"error": repr(error)[:800]}, 500
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.end_headers()
        self.wfile.write(json.dumps(body).encode())
