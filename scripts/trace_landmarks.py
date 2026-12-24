#!/usr/bin/env python3
"""Landmarks (the paved road and the hedges) for the plan drawing.

Hand-traced from the 2019 TxGIO orthophoto (public/imagery/iaba-2019-txgio.jpg,
2000x2000 px) on 2026-12-24, then pushed through the inverse of the owner's plot
placement (anchor + 137 deg rotation + 1.0 m x 3.0 m spaces, stored in the
metadata of data/plots.geojson) into layout-diagram pixels, the frame the plan
drawing uses. Output: data/landmarks.json.

Re-run after changing a trace:  python3 scripts/trace_landmarks.py
"""
import json
import math
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent

# Photo export bbox, matching TXGIO_OVERLAY_BOUNDS in src/config.ts.
PHOTO = {"south": 30.43635, "west": -97.6633, "north": 30.43825, "east": -97.6611, "px": 2000}

# Traced centrelines, photo pixels (x right, y down).
TRACES = {
    # Paved road that curves around the section, from its NW end to its S end.
    "road": [
        (600, 480), (700, 520), (800, 560), (900, 590), (1000, 635), (1080, 670),
        (1140, 710), (1190, 760), (1230, 810), (1260, 860), (1278, 910), (1283, 970),
        (1275, 1030), (1255, 1090), (1225, 1140), (1185, 1190), (1140, 1240),
        (1085, 1300), (1030, 1400), (960, 1500), (900, 1600),
    ],
    # Side road branching east off the curve.
    "spur": [(1268, 1105), (1360, 1150), (1450, 1195)],
    # Hedge on the section's NW side.
    "hedge_nw": [(1015, 712), (930, 780), (860, 840), (800, 895)],
    # Hedge on the section's SW side (meets the NW one at the west corner).
    "hedge_sw": [(760, 945), (830, 1010), (920, 1080), (1000, 1150), (1080, 1225)],
}


def main() -> None:
    layout = json.loads((ROOT / "data/reference/layout-spaces.json").read_text())
    params = json.loads((ROOT / "data/plots.geojson").read_text())["metadata"]["params"]
    cell_w, cell_h = layout["cell_px"]
    rects = [s["rect_px"] for s in layout["spaces"]]
    cx = (min(r[0] for r in rects) + max(r[2] for r in rects)) / 2
    cy = (min(r[1] for r in rects) + max(r[3] for r in rects)) / 2

    lat0, lng0 = params["anchor"]["lat"], params["anchor"]["lng"]
    m_lat = 111_320
    m_lng = m_lat * math.cos(math.radians(lat0))
    th = math.radians(params["rotationDeg"])
    cos, sin = math.cos(th), math.sin(th)
    sx = params["spaceWidthM"] / cell_w
    sy = params["spaceDepthM"] / cell_h

    def to_diagram(i: float, j: float) -> list[float]:
        lng = PHOTO["west"] + i * (PHOTO["east"] - PHOTO["west"]) / PHOTO["px"]
        lat = PHOTO["north"] - j * (PHOTO["north"] - PHOTO["south"]) / PHOTO["px"]
        e, n = (lng - lng0) * m_lng, (lat - lat0) * m_lat
        # Inverse of the rotation in src/layout.ts placeLayout().
        e0, n0 = cos * e - sin * n, sin * e + cos * n
        return [round(e0 / sx + cx, 1), round(-n0 / sy + cy, 1)]

    out = {
        "source": "hand-traced from public/imagery/iaba-2019-txgio.jpg; see scripts/trace_landmarks.py",
        "frame": "layout diagram pixels (data/reference/layout-spaces.json)",
        **{k: [to_diagram(*p) for p in v] for k, v in TRACES.items()},
    }
    (ROOT / "data/landmarks.json").write_text(json.dumps(out, indent=1) + "\n")
    print({k: len(v) for k, v in TRACES.items()})


if __name__ == "__main__":
    main()
