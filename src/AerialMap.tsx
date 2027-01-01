import { memo, useEffect, useRef, useState } from "react";
import L from "leaflet";
import { ImageOverlay, MapContainer, Polygon, TileLayer, Tooltip, useMap } from "react-leaflet";
import {
  ESRI_ATTRIBUTION,
  ESRI_WORLD_IMAGERY_URL,
  MAX_NATIVE_ZOOM,
  MAX_ZOOM,
  TXGIO_ATTRIBUTION,
  TXGIO_OVERLAY_BOUNDS,
  TXGIO_OVERLAY_URL,
} from "./config";
import type { Plot } from "./plots";
import { isIabaLot, type Lot } from "./lots";
import type { PlanCellStyle } from "./PlanMap";
import { attachSmoothZoom } from "./smoothZoom";
import { EASY_TAP_PX, revealPoint, safeInsets, tapReach } from "./tapping";

/** A picked grave is shown at least this close (about 8 × 23 px on screen). */
const MIN_PICKED_ZOOM = 20;

interface AerialMapProps {
  plots: Plot[];
  lots: Lot[];
  styleFor: (p: Plot) => PlanCellStyle;
  canTap: (p: Plot) => boolean;
  /** Hover text; omit to show none. */
  titleFor?: (p: Plot) => string;
  selected?: Plot;
  onPlot: (id: string) => void;
}

/** The parts of Leaflet its own pinch handler uses to move the map frame by frame. */
type FrameMap = L.Map & {
  _stop(): void;
  _moveStart(zoomChanged: boolean, noMoveStart: boolean): void;
  _move(center: L.LatLng, zoom: number): void;
  _moveEnd(zoomChanged: boolean): void;
};

/** Smooth scroll zoom (Leaflet's own jumps whole levels), and room for the details panel. */
function MapFeel() {
  const map = useMap() as FrameMap;
  useEffect(() => {
    const el = map.getContainer();
    const zoomer = attachSmoothZoom(el, {
      level: () => map.getZoom() * Math.LN2,
      range: () => [map.getMinZoom() * Math.LN2, map.getMaxZoom() * Math.LN2],
      onStart: () => {
        map._stop();
        map._moveStart(true, false);
      },
      apply: (level, x, y) => {
        const b = el.getBoundingClientRect(), pt = L.point(x - b.left, y - b.top);
        const zoom = level / Math.LN2, under = map.containerPointToLatLng(pt);
        const offset = pt.subtract(map.getSize().divideBy(2));
        map._move(map.unproject(map.project(under, zoom).subtract(offset), zoom), zoom);
      },
      onEnd: () => map._moveEnd(true),
    });
    const ro = new ResizeObserver(() => map.invalidateSize({ pan: false }));
    ro.observe(el);
    el.addEventListener("pointerdown", zoomer.stop);
    return () => {
      ro.disconnect();
      el.removeEventListener("pointerdown", zoomer.stop);
      zoomer.detach();
    };
  }, [map]);
  return null;
}

/** One tap picks the grave under it, or the nearest one within reach. */
function TapPicker({ plots, canTap, onPlot }: Pick<AerialMapProps, "plots" | "canTap" | "onPlot">) {
  const map = useMap();
  useEffect(() => {
    const onClick = (e: L.LeafletMouseEvent) => {
      const type = (e.originalEvent as PointerEvent).pointerType || "mouse";
      const at = e.containerPoint;
      let best: string | undefined, bestD = tapReach(type);
      for (const p of plots) {
        const ring = p.corners.map((c) => map.latLngToContainerPoint(c));
        const d = distanceTo(at, ring);
        if (canTap(p)) {
          if (d < bestD) [best, bestD] = [p.id, d];
        } else if (d === 0 && ring[0].distanceTo(ring[3]) >= EASY_TAP_PX) {
          return;
        }
      }
      if (best) onPlot(best);
    };
    map.on("click", onClick);
    return () => {
      map.off("click", onClick);
    };
  }, [map, plots, canTap, onPlot]);
  return null;
}

/** Screen distance from a point to a convex polygon; 0 inside it. */
function distanceTo(p: L.Point, ring: L.Point[]): number {
  let d = Infinity, left = 0;
  ring.forEach((a, i) => {
    const b = ring[(i + 1) % ring.length];
    d = Math.min(d, L.LineUtil.pointToSegmentDistance(p, a, b));
    if ((b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x) > 0) left++;
  });
  return left === 0 || left === ring.length ? 0 : d;
}

/** Bring a picked grave into view, moving no more than needed. */
function Reveal({ plot }: { plot?: Plot }) {
  const map = useMap();
  const first = useRef(true);
  const id = plot?.id;
  useEffect(() => {
    const animate = !first.current;
    first.current = false;
    if (!plot) return;
    map.invalidateSize({ pan: false }); // the panel has just opened
    const size = map.getSize(), at = map.latLngToContainerPoint(plot.center);
    const pad = safeInsets(map.getContainer().closest(".map-wrap"));
    const [x, y] = revealPoint(at.x, at.y, size.x, size.y, pad);
    const zoom = Math.max(map.getZoom(), MIN_PICKED_ZOOM);
    if (zoom === map.getZoom() && x === at.x && y === at.y) return;
    const offset = L.point(x, y).subtract(size.divideBy(2));
    map.setView(map.unproject(map.project(plot.center, zoom).subtract(offset), zoom), zoom, { animate });
  }, [id, map]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}

const Graves = memo(function Graves({
  plots,
  styleFor,
  titleFor,
}: Pick<AerialMapProps, "plots" | "styleFor" | "titleFor">) {
  return plots.map((p) => {
    const s = styleFor(p);
    return (
      <Polygon
        key={p.id}
        positions={p.corners}
        interactive={titleFor !== undefined}
        pathOptions={{
          color: s.faint ? "rgba(255,255,255,0.35)" : "#ffffff",
          weight: s.faint ? 0.5 : 1,
          fillColor: s.fill,
          fillOpacity: s.faint ? 0 : 0.85,
        }}
      >
        {titleFor && <Tooltip sticky>{titleFor(p)}</Tooltip>}
      </Polygon>
    );
  });
});

/** The same graves over the aerial photo. */
export default function AerialMap({
  plots,
  lots,
  styleFor,
  canTap,
  titleFor,
  selected,
  onPlot,
}: AerialMapProps) {
  // Frame the lots IABA holds today; fixed after first render (MapContainer reads it once).
  const [bounds] = useState(() =>
    L.latLngBounds(lots.filter(isIabaLot).flatMap((l) => l.corners)),
  );
  const fill = selected && styleFor(selected);
  return (
    <MapContainer
      className="map"
      bounds={bounds}
      boundsOptions={{ padding: [16, 16] }}
      minZoom={17}
      maxZoom={MAX_ZOOM}
      zoomSnap={0}
      scrollWheelZoom={false}
      doubleClickZoom={false}
      preferCanvas
      zoomControl
    >
      <TileLayer
        url={ESRI_WORLD_IMAGERY_URL}
        attribution={ESRI_ATTRIBUTION}
        maxNativeZoom={MAX_NATIVE_ZOOM}
        maxZoom={MAX_ZOOM}
      />
      <ImageOverlay
        url={TXGIO_OVERLAY_URL}
        bounds={TXGIO_OVERLAY_BOUNDS}
        attribution={TXGIO_ATTRIBUTION}
      />
      <MapFeel />
      <TapPicker plots={plots} canTap={canTap} onPlot={onPlot} />
      <Graves plots={plots} styleFor={styleFor} titleFor={titleFor} />
      {selected && fill && (
        // Keyed so a new pick is drawn on top: dark ring, white gap, then the grave.
        <div key={`${selected.id}-${fill.fill}`}>
          {[
            { color: "#1c1917", weight: 10 },
            { color: "#ffffff", weight: 5 },
            { color: fill.fill, weight: 0 },
          ].map((o) => (
            <Polygon
              key={o.weight}
              positions={selected.corners}
              interactive={false}
              pathOptions={{ ...o, fillColor: fill.faint ? "#ffffff" : fill.fill, fillOpacity: 1 }}
            />
          ))}
        </div>
      )}
      <Reveal plot={selected} />
    </MapContainer>
  );
}
