"use client";

import { createContext } from "react";
import { useGameReducer } from "@/hooks/useRoom";
import type { PotatoState, PotatoAction } from "@/lib/potato/types";
import { potatoReducer, initialPotatoState } from "@/lib/potato/reducer";

interface PotatoContextValue {
  state: PotatoState;
  dispatch: React.Dispatch<PotatoAction>;
}

export const PotatoContext = createContext<PotatoContextValue | null>(null);

export function PotatoProvider({ children }: { children: React.ReactNode }) {
  const [state, dispatch] = useGameReducer("potato", potatoReducer, initialPotatoState);

  return (
    <PotatoContext.Provider value={{ state, dispatch }}>
      {children}
    </PotatoContext.Provider>
  );
}
