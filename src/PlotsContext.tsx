import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { fetchRecords } from "./api";
import {
  BUNDLED_PLOTS,
  applyRecords,
  countByStatus,
  type Plot,
  type PlotRecord,
} from "./plots";

/** "live": records from the server · "bundled": no server, using the copy in the code. */
export type RecordsSource = "loading" | "live" | "bundled";

interface PlotsState {
  plots: Plot[];
  byId: Map<string, Plot>;
  counts: Record<string, number>;
  source: RecordsSource;
  /** Re-fetch records (e.g. after logging in, admins see every field). */
  reload: () => Promise<void>;
  /** Apply one saved record locally without a round trip. */
  replaceRecord: (id: string, record: PlotRecord) => void;
}

const PlotsContext = createContext<PlotsState | null>(null);

export function PlotsProvider({ children }: { children: ReactNode }) {
  const [plots, setPlots] = useState<Plot[]>(BUNDLED_PLOTS);
  const [source, setSource] = useState<RecordsSource>("loading");

  const reload = useCallback(async () => {
    try {
      const { records } = await fetchRecords();
      setPlots(applyRecords(BUNDLED_PLOTS, records));
      setSource("live");
    } catch {
      setPlots(BUNDLED_PLOTS);
      setSource("bundled");
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  const replaceRecord = useCallback((id: string, record: PlotRecord) => {
    setPlots((prev) => applyRecords(prev, { [id]: record }));
  }, []);

  const value = useMemo<PlotsState>(
    () => ({
      plots,
      byId: new Map(plots.map((p) => [p.id, p])),
      counts: countByStatus(plots),
      source,
      reload,
      replaceRecord,
    }),
    [plots, source, reload, replaceRecord],
  );

  return <PlotsContext.Provider value={value}>{children}</PlotsContext.Provider>;
}

export function usePlots(): PlotsState {
  const ctx = useContext(PlotsContext);
  if (!ctx) throw new Error("usePlots must be used inside <PlotsProvider>");
  return ctx;
}
