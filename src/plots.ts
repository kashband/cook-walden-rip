/**
 * Plot geometry (static, from data/plots.geojson) plus the editable records
 * (status, owner, person) joined onto it by `id`.
 *
 * The live records come from the server (`api/records.php`, see PlotsContext).
 * The copy baked into plots.geojson is only a fallback for when there is no
 * server, e.g. `npm run dev` without PHP or the GitHub Pages demo.
 */
import plotsRaw from "../data/plots.geojson?raw";

export interface PlotPerson {
  name: string;
  /** Burial date, ISO (from IABA records). */
  burial?: string;
}

/** The editable part of a plot — exactly what the admin page saves. */
export interface PlotRecord {
  status: string;
  /** Deed holder — shown publicly on vacant plots only. */
  owner?: string;
  person?: PlotPerson;
}

export interface Plot extends PlotRecord {
  id: string;
  lot: number;
  space: string;
  /** Ring of [lat, lng] corners (not closed). */
  corners: [number, number][];
  /** Centroid [lat, lng] — pan/zoom target. */
  center: [number, number];
}

/** How a location reads to visitors, e.g. "Lot 10, space B2". */
export const placeLabel = (p: Plot) => `Lot ${p.lot}, space ${p.space}`;

export type RecordMap = Record<string, PlotRecord>;

const fc = JSON.parse(plotsRaw) as GeoJSON.FeatureCollection;

/** Geometry + the records as committed in plots.geojson (the offline fallback). */
export const BUNDLED_PLOTS: Plot[] = fc.features.map((f) => {
  const props = f.properties as Omit<Plot, "corners" | "center">;
  const ring = (f.geometry as GeoJSON.Polygon).coordinates[0].slice(0, -1);
  const corners = ring.map(([lng, lat]) => [lat, lng] as [number, number]);
  const center: [number, number] = [
    corners.reduce((s, c) => s + c[0], 0) / corners.length,
    corners.reduce((s, c) => s + c[1], 0) / corners.length,
  ];
  return {
    id: props.id,
    lot: props.lot,
    space: props.space,
    status: props.status,
    owner: props.owner,
    person: props.person,
    corners,
    center,
  };
});

/** Replace each plot's record with the one from `records` (plots missing there keep theirs). */
export function applyRecords(plots: Plot[], records: RecordMap): Plot[] {
  return plots.map((p) => {
    const r = records[p.id];
    if (!r) return p;
    return { ...p, status: r.status, owner: r.owner, person: r.person };
  });
}

/** The record part of a plot, normalized the way the server stores it. */
export function recordOf(p: PlotRecord): PlotRecord {
  const r: PlotRecord = { status: p.status };
  if (p.owner) r.owner = p.owner;
  if (p.person) r.person = p.person.burial ? { ...p.person } : { name: p.person.name };
  return r;
}

/** Per-status plot counts, for the legend. */
export function countByStatus(plots: Plot[]): Record<string, number> {
  return plots.reduce<Record<string, number>>((acc, p) => {
    acc[p.status] = (acc[p.status] ?? 0) + 1;
    return acc;
  }, {});
}
