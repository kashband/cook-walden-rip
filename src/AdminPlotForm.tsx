import { useState, type FormEvent } from "react";
import { ApiError, saveRecord } from "./api";
import { DIAGRAM_COLORS, STATUS_COLORS, STATUS_LABELS } from "./layout";
import { recordOf, type Plot, type PlotRecord } from "./plots";
import { usePlots } from "./PlotsContext";

interface Props {
  plot: Plot;
  csrf: string;
  onClose: () => void;
  /** Called when the server says the session is gone. */
  onLoggedOut: () => void;
}

type Note = { kind: "ok" | "error"; text: string } | null;

/** Edit form for one plot. Remount it per plot (key={plot.id}) to reset its fields. */
export default function AdminPlotForm({ plot, csrf, onClose, onLoggedOut }: Props) {
  const { replaceRecord } = usePlots();
  const [loaded, setLoaded] = useState<PlotRecord>(() => recordOf(plot));
  const [status, setStatus] = useState(plot.status);
  const [name, setName] = useState(plot.person?.name ?? "");
  const [burial, setBurial] = useState(plot.person?.burial ?? "");
  const [owner, setOwner] = useState(plot.owner ?? "");
  const [saving, setSaving] = useState(false);
  const [note, setNote] = useState<Note>(null);

  const fill = (r: PlotRecord) => {
    setStatus(r.status);
    setName(r.person?.name ?? "");
    setBurial(r.person?.burial ?? "");
    setOwner(r.owner ?? "");
  };

  const draft: PlotRecord = { status };
  if (owner.trim()) draft.owner = owner.trim();
  if (name.trim()) {
    draft.person = burial ? { name: name.trim(), burial } : { name: name.trim() };
  }
  const dirty = JSON.stringify(draft) !== JSON.stringify(recordOf(loaded));

  async function save(e: FormEvent) {
    e.preventDefault();
    if (burial && !name.trim()) {
      setNote({ kind: "error", text: "Add the name of the deceased, or clear the burial date." });
      return;
    }
    setSaving(true);
    setNote(null);
    try {
      const { record } = await saveRecord(csrf, plot.id, draft, loaded);
      replaceRecord(plot.id, record);
      setLoaded(record);
      fill(record);
      setNote({ kind: "ok", text: "Saved. Visitors will see this the next time they open the map." });
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        onLoggedOut();
        return;
      }
      if (err instanceof ApiError && err.status === 409 && err.body.record) {
        const current = err.body.record as PlotRecord;
        replaceRecord(plot.id, current);
        setLoaded(current);
        fill(current);
      }
      setNote({
        kind: "error",
        text: err instanceof Error ? err.message : "Saving failed. Please try again.",
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <aside className="plot-panel admin-form">
      <button className="close" onClick={onClose} aria-label="Close editor">
        &times;
      </button>
      <h2>Edit plot {plot.id}</h2>
      <div className="plot-sub">
        Lot {String(plot.lot).padStart(2, "0")} &middot; Space {plot.space}
      </div>

      <form onSubmit={save}>
        <label>
          Status
          <span className="status-select">
            <span
              className="swatch"
              style={{ background: DIAGRAM_COLORS[STATUS_COLORS[status]] ?? "#fff" }}
            />
            <select value={status} onChange={(e) => setStatus(e.target.value)}>
              {Object.entries(STATUS_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </span>
        </label>

        <fieldset>
          <legend>Person buried here</legend>
          <label>
            Name
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="LASTNAME, Firstname"
              maxLength={120}
            />
          </label>
          <label>
            Burial date
            <input type="date" value={burial} onChange={(e) => setBurial(e.target.value)} />
          </label>
        </fieldset>

        <label>
          Owner (deed holder)
          <input
            value={owner}
            onChange={(e) => setOwner(e.target.value)}
            placeholder="LASTNAME, Firstname"
            maxLength={120}
          />
          <span className="hint">
            {status === "vacant"
              ? "Shown to visitors, so people interested in this space can reach the owner."
              : "Kept private. Visitors only see owners on vacant spaces."}
          </span>
        </label>

        {note && <p className={`form-note ${note.kind}`}>{note.text}</p>}

        <div className="form-actions">
          <button type="submit" className="save" disabled={!dirty || saving}>
            {saving ? "Saving…" : "Save"}
          </button>
          <button
            type="button"
            disabled={!dirty || saving}
            onClick={() => {
              fill(loaded);
              setNote(null);
            }}
          >
            Undo changes
          </button>
        </div>
      </form>
    </aside>
  );
}
