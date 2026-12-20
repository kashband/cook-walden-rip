import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import { PlotsProvider } from "./PlotsContext";
import "./index.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <PlotsProvider>
      <App />
    </PlotsProvider>
  </StrictMode>,
);
