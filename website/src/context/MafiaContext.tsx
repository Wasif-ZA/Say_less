"use client";

import { createContext } from "react";
import { useGameReducer } from "@/hooks/useRoom";
import type { MafiaState, MafiaAction } from "@/lib/mafia/types";
import { mafiaReducer, initialMafiaState } from "@/lib/mafia/reducer";

interface MafiaContextValue {
  state: MafiaState;
  dispatch: React.Dispatch<MafiaAction>;
}

export const MafiaContext = createContext<MafiaContextValue | null>(null);

export function MafiaProvider({ children }: { children: React.ReactNode }) {
  const [state, dispatch] = useGameReducer("mafia", mafiaReducer, initialMafiaState);

  return (
    <MafiaContext.Provider value={{ state, dispatch }}>
      {children}
    </MafiaContext.Provider>
  );
}
