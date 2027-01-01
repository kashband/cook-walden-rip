import { placeLabel } from "./plots";
import { usePlots } from "./PlotsContext";

function year(iso?: string) {
  return iso ? iso.slice(0, 4) : "";
}

/** Alphabetical list of everyone in the IABA records — a no-map way in. */
export default function Directory({ onClose }: { onClose: () => void }) {
  const { plots, source } = usePlots();
  const people = plots
    .filter((p) => p.person)
    .sort((a, b) => a.person!.name.localeCompare(b.person!.name));
  return (
    <aside className="plot-panel">
      <button className="close" onClick={onClose} aria-label="Close list">
        &times;
      </button>
      <h2>Names</h2>
      <div className="plot-sub">
        {source === "bundled"
          ? "Names aren’t available right now. Please try again later."
          : `${people.length} people in the IABA records`}
      </div>
      <ul className="name-list">
        {people.map((p) => (
          <li key={p.id}>
            <a href={`#/plot/${encodeURIComponent(p.id)}`}>
              <strong>{p.person!.name}</strong>
              <span>
                {placeLabel(p)}
                {p.person!.burial && ` · ${year(p.person!.burial)}`}
              </span>
            </a>
          </li>
        ))}
      </ul>
    </aside>
  );
}
