import { useMemo, useState } from "react";
import { GROUP_LABELS, groupOf } from "./groups";
import { placeLabel, type Plot } from "./plots";
import { usePlots } from "./PlotsContext";

interface Hit {
  plot: Plot;
  label: string;
  sub: string;
}

/** Substring search over deceased names, owners, and plot IDs (in that rank). */
function findHits(plots: Plot[], query: string): Hit[] {
  const needle = query.trim().toLowerCase();
  if (needle.length < 2) return [];
  const ranked: { rank: number; hit: Hit }[] = [];
  for (const p of plots) {
    if (p.person?.name.toLowerCase().includes(needle)) {
      ranked.push({
        rank: 0,
        hit: { plot: p, label: p.person.name, sub: placeLabel(p) },
      });
    } else if (p.owner?.toLowerCase().includes(needle)) {
      ranked.push({
        rank: 1,
        hit: { plot: p, label: p.owner, sub: `${placeLabel(p)} · owner` },
      });
    } else if (p.id.toLowerCase().includes(needle)) {
      ranked.push({
        rank: 2,
        hit: { plot: p, label: placeLabel(p), sub: GROUP_LABELS[groupOf(p)] },
      });
    }
  }
  ranked.sort((a, b) => a.rank - b.rank || a.hit.plot.id.localeCompare(b.hit.plot.id));
  return ranked.slice(0, 8).map((r) => r.hit);
}

export default function SearchBox({ plotHref = "#/plot/" }: { plotHref?: string }) {
  const { plots } = usePlots();
  const [query, setQuery] = useState("");
  const hits = useMemo(() => findHits(plots, query), [plots, query]);

  const select = (plot: Plot) => {
    setQuery("");
    window.location.hash = `${plotHref}${encodeURIComponent(plot.id)}`;
  };

  return (
    <div className="search-box">
      <input
        type="search"
        placeholder="Search a name…"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && hits.length) select(hits[0].plot);
          if (e.key === "Escape") setQuery("");
        }}
        aria-label="Search plots by name or ID"
      />
      {query.trim().length >= 2 && (
        <ul className="search-results">
          {hits.map((h) => (
            <li key={h.plot.id}>
              <button onClick={() => select(h.plot)}>
                <strong>{h.label}</strong>
                <span>{h.sub}</span>
              </button>
            </li>
          ))}
          {hits.length === 0 && <li className="empty">No matches</li>}
        </ul>
      )}
    </div>
  );
}
