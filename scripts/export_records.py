#!/usr/bin/env python3
"""Generate public/api/records.seed.json from data/plots.geojson.

The seed is the starting copy of the editable plot records. The first time the
live site's API runs on Hostinger and finds no records file in its private data
folder, it copies this seed there; from then on the admin page edits that
server-side file and this seed is no longer read.

Only public record fields are written (status, owner, person). Never add the
workbook's internal notes here: this file is served publicly.

Usage: python3 scripts/export_records.py
"""

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PLOTS = ROOT / "data/plots.geojson"
OUT = ROOT / "public/api/records.seed.json"


def main() -> None:
    fc = json.loads(PLOTS.read_text())
    records = {}
    for f in fc["features"]:
        p = f["properties"]
        rec = {"status": p["status"]}
        if p.get("owner"):
            rec["owner"] = p["owner"]
        if p.get("person"):
            person = {"name": p["person"]["name"]}
            if p["person"].get("burial"):
                person["burial"] = p["person"]["burial"]
            rec["person"] = person
        records[p["id"]] = rec
    out = {"updated": None, "records": records}
    OUT.write_text(json.dumps(out, indent=1, ensure_ascii=False) + "\n")
    print(f"wrote {len(records)} records -> {OUT.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
