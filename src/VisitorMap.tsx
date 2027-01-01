import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import L from "leaflet";
import {
  MapContainer,
  TileLayer,
  ImageOverlay,
  Marker,
  Polygon,
  Tooltip,
  useMap,
  useMapEvents,
} from "react-leaflet";
import {
  MAX_NATIVE_ZOOM,
  MAX_ZOOM,
  ESRI_WORLD_IMAGERY_URL,
  ESRI_ATTRIBUTION,
  TXGIO_OVERLAY_URL,
  TXGIO_OVERLAY_BOUNDS,
  TXGIO_ATTRIBUTION,
} from "./config";
import { DIAGRAM_COLORS, STATUS_COLORS, STATUS_LABELS } from "./layout";
import type { Plot } from "./plots";
import { usePlots } from "./PlotsContext";
import { GROUP_FILL, GROUP_LABELS, groupOf, type Group } from "./groups";
import { buildLots, isIabaLot, lotLabel, type Lot } from "./lots";
import PlotDetail from "./PlotDetail";
import LotPanel from "./LotPanel";
import Directory from "./Directory";
import SearchBox from "./SearchBox";
import PlanMap, { type PlanCellStyle } from "./PlanMap";

export type MapView = "plan" | "aerial";
const VIEW_KEY = "iaba-map-view";

function savedView(): MapView {
  try {
    return localStorage.getItem(VIEW_KEY) === "aerial" ? "aerial" : "plan";
  } catch {
    return "plan";
  }
}

const DARK_FILLS = new Set(["red", "darkblue", "darkgray"]);

/** Below this zoom a single space (1 m × 3 m) is too small to tap; visitors pick a lot instead. */
const SPACE_ZOOM = 21;

function ZoomWatcher({ onZoom }: { onZoom: (z: number) => void }) {
  const map = useMapEvents({ zoomend: () => onZoom(map.getZoom()) });
  useEffect(() => {
    map.whenReady(() => onZoom(map.getZoom()));
  }, [map, onZoom]);
  return null;
}

function FlyTo({ plot, lot }: { plot?: Plot; lot?: Lot }) {
  const map = useMap();
  useEffect(() => {
    if (plot) map.flyTo(plot.center, Math.max(map.getZoom(), 21), { duration: 0.6 });
    else if (lot) map.flyToBounds(L.latLngBounds(lot.corners), { maxZoom: 21, duration: 0.6 });
  }, [plot, lot, map]);
  return null;
}

/** Lot numbers need room: never start further out than z19 (phones would fit z18). */
function MinStartZoom() {
  const map = useMap();
  useEffect(() => {
    map.whenReady(() => {
      if (map.getZoom() < 19) map.setZoom(19, { animate: false });
    });
  }, [map]);
  return null;
}

function lotIcon(lot: Lot, selected: boolean) {
  return L.divIcon({
    className: "",
    html: `<span class="lot-label${isIabaLot(lot) ? "" : " dim"}${selected ? " sel" : ""}">${lotLabel(lot.lot)}</span>`,
    iconSize: [0, 0],
  });
}

function Legend({
  detailed,
  setDetailed,
  landmarks,
}: {
  detailed: boolean;
  setDetailed: (v: boolean) => void;
  /** Also explain the road and hedge (plan drawing). */
  landmarks: boolean;
}) {
  const { plots, counts: statusCounts } = usePlots();
  const [open, setOpen] = useState(() => window.innerWidth > 700);
  const counts: Record<Group, number> = { burial: 0, reserved: 0, other: 0 };
  for (const p of plots) counts[groupOf(p)]++;
  return (
    <div className={`map-legend${open ? "" : " closed"}`}>
      <button className="legend-toggle" onClick={() => setOpen(!open)} aria-expanded={open}>
        {open ? "Hide key ▾" : "Map key ▸"}
      </button>
      {open && (
        <>
          {detailed
            ? Object.entries(STATUS_LABELS).map(([status, label]) => (
                <div key={status} className="legend-row">
                  <span
                    className="swatch"
                    style={{ background: DIAGRAM_COLORS[STATUS_COLORS[status]] ?? "#fff" }}
                  />
                  <span>
                    {label} <em>({statusCounts[status] ?? 0})</em>
                  </span>
                </div>
              ))
            : (["burial", "reserved", "other"] as Group[]).map((g) => (
                <div key={g} className="legend-row">
                  <span className={`swatch g-${g}`} style={{ background: GROUP_FILL[g] }} />
                  <span>
                    {GROUP_LABELS[g]} <em>({counts[g]})</em>
                  </span>
                </div>
              ))}
          {landmarks && (
            <>
              <div className="legend-row">
                <span className="swatch lm-road" />
                <span>Paved road</span>
              </div>
              <div className="legend-row">
                <span className="swatch lm-hedge" />
                <span>Hedge (bushes)</span>
              </div>
            </>
          )}
          <label className="legend-detail">
            <input
              type="checkbox"
              checked={detailed}
              onChange={(e) => setDetailed(e.target.checked)}
            />
            Show original diagram colours
          </label>
        </>
      )}
    </div>
  );
}

interface VisitorMapProps {
  selectedId?: string;
  /** Lot whose 16-space chart is open (visitor view only). */
  selectedLot?: number;
  /** Show the alphabetical names list. */
  showNames?: boolean;
  /** Hash prefix a plot link goes to: "#/plot/" for visitors, "#/admin/plot/" for admins. */
  plotHref?: string;
  /**
   * Hash prefix a lot link goes to. When unset (admin), lots aren't tappable and
   * every space is clickable at any zoom.
   */
  lotHref?: string;
  /** Hash to return to when the panel closes. */
  homeHref?: string;
  /** Start with the seven original diagram colours instead of the three groups. */
  defaultDetailed?: boolean;
  /** Side panel for the selected plot; defaults to the visitor detail view. */
  renderPanel?: (plot: Plot, onClose: () => void) => ReactNode;
}

export default function VisitorMap({
  selectedId,
  selectedLot,
  showNames = false,
  plotHref = "#/plot/",
  lotHref,
  homeHref = "#/",
  defaultDetailed = false,
  renderPanel = (plot, onClose) => <PlotDetail plot={plot} onClose={onClose} />,
}: VisitorMapProps) {
  const { plots, byId } = usePlots();
  const lots = useMemo(() => buildLots(plots), [plots]);
  // Frame the lots IABA holds today; fixed after first render (MapContainer reads it once).
  const [initialBounds] = useState(() =>
    L.latLngBounds(lots.filter(isIabaLot).flatMap((l) => l.corners)),
  );
  const selected = selectedId ? byId.get(selectedId) : undefined;
  const lot = selectedLot !== undefined ? lots.find((l) => l.lot === selectedLot) : undefined;
  const activeLot = lot?.lot ?? selected?.lot;

  const [zoom, setZoom] = useState(19);
  const [detailed, setDetailed] = useState(defaultDetailed);
  const [view, setViewState] = useState<MapView>(savedView);
  const setView = (v: MapView) => {
    setViewState(v);
    try {
      localStorage.setItem(VIEW_KEY, v);
    } catch {
      /* private mode: the choice just isn't remembered */
    }
  };
  const [planLotMode, setPlanLotMode] = useState(true);
  const lotMode =
    lotHref !== undefined && (view === "plan" ? planLotMode : zoom < SPACE_ZOOM);

  const planStyle = useCallback(
    (p: Plot): PlanCellStyle => {
      if (detailed) {
        const c = STATUS_COLORS[p.status];
        return { fill: DIAGRAM_COLORS[c] ?? "#ffffff", faint: false, dark: DARK_FILLS.has(c) };
      }
      const g = groupOf(p);
      return { fill: GROUP_FILL[g], faint: g === "other", dark: g === "burial" };
    },
    [detailed],
  );
  const planTitle = useCallback(
    (p: Plot) =>
      `${p.person?.name ?? `Space ${p.id}`} · ${
        detailed ? STATUS_LABELS[p.status] ?? p.status : GROUP_LABELS[groupOf(p)]
      }`,
    [detailed],
  );

  const go = (hash: string) => {
    window.location.hash = hash;
  };
  const close = () => go(homeHref);

  return (
    <div className="viewer">
      <div className="map-wrap">
        {view === "plan" ? (
          <PlanMap
            plots={plots}
            lots={lots}
            styleFor={planStyle}
            titleFor={planTitle}
            selectedId={selectedId}
            activeLot={activeLot}
            focus={{ plot: selected, lot }}
            onPlot={(id) => go(`${plotHref}${encodeURIComponent(id)}`)}
            onLot={lotHref !== undefined ? (n) => go(`${lotHref}${n}`) : undefined}
            onLotModeChange={setPlanLotMode}
          />
        ) : (
        <MapContainer
          className="map"
          bounds={initialBounds}
          boundsOptions={{ padding: [16, 16] }}
          maxZoom={MAX_ZOOM}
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
          <ZoomWatcher onZoom={setZoom} />
          <MinStartZoom />

          {plots.map((p) => {
            const g = groupOf(p);
            const isSel = p.id === selectedId;
            const faint = !detailed && g === "other";
            const fill = detailed
              ? DIAGRAM_COLORS[STATUS_COLORS[p.status]] ?? "#ffffff"
              : GROUP_FILL[g];
            return (
              <Polygon
                // Leaflet won't toggle `interactive` on an existing layer, so remount on mode change.
                key={`${p.id}-${lotMode}`}
                positions={p.corners}
                interactive={!lotMode}
                pathOptions={{
                  color: isSel ? "#f97316" : faint ? "rgba(255,255,255,0.35)" : "#ffffff",
                  weight: isSel ? 4 : faint ? 0.5 : 1,
                  fillColor: fill,
                  fillOpacity: faint ? 0 : isSel ? 1 : 0.85,
                }}
                eventHandlers={{ click: () => go(`${plotHref}${encodeURIComponent(p.id)}`) }}
              >
                {!lotMode && (
                  <Tooltip sticky>
                    {p.person?.name ?? `Space ${p.id}`} &middot;{" "}
                    {detailed ? STATUS_LABELS[p.status] ?? p.status : GROUP_LABELS[g]}
                  </Tooltip>
                )}
              </Polygon>
            );
          })}

          {lots.map((l) => {
            const iaba = isIabaLot(l);
            const sel = l.lot === activeLot;
            return (
              <Polygon
                key={`lot-${l.lot}-${lotMode}-${iaba}`}
                positions={l.corners}
                interactive={lotMode && iaba}
                pathOptions={{
                  color: sel ? "#f97316" : iaba ? "#ffffff" : "rgba(255,255,255,0.4)",
                  weight: sel ? 4 : iaba ? 2 : 1,
                  fill: lotMode,
                  fillOpacity: 0,
                }}
                eventHandlers={{ click: () => go(`${lotHref}${l.lot}`) }}
              />
            );
          })}

          {lotMode &&
            lots.map((l) => (
              <Marker
                key={`lbl-${l.lot}-${isIabaLot(l)}`}
                position={l.center}
                icon={lotIcon(l, l.lot === activeLot)}
                interactive={isIabaLot(l)}
                eventHandlers={{ click: () => go(`${lotHref}${l.lot}`) }}
              />
            ))}

          <FlyTo plot={selected} lot={lot} />
        </MapContainer>
        )}

        <div className={`map-top${view === "plan" ? " plan-top" : ""}`}>
          <div className="view-switch" role="group" aria-label="Map style">
            <button aria-pressed={view === "plan"} onClick={() => setView("plan")}>
              Plan
            </button>
            <button aria-pressed={view === "aerial"} onClick={() => setView("aerial")}>
              Aerial photo
            </button>
          </div>
          <SearchBox plotHref={plotHref} />
          {lotHref !== undefined && (
            <button className="names-btn" onClick={() => go("#/names")}>
              Browse all names
            </button>
          )}
        </div>
        {lotHref !== undefined && (
          <div className="zoom-hint">
            {lotMode ? "Tap a lot number to see its spaces" : "Tap a space for details"}
          </div>
        )}
        <Legend detailed={detailed} setDetailed={setDetailed} landmarks={view === "plan"} />
      </div>

      {selected && renderPanel(selected, close)}
      {!selected && lot && <LotPanel lot={lot} onClose={close} />}
      {!selected && !lot && showNames && <Directory onClose={close} />}
      {selectedId && !selected && (
        <aside className="plot-panel">
          <button className="close" onClick={close} aria-label="Close">
            &times;
          </button>
          <h2>Space not found</h2>
          <p className="plot-copy">
            No space with ID <code>{selectedId}</code> exists in the current data.
          </p>
        </aside>
      )}
    </div>
  );
}
