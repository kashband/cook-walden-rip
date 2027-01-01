import { useHashRoute } from "./useHashRoute";
import VisitorMap from "./VisitorMap";
import EditorPage from "./EditorPage";
import AdminPage from "./AdminPage";
import "leaflet/dist/leaflet.css";

export default function App() {
  const route = useHashRoute();
  const isEditor = route.startsWith("/editor");
  const isAdmin = route === "/admin" || route.startsWith("/admin/");
  const plotPrefix = isAdmin ? "/admin/plot/" : "/plot/";
  const plotId = route.startsWith(plotPrefix)
    ? decodeURIComponent(route.slice(plotPrefix.length))
    : undefined;

  return (
    <div className="app">
      <header className="banner">
        <h1>IABA Section</h1>
        <span className="tag">Cook-Walden Capital Parks, Pflugerville</span>
        {import.meta.env.DEV && !isEditor && (
          <a className="editor-link" href="#/editor">
            Editor
          </a>
        )}
      </header>
      {isEditor ? (
        <EditorPage />
      ) : isAdmin ? (
        <AdminPage selectedId={plotId} />
      ) : (
        <VisitorMap
          selectedId={plotId}
          selectedLot={route.startsWith("/lot/") ? Number(route.slice("/lot/".length)) : undefined}
          showNames={route === "/names"}
          lotHref="#/lot/"
        />
      )}
    </div>
  );
}
