/**
 * Geometry for the plan drawing: the official IABA layout diagram, upright and
 * not to scale, in diagram pixels (the frame of data/reference/layout-spaces.json).
 *
 * The paved road comes from data/landmarks.json (traced from the 2019 photo and
 * mapped into this frame by scripts/trace_landmarks.py). The hedges are traced
 * there too, but on the plan they're drawn along the gaps the diagram leaves
 * for them, so they never cross a plot (the placement is only good to a metre
 * or two).
 */
import landmarksRaw from "../data/landmarks.json?raw";
import { DEFAULT_PLACEMENT, LAYOUT_SPACES } from "./layout";

export type Pt = [number, number];
export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Space rectangle by plot id (e.g. "14-B3"). */
export const SPACE_RECTS = new Map<string, Rect>(
  LAYOUT_SPACES.map((s) => {
    const [x0, y0, x1, y1] = s.rect_px;
    return [s.id, { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }];
  }),
);

/** Bounding rectangle of each lot's spaces. */
export const LOT_RECTS = new Map<number, Rect>();
for (const s of LAYOUT_SPACES) {
  const [x0, y0, x1, y1] = s.rect_px;
  const r = LOT_RECTS.get(s.lot);
  if (!r) {
    LOT_RECTS.set(s.lot, { x: x0, y: y0, w: x1 - x0, h: y1 - y0 });
  } else {
    const rx1 = Math.max(r.x + r.w, x1), ry1 = Math.max(r.y + r.h, y1);
    r.x = Math.min(r.x, x0);
    r.y = Math.min(r.y, y0);
    r.w = rx1 - r.x;
    r.h = ry1 - r.y;
  }
}

/** The walkways the diagram shows between lot blocks (peach bands in the PDF). */
export const WALKWAYS: Rect[] = [
  { x: 2410, y: 560, w: 200, h: 1212 },
  { x: 330, y: 1772, w: 2850, h: 116 },
  { x: 3242, y: 1772, w: 1178, h: 116 },
];

const landmarks = JSON.parse(landmarksRaw) as Record<"road" | "spur", Pt[]>;

/** Centrelines of the paved road and its side branch. */
export const ROADS: Pt[][] = [landmarks.road, landmarks.spur];

/**
 * Hedges as drawn on the plan: along the bottom edge of lots 27–36, turning up
 * the narrow gap between lots 01–22 and lots 47–58 (traced positions are in
 * data/landmarks.json as hedge_nw / hedge_sw).
 */
export const HEDGES: Pt[][] = [
  [
    [640, 2345],
    [3211, 2345],
    [3211, 600],
  ],
];

/** Where the landmark labels sit: [x, y, rotation°, text, kind]. */
export const LANDMARK_LABELS: [number, number, number, string, "road" | "hedge"][] = [
  [120, 1400, -80, "Paved road", "road"],
  [1700, 470, -3, "Paved road", "road"],
  [1900, 2440, 0, "Hedge", "hedge"],
  [3300, 1300, 90, "Hedge", "hedge"],
];

/** Whole-section view: the lots plus the road that wraps them. */
export const PLAN_BOUNDS: Rect = { x: -260, y: 300, w: 4800, h: 2220 };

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
