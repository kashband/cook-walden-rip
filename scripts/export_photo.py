#!/usr/bin/env python3
"""Crop the section out of TxGIO's StratMap 2021 6-inch orthophoto (public domain).

Output: public/imagery/iaba-2021-stratmap.jpg, 2000x2000 px, exactly covering BBOX
(= TXGIO_OVERLAY_BOUNDS in src/config.ts). Two source tiles of ~70 MB each are read
straight from TxGIO's public bucket.

Needs: pip install rasterio numpy
"""
from pathlib import Path

import numpy as np
import rasterio
from rasterio.transform import from_bounds
from rasterio.warp import Resampling, reproject

ROOT = Path(__file__).resolve().parent.parent
BBOX = (-97.6633, 30.43635, -97.6611, 30.43825)  # west, south, east, north
PX = 2000
SRC = (
    "https://tnris-data-warehouse.s3.us-east-1.amazonaws.com/LCD/collection/"
    "stratmap-2021-nccir-6in-12in-caparea-brazos-kerr/items/nccir/"
    "stratmap-2021-nccir-6in-caparea-brazos-kerr_{}_20210104.jp2"
)


def main() -> None:
    dst_t = from_bounds(*BBOX, PX, PX)
    out = np.zeros((3, PX, PX), np.uint8)
    for tile in ("3097352c4", "3097354a2"):
        with rasterio.open(SRC.format(tile)) as src:
            for b in range(3):
                band = np.zeros((PX, PX), np.uint8)
                reproject(rasterio.band(src, b + 1), band, dst_transform=dst_t,
                          dst_crs="EPSG:4326", resampling=Resampling.cubic)
                out[b] = np.maximum(out[b], band)
    path = ROOT / "public/imagery/iaba-2021-stratmap.jpg"
    with rasterio.open(path, "w", driver="JPEG", width=PX, height=PX, count=3,
                       dtype="uint8", quality=82) as dst:
        dst.write(out)
    path.with_name(path.name + ".aux.xml").unlink(missing_ok=True)


if __name__ == "__main__":
    main()
