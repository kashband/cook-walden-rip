import type { Orientation } from "./planLayout";

/** Interstate shield with its number. */
const Shield = () => (
  <svg className="shield" viewBox="0 0 40 40" role="img" aria-label="Interstate 35">
    <path d="M20 2c5 3 11 3 15 1 3 6 4 12 2 19-2 8-9 13-17 16C12 35 5 30 3 22 1 15 2 9 5 3c4 2 10 2 15-1z" fill="#1f4e9c" stroke="#fff" strokeWidth="2" />
    <path d="M4 11h32c0-3-1-6-2-8-4 2-10 1-14-1-4 2-10 3-14 1-1 2-2 5-2 8z" fill="#b3262b" />
    <text x="20" y="27" textAnchor="middle" fontSize="15" fontWeight="800" fill="#fff">
      35
    </text>
  </svg>
);

/**
 * Which way I-35 is, and which way along it is north and south. It's some 0.4 mile from the
 * section, far off the drawing, so it's a marker at the edge of the screen, not to scale.
 */
export default function HighwayAnchor({ orientation: { highway, up } }: { orientation: Orientation }) {
  if (highway === "corner") {
    const arrow = 280 - up; // I-35's bearing from here, as seen on screen
    return (
      <div className="highway corner">
        <Shield />
        <span>I-35, 0.4 mile</span>
        <b style={{ transform: `rotate(${arrow}deg)` }}>↑</b>
      </div>
    );
  }
  const southUp = up === 180;
  const end = (south: boolean, top: boolean) => (
    <span className="end">
      {top && <b>↑</b>}
      <span>
        {south ? "South" : "North"} <i>{south ? "to Austin" : "to Round Rock"}</i>
      </span>
      {!top && <b>↓</b>}
    </span>
  );
  return (
    <div className={`highway side ${highway}`}>
      {end(southUp, true)}
      <Shield />
      <span className="far">0.4 mile {highway === "right" ? "→" : "←"}</span>
      {end(!southUp, false)}
    </div>
  );
}
