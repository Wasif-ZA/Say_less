"use client";

import { createContext } from "react";
import { useGameReducer } from "@/hooks/useRoom";
import type { GameState, GameAction } from "@/lib/types";
import { gameReducer, initialState } from "@/lib/reducer";

interface GameContextValue {
  state: GameState;
  dispatch: React.Dispatch<GameAction>;
}

export const GameContext = createContext<GameContextValue | null>(null);

export function GameProvider({ children }: { children: React.ReactNode }) {
  const [state, dispatch] = useGameReducer("imposter", gameReducer, initialState);

  return (
    <GameContext.Provider value={{ state, dispatch }}>
      {children}
    </GameContext.Provider>
  );
}
