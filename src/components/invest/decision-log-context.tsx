"use client";

import { createContext, useCallback, useContext, useMemo, useState } from "react";
import type { ReactNode } from "react";
import type { DecisionLogEntry } from "./DecisionLogPanel";

type DecisionLogContextValue = {
  entries: DecisionLogEntry[];
  log: (entry: Omit<DecisionLogEntry, "at">) => void;
};

const DecisionLogContext = createContext<DecisionLogContextValue>({
  entries: [],
  log: () => {},
});

export function DecisionLogProvider({ children }: { children: ReactNode }) {
  const [entries, setEntries] = useState<DecisionLogEntry[]>([]);

  const log = useCallback((entry: Omit<DecisionLogEntry, "at">) => {
    setEntries((prev) =>
      [{ ...entry, at: new Date().toISOString() }, ...prev].slice(0, 20),
    );
  }, []);

  const value = useMemo(() => ({ entries, log }), [entries, log]);

  return <DecisionLogContext.Provider value={value}>{children}</DecisionLogContext.Provider>;
}

export function useDecisionLog() {
  return useContext(DecisionLogContext);
}
