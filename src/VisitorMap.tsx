import { useCallback, useMemo, useState, type ReactNode } from "react";
import { FADED_TAPPABLE, LOT_NUMBERS } from "./config";
import { DIAGRAM_COLORS, STATUS_COLORS, STATUS_LABELS } from "./layout";
import type { Plot } from "./plots";
import { usePlots } from "./PlotsContext";
import { GROUP_FILL, GROUP_LABELS, groupOf, type Group } from "./groups";
import { buildLots } from "./lots";
import PlotDetail from "./PlotDetail";
import Directory from "./Directory";
import SearchBox from "./SearchBox";
import PlanMap, { type PlanCellStyle } from "./PlanMap";
import OverviewMap from "./OverviewMap";
import { ORIENTATIONS, rowNeighbours, turnFor } from "./planLayout";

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
  /** Show the alphabetical names list. */
  showNames?: boolean;
  /** Hash prefix a plot link goes to: "#/plot/" for visitors, "#/admin/plot/" for admins. */
  plotHref?: string;
  /** Hash to return to when the panel closes. */
  homeHref?: string;
  /** Admin: every space is clickable and labelled, in the seven original diagram colours. */
  admin?: boolean;
  /** Side panel for the selected plot; defaults to the visitor detail view. */
  renderPanel?: (plot: Plot, onClose: () => void) => ReactNode;
}

const go = (hash: string) => {
  window.location.hash = hash;
};

export default function VisitorMap({
  selectedId,
  showNames = false,
  plotHref = "#/plot/",
  homeHref = "#/",
  admin = false,
  renderPanel,
}: VisitorMapProps) {
  const { plots, byId } = usePlots();
  const lots = useMemo(() => buildLots(plots), [plots]);
  const selected = selectedId ? byId.get(selectedId) : undefined;

  const [orientation, setOrientation] = useState<keyof typeof ORIENTATIONS>("north");
  const [detailed, setDetailed] = useState(admin);
  const [view, setViewState] = useState<MapView>(savedView);
  const setView = (v: MapView) => {
    setViewState(v);
    try {
      localStorage.setItem(VIEW_KEY, v);
    } catch {
      /* private mode: the choice just isn't remembered */
    }
  };

  const styleFor = useCallback(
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
  const canTap = useCallback(
    (p: Plot) => admin || FADED_TAPPABLE || groupOf(p) !== "other",
    [admin],
  );
  const onPlot = useCallback((id: string) => go(`${plotHref}${encodeURIComponent(id)}`), [plotHref]);
  const close = () => go(homeHref);
  const map = { plots, lots, styleFor, canTap, selected, onPlot };

  return (
    <>
    {import.meta.env.VITE_PREVIEW && (
      <div className="try-bar" role="group" aria-label="Try a direction">
        {(Object.keys(ORIENTATIONS) as (keyof typeof ORIENTATIONS)[]).map((k) => (
          <button key={k} aria-pressed={k === orientation} onClick={() => setOrientation(k)}>
            {ORIENTATIONS[k].label}
          </button>
        ))}
        <span>Preview, made-up names</span>
      </div>
    )}
    <div className={`viewer${selectedId || showNames ? " has-panel" : ""}`}>
      <div className="map-wrap">
        <PlanMap
          key={orientation}
          {...map}
          orientation={ORIENTATIONS[orientation]}
          photo={view === "aerial"}
          lotNumbers={!admin && LOT_NUMBERS === "zoomed"}
          spaceIds={admin}
        />

        {!selected && <OverviewMap orientation={ORIENTATIONS[orientation]} />}
        <div className="map-top plan-top">
          <div className="view-switch" role="group" aria-label="Map style">
            <button aria-pressed={view === "plan"} onClick={() => setView("plan")}>
              Plan
            </button>
            <button aria-pressed={view === "aerial"} onClick={() => setView("aerial")}>
              Aerial photo
            </button>
          </div>
          <SearchBox plotHref={plotHref} />
          {!admin && (
            <button className="names-btn" onClick={() => go("#/names")}>
              Browse all names
            </button>
          )}
        </div>
        {!admin && !selected && <div className="zoom-hint">Tap a blue grave for details</div>}
        <Legend detailed={detailed} setDetailed={setDetailed} landmarks={view === "plan"} />
      </div>

      {selected &&
        (renderPanel?.(selected, close) ?? (
          <PlotDetail
            plot={selected}
            onClose={close}
            {...rowNeighbours(selected, plots.filter(canTap), turnFor(ORIENTATIONS[orientation]))}
          />
        ))}
      {!selected && showNames && <Directory onClose={close} />}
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
    </>
  );
}
