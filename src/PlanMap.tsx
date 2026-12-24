import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { Plot } from "./plots";
import type { Lot } from "./lots";
import { isIabaLot, lotLabel } from "./lots";
import {
  HEDGES,
  LANDMARK_LABELS,
  LOT_RECTS,
  NORTH_ROTATION,
  PLAN_BOUNDS,
  ROADS,
  SPACE_RECTS,
  WALKWAYS,
  smoothPath,
  type Rect,
} from "./planLayout";

/** Zoom (× whole-section width) from which single spaces are tappable and labelled. */
export const PLAN_SPACE_ZOOM = 2.2;
const MAX_ZOOM = 14;

export interface PlanCellStyle {
  fill: string;
  /** Not one of IABA's spaces: drawn as a faint outline. */
  faint: boolean;
  /** Fill is dark enough to need light text. */
  dark?: boolean;
}

interface PlanMapProps {
  plots: Plot[];
  lots: Lot[];
  styleFor: (p: Plot) => PlanCellStyle;
  selectedId?: string;
  activeLot?: number;
  /** Plot or lot to bring into view when it changes. */
  focus?: { plot?: Plot; lot?: Lot };
  /** When set, lots are tapped as a whole until the visitor zooms in. */
  onLot?: (lot: number) => void;
  onPlot: (id: string) => void;
  /** Reports whether taps currently pick lots (true) or single spaces. */
  onLotModeChange?: (lotMode: boolean) => void;
  titleFor: (p: Plot) => string;
}

const reduceMotion = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

/** The section as a clean, upright drawing of the IABA layout, with pan and zoom. */
export default function PlanMap({
  plots,
  lots,
  styleFor,
  selectedId,
  activeLot,
  focus,
  onLot,
  onPlot,
  onLotModeChange,
  titleFor,
}: PlanMapProps) {
  const svgRef = useRef<SVGSVGElement>(null);
  const [vb, setVb] = useState<Rect>(PLAN_BOUNDS);
  const vbRef = useRef(vb);
  vbRef.current = vb;
  const anim = useRef(0);

  const zoom = PLAN_BOUNDS.w / vb.w;
  const lotMode = onLot !== undefined && zoom < PLAN_SPACE_ZOOM;
  useEffect(() => onLotModeChange?.(lotMode), [lotMode, onLotModeChange]);

  /** Fit `r` (plus padding) into the visible area; viewBox keeps the svg's aspect. */
  const fit = useCallback((r: Rect, animate = true) => {
    const svg = svgRef.current;
    const aspect = svg && svg.clientWidth ? svg.clientHeight / svg.clientWidth : 0.5;
    let w = Math.max(r.w, r.h / aspect);
    w = Math.min(PLAN_BOUNDS.w * 1.3, Math.max(PLAN_BOUNDS.w / MAX_ZOOM, w));
    const h = w * aspect;
    const target = { x: r.x + r.w / 2 - w / 2, y: r.y + r.h / 2 - h / 2, w, h };
    cancelAnimationFrame(anim.current);
    if (!animate || reduceMotion()) return setVb(target);
    const from = vbRef.current, t0 = performance.now();
    const step = (t: number) => {
      const k = Math.min(1, (t - t0) / 450), e = 1 - (1 - k) ** 3;
      setVb({
        x: from.x + (target.x - from.x) * e,
        y: from.y + (target.y - from.y) * e,
        w: from.w + (target.w - from.w) * e,
        h: from.h + (target.h - from.h) * e,
      });
      if (k < 1) anim.current = requestAnimationFrame(step);
    };
    anim.current = requestAnimationFrame(step);
  }, []);

  // First view: the whole section; on a tall phone screen, the west block, where most
  // IABA spaces are, at a size where the lot numbers can be read.
  useLayoutEffect(() => {
    const svg = svgRef.current!;
    const tall = svg.clientHeight > svg.clientWidth * 0.9;
    fit(tall ? { x: 300, y: 500, w: 2400, h: 1850 } : PLAN_BOUNDS, false);
  }, [fit]);

  useEffect(() => {
    const onResize = () => {
      const svg = svgRef.current;
      if (!svg?.clientWidth) return;
      const v = vbRef.current;
      setVb({ ...v, h: (v.w * svg.clientHeight) / svg.clientWidth });
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  useEffect(() => {
    const id = focus?.plot?.id;
    const r = id ? SPACE_RECTS.get(id) : undefined;
    if (r) {
      const pad = 330;
      fit({ x: r.x - pad, y: r.y - pad / 2, w: r.w + pad * 2, h: r.h + pad });
      return;
    }
    const lr = focus?.lot ? LOT_RECTS.get(focus.lot.lot) : undefined;
    if (lr) fit({ x: lr.x - 450, y: lr.y - 300, w: lr.w + 900, h: lr.h + 600 });
  }, [focus?.plot?.id, focus?.lot?.lot, fit]); // eslint-disable-line react-hooks/exhaustive-deps

  const zoomBy = useCallback((f: number, cx?: number, cy?: number) => {
    cancelAnimationFrame(anim.current);
    const v = vbRef.current;
    const w = Math.min(PLAN_BOUNDS.w * 1.3, Math.max(PLAN_BOUNDS.w / MAX_ZOOM, v.w / f));
    const k = w / v.w;
    const px = cx ?? v.x + v.w / 2, py = cy ?? v.y + v.h / 2;
    setVb({ x: px - (px - v.x) * k, y: py - (py - v.y) * k, w, h: v.h * k });
  }, []);

  /** Screen point → drawing units. */
  const toPlan = (clientX: number, clientY: number) => {
    const svg = svgRef.current!, b = svg.getBoundingClientRect(), v = vbRef.current;
    const u = Math.max(v.w / b.width, v.h / b.height);
    return [v.x + v.w / 2 + (clientX - b.left - b.width / 2) * u, v.y + v.h / 2 + (clientY - b.top - b.height / 2) * u];
  };

  // Wheel zoom needs a non-passive listener to stop the page from scrolling.
  useEffect(() => {
    const svg = svgRef.current!;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const [x, y] = toPlan(e.clientX, e.clientY);
      zoomBy(e.deltaY < 0 ? 1.25 : 0.8, x, y);
    };
    svg.addEventListener("wheel", onWheel, { passive: false });
    return () => svg.removeEventListener("wheel", onWheel);
  }, [zoomBy]);

  // Drag to pan, two fingers to pinch. A drag must not count as a tap.
  const pointers = useRef(new Map<number, [number, number]>());
  const drag = useRef<{ x: number; y: number; vb: Rect; moved: boolean; pinch?: number }>(undefined);
  const onPointerDown = (e: React.PointerEvent) => {
    cancelAnimationFrame(anim.current);
    pointers.current.set(e.pointerId, [e.clientX, e.clientY]);
    const pts = [...pointers.current.values()];
    drag.current = {
      x: e.clientX,
      y: e.clientY,
      vb: vbRef.current,
      moved: drag.current?.moved ?? false,
      pinch: pts.length === 2 ? Math.hypot(pts[0][0] - pts[1][0], pts[0][1] - pts[1][1]) : undefined,
    };
    if (pts.length === 1) drag.current.moved = false;
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d || !pointers.current.has(e.pointerId)) return;
    pointers.current.set(e.pointerId, [e.clientX, e.clientY]);
    const pts = [...pointers.current.values()];
    const svg = svgRef.current!;
    if (pts.length === 2 && d.pinch) {
      const dist = Math.hypot(pts[0][0] - pts[1][0], pts[0][1] - pts[1][1]);
      const f = dist / d.pinch;
      const w = Math.min(PLAN_BOUNDS.w * 1.3, Math.max(PLAN_BOUNDS.w / MAX_ZOOM, d.vb.w / f));
      const k = w / d.vb.w;
      setVb({ x: d.vb.x + (d.vb.w - w) / 2, y: d.vb.y + (d.vb.h - d.vb.h * k) / 2, w, h: d.vb.h * k });
      d.moved = true;
      return;
    }
    const dx = e.clientX - d.x, dy = e.clientY - d.y;
    if (!d.moved && Math.abs(dx) + Math.abs(dy) < 6) return;
    d.moved = true;
    svg.classList.add("dragging");
    const u = Math.max(d.vb.w / svg.clientWidth, d.vb.h / svg.clientHeight);
    setVb({ ...d.vb, x: d.vb.x - dx * u, y: d.vb.y - dy * u });
  };
  const onPointerEnd = (e: React.PointerEvent) => {
    pointers.current.delete(e.pointerId);
    svgRef.current?.classList.remove("dragging");
    if (pointers.current.size === 1 && drag.current) {
      // Lifting one finger of a pinch: continue as a pan from here.
      const [p] = [...pointers.current.values()];
      drag.current = { x: p[0], y: p[1], vb: vbRef.current, moved: true };
    }
  };
  const tap = (fn: () => void) => () => {
    if (!drag.current?.moved) fn();
  };

  const near = zoom >= PLAN_SPACE_ZOOM * 1.2;
  const roadW = 150;

  return (
    <div className="plan-wrap">
      <svg
        ref={svgRef}
        className={`plan${near ? " near" : ""}${lotMode ? " lot-mode" : ""}`}
        viewBox={`${vb.x} ${vb.y} ${vb.w} ${vb.h}`}
        preserveAspectRatio="xMidYMid meet"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerEnd}
        onPointerCancel={onPointerEnd}
        role="img"
        aria-label="Plan drawing of the IABA section"
      >
        <g className="plan-ground">
          {WALKWAYS.map((r, i) => (
            <rect key={i} className="walkway" x={r.x} y={r.y} width={r.w} height={r.h} rx={20} />
          ))}
          {ROADS.map((r, i) => (
            <path key={`e${i}`} className="road-edge" d={smoothPath(r)} strokeWidth={roadW * 1.15} />
          ))}
          {ROADS.map((r, i) => (
            <path key={`r${i}`} className="road" d={smoothPath(r)} strokeWidth={roadW} />
          ))}
          {HEDGES.map((h, i) => {
            const d = `M${h.map((p) => p.join(",")).join("L")}`;
            return (
              <g key={i}>
                <path className="hedge" d={d} strokeWidth={roadW * 0.55} />
                <path className="hedge-bush" d={d} strokeWidth={roadW * 0.4} strokeDasharray={`0 ${roadW * 0.6}`} />
              </g>
            );
          })}
        </g>

        {lots.map((l) => {
          const r = LOT_RECTS.get(l.lot);
          if (!r) return null;
          const iaba = isIabaLot(l);
          return (
            <rect
              key={l.lot}
              className={`plan-lot${iaba ? "" : " dim"}${l.lot === activeLot ? " sel" : ""}`}
              x={r.x - 10}
              y={r.y - 10}
              width={r.w + 20}
              height={r.h + 20}
              rx={16}
              onClick={lotMode && iaba ? tap(() => onLot!(l.lot)) : undefined}
            />
          );
        })}

        <g className="plan-spaces">
          {plots.map((p) => {
            const r = SPACE_RECTS.get(p.id);
            if (!r) return null;
            const s = styleFor(p);
            return (
              <g key={p.id} className={p.id === selectedId ? "sel" : undefined}>
                <rect
                  className={`space${s.faint ? " faint" : ""}`}
                  x={r.x + 4}
                  y={r.y + 4}
                  width={r.w - 8}
                  height={r.h - 8}
                  rx={8}
                  fill={s.faint ? "#fff" : s.fill}
                  onClick={lotMode ? undefined : tap(() => onPlot(p.id))}
                >
                  {!lotMode && <title>{titleFor(p)}</title>}
                </rect>
                <text className={`space-code${s.dark ? " light" : ""}`} x={r.x + r.w / 2} y={r.y + r.h / 2}>
                  {p.space}
                </text>
              </g>
            );
          })}
        </g>

        {lotMode &&
          lots.map((l) => {
            const r = LOT_RECTS.get(l.lot);
            if (!r || !isIabaLot(l)) return null;
            return (
              <rect
                key={`hit-${l.lot}`}
                className="lot-hit"
                x={r.x - 10}
                y={r.y - 10}
                width={r.w + 20}
                height={r.h + 20}
                onClick={tap(() => onLot!(l.lot))}
              >
                <title>{`Lot ${lotLabel(l.lot)}`}</title>
              </rect>
            );
          })}

        <g className="plan-labels">
          {lots.map((l) => {
            const r = LOT_RECTS.get(l.lot);
            if (!r) return null;
            const cx = r.x + r.w / 2, cy = r.y + r.h / 2;
            return (
              <g
                key={l.lot}
                className={`lot-badge${isIabaLot(l) ? "" : " dim"}${l.lot === activeLot ? " sel" : ""}`}
              >
                <rect x={cx - 54} y={cy - 38} width={108} height={76} rx={38} />
                <text x={cx} y={cy + 2}>
                  {lotLabel(l.lot)}
                </text>
              </g>
            );
          })}
          {LANDMARK_LABELS.map(([x, y, rot, text, kind], i) => (
            <text key={i} className={`landmark-label ${kind}`} x={x} y={y} transform={`rotate(${rot} ${x} ${y})`}>
              {text}
            </text>
          ))}
        </g>
      </svg>

      <div className="plan-controls">
        <button onClick={() => zoomBy(1.6)} aria-label="Zoom in">
          +
        </button>
        <button onClick={() => zoomBy(1 / 1.6)} aria-label="Zoom out">
          &minus;
        </button>
        <button className="wide" onClick={() => fit(PLAN_BOUNDS)}>
          Whole
          <br />
          section
        </button>
        <div className="compass" title="The arrow points north">
          <svg viewBox="-20 -20 40 40" width="40" height="40" aria-label="North arrow">
            <g transform={`rotate(${NORTH_ROTATION})`}>
              <path d="M0-15 L7 6 L0 2 L-7 6Z" fill="#f97316" />
              <text y="15" textAnchor="middle" fontSize="10" fontWeight="700" fill="#1c1917">
                N
              </text>
            </g>
          </svg>
        </div>
      </div>
    </div>
  );
}
