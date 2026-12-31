"use client";

import { createContext } from "react";
import { useGameReducer } from "@/hooks/useRoom";
import type { TuneState, TuneAction } from "@/lib/tune/types";
import { tuneReducer, initialTuneState } from "@/lib/tune/reducer";

interface TuneContextValue {
  state: TuneState;
  dispatch: React.Dispatch<TuneAction>;
}

export const TuneContext = createContext<TuneContextValue | null>(null);

export function TuneProvider({ children }: { children: React.ReactNode }) {
  const [state, dispatch] = useGameReducer("tune", tuneReducer, initialTuneState);

  return (
    <TuneContext.Provider value={{ state, dispatch }}>
      {children}
    </TuneContext.Provider>
  );
}
