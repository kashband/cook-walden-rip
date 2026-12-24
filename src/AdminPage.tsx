import { useEffect, useState, type FormEvent } from "react";
import { ApiError, getAuth, postAuth, type AuthStatus } from "./api";
import AdminPlotForm from "./AdminPlotForm";
import { usePlots } from "./PlotsContext";
import VisitorMap from "./VisitorMap";

type State =
  | { kind: "loading" }
  | { kind: "offline" }
  | { kind: "ready"; auth: AuthStatus };

/** #/admin — password login, then the same map where clicking a plot opens an edit form. */
export default function AdminPage({ selectedId }: { selectedId?: string }) {
  const { reload } = usePlots();
  const [state, setState] = useState<State>({ kind: "loading" });

  const refresh = async () => {
    try {
      setState({ kind: "ready", auth: await getAuth() });
    } catch {
      setState({ kind: "offline" });
    }
  };

  useEffect(() => {
    void refresh();
  }, []);

  const isAdmin = state.kind === "ready" && state.auth.admin;

  // Admins see every field (e.g. owners of non-vacant plots); visitors don't.
  useEffect(() => {
    void reload();
  }, [isAdmin, reload]);

  if (state.kind === "loading") {
    return <div className="admin-card">Loading…</div>;
  }
  if (state.kind === "offline") {
    return (
      <div className="admin-card">
        <h2>Admin isn&rsquo;t available here</h2>
        <p>
          Editing needs the site&rsquo;s server. Open <code>/#/admin</code> on the live site
          (or run <code>npm run dev:api</code> alongside <code>npm run dev</code> locally).
        </p>
      </div>
    );
  }

  const { auth } = state;
  if (!auth.admin) {
    return (
      <LoginForm
        auth={auth}
        onDone={(next) => setState({ kind: "ready", auth: next })}
      />
    );
  }

  const logout = async () => {
    try {
      setState({ kind: "ready", auth: await postAuth(auth.csrf, "logout") });
    } catch {
      void refresh();
    }
  };

  return (
    <div className="admin">
      <div className="admin-bar">
        <span>
          <strong>Admin</strong> &middot; Click a plot (or search) to edit it. Saved changes
          are live right away.
        </span>
        <a href="#/">View public map</a>
        <button onClick={logout}>Log out</button>
      </div>
      <VisitorMap
        selectedId={selectedId}
        plotHref="#/admin/plot/"
        homeHref="#/admin"
        defaultDetailed
        renderPanel={(plot, onClose) => (
          <AdminPlotForm
            key={plot.id}
            plot={plot}
            csrf={auth.csrf}
            onClose={onClose}
            onLoggedOut={refresh}
          />
        )}
      />
    </div>
  );
}

function LoginForm({ auth, onDone }: { auth: AuthStatus; onDone: (a: AuthStatus) => void }) {
  const setup = !auth.configured;
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (setup && password !== confirm) {
      setError("The two passwords don't match.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      onDone(await postAuth(auth.csrf, setup ? "setup" : "login", password));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Something went wrong. Try again.");
      setBusy(false);
    }
  }

  return (
    <form className="admin-card" onSubmit={submit}>
      <h2>{setup ? "Set the admin password" : "Admin login"}</h2>
      {setup && (
        <p>
          No password has been set on this server yet. Choose one now (at least 10
          characters). Anyone with it can edit plot records.
        </p>
      )}
      <label>
        Password
        <input
          type="password"
          autoFocus
          autoComplete={setup ? "new-password" : "current-password"}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
      </label>
      {setup && (
        <label>
          Type it again
          <input
            type="password"
            autoComplete="new-password"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
          />
        </label>
      )}
      {error && <p className="form-note error">{error}</p>}
      <button type="submit" className="save" disabled={busy || !password}>
        {busy ? "One moment…" : setup ? "Set password" : "Log in"}
      </button>
      <a href="#/">Back to the map</a>
    </form>
  );
}
