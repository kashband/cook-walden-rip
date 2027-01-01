#!/usr/bin/env python3
"""Landmarks (road and hedges) for the plan drawing -> data/landmarks.json.

Hand-traced on 2027-01-01 from the January 2021 aerial photo
(public/imagery/iaba-2021-stratmap.jpg, 2000x2000 px) and written as [lng, lat], so
they stay put when the grave placement changes. Good to roughly half a metre.

The hedges are the ones standing since about 2020: the south-west arm was replanted
further out, past lots 47-61. (The older 2019 photo still shows the previous one, where
a line of trees now grows along lots 50-58: the green cells of the official layout.)

Re-run after changing a trace:  python3 scripts/trace_landmarks.py
"""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent

# Photo bounds, matching TXGIO_OVERLAY_BOUNDS in src/config.ts.
PHOTO = {"south": 30.43635, "west": -97.6633, "north": 30.43825, "east": -97.6611, "px": 2000}

# Centrelines in photo pixels (x right, y down).
TRACES = {
    "road": [
        (676, 427), (761, 477), (854, 520), (948, 562), (1036, 609), (1118, 661), (1155, 691),
        (1188, 726), (1217, 763), (1244, 803), (1263, 850), (1276, 902), (1279, 977), (1277, 1067),
        (1260, 1121), (1236, 1164), (1210, 1206), (1183, 1246), (1155, 1285), (1127, 1325), (1098, 1364),
        (1071, 1404), (1043, 1443), (1017, 1485), (993, 1528), (956, 1600), (937, 1662), (939, 1713),
        (968, 1758), (1023, 1810), (1082, 1859),
    ],
    "branch": [
        (927, 1693), (885, 1718), (848, 1748), (790, 1782),
    ],
    "track": [
        (1277, 1121), (1329, 1164), (1400, 1201), (1462, 1247), (1507, 1308), (1560, 1414),
    ],
    "hedge_nw": [
        (1018, 693), (908, 800), (803, 902),
    ],
    "hedge_sw": [
        (781, 926), (706, 999), (637, 1069), (737, 1172), (831, 1265), (925, 1358), (967, 1401),
    ],
    # Edge of the woods behind the road (closed shape; runs off the photo to the east).
    "woods": [
        (762, 282), (876, 370), (990, 457), (1094, 555), (1198, 652), (1297, 702), (1382, 752),
        (1398, 853), (1362, 939), (1355, 1029), (1346, 1115), (1300, 1191), (1233, 1285), (1199, 1375),
        (1229, 1489), (1286, 1592), (1698, 2061), (2737, 1094), (1413, -324),
    ],
}

# Measured widths, metres.
WIDTHS = {"road": 4.4, "branch": 4.4, "track": 2.6, "hedge_nw": 1.1, "hedge_sw": 0.9, "woods": 0}


def main() -> None:
    def lnglat(i: float, j: float) -> list[float]:
        p = PHOTO
        return [round(p["west"] + i * (p["east"] - p["west"]) / p["px"], 7),
                round(p["north"] - j * (p["north"] - p["south"]) / p["px"], 7)]

    out = {
        "source": "hand-traced from public/imagery/iaba-2021-stratmap.jpg; see scripts/trace_landmarks.py",
        **{k: {"widthM": WIDTHS[k], "line": [lnglat(*p) for p in v]} for k, v in TRACES.items()},
    }
    (ROOT / "data/landmarks.json").write_text(json.dumps(out, indent=1) + "\n")
    print({k: len(v) for k, v in TRACES.items()})


if __name__ == "__main__":
    main()
