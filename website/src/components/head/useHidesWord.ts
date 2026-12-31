"use client";

import { useRoom } from "@/hooks/useRoom";
import { controls } from "@/lib/online/snap";

// others: someone else in the room has a phone to read the word from
// hide: this phone belongs to the guesser, so it must not show the word
export function useHidesWord(guesser: string): { others: boolean; hide: boolean } {
  const room = useRoom();
  if (!room) return { others: false, hide: false };
  const { snap, me } = room;
  const others = snap.members.some((m) => !m.local && !controls(snap, m.name, guesser));
  return { others, hide: others && controls(snap, me, guesser) };
}
