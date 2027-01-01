#!/usr/bin/env python3
"""Put every space of the digitized diagram on the ground -> data/plots.geojson.

Only the polygons and the placement metadata change; ids, lots, order and statuses are
left alone, because the records on the server are matched to them by id.

PARAMS was fitted on 2027-01-01 to the grave markers visible in two public-domain aerial
photos (TxGIO StratMap, 4 Jan 2021, 6 in; CAPCOG, 4 Jan 2022, 12 in): the placement that
puts the most markers inside spaces the diagram calls used, and the fewest inside empty
ones. It replaces the hand-sized 137 deg / 1.0 x 3.0 m placement of 2026-07-07. That one
was lined up on a 2019 photo whose bounds were wrong (squashed ~14% north-south), so it
could not have fitted. Expect errors of up to about half a grave's width.

Usage: python3 scripts/place_plots.py           rewrite data/plots.geojson
       python3 scripts/place_plots.py --check   verify it matches PARAMS and src/layout.ts
"""
import json
import re
import sys

from placement import PLOTS, ROOT, Placement, load_spaces

PARAMS = {
    "anchor": {
        "lat": 30.43727471,
        "lng": -97.6621892
    },
    "rotationDeg": 134.91,
    "spaceWidthM": 1.012,
    "spaceDepthM": 2.72,
    "crossWalkAdjustM": -0.4,
    "sideGapAdjustM": -0.46,
    "sideSpaceWidthM": 1.075
}


def main() -> None:
    fc = json.loads(PLOTS.read_text())
    spaces = load_spaces()
    place = Placement(PARAMS, spaces)
    rects = {s["id"]: s["rect_px"] for s in spaces}
    assert set(rects) == {f["properties"]["id"] for f in fc["features"]}, "ids differ"

    if "--check" in sys.argv:
        ts = (ROOT / "src/layout.ts").read_text()
        block = ts[ts.index("DEFAULT_PLACEMENT: PlacementParams = {"):]
        block = block[: block.index("};")]
        flat = {**PARAMS["anchor"], **{k: v for k, v in PARAMS.items() if k != "anchor"}}
        for k, v in flat.items():
            got = float(re.search(rf"\b{k}: (-?[\d.]+)", block)[1])
            assert got == v, f"src/layout.ts {k} is {got}, expected {v}"
        for f in fc["features"]:
            want = place.ring(rects[f["properties"]["id"]])
            for a, b in zip(f["geometry"]["coordinates"][0], want):
                assert max(abs(a[0] - b[0]), abs(a[1] - b[1])) < 2e-8, f["properties"]["id"]
        print("ok")
        return

    for f in fc["features"]:
        ring = place.ring(rects[f["properties"]["id"]])
        f["geometry"]["coordinates"] = [[[round(x, 8), round(y, 8)] for x, y in ring]]
    fc["metadata"] = {"generator": "scripts/place_plots.py", "params": PARAMS}
    PLOTS.write_text(json.dumps(fc, indent=1) + "\n")
    print(f"placed {len(fc['features'])} spaces")


if __name__ == "__main__":
    main()
