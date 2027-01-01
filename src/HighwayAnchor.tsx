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
export default function HighwayAnchor() {
  return (
    <div className="highway">
      <span className="end">
        <b>↑</b>
        <span>
          North <i>to Round Rock</i>
        </span>
      </span>
      <Shield />
      <span className="far">0.4 mile ←</span>
      <span className="end">
        <span>
          South <i>to Austin</i>
        </span>
        <b>↓</b>
      </span>
    </div>
  );
}
