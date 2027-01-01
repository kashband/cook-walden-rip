import type { Lot } from "./lots";
import { lotLabel, SPACE_GRID } from "./lots";
import { GROUP_LABELS, groupOf } from "./groups";

/** Schematic of one lot: 16 big tap targets laid out like the IABA diagram. */
export default function LotPanel({ lot, onClose }: { lot: Lot; onClose: () => void }) {
  const bySpace = new Map(lot.plots.map((p) => [p.space, p]));
  const people = lot.plots.filter((p) => p.person).sort((a, b) => a.space.localeCompare(b.space));
  const summary = [
    lot.counts.burial && `${lot.counts.burial} IABA ${lot.counts.burial === 1 ? "burial" : "burials"}`,
    lot.counts.reserved && `${lot.counts.reserved} reserved`,
  ].filter(Boolean);

  return (
    <aside className="plot-panel">
      <button className="close" onClick={onClose} aria-label="Close lot">
        &times;
      </button>
      <h2>Lot {lotLabel(lot.lot)}</h2>
      <div className="plot-sub">{summary.join(" · ") || "No IABA spaces"}</div>

      <div className="lot-grid" role="grid" aria-label={`Spaces in lot ${lot.lot}`}>
        {SPACE_GRID.map((row, r) => (
          <div className="lot-row" role="row" key={r}>
            {row.map((code) => {
              const p = bySpace.get(code);
              if (!p) return <span key={code} className="cell empty" />;
              const g = groupOf(p);
              return (
                <a
                  key={code}
                  role="gridcell"
                  className={`cell g-${g}`}
                  href={`#/plot/${encodeURIComponent(p.id)}`}
                  title={`${code} · ${p.person?.name ?? GROUP_LABELS[g]}`}
                >
                  {code}
                </a>
              );
            })}
          </div>
        ))}
      </div>

      {people.length > 0 && (
        <>
          <h3>Resting here</h3>
          <ul className="name-list">
            {people.map((p) => (
              <li key={p.id}>
                <a href={`#/plot/${encodeURIComponent(p.id)}`}>
                  <strong>{p.person!.name}</strong>
                  <span>Space {p.space}</span>
                </a>
              </li>
            ))}
          </ul>
        </>
      )}
    </aside>
  );
}
