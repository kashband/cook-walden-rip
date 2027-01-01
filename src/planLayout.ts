/**
 * Geometry for the plan drawing: the official IABA layout, upright and to scale.
 *
 * Everything starts from the ground: the graves from the placement in src/layout.ts,
 * the road and hedges from data/landmarks.json (traced from the 2021 aerial photo by
 * scripts/trace_landmarks.py). They are turned upright together, so what's drawn here
 * sits exactly as it does over the photo.
 */
import { TXGIO_OVERLAY_BOUNDS } from "./config";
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
type LandmarkId = "road" | "branch" | "track" | "hedge_nw" | "hedge_sw" | "woods";
const landmarks = JSON.parse(landmarksRaw) as Record<LandmarkId, { widthM: number; line: Pt[] }>;
const band = (id: LandmarkId): Band => ({
  width: landmarks[id].widthM * UNITS,
  line: landmarks[id].line.map((p) => groundToLocal(p).map((m) => m * UNITS) as Pt),
});

/** The dirt track, then the paved road and its branch: drawn in this order. */
export const ROADS: Band[] = [band("track"), band("road"), band("branch")];

/** The hedge along the bottom (lots 31–36 to 61), with its opening, and up past lots 47–61. */
export const HEDGES: Band[] = [band("hedge_nw"), band("hedge_sw")];

/** Edge of the woods behind the road: a closed shape that runs off the drawing. */
export const WOODS: Pt[] = band("woods").line;

/** Loose tree tops inside the woods, the same ones every time. */
export const TREES: [number, number, number][] = (() => {
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const inside = ([x, y]: Pt) =>
    WOODS.reduce((odd, [x1, y1], i) => {
      const [x2, y2] = WOODS[(i + 1) % WOODS.length];
      return y1 > y !== y2 > y && x < ((x2 - x1) * (y - y1)) / (y2 - y1) + x1 ? !odd : odd;
    }, false);
  const out: [number, number, number][] = [];
  for (let x = -7200; x < 1600; x += 360)
    for (let y = -7200; y < 5200; y += 360) {
      const r = 130 + rnd() * 90, p: Pt = [x + rnd() * 260, y + rnd() * 260];
      const near = (d: number) => [[d, 0], [-d, 0], [0, d], [0, -d]].every(([a, b]) => inside([p[0] + a, p[1] + b]));
      if (near(r)) out.push([p[0], p[1], r]);
    }
  return out;
})();

/** Where the aerial photo lies in the drawing: an svg matrix for a 1 x 1 image. */
export const PHOTO_MATRIX = (() => {
  const [[s, w], [n, e]] = TXGIO_OVERLAY_BOUNDS;
  const at = (lng: number, lat: number) => groundToLocal([lng, lat]).map((m) => m * UNITS);
  const o = at(w, n), x = at(e, n), y = at(w, s);
  return `matrix(${[x[0] - o[0], x[1] - o[1], y[0] - o[0], y[1] - o[1], o[0], o[1]].join(" ")})`;
})();

export type LandmarkKind = "road" | "hedge" | "woods";
type Label = [number, number, number, string, LandmarkKind, boolean?];
const onRoad = (i: number, towards: number, text: string, arrow?: boolean): Label => {
  const [x, y] = ROADS[1].line[i], [x2, y2] = ROADS[1].line[towards];
  return [x, y, (Math.atan2(y2 - y, x2 - x) * 180) / Math.PI, text, "road", arrow];
};
/** Landmark labels: [x, y, direction°, text, kind, arrow?]. An arrow points along `direction`. */
export const LANDMARK_LABELS: Label[] = [
  onRoad(9, 10, "Paved road"),
  onRoad(5, 4, "To I-35", true),
  onRoad(20, 21, "To I-35", true),
  [-700, 1900, 0, "Hedge", "hedge"],
  [2280, 0, 90, "Hedge", "hedge"],
  [-3350, -900, 90, "Woods", "woods"],
];

/**
 * Which way is up. `up` is the compass bearing at the top of the screen. The graves' rows
 * run at 135°/225°, so they are only level when `up` is 135.
 */
export interface Orientation {
  label: string;
  up: number;
  /** Screen side I-35 is on; it lies about 0.4 mile west and runs roughly north-south. */
  highway: "left" | "right" | "corner";
}
export const ORIENTATIONS = {
  north: { label: "I-35 on the left (north up)", up: 0, highway: "left" },
  woods: { label: "I-35 on the right (south up)", up: 180, highway: "right" },
} satisfies Record<string, Orientation>;

/** Degrees to turn the upright drawing for an orientation. */
export const turnFor = (o: Orientation) => DEFAULT_PLACEMENT.rotationDeg - o.up;

export function turned([x, y]: Pt, deg: number): Pt {
  const t = (deg * Math.PI) / 180, c = Math.cos(t), s = Math.sin(t);
  return [x * c - y * s, x * s + y * c];
}

/** Box around drawing points once turned. */
export function turnedBox(pts: Pt[], deg: number, pad: number): Rect {
  const q = pts.map((p) => turned(p, deg)), xs = q.map((p) => p[0]), ys = q.map((p) => p[1]);
  const x = Math.min(...xs) - pad, y = Math.min(...ys) - pad;
  return { x, y, w: Math.max(...xs) + pad - x, h: Math.max(...ys) + pad - y };
}

/** The nearest of `among` on each side of a grave in its own row, left and right as seen on screen. */
export function rowNeighbours<T extends { id: string }>(of: T, among: T[], turn: number): { left?: T; right?: T } {
  const at = SPACE_RECTS.get(of.id), sides: { left?: T; right?: T } = {};
  if (!at) return sides;
  const best = { left: Infinity, right: Infinity }, flip = Math.cos((turn * Math.PI) / 180) < 0 ? -1 : 1;
  for (const p of among) {
    const r = SPACE_RECTS.get(p.id);
    if (!r || p.id === of.id || Math.abs(r.y - at.y) > at.h / 2) continue;
    const d = (r.x - at.x) * flip, side = d < 0 ? "left" : "right";
    if (Math.abs(d) < best[side]) [best[side], sides[side]] = [Math.abs(d), p];
  }
  return sides;
}

/** What the whole-section view has to show: every lot, the hedges and the bend of the road. */
export const SECTION_OUTLINE: Pt[] = [
  ...[...LOT_RECTS.values()].flatMap((r): Pt[] => [
    [r.x, r.y],
    [r.x + r.w, r.y],
    [r.x + r.w, r.y + r.h],
    [r.x, r.y + r.h],
  ]),
  ...HEDGES.flatMap((h) => h.line),
  ...ROADS[1].line.filter(([x, y]) => y < 900 && x < 1000),
];

/** Middle of the part most visitors come for, where a phone starts. */
export const PHONE_CENTER: Pt = [-650, 100];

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
