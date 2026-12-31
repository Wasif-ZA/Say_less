"use client";

import { useCallback, useReducer, useState, useSyncExternalStore } from "react";
import type { GameId } from "@/lib/online/rules";
import { getNotice, getView, mySeat, send, setUi, subscribe, type RoomView } from "@/lib/online/room";
import { controls } from "@/lib/online/snap";

export function useRoom(): RoomView | null {
  return useSyncExternalStore(subscribe, getView, () => null);
}

export function useRoomNotice(): string {
  return useSyncExternalStore(subscribe, getNotice, () => "");
}

// A game's state: on this phone alone, or shared by the room
export function useGameReducer<S, A extends { type: string }>(
  game: GameId,
  reducer: (state: S, action: A) => S,
  initial: S
): [S, React.Dispatch<A>] {
  const local = useReducer(reducer, initial);
  const room = useRoom();
  if (!room || room.snap.game !== game) return local;
  return [room.snap.state as S, send as unknown as React.Dispatch<A>];
}

// Whose turn this phone should show. solo means it is their own phone, so nothing to pass.
export function useTurn<P extends { id: string; name: string }>(players: P[], index: number): { player: P; solo: boolean } {
  const room = useRoom();
  if (!room) return { player: players[index], solo: false };
  const seat = mySeat(room);
  const mine = players.filter((p) => controls(room.snap, room.me, p.name));
  return { player: players.find((p) => p.id === seat?.id) ?? players[index], solo: mine.length <= 1 };
}

// useState that the host's phone sets and every phone shows
export function useShared<T>(key: string, initial: T): [T, (next: T | ((prev: T) => T)) => void] {
  const [local, setLocal] = useState(initial);
  const room = useRoom();
  const online = room !== null;
  const setRoom = useCallback(
    (next: T | ((prev: T) => T)) => {
      const view = getView();
      if (view?.role !== "host") return;
      const prev = (view.snap.ui[key] ?? initial) as T;
      setUi(key, typeof next === "function" ? (next as (prev: T) => T)(prev) : next);
    },
    [key, initial]
  );
  return online ? [(room.snap.ui[key] ?? initial) as T, setRoom] : [local, setLocal];
}

