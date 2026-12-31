"use client";

import { createContext } from "react";
import { useGameReducer } from "@/hooks/useRoom";
import type { SneakState, SneakAction } from "@/lib/sneak/types";
import { sneakReducer, initialSneakState } from "@/lib/sneak/reducer";

interface SneakContextValue {
  state: SneakState;
  dispatch: React.Dispatch<SneakAction>;
}

export const SneakContext = createContext<SneakContextValue | null>(null);

export function SneakProvider({ children }: { children: React.ReactNode }) {
  const [state, dispatch] = useGameReducer("sneak", sneakReducer, initialSneakState);

  return (
    <SneakContext.Provider value={{ state, dispatch }}>
      {children}
    </SneakContext.Provider>
  );
}
