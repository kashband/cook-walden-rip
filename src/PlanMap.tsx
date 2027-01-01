import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef } from "react";
import type { Plot } from "./plots";
import type { Lot } from "./lots";
import { lotLabel } from "./lots";
import { TXGIO_OVERLAY_URL } from "./config";
import HighwayAnchor from "./HighwayAnchor";
import {
  HEDGES,
  LANDMARK_LABELS,
  LOT_RECTS,
  PHONE_CENTER,
  PHOTO_MATRIX,
  ROADS,
  SECTION_OUTLINE,
  SPACE_RECTS,
  TREES,
  WALKWAYS,
  WOODS,
  smoothPath,
  turnFor,
  turned,
  turnedBox,
  type Orientation,
  type Pt,
  type Rect,
} from "./planLayout";
import { attachSmoothZoom } from "./smoothZoom";
import { EASY_TAP_PX, revealPoint, safeInsets, tapReach } from "./tapping";

export interface PlanCellStyle {
  fill: string;
  /** Not one of IABA's spaces: drawn as a faint outline. */
  faint: boolean;
  /** Fill is dark enough to need light text. */
  dark?: boolean;
}

interface DrawingProps {
  plots: Plot[];
  lots: Lot[];
  styleFor: (p: Plot) => PlanCellStyle;
  canTap: (p: Plot) => boolean;
  /** Small plain lot numbers once zoomed in. */
  lotNumbers: boolean;
  /** Full space ids (10-B2) on the graves once zoomed in; admin only. */
  spaceIds: boolean;
  /** Draw over the aerial photo instead of the plain ground. */
  photo: boolean;
  orientation: Orientation;
}

interface PlanMapProps extends DrawingProps {
  selected?: Plot;
  onPlot: (id: string) => void;
}

/** Width of a grave in drawing units; scales below are screen px per drawing unit. */
const GRAVE_W = [...SPACE_RECTS.values()][0].w;
/** Closest zoom: a grave about 72 px wide, so its surroundings always stay in view. */
const MAX_SCALE = 72 / GRAVE_W;
/** A picked grave is shown at least this wide; only phones start out below it. */
const MIN_PICKED_PX = 16;
/** Lot numbers / space ids appear from this grave width. */
const LABELS_PX = 44;

/** Grave width on screen when a phone opens the map. */
const PHONE_START_PX = 8.5;
const centerOf = (r: Rect): Pt => [r.x + r.w / 2, r.y + r.h / 2];

/** Text angle that reads left to right (or bottom to top), and whether that flipped it. */
function readable(deg: number): [number, boolean] {
  const a = ((((deg + 180) % 360) + 360) % 360) - 180;
  return a > 91 ? [a - 180, true] : a < -89 ? [a + 180, true] : [a, false];
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const reduceMotion = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

/** The drawn surroundings: woods, walkways, roads and hedges. */
const Ground = () => (
  <>
    <path className="woods" d={`M${WOODS.map((p) => p.join(",")).join("L")}Z`} />
    {TREES.map(([x, y, r], i) => (
      <circle key={i} className={`tree t${i % 3}`} cx={x} cy={y} r={r} />
    ))}
    {WALKWAYS.map((r, i) => (
        <rect key={i} className="walkway" x={r.x} y={r.y} width={r.w} height={r.h} rx={20} />
      ))}
      {ROADS.map((r, i) => (
        <path key={`e${i}`} className="road-edge" d={smoothPath(r.line)} strokeWidth={r.width + 24} />
      ))}
      {ROADS.map((r, i) => (
        <path key={`r${i}`} className="road" d={smoothPath(r.line)} strokeWidth={r.width} />
      ))}
      {HEDGES.map((h, i) => {
        const d = `M${h.line.map((p) => p.join(",")).join("L")}`;
        return (
          <g key={i}>
            <path className="hedge" d={d} strokeWidth={h.width} />
            <path className="hedge-bush" d={d} strokeWidth={h.width * 0.7} strokeDasharray={`0 ${h.width * 1.1}`} />
          </g>
        );
      })}

  </>
);

/** Everything that doesn't change while panning, zooming or picking a grave. */
const PlanDrawing = memo(function PlanDrawing({
  plots,
  lots,
  styleFor,
  canTap,
  lotNumbers,
  spaceIds,
  photo,
  orientation,
}: DrawingProps) {
  const turn = turnFor(orientation);
  const upright = (x: number, y: number) => `rotate(${-turn} ${x} ${y})`;
  return (
    <g transform={`rotate(${turn})`}>
      {photo ? (
        <image href={TXGIO_OVERLAY_URL} width={1} height={1} preserveAspectRatio="none" transform={PHOTO_MATRIX} />
      ) : (
        <Ground />
      )}

      {plots.map((p) => {
        const r = SPACE_RECTS.get(p.id);
        if (!r) return null;
        const s = styleFor(p);
        return (
          <rect
            key={p.id}
            className={`space${s.faint ? " faint" : ""}${canTap(p) ? " tap" : ""}`}
            x={r.x + 4}
            y={r.y + 4}
            width={r.w - 8}
            height={r.h - 8}
            rx={8}
            fill={s.faint ? "#fff" : s.fill}
          />
        );
      })}

      {spaceIds &&
        plots.map((p) => {
          const r = SPACE_RECTS.get(p.id);
          return (
            r && (
              <text
                key={p.id}
                className={`space-id${styleFor(p).dark ? " light" : ""}`}
                x={r.x + r.w / 2}
                y={r.y + r.h / 2}
                transform={upright(...centerOf(r))}
              >
                {p.id}
              </text>
            )
          );
        })}
      {lotNumbers &&
        lots.map((l) => {
          const r = LOT_RECTS.get(l.lot);
          return (
            r && (
              <text key={l.lot} className="lot-number" x={r.x + r.w / 2} y={r.y + r.h / 2} transform={upright(...centerOf(r))}>
                {lotLabel(l.lot)}
              </text>
            )
          );
        })}
      {LANDMARK_LABELS.map(([x, y, dir, text, kind, arrow], i) => {
        const [angle, flipped] = readable(dir + turn);
        return (
          <text key={i} className={`landmark-label ${kind}`} x={x} y={y} transform={`rotate(${angle - turn} ${x} ${y})`}>
            {arrow ? (flipped ? `← ${text}` : `${text} →`) : text}
          </text>
        );
      })}
    </g>
  );
});

/** What's on screen: the drawing point at the top-left corner, and px per drawing unit. */
interface View {
  x: number;
  y: number;
  s: number;
}

/**
 * The section as a clean, upright drawing of the IABA layout, with pan and zoom.
 * The view lives outside React: moving the map only changes the svg's viewBox, so the
 * ~700 shapes aren't rebuilt on every frame.
 */
export default function PlanMap({ selected, onPlot, ...drawing }: PlanMapProps) {
  const { plots, styleFor, canTap, orientation, photo } = drawing;
  const turn = turnFor(orientation);
  const BOUNDS = useMemo(() => turnedBox(SECTION_OUTLINE, turn, 130), [turn]);
  const svgRef = useRef<SVGSVGElement>(null);
  const view = useRef<View>({ x: 0, y: 0, s: 1 });
  const size = useRef({ w: 1, h: 1, winW: 0, winH: 0 });
  /** True until the visitor moves the map, so rotating a phone can re-frame it. */
  const untouched = useRef(true);
  const anim = useRef(0);
  const wheel = useRef<ReturnType<typeof attachSmoothZoom>>(undefined);

  const show = useCallback((v: View) => {
    view.current = v;
    const svg = svgRef.current!, { w, h } = size.current;
    svg.setAttribute("viewBox", `${v.x} ${v.y} ${w / v.s} ${h / v.s}`);
    svg.style.setProperty("--u", String(1 / v.s)); // drawing units per screen px
    svg.classList.toggle("near", v.s * GRAVE_W >= LABELS_PX);
  }, []);

  const wholeScale = () => Math.min(size.current.w / BOUNDS.w, size.current.h / BOUNDS.h);
  const scaleRange = (): [number, number] => {
    const s = view.current.s;
    return [Math.min(wholeScale(), s), Math.max(MAX_SCALE, s)];
  };

  /**
   * Keep the section from being dragged or zoomed off the screen. A view that is already
   * outside the limits is never yanked back: it drifts in while zooming, and stays when panning.
   */
  const keepInside = (v: View, pull: number): View => {
    const { w, h } = size.current, old = view.current;
    // Zooming all the way out re-centres the section; dragging always has some slack.
    const slack = 0.12 * (pull === 1 ? 1 : clamp((v.s / wholeScale() - 1) * 1.5, 0.05, 1));
    const axis = (pos: number, len: number, oldPos: number, oldLen: number, b0: number, bLen: number) => {
      const mid = b0 + bLen / 2;
      const room = Math.max(0, (bLen - len) / 2) + len * slack;
      const before = Math.abs(oldPos + oldLen / 2 - mid);
      const max = Math.max(room, room + (before - room) * pull);
      return mid + clamp(pos + len / 2 - mid, -max, max) - len / 2;
    };
    return {
      s: v.s,
      x: axis(v.x, w / v.s, old.x, w / old.s, BOUNDS.x, BOUNDS.w),
      y: axis(v.y, h / v.s, old.y, h / old.s, BOUNDS.y, BOUNDS.h),
    };
  };

  /** Scale to `s` keeping the drawing point under screen point (px, py) fixed. */
  const zoomAt = (s: number, px: number, py: number) => {
    const v = view.current;
    show(keepInside({ s, x: v.x + px / v.s - px / s, y: v.y + py / v.s - py / s }, 0.85));
  };

  const stopMotion = () => {
    cancelAnimationFrame(anim.current);
    wheel.current?.stop();
  };

  /** Ease until drawing point (x, y) sits at screen point (toX, toY) at scale `s`. */
  const glide = (x: number, y: number, toX: number, toY: number, s: number, animate = true) => {
    stopMotion();
    const v0 = view.current, x0 = (x - v0.x) * v0.s, y0 = (y - v0.y) * v0.s;
    const at = (e: number) => {
      const k = v0.s * (s / v0.s) ** e;
      show({ s: k, x: x - (x0 + (toX - x0) * e) / k, y: y - (y0 + (toY - y0) * e) / k });
    };
    if (!animate || reduceMotion()) return at(1);
    const t0 = performance.now();
    const step = (t: number) => {
      const k = clamp((t - t0) / 380, 0, 1);
      at(k < 0.5 ? 4 * k ** 3 : 1 - (2 - 2 * k) ** 3 / 2);
      if (k < 1) anim.current = requestAnimationFrame(step);
    };
    anim.current = requestAnimationFrame(step);
  };

  const frame = (r: Rect, animate: boolean) => {
    const { w, h } = size.current, strip = stripWidth();
    const midX = (w - strip) / 2 + (orientation.highway === "left" ? strip : 0);
    // Clear of the search bar, unless it takes up too much of a small screen.
    const top = Math.min(h * 0.25, (svgRef.current!.closest(".map-wrap")?.querySelector(".map-top")?.clientHeight ?? 0) + 12);
    glide(r.x + r.w / 2, r.y + r.h / 2, midX, (h + top) / 2, Math.min((w - strip) / r.w, (h - top) / r.h), animate);
  };
  const frameStart = () => {
    const { w, h } = size.current;
    if (h <= w * 0.9) return frame(BOUNDS, false);
    const s = PHONE_START_PX / GRAVE_W, [x, y] = turned(PHONE_CENTER, turn);
    glide(x, y, (w - stripWidth()) / 2 + (orientation.highway === "left" ? stripWidth() : 0), h * 0.56, s, false);
  };
  /** Width the I-35 strip takes off the side of the map. */
  const stripWidth = () => svgRef.current?.parentElement?.querySelector(".highway.side")?.clientWidth ?? 0;

  /** Adopt the svg's current size. The details panel must not shift the map, so the top-left stays put. */
  const syncSize = () => {
    const svg = svgRef.current!, old = size.current;
    const now = { w: svg.clientWidth, h: svg.clientHeight, winW: window.innerWidth, winH: window.innerHeight };
    if (!now.w || !now.h || (now.w === old.w && now.h === old.h)) return;
    size.current = now;
    const v = view.current;
    if (now.winW === old.winW && now.winH === old.winH) show(v);
    else if (untouched.current) frameStart();
    else {
      show({ ...v, x: v.x + (old.w - now.w) / 2 / v.s, y: v.y + (old.h - now.h) / 2 / v.s });
      reveal(false);
    }
  };

  useLayoutEffect(() => {
    syncSize(); // first size: frames the start view
    const ro = new ResizeObserver(syncSize);
    ro.observe(svgRef.current!);
    return () => ro.disconnect();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const firstPick = useRef(true);
  const selectedId = selected?.id;
  const selectedRef = useRef(selectedId);
  selectedRef.current = selectedId;

  /** Bring the picked grave into view, moving no more than needed. */
  function reveal(animate: boolean) {
    const r = SPACE_RECTS.get(selectedRef.current ?? "");
    if (!r) return;
    const v = view.current, { w, h } = size.current;
    const [x, y] = turned(centerOf(r), turn);
    const px = (x - v.x) * v.s, py = (y - v.y) * v.s;
    const s = Math.max(v.s, MIN_PICKED_PX / GRAVE_W);
    const [toX, toY] = revealPoint(px, py, w, h, safeInsets(svgRef.current!.closest(".map-wrap")));
    if (s !== v.s || toX !== px || toY !== py) glide(x, y, toX, toY, s, animate);
  }

  useLayoutEffect(() => {
    const animate = !firstPick.current;
    firstPick.current = false;
    if (!selectedId) return;
    syncSize(); // the panel has just opened
    untouched.current = false;
    reveal(animate);
  }, [selectedId]); // eslint-disable-line react-hooks/exhaustive-deps

  const local = (clientX: number, clientY: number): [number, number] => {
    const b = svgRef.current!.getBoundingClientRect();
    return [clientX - b.left, clientY - b.top];
  };

  useEffect(() => {
    wheel.current = attachSmoothZoom(svgRef.current!, {
      level: () => Math.log(view.current.s),
      range: () => scaleRange().map(Math.log) as [number, number],
      apply: (level, x, y) => zoomAt(Math.exp(level), ...local(x, y)),
      onStart: () => {
        cancelAnimationFrame(anim.current);
        untouched.current = false;
      },
    });
    return () => {
      wheel.current?.detach();
      cancelAnimationFrame(anim.current);
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  /** +/− buttons: zoom around the picked grave if it's on screen, else the middle. */
  const zoomBy = (f: number) => {
    untouched.current = false;
    const v = view.current, { w, h } = size.current, [lo, hi] = scaleRange();
    const r = selectedId ? SPACE_RECTS.get(selectedId) : undefined;
    let px = w / 2, py = h / 2;
    if (r) {
      const c = turned(centerOf(r), turn), x = (c[0] - v.x) * v.s, y = (c[1] - v.y) * v.s;
      if (x > 0 && y > 0 && x < w && y < h) [px, py] = [x, y];
    }
    glide(v.x + px / v.s, v.y + py / v.s, px, py, clamp(v.s * f, lo, hi));
  };

  /** The grave a tap means: the one under it, or the nearest one within reach. */
  const pick = (clientX: number, clientY: number, pointerType: string): string | undefined => {
    const v = view.current, [px, py] = local(clientX, clientY);
    const [x, y] = turned([v.x + px / v.s, v.y + py / v.s], -turn);
    let best: string | undefined, bestD = tapReach(pointerType) / v.s;
    for (const p of plots) {
      const r = SPACE_RECTS.get(p.id);
      if (!r) continue;
      const d = Math.hypot(Math.max(r.x - x, 0, x - r.x - r.w), Math.max(r.y - y, 0, y - r.y - r.h));
      if (canTap(p)) {
        if (d < bestD) [best, bestD] = [p.id, d];
      } else if (d === 0 && GRAVE_W * v.s >= EASY_TAP_PX) {
        return undefined; // clearly aimed at a faded grave
      }
    }
    return best;
  };

  // One finger (or the mouse) drags, two fingers pinch. A drag never counts as a tap.
  const pointers = useRef(new Map<number, [number, number]>());
  const gesture = useRef({ moved: false, x: 0, y: 0, dist: 0, downX: 0, downY: 0 });
  /** Middle of the fingers and how far apart they are. */
  const measure = () => {
    const pts = [...pointers.current.values()].slice(0, 2), [a, b = a] = pts;
    return { x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2, dist: Math.hypot(a[0] - b[0], a[1] - b[1]) };
  };
  const onPointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    stopMotion();
    pointers.current.set(e.pointerId, local(e.clientX, e.clientY));
    const first = pointers.current.size === 1;
    const m = measure();
    gesture.current = first
      ? { ...m, moved: false, downX: m.x, downY: m.y }
      : { ...gesture.current, ...m, moved: true };
  };
  const onPointerMove = (e: React.PointerEvent) => {
    if (!pointers.current.has(e.pointerId)) return;
    pointers.current.set(e.pointerId, local(e.clientX, e.clientY));
    const g = gesture.current, m = measure(), svg = svgRef.current!;
    if (!g.moved) {
      if (Math.hypot(m.x - g.downX, m.y - g.downY) < (e.pointerType === "mouse" ? 5 : 10)) return;
      g.moved = true;
      // Start from here, so passing the threshold doesn't make the map hop.
      g.x = m.x;
      g.y = m.y;
      svg.setPointerCapture(e.pointerId);
      svg.classList.add("dragging");
    }
    untouched.current = false;
    const v = view.current;
    const s = g.dist > 0 && m.dist > 0 ? clamp((v.s * m.dist) / g.dist, ...scaleRange()) : v.s;
    show(keepInside({ s, x: v.x + g.x / v.s - m.x / s, y: v.y + g.y / v.s - m.y / s }, s === v.s ? 1 : 0.85));
    Object.assign(g, m);
  };
  const onPointerEnd = (e: React.PointerEvent) => {
    if (!pointers.current.delete(e.pointerId)) return;
    if (pointers.current.size) {
      Object.assign(gesture.current, measure()); // lifted one finger of a pinch: keep panning
      return;
    }
    svgRef.current?.classList.remove("dragging");
    if (gesture.current.moved || e.type !== "pointerup") return;
    const id = pick(e.clientX, e.clientY, e.pointerType);
    if (id) onPlot(id);
  };

  const sel = selectedId ? SPACE_RECTS.get(selectedId) : undefined;
  const selStyle = selected && styleFor(selected);

  return (
    <div className={`plan-wrap hw-${orientation.highway}`}>
      <svg
        ref={svgRef}
        className={`plan${photo ? " photo" : ""}`}
        preserveAspectRatio="xMinYMin meet"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerEnd}
        onPointerCancel={onPointerEnd}
        role="img"
        aria-label="Plan drawing of the IABA section"
      >
        <PlanDrawing {...drawing} />
        {sel && selStyle && (
          <g key={selectedId} className="picked" transform={`rotate(${turn})`}>
            {["ring", "gap", "grave"].map((part) => (
              <rect
                key={part}
                className={part}
                x={sel.x + 4}
                y={sel.y + 4}
                width={sel.w - 8}
                height={sel.h - 8}
                rx={8}
                fill={selStyle.faint ? "#fff" : selStyle.fill}
              />
            ))}
          </g>
        )}
      </svg>

      <HighwayAnchor orientation={orientation} />

      <div className="plan-controls">
        <button onClick={() => zoomBy(1.5)} aria-label="Zoom in">
          +
        </button>
        <button onClick={() => zoomBy(1 / 1.5)} aria-label="Zoom out">
          &minus;
        </button>
        <button className="wide" onClick={() => frame(BOUNDS, true)}>
          Whole
          <br />
          section
        </button>
        <div className="compass" title="The arrow points north">
          <svg viewBox="-20 -20 40 40" width="40" height="40" aria-label="North arrow">
            <g transform={`rotate(${-orientation.up})`}>
              <path d="M0-5 L7 15 L0 11 L-7 15Z" fill="#f97316" />
              <text y="-7" textAnchor="middle" fontSize="11" fontWeight="700" fill="#1c1917" transform={`rotate(${orientation.up} 0 -11)`}>
                N
              </text>
            </g>
          </svg>
        </div>
      </div>
    </div>
  );
}
