"use client";

import { Roster } from "./Roster";

// Stands in for the editable player list when the room decides who plays
export function RoomPlayers() {
  return (
    <div className="card-surface rounded-[24px] p-5">
      <h2 className="font-display text-2xl font-bold">In the room</h2>
      <Roster manage />
    </div>
  );
}
