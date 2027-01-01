/**
 * Placement of the digitized IABA layout (data/reference/layout-spaces.json)
 * onto the ground with a single transform: anchor + rotation + px→m scale, plus the
 * real width of the two aisles the diagram doesn't draw to scale.
 * scripts/placement.py does the same maths; keep them in step.
 *
 * Meter offsets use the same flat-earth approximation as before — accurate to
 * sub-centimeter at the ~200 m scale of the section.
 */
import layoutRaw from "../data/reference/layout-spaces.json?raw";

export interface LayoutSpace {
  lot: number;
  space: string;
  id: string;
  color: string;
  status: string;
  /** [x0, y0, x1, y1] in diagram pixels (4800px-wide render). */
  rect_px: [number, number, number, number];
}

const layoutFile = JSON.parse(layoutRaw) as {
  cell_px: [number, number];
  spaces: LayoutSpace[];
};

export const LAYOUT_SPACES = layoutFile.spaces;
/** Diagram pixel size of one space (70 × 103). */
export const [CELL_PX_W, CELL_PX_H] = layoutFile.cell_px;

/** Pixel center of the layout's bounding box, used as the transform origin. */
const bounds = LAYOUT_SPACES.reduce(
  (b, s) => ({
    x0: Math.min(b.x0, s.rect_px[0]),
    y0: Math.min(b.y0, s.rect_px[1]),
    x1: Math.max(b.x1, s.rect_px[2]),
    y1: Math.max(b.y1, s.rect_px[3]),
  }),
  { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity },
);
const CX = (bounds.x0 + bounds.x1) / 2;
const CY = (bounds.y0 + bounds.y1) / 2;

export interface PlacementParams {
  /** Ground position of the layout's pixel center. */
  anchor: { lat: number; lng: number };
  /** Clockwise rotation of the diagram, degrees. */
  rotationDeg: number;
  /** Real-world size of one space (one 70×103 px cell). */
  spaceWidthM: number;
  spaceDepthM: number;
  /** Added to the walkway above lots 27–36, beyond its drawn width. */
  crossWalkAdjustM: number;
  /** Added to the narrow gap left of lots 47–62, beyond its drawn width. */
  sideGapAdjustM: number;
  /** Width of one space in lots 47–62, which are laid out a little wider. */
  sideSpaceWidthM: number;
}

/**
 * Fitted to the grave markers in the 2021 and 2022 aerial photos (2027-01-01; see
 * scripts/place_plots.py) — matches data/plots.geojson metadata.
 */
export const DEFAULT_PLACEMENT: PlacementParams = {
  anchor: { lat: 30.43727471, lng: -97.6621892 },
  rotationDeg: 134.91,
  spaceWidthM: 1.012,
  spaceDepthM: 2.72,
  crossWalkAdjustM: -0.4,
  sideGapAdjustM: -0.46,
  sideSpaceWidthM: 1.075,
};

/** Diagram px inside the walkway above lots 27–36, and where lots 47–62 begin. */
const CROSS_WALK_Y = 1830;
const SIDE_X = 3242;

const M_PER_DEG_LAT = 111_320;

export interface PlacedSpace extends Omit<LayoutSpace, "rect_px"> {
  /** Ring of [lat, lng] corners (not closed). */
  corners: [number, number][];
}

/** Diagram px → metres right of / below the anchor, before rotation. */
export function toLocal(px: number, py: number, p: PlacementParams = DEFAULT_PLACEMENT): [number, number] {
  let x = ((Math.min(px, SIDE_X) - CX) / CELL_PX_W) * p.spaceWidthM;
  if (px >= SIDE_X - 1) x += p.sideGapAdjustM + ((px - SIDE_X) / CELL_PX_W) * p.sideSpaceWidthM;
  let y = ((py - CY) / CELL_PX_H) * p.spaceDepthM;
  if (py > CROSS_WALK_Y) y += p.crossWalkAdjustM;
  return [x, y];
}

/** [lng, lat] → metres in the same upright frame as toLocal(). */
export function groundToLocal([lng, lat]: [number, number], p: PlacementParams = DEFAULT_PLACEMENT): [number, number] {
  const theta = (p.rotationDeg * Math.PI) / 180, cos = Math.cos(theta), sin = Math.sin(theta);
  const e = (lng - p.anchor.lng) * M_PER_DEG_LAT * Math.cos((p.anchor.lat * Math.PI) / 180);
  const n = (lat - p.anchor.lat) * M_PER_DEG_LAT;
  return [e * cos - n * sin, -e * sin - n * cos];
}

export function placeLayout(params: PlacementParams): PlacedSpace[] {
  const { anchor, rotationDeg } = params;
  const theta = (rotationDeg * Math.PI) / 180;
  const cos = Math.cos(theta);
  const sin = Math.sin(theta);
  const mPerDegLng = M_PER_DEG_LAT * Math.cos((anchor.lat * Math.PI) / 180);

  const toLatLng = (px: number, py: number): [number, number] => {
    const [x, y] = toLocal(px, py, params);
    const e = x * cos - y * sin;
    const n = -x * sin - y * cos;
    return [anchor.lat + n / M_PER_DEG_LAT, anchor.lng + e / mPerDegLng];
  };

  return LAYOUT_SPACES.map(({ rect_px: [x0, y0, x1, y1], ...rest }) => ({
    ...rest,
    corners: [toLatLng(x0, y0), toLatLng(x1, y0), toLatLng(x1, y1), toLatLng(x0, y1)],
  }));
}

/** Serialize to the plots.geojson shape defined in CLAUDE.md. */
export function placedToGeoJSON(
  placed: PlacedSpace[],
  params: PlacementParams,
): GeoJSON.FeatureCollection {
  return {
    type: "FeatureCollection",
    features: placed.map((s) => ({
      type: "Feature",
      properties: { id: s.id, lot: s.lot, space: s.space, status: s.status, color: s.color },
      geometry: {
        type: "Polygon",
        coordinates: [
          [...s.corners, s.corners[0]].map(([lat, lng]) => [lng, lat]),
        ],
      },
    })),
    // Non-standard but handy: keep the placement inputs so the export can be re-derived.
    ...({ metadata: { generator: "cook-walden-rip editor", params } } as object),
  };
}

/** Render colors keyed by diagram color, matching the IABA layout legend. */
export const DIAGRAM_COLORS: Record<string, string> = {
  red: "#b02418",
  darkblue: "#4f71be",
  lightblue: "#9cb0dc",
  white: "#ffffff",
  gray: "#bfbfbf",
  darkgray: "#8a8a8a",
  green: "#9fce63",
};

/** Status → diagram color (owner-confirmed legend, 2026-07-07). */
export const STATUS_COLORS: Record<string, string> = {
  buried: "red",
  occupied: "darkblue",
  vacant: "lightblue",
  unowned: "white",
  bohri: "gray",
  other: "darkgray",
  unusable: "green",
};

/** Legend labels (owner-confirmed semantics, 2026-07-07/12). */
export const STATUS_LABELS: Record<string, string> = {
  buried: "Buried",
  occupied: "Occupied — IABA community",
  vacant: "Vacant — member-owned",
  unowned: "Not IABA-owned",
  bohri: "Bohri community",
  other: "Other community (unconfirmed)",
  unusable: "Tree / bench / unusable",
};
