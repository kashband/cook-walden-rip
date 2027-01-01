import { IABA_CONTACT_EMAIL } from "./config";
import { GROUP_COPY, GROUP_FILL, GROUP_LABELS, groupOf } from "./groups";
import { placeLabel, type Plot } from "./plots";
import { usePlots } from "./PlotsContext";

/** Visitor-facing explanation per status (owner-confirmed, 2026-07-07/12). */
const STATUS_COPY: Record<string, string> = {
  buried: "A burial is present here.",
  occupied: "This space is used by the IABA community.",
  vacant:
    "This space is vacant and owned by a member of the IABA community. " +
    "If you are interested in it, IABA can connect you with the owner.",
  unowned: "This space is not owned by the IABA community.",
  bohri: "This space belongs to the adjacent Bohri community.",
  other: "This space likely belongs to another community (unconfirmed).",
  unusable: "Tree, bench, or other obstacle — not a burial space.",
};

function formatDate(iso: string): string {
  const d = new Date(`${iso}T00:00:00`);
  return d.toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" });
}

interface PlotDetailProps {
  plot: Plot;
  onClose: () => void;
  /** The blue graves on either side in the same row, as they lie on screen. */
  left?: Plot;
  right?: Plot;
}

export default function PlotDetail({ plot, onClose, left, right }: PlotDetailProps) {
  // Without the records server we only know statuses, not who is buried or owns a plot.
  const offline = usePlots().source === "bundled";
  const mailto =
    `mailto:${IABA_CONTACT_EMAIL}` +
    `?subject=${encodeURIComponent(`Plot inquiry: ${plot.id}`)}` +
    `&body=${encodeURIComponent(
      `Assalamu alaikum,\n\nI would like to inquire about plot ${plot.id} ` +
        `(lot ${plot.lot}, space ${plot.space}) in the IABA section of Cook-Walden Capital Parks.\n`,
    )}`;

  const group = groupOf(plot);
  const copy = group === "other" ? STATUS_COPY[plot.status] ?? GROUP_COPY.other : GROUP_COPY[group];

  return (
    <aside className="plot-panel">
      <button className="close" onClick={onClose} aria-label="Close plot details">
        &times;
      </button>
      {plot.person ? (
        <>
          <h2>{plot.person.name}</h2>
          {plot.person.burial && <div className="burial-date">{formatDate(plot.person.burial)}</div>}
          <div className="plot-sub">{placeLabel(plot)}</div>
        </>
      ) : (
        <h2>{placeLabel(plot)}</h2>
      )}
      {(left || right) && (
        <div className="neighbours" role="group" aria-label="Graves in this row">
          {left ? <a href={`#/plot/${left.id}`} aria-label="Grave to the left">&larr; Left</a> : <span />}
          <small>Not the right one?</small>
          {right ? <a href={`#/plot/${right.id}`} aria-label="Grave to the right">Right &rarr;</a> : <span />}
        </div>
      )}
      <div className="status-badge">
        <span className={`swatch g-${group}`} style={{ background: GROUP_FILL[group] }} />
        {GROUP_LABELS[group]}
      </div>
      <p className="plot-copy">{copy}</p>

      {offline && (plot.status === "buried" || plot.status === "occupied" || plot.status === "vacant") && (
        <p className="plot-copy">Names aren&rsquo;t available right now. Please try again later.</p>
      )}

      {plot.owner && (
        <div className="person">
          <div className="owner-label">Owned by</div>
          <strong>{plot.owner}</strong>
        </div>
      )}

      {plot.status === "vacant" && (
        <a className="contact" href={mailto}>
          Contact IABA about this space
        </a>
      )}

      <p className="disclaimer">
        {import.meta.env.VITE_PREVIEW
          ? "Preview: every name and date here is made up."
          : "Demo — statuses, owners, and burial records come from IABA\u2019s internal records (2026); positions are approximate."}
      </p>
    </aside>
  );
}
