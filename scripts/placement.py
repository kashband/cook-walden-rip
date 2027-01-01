"""Diagram pixels <-> ground. The Python twin of the maths in src/layout.ts.

The parameters live in the metadata of data/plots.geojson. Keep both files in step:
`python3 scripts/place_plots.py --check` fails if they drift apart.
"""
import json
import math
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PLOTS = ROOT / "data/plots.geojson"
LAYOUT = ROOT / "data/reference/layout-spaces.json"

M_PER_DEG_LAT = 111_320
CELL_W, CELL_H = 70.0, 103.0
# The diagram's two aisles that aren't drawn to scale (diagram px).
CROSS_WALK_Y = 1830.0  # inside the walkway above lots 27-36
SIDE_X = 3242.0  # where lots 47-62 begin, right of the narrow gap


class Placement:
    def __init__(self, params: dict, spaces: list[dict]):
        rects = [s["rect_px"] for s in spaces]
        self.cx = (min(r[0] for r in rects) + max(r[2] for r in rects)) / 2
        self.cy = (min(r[1] for r in rects) + max(r[3] for r in rects)) / 2
        self.p = params
        th = math.radians(params["rotationDeg"])
        self.cos, self.sin = math.cos(th), math.sin(th)
        self.m_lng = M_PER_DEG_LAT * math.cos(math.radians(params["anchor"]["lat"]))

    def to_local(self, px: float, py: float) -> tuple[float, float]:
        """Diagram px -> metres right of / below the anchor, before rotation."""
        p = self.p
        x = (min(px, SIDE_X) - self.cx) / CELL_W * p["spaceWidthM"]
        if px >= SIDE_X - 1:
            x += p["sideGapAdjustM"] + (px - SIDE_X) / CELL_W * p["sideSpaceWidthM"]
        y = (py - self.cy) / CELL_H * p["spaceDepthM"]
        if py > CROSS_WALK_Y:
            y += p["crossWalkAdjustM"]
        return x, y

    def to_lnglat(self, px: float, py: float) -> list[float]:
        x, y = self.to_local(px, py)
        e, n = x * self.cos - y * self.sin, -x * self.sin - y * self.cos
        a = self.p["anchor"]
        return [a["lng"] + e / self.m_lng, a["lat"] + n / M_PER_DEG_LAT]

    def ring(self, rect: list[float]) -> list[list[float]]:
        x0, y0, x1, y1 = rect
        r = [self.to_lnglat(*c) for c in ((x0, y0), (x1, y0), (x1, y1), (x0, y1))]
        return r + [r[0]]


def load_spaces() -> list[dict]:
    return json.loads(LAYOUT.read_text())["spaces"]
