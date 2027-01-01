/**
 * Geometry for the plan drawing: the official IABA layout, upright and to scale.
 *
 * Everything starts from the ground: the graves from the placement in src/layout.ts,
 * the road and hedges from data/landmarks.json (traced from the 2021 aerial photo by
 * scripts/trace_landmarks.py). They are turned upright together, so what's drawn here
 * sits exactly as it does over the photo.
 */
import landmarksRaw from "../data/landmarks.json?raw";
import { DEFAULT_PLACEMENT, LAYOUT_SPACES, groundToLocal, toLocal } from "./layout";

export type Pt = [number, number];
export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Drawing units per metre; a grave is about 70 units wide. */
const UNITS = 70;

/** Diagram px corners → rectangle in the drawing. */
function toPlan(px0: number, py0: number, px1: number, py1: number): Rect {
  const [x0, y0] = toLocal(px0, py0), [x1, y1] = toLocal(px1, py1);
  return { x: x0 * UNITS, y: y0 * UNITS, w: (x1 - x0) * UNITS, h: (y1 - y0) * UNITS };
}

/** Space rectangle by plot id (e.g. "14-B3"). */
export const SPACE_RECTS = new Map<string, Rect>(LAYOUT_SPACES.map((s) => [s.id, toPlan(...s.rect_px)]));

/** Bounding rectangle of each lot's spaces. */
export const LOT_RECTS = new Map<number, Rect>();
for (const s of LAYOUT_SPACES) {
  const a = SPACE_RECTS.get(s.id)!, r = LOT_RECTS.get(s.lot);
  if (!r) {
    LOT_RECTS.set(s.lot, { ...a });
  } else {
    const x1 = Math.max(r.x + r.w, a.x + a.w), y1 = Math.max(r.y + r.h, a.y + a.h);
    r.x = Math.min(r.x, a.x);
    r.y = Math.min(r.y, a.y);
    r.w = x1 - r.x;
    r.h = y1 - r.y;
  }
}

/** The walkways the diagram shows between lot blocks (peach bands in the PDF). */
export const WALKWAYS: Rect[] = [
  toPlan(2410, 560, 2610, 1772),
  toPlan(380, 1772, 3176, 1888),
  toPlan(3242, 1772, 4362, 1888),
];

interface Band {
  line: Pt[];
  /** Real width, in drawing units. */
  width: number;
}
type LandmarkId = "road" | "branch" | "track" | "hedge_nw" | "hedge_sw";
const landmarks = JSON.parse(landmarksRaw) as Record<LandmarkId, { widthM: number; line: Pt[] }>;
const band = (id: LandmarkId): Band => ({
  width: landmarks[id].widthM * UNITS,
  line: landmarks[id].line.map((p) => groundToLocal(p).map((m) => m * UNITS) as Pt),
});

/** The dirt track, then the paved road and its branch: drawn in this order. */
export const ROADS: Band[] = [band("track"), band("road"), band("branch")];

/** The hedge along the bottom (lots 31–36 to 61), with its opening, and up past lots 47–61. */
export const HEDGES: Band[] = [band("hedge_nw"), band("hedge_sw")];

/** Where the landmark labels sit: [x, y, rotation°, text, kind]. */
export const LANDMARK_LABELS: [number, number, number, string, "road" | "hedge"][] = [
  [-2440, 0, 98, "Paved road", "road"],
  [350, -2130, -10, "Paved road", "road"],
  [-700, 1900, 0, "Hedge", "hedge"],
  [2280, 0, 90, "Hedge", "hedge"],
];

/** Whole-section view: the lots plus the road and hedges that wrap them. */
export const PLAN_BOUNDS: Rect = { x: -2800, y: -2500, w: 5250, h: 4500 };

/** First view on a tall phone: the west block, where most IABA spaces are. */
export const PHONE_START: Rect = { x: -2200, y: -1500, w: 2700, h: 3250 };

/** Rotation that turns an up-pointing arrow toward north on the plan. */
export const NORTH_ROTATION = -DEFAULT_PLACEMENT.rotationDeg;

/** Polyline → smooth cubic path through its points (Catmull-Rom). */
export function smoothPath(pts: Pt[]): string {
  let d = `M${pts[0][0]},${pts[0][1]}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] ?? pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] ?? p2;
    d +=
      `C${p1[0] + (p2[0] - p0[0]) / 6},${p1[1] + (p2[1] - p0[1]) / 6} ` +
      `${p2[0] - (p3[0] - p1[0]) / 6},${p2[1] - (p3[1] - p1[1]) / 6} ${p2[0]},${p2[1]}`;
  }
  return d;
}
