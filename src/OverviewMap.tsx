import overviewRaw from "../data/overview.json?raw";
import type { Orientation, Pt } from "./planLayout";

const data = JSON.parse(overviewRaw) as { drives: Pt[][]; highway: Pt[][] };
const path = (lines: Pt[][]) => lines.map((l) => `M${l.map(([e, n]) => `${e},${-n}`).join("L")}`).join("");
const DRIVES = path(data.drives), HIGHWAY = path(data.highway);

/** The whole cemetery in miniature, turned like the map: I-35, the drives and our section. */
export default function OverviewMap({ orientation: { up } }: { orientation: Orientation }) {
  return (
    <figure className="overview">
      <svg viewBox="-460 -460 920 920" role="img" aria-label="Where the section is in the cemetery, and I-35">
        <g transform={`rotate(${-up}) translate(310 -30)`}>
          <path d={HIGHWAY} className="ov-highway" />
          <path d={DRIVES} className="ov-drives" />
          <circle r={48} className="ov-here" />
          <text transform={`translate(-640 0) rotate(${up})`} className="ov-i35">
            I-35
          </text>
          <text transform={`translate(-20 0) rotate(${up}) translate(0 -70)`}>We are here</text>
        </g>
      </svg>
      <figcaption>Whole cemetery · © OpenStreetMap</figcaption>
    </figure>
  );
}
