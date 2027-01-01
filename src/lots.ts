/**
 * Lot-level view of the plots. Lot outlines come from the static geometry
 * (BUNDLED_PLOTS); which spaces are IABA's comes from the live records.
 */
import { BUNDLED_PLOTS, type Plot } from "./plots";
import { groupOf, type Group } from "./groups";

export interface Lot {
  lot: number;
  plots: Plot[];
  corners: [number, number][];
  center: [number, number];
  counts: Record<Group, number>;
}

function groupByLot(plots: Plot[]): Map<number, Plot[]> {
  const byLot = new Map<number, Plot[]>();
  for (const p of plots) byLot.set(p.lot, [...(byLot.get(p.lot) ?? []), p]);
  return byLot;
}

/** Bounding rectangle of a lot's spaces, aligned with the spaces themselves. */
function lotRect(plots: Plot[]): [number, number][] {
  const [a, b, , d] = plots[0].corners;
  const k = Math.cos((a[0] * Math.PI) / 180);
  // Local planar frame (lat, lng·cos lat) relative to corner `a`, which keeps
  // full precision; fine at the few-metre scale of a lot.
  const unit = (to: [number, number]) => {
    const x = (to[1] - a[1]) * k, y = to[0] - a[0];
    const n = Math.hypot(x, y);
    return [x / n, y / n];
  };
  const u = unit(b), v = unit(d);
  let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
  for (const p of plots)
    for (const [lat, lng] of p.corners) {
      const x = (lng - a[1]) * k, y = lat - a[0];
      const pu = x * u[0] + y * u[1], pv = x * v[0] + y * v[1];
      u0 = Math.min(u0, pu); u1 = Math.max(u1, pu);
      v0 = Math.min(v0, pv); v1 = Math.max(v1, pv);
    }
  const pt = (pu: number, pv: number): [number, number] => {
    const x = pu * u[0] + pv * v[0], y = pu * u[1] + pv * v[1];
    return [a[0] + y, a[1] + x / k];
  };
  return [pt(u0, v0), pt(u1, v0), pt(u1, v1), pt(u0, v1)];
}

const LOT_SHAPES = new Map(
  [...groupByLot(BUNDLED_PLOTS)].map(([lot, plots]) => {
    const corners = lotRect(plots);
    const center: [number, number] = [
      corners.reduce((s, c) => s + c[0], 0) / 4,
      corners.reduce((s, c) => s + c[1], 0) / 4,
    ];
    return [lot, { corners, center }];
  }),
);

/** Lots in number order, with their current plots and group counts. */
export function buildLots(plots: Plot[]): Lot[] {
  return [...groupByLot(plots)]
    .sort(([a], [b]) => a - b)
    .map(([lot, lotPlots]) => {
      const counts: Record<Group, number> = { burial: 0, reserved: 0, other: 0 };
      for (const p of lotPlots) counts[groupOf(p)]++;
      return { lot, plots: lotPlots, ...LOT_SHAPES.get(lot)!, counts };
    });
}

export const isIabaLot = (l: Lot) => l.counts.burial + l.counts.reserved > 0;

export const lotLabel = (n: number) => String(n).padStart(2, "0");

/** Diagram order: top row A1–A4 B1–B4, bottom row C1–C4 D1–D4. */
export const SPACE_GRID: string[][] = [
  ["A1", "A2", "A3", "A4", "B1", "B2", "B3", "B4"],
  ["C1", "C2", "C3", "C4", "D1", "D2", "D3", "D4"],
];
