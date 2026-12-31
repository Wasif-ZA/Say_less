"use client";

import { useRoom } from "@/hooks/useRoom";

// Who voted for whom, once everyone's vote is in
export function VoteLog() {
  const room = useRoom();
  const votes = room?.snap.lastVotes;
  const players = room?.snap.state?.players;
  if (!votes || !players) return null;
  const nameOf = (id: string | null) => players.find((p) => p.id === id)?.name ?? "nobody";

  return (
    <div className="card-surface rounded-[20px] px-5 py-3 w-full max-w-sm">
      <p className="text-[13px] font-bold uppercase tracking-[0.08em] text-ink-2">How you voted</p>
      <ul className="mt-1 text-[15px] font-semibold">
        {Object.entries(votes).map(([voter, target]) => (
          <li key={voter}>{nameOf(voter)} → {nameOf(target)}</li>
        ))}
      </ul>
    </div>
  );
}
