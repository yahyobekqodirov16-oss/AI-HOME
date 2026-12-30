"""Trees, roses, vine, vegetables and grass, grown by rule and always the same for the same seed. Metres, y is up."""
import numpy as np

Parts = dict  # material -> (triangle points N*3 x 3)


def _basis(w: np.ndarray) -> tuple:
    a = np.where(np.abs(w[:, 1:2]) > 0.9, [[1.0, 0, 0]], [[0, 1.0, 0]])
    u = np.cross(a, w)
    u /= np.linalg.norm(u, axis=1, keepdims=True) + 1e-9
    return u, np.cross(w, u)


def tubes(a, b, ra, rb, sides: int = 7) -> np.ndarray:
    a, b, ra, rb = (np.asarray(x, float) for x in (a, b, ra, rb))
    w = b - a
    w = w / (np.linalg.norm(w, axis=1, keepdims=True) + 1e-9)
    u, v = _basis(w)
    t = np.arange(sides + 1) * 2 * np.pi / sides
    ring = np.cos(t)[None, :, None] * u[:, None] + np.sin(t)[None, :, None] * v[:, None]
    p, q = a[:, None] + ring * ra[:, None, None], b[:, None] + ring * rb[:, None, None]
    p0, p1, q0, q1 = p[:, :-1], p[:, 1:], q[:, :-1], q[:, 1:]
    return np.stack([p0, p1, q1, p0, q1, q0], 2).reshape(-1, 3)


def leaves(at, size, rng, droop: float = 0.3, wide: float = 0.55) -> np.ndarray:
    """Every leaf is a folded blade of four triangles."""
    n = len(at)
    size = np.broadcast_to(size, n) * rng.uniform(0.7, 1.25, n)
    turn = rng.uniform(0, 2 * np.pi, n)
    along = np.stack([np.cos(turn), rng.normal(-droop, 0.45, n), np.sin(turn)], 1)
    along /= np.linalg.norm(along, axis=1, keepdims=True)
    side, up = _basis(along)
    tilt = rng.normal(0, 0.6, n)[:, None]
    side, up = side * np.cos(tilt) + up * np.sin(tilt), up * np.cos(tilt) - side * np.sin(tilt)
    s = size[:, None]
    tip, mid = at + along * s, at + along * s * 0.5 - up * s * 0.05
    l, r = mid + side * s * wide * 0.5 + up * s * 0.12, mid - side * s * wide * 0.5 + up * s * 0.12
    return np.stack([at, l, mid, l, tip, mid, at, mid, r, mid, tip, r], 1).reshape(-1, 3)


def balls(at, r, detail: int = 1) -> np.ndarray:
    g = (1 + 5**0.5) / 2
    v = np.array([[-1, g, 0], [1, g, 0], [-1, -g, 0], [1, -g, 0], [0, -1, g], [0, 1, g], [0, -1, -g], [0, 1, -g], [g, 0, -1], [g, 0, 1], [-g, 0, -1], [-g, 0, 1]])
    f = np.array([[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]])
    t = v[f] / np.linalg.norm(v[0])
    for _ in range(detail):
        a, b, c = t[:, 0], t[:, 1], t[:, 2]
        ab, bc, ca = (a + b) / 2, (b + c) / 2, (c + a) / 2
        t = np.concatenate([np.stack(x, 1) for x in ((a, ab, ca), (ab, b, bc), (ca, bc, c), (ab, bc, ca))])
        t /= np.linalg.norm(t, axis=2, keepdims=True)
    at, r = np.asarray(at, float), np.broadcast_to(r, len(at))
    return (at[:, None, None] + t[None] * r[:, None, None, None]).reshape(-1, 3)


LOOK = {
    # leaf colour, second leaf colour, leaf size, fruit colour, fruit radius, fruits, share of the trunk
    "o‘rik": ((0.13, 0.25, 0.05), (0.22, 0.33, 0.08), 0.085, (0.85, 0.38, 0.06), 0.028, 90, 0.33),
    "gilos": ((0.08, 0.2, 0.05), (0.15, 0.27, 0.07), 0.1, (0.45, 0.02, 0.03), 0.016, 150, 0.36),
    "olma": ((0.11, 0.22, 0.06), (0.18, 0.3, 0.09), 0.08, (0.6, 0.05, 0.04), 0.04, 45, 0.33),
    "nok": ((0.1, 0.23, 0.05), (0.2, 0.32, 0.08), 0.075, (0.55, 0.5, 0.1), 0.036, 45, 0.33),
    "shaftoli": ((0.14, 0.26, 0.06), (0.21, 0.33, 0.09), 0.11, (0.82, 0.3, 0.12), 0.036, 45, 0.3),
    "anor": ((0.13, 0.24, 0.05), (0.24, 0.32, 0.08), 0.06, (0.62, 0.05, 0.04), 0.045, 22, 0.18),
    "chinor": ((0.12, 0.25, 0.05), (0.21, 0.35, 0.08), 0.13, None, 0, 0, 0.42),
}
BARK = (0.17, 0.12, 0.085)


def tree(kind: str, r: float, h: float, seed: int, fine: float = 1.0) -> Parts:
    rng = np.random.default_rng(seed)
    leaf, second, size, fruit, fr, count, share = LOOK[kind]
    low = h * share
    middle = np.array([0, (low * 0.9 + h) / 2, 0])
    n = 150
    d = rng.normal(size=(n, 3))
    d /= np.linalg.norm(d, axis=1, keepdims=True)
    lumps = 1 + 0.16 * np.sin(d[:, 0] * 3 + seed) * np.cos(d[:, 2] * 4 + seed * 2)
    ends = middle + d * np.array([r, (h - low * 0.9) / 2, r]) * (rng.uniform(0.35, 1, n) ** 0.5 * lumps)[:, None] * 0.86
    bend = np.array([rng.normal(0, 0.05), 0, rng.normal(0, 0.05)]) * h
    fork = np.array([0, low, 0]) + bend * 0.5
    thick = 0.021 * h
    a, b, ra, rb = [np.zeros(3)], [fork], [thick * 1.25], [thick]
    # Main limbs, then thin branches from the nearest limb to every bunch of leaves.
    m = 6
    ang = rng.uniform(0, 6.28) + np.arange(m) * 2 * np.pi / m + rng.normal(0, 0.25, m)
    limb = np.stack([np.cos(ang) * r * 0.55, np.full(m, h * 0.72) + rng.normal(0, h * 0.06, m), np.sin(ang) * r * 0.55], 1)
    limb = np.concatenate([limb, [[bend[0], h * 0.86, bend[2]]]])
    knots = []
    for k in limb:
        mid = fork + (k - fork) * 0.5 + rng.normal(0, 0.06, 3) * r
        a += [fork, mid]
        b += [mid, k]
        ra += [thick * 0.62, thick * 0.42]
        rb += [thick * 0.42, thick * 0.16]
        knots += [mid, (mid + k) / 2, k]
    knots = np.array(knots)
    for e in ends:
        k = knots[np.argmin(np.linalg.norm(knots - e, axis=1) + (knots[:, 1] > e[1] + 0.3) * 2)]
        a.append(k)
        b.append(e)
        ra.append(thick * 0.17)
        rb.append(thick * 0.05)
    per = int(170 * fine)
    spread = r * 0.13
    at = np.repeat(ends, per, 0) + np.clip(rng.normal(0, 1, (n * per, 3)), -1.9, 1.9) * [spread, spread * 0.75, spread]
    at = at[at[:, 1] > low * 0.75]
    pick = rng.random(len(at)) < 0.4
    bigger = 0.82 * size / fine**0.5
    out = {("leaf", leaf): leaves(at[~pick], bigger, rng), ("leaf", second): leaves(at[pick], bigger, rng), ("bark", BARK): tubes(a, b, ra, rb)}
    if fruit:
        d = ends[rng.integers(0, n, count)] + rng.normal(0, 1, (count, 3)) * spread * 0.9
        out[("fruit", fruit)] = balls(d[d[:, 1] > low * 0.7], fr)
    return out


ROSE = [(0.62, 0.02, 0.05), (0.85, 0.28, 0.36), (0.86, 0.8, 0.72), (0.8, 0.42, 0.08)]


def rose(seed: int, r: float = 0.35, h: float = 0.9) -> Parts:
    rng = np.random.default_rng(seed)
    n = 13
    ang = rng.uniform(0, 6.28, n)
    top = np.stack([np.cos(ang) * r * rng.uniform(0.3, 1, n), rng.uniform(0.6, 1, n) * h, np.sin(ang) * r * rng.uniform(0.3, 1, n)], 1)
    foot = top * [0.15, 0, 0.15]
    k = 330
    i = rng.integers(0, n, k)
    t = rng.uniform(0.3, 0.97, k)[:, None]
    at = foot[i] * (1 - t) + top[i] * t + rng.normal(0, 0.055, (k, 3))
    # A flower: petals as leaves around a ball.
    pet = np.repeat(top, 16, 0) + rng.normal(0, 0.018, (n * 16, 3))
    color = ROSE[seed % len(ROSE)]
    return {("leaf", (0.07, 0.17, 0.045)): leaves(at, 0.075, rng, 0.1, 0.7), ("leaf", color): np.concatenate([leaves(pet, 0.05, rng, -0.5, 1.0), balls(top, 0.03)]), ("bark", (0.13, 0.17, 0.07)): tubes(foot, top, np.full(n, 0.008), np.full(n, 0.005), 5)}


def vine(w: float, d: float, h: float, seed: int) -> Parts:
    """A roof of grape leaves with bunches under it, and stems on two sides."""
    rng = np.random.default_rng(seed)
    n = int(w * d * 700)
    at = np.stack([rng.uniform(-w / 2 - 0.15, w / 2 + 0.15, n), h + rng.gamma(2, 0.05, n) - 0.05, rng.uniform(-d / 2 - 0.15, d / 2 + 0.15, n)], 1)
    side = int(d * 420)
    z = rng.uniform(-d / 2, d / 2, side)
    hang = np.stack([np.where(rng.random(side) < 0.5, -1, 1) * w / 2 + rng.normal(0, 0.06, side), h - rng.exponential(0.32, side), z], 1)
    at = np.concatenate([at, hang[hang[:, 1] > 0.4]])
    pick = rng.random(len(at)) < 0.45
    k = int(w * d * 2.2)
    top = np.stack([rng.uniform(-w / 2, w / 2, k), np.full(k, h - 0.08), rng.uniform(-d / 2, d / 2, k)], 1)
    grapes = np.repeat(top, 24, 0)
    t = np.tile(np.linspace(0, 1, 24), k)
    grapes += rng.normal(0, 1, (len(grapes), 3)) * ((1 - t) * 0.028 + 0.006)[:, None]
    grapes[:, 1] -= t * 0.17
    stems = np.array([[sx * w / 2, 0, sz * d / 2 * 0.92] for sx in (-1, 1) for sz in (-1, 0, 1)])
    return {("leaf", (0.12, 0.25, 0.05)): leaves(at[~pick], 0.15, rng, 0.25, 0.95), ("leaf", (0.2, 0.34, 0.07)): leaves(at[pick], 0.14, rng, 0.25, 0.95), ("fruit", (0.16, 0.03, 0.09)): balls(grapes, 0.0115, 0), ("bark", BARK): tubes(stems, stems + [0, h, 0], np.full(6, 0.035), np.full(6, 0.02))}


def vegetables(w: float, d: float, seed: int) -> Parts:
    rng = np.random.default_rng(seed)
    step = 0.32
    x, z = np.meshgrid(np.arange(-w / 2 + 0.2, w / 2 - 0.1, step), np.arange(-d / 2 + 0.22, d / 2 - 0.1, 0.38))
    at = np.stack([x.ravel(), np.zeros(x.size), z.ravel()], 1)
    k = 26
    root = np.repeat(at, k, 0) + rng.normal(0, 0.05, (len(at) * k, 3)) * [1, 0, 1]
    root[:, 1] = rng.uniform(0.02, 0.24, len(root))
    red = np.repeat(at, 2, 0) + rng.normal(0, 0.07, (len(at) * 2, 3))
    red[:, 1] = rng.uniform(0.06, 0.2, len(red))
    return {("leaf", (0.1, 0.24, 0.05)): leaves(root, 0.13, rng, 0.1, 0.7), ("fruit", (0.7, 0.05, 0.03)): balls(red, 0.024)}


def grass(rects, eye, count: int, rng, tall: float = 1.0) -> np.ndarray:
    """Blades on the lawns, more and thinner near the eye."""
    rects = np.array(rects, float)
    area = (rects[:, 2] * rects[:, 3]).clip(0)
    i = rng.choice(len(rects), count * 3, p=area / area.sum())
    p = rects[i, :2] + rng.random((count * 3, 2)) * rects[i, 2:]
    far = np.hypot(p[:, 0] - eye[0], p[:, 1] - eye[2])
    near = max(3.0, eye[1] * 1.5)
    keep = rng.random(len(p)) < np.minimum(1, near * 2.2 / (far + 0.5)) ** 1.4
    p, far = p[keep][:count], far[keep][:count]
    n = len(p)
    turn, lean = rng.uniform(0, 6.283, n), rng.uniform(0.01, 0.05, n) * tall
    h = rng.uniform(0.03, 0.075, n) * tall
    w = 0.0028 + 0.0004 * (far + eye[1])
    c, s = np.cos(turn), np.sin(turn)
    x, z, o = p[:, 0], p[:, 1], np.zeros(n)
    return np.stack([np.stack([x - c * w, o, z - s * w], 1), np.stack([x + c * w, o, z + s * w], 1), np.stack([x - s * lean, h, z + c * lean], 1)], 1).reshape(-1, 3)
