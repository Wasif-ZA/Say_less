"use client";

import { createContext } from "react";
import { useGameReducer } from "@/hooks/useRoom";
import type { SeatState, SeatAction } from "@/lib/seat/types";
import { seatReducer, initialSeatState } from "@/lib/seat/reducer";

interface SeatContextValue {
  state: SeatState;
  dispatch: React.Dispatch<SeatAction>;
}

export const SeatContext = createContext<SeatContextValue | null>(null);

export function SeatProvider({ children }: { children: React.ReactNode }) {
  const [state, dispatch] = useGameReducer("seat", seatReducer, initialSeatState);

  return (
    <SeatContext.Provider value={{ state, dispatch }}>
      {children}
    </SeatContext.Provider>
  );
}
